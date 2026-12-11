import { ZamaSDK } from '@zama-fhe/sdk'
import { polygonAmoy as fheAmoy, sepolia as fheSepolia } from '@zama-fhe/sdk/chains'
import { createConfig } from '@zama-fhe/sdk/viem'
import { web } from '@zama-fhe/sdk/web'
import { encodeFunctionData, keccak256, toFunctionSelector, type Abi, type Address, type Hex, type Log } from 'viem'
import abiJson from './abi.json'
import { gasless, sponsored, type Sponsor } from './sponsored'
import type { Wallet } from './wallet'

export const abi = abiJson as Abi
export const ZERO = '0x0000000000000000000000000000000000000000000000000000000000000000'

/** What a slow on-chain step is doing right now, for the status line. */
export type Phase = 'signing' | 'sending' | 'encrypting' | 'decrypting'
export type OnPhase = (p: Phase) => void

/** A mined receipt doesn't mean results are decryptable yet, and some nodes lag a block: retry. */
export async function retry<T>(f: () => Promise<T>, tries = 6, gap = 1500): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await f()
    } catch (e) {
      if (i >= tries - 1) throw e
      await new Promise((r) => setTimeout(r, gap))
    }
  }
}

export function within<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return Promise.race([p, new Promise<T>((_, no) => setTimeout(() => no(new Error(`${what} timed out: the network didn't answer`)), ms))])
}

const FHE_CHAINS = { amoy: fheAmoy, sepolia: fheSepolia } as const

/** Cached per wallet and network so the decryption permit is signed once. */
const sdks = new Map<string, ZamaSDK>()
export function sdkFor(w: Wallet) {
  const key = `${w.net}:${w.address}`
  let sdk = sdks.get(key)
  if (!sdk) {
    const clients = { publicClient: w.pub, walletClient: w.wallet }
    sdk = new ZamaSDK(
      w.net === 'amoy'
        ? createConfig({ chains: [FHE_CHAINS.amoy], ...clients, relayers: { [FHE_CHAINS.amoy.id]: web() } })
        : createConfig({ chains: [FHE_CHAINS.sepolia], ...clients, relayers: { [FHE_CHAINS.sepolia.id]: web() } }),
    )
    sdks.set(key, sdk)
  }
  return sdk
}

export interface Receipt {
  blockNumber: bigint
  transactionHash: Hex
  logs: Log[]
}

/**
 * Moves that may resolve a step (the last jump in, or a leave that hands the seat to a bot) cost far
 * more than they look. In a room, whether yours is that move depends on who lands first, so the gas
 * can't be estimated ahead: give them a fixed budget. Measured on Amoy, a resolving jump uses
 * 0.6–1.5M in a room and up to 3.15M solo (three bots jump inside it), before the bluff checks
 * added about ten FHE operations to odd steps; bundlers drop operations that ask for far more
 * than they use.
 */
const HEAVY: Record<string, bigint> = { jump: 4_500_000n, leave: 4_500_000n }

/** A sponsored move built while the player is still deciding; see `prepare`. */
export interface Ready {
  data: Hex
  at: number
  op: ReturnType<Sponsor['prepare']>
}
const READY_MS = 60_000

/** Builds a sponsored move ahead of time (gas estimate and sponsorship), so the tap only signs and sends. */
export function prepare(w: Wallet, to: Address, fn: string, args: unknown[]): Ready | undefined {
  if (w.kind !== 'game' || !gasless()) return undefined
  const data = encodeFunctionData({ abi, functionName: fn, args })
  const op = sponsored(w.pub, w.net).then((s) => s.prepare({ to, data, gas: HEAVY[fn] }))
  op.catch(() => undefined)
  return { data, at: Date.now(), op }
}

/** Sends one call: sponsored for a game wallet, from the wallet itself otherwise. */
export async function send(w: Wallet, to: Address, fn: string, args: unknown[], on: OnPhase, ready?: Ready): Promise<Receipt> {
  on('signing')
  const data = encodeFunctionData({ abi, functionName: fn, args })
  if (w.kind === 'game' && gasless()) {
    const fresh = ready && ready.data === data && Date.now() - ready.at < READY_MS ? ready.op : undefined
    const r = await (await sponsored(w.pub, w.net)).send({ to, data, gas: HEAVY[fn] }, fresh, () => on('sending'))
    return r as unknown as Receipt
  }
  const gas = HEAVY[fn]
  const hash = w.kind === 'game' ? await sendRaw(w, to, data, gas) : await w.wallet.sendTransaction({ to, data, gas, account: w.wallet.account!, chain: w.wallet.chain })
  on('sending')
  const r = await w.pub.waitForTransactionReceipt({ hash, timeout: 150_000, pollingInterval: 500 })
  if (r.status !== 'success') throw new Error(`${fn} failed on-chain`)
  return r as unknown as Receipt
}

/** A game wallet paying its own gas; idempotent when a fallback node already saw the transaction. */
async function sendRaw(w: Wallet, to: Address, data: Hex, gas?: bigint): Promise<Hex> {
  const account = w.wallet.account!
  const req = await w.wallet.prepareTransactionRequest({ account, chain: w.wallet.chain, to, data, gas })
  const raw = await w.wallet.signTransaction(req as Parameters<typeof w.wallet.signTransaction>[0])
  try {
    await w.pub.sendRawTransaction({ serializedTransaction: raw })
  } catch (e) {
    if (!/already known|known transaction|nonce too low/i.test((e as Error).message)) throw e
  }
  return keccak256(raw)
}

/** Your own encrypted values, decrypted with a permit only you can sign. */
export async function decryptFor(w: Wallet, contract: Address, hs: Hex[], on: OnPhase) {
  on('decrypting')
  const live = [...new Set(hs.filter((h) => h && h !== ZERO))]
  const out = live.length
    ? await within(retry(() => sdkFor(w).decryption.decryptValues(live.map((encryptedValue) => ({ encryptedValue, contractAddress: contract }))), 15, 4000), 120_000, 'Decryption')
    : {}
  return (h: Hex) => (out as Record<string, unknown>)[h]
}

/** Public decryption: clear values plus the KMS proof the contract checks. */
export const revealFor = (w: Wallet, hs: Hex[]) => within(retry(() => sdkFor(w).decryption.decryptPublicValues(hs), 30, 2000), 120_000, 'The reveal')

export async function encryptBool(w: Wallet, contract: Address, value: boolean, on: OnPhase) {
  on('encrypting')
  const enc = await within(sdkFor(w).encrypt({ values: [{ type: 'ebool', value }], contractAddress: contract, userAddress: w.address }), 120_000, 'Sealing your jump')
  return { handle: enc.encryptedValues[0] as Hex, proof: enc.inputProof as Hex }
}

export const num = (v: unknown) => Number(v ?? 0)

/** One plain sentence for the player; the full error goes to the console for us. */
export function friendly(e: unknown): string {
  console.error(e)
  const name = revertName(e)
  if (name) return `The contract said no (${name}).`
  const text = String((e as Error)?.message ?? e)
  if (/timed out|fetch|network|503|502|ECONN/i.test(text)) return 'The chain or the Zama network is slow right now. Try again in a moment.'
  if (/rejected|denied/i.test(text)) return 'The transaction was cancelled in your wallet.'
  if (/inflight|nonce|already known|replacement/i.test(text)) return 'A previous move is still being mined. Try again in a few seconds.'
  return text.split('\n')[0].slice(0, 160)
}

/** Bundlers often pass reverts on as a bare selector; match it against the contract's errors. */
let errorNames: Map<string, string> | undefined
export function revertName(e: unknown): string | undefined {
  const text = String((e as Error)?.message ?? e).toLowerCase()
  errorNames ??= new Map(
    (abiJson as { type: string; name?: string; inputs?: { type: string }[] }[])
      .filter((x) => x.type === 'error')
      .map((x) => [toFunctionSelector(`${x.name}(${(x.inputs ?? []).map((i) => i.type).join(',')})`).toLowerCase(), x.name!]),
  )
  for (const [sel, name] of errorNames) if (text.includes(sel)) return name
  return undefined
}
