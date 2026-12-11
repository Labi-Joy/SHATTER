import { createSmartAccountClient } from 'permissionless'
import { to7702SimpleSmartAccount } from 'permissionless/accounts'
import { createPimlicoClient } from 'permissionless/clients/pimlico'
import { http, type Address, type Hex, type PublicClient, type TransactionReceipt } from 'viem'
import { entryPoint08Address, formatUserOperationRequest } from 'viem/account-abstraction'
import { NETWORKS, type Net } from './networks'
import { CHAINS, gameAccount } from './wallet'

// Game-wallet moves go out as EIP-7702 user operations through a Pimlico paymaster. Under 7702
// msg.sender stays the player, so Zama's input proofs and access lists still work.
export const gasless = () => import.meta.env.VITE_GASLESS !== 'off'

/** `gas` fixes the call's gas limit instead of estimating it. */
type Call = { to: Address; data: Hex; gas?: bigint }
type Op = Awaited<ReturnType<SmartAccountClient['prepareUserOperation']>>
type SmartAccountClient = ReturnType<typeof createSmartAccountClient>
export interface Sponsor {
  /** Builds and sponsors a move ahead of time, so sending it later is one signature and one request. */
  prepare(call: Call): Promise<Op>
  send(call: Call, ready?: Promise<Op>, onSent?: () => void): Promise<TransactionReceipt>
}
const senders = new Map<string, Promise<Sponsor>>()
const POLL = 400

export function sponsored(pub: PublicClient, net: Net): Promise<Sponsor> {
  const owner = gameAccount()
  const key = `${net}:${owner.address}`
  let sender = senders.get(key)
  if (sender) return sender
  sender = (async () => {
    const url = `${location.origin}/api/pimlico?chain=${NETWORKS[net].id}`
    const entryPoint = { address: entryPoint08Address, version: '0.8' } as const
    const pimlico = createPimlicoClient({ transport: http(url), entryPoint })
    const chain = CHAINS[net]
    const account = await to7702SimpleSmartAccount({ client: pub, owner, entryPoint })
    const client = createSmartAccountClient({
      account,
      chain,
      client: pub,
      bundlerTransport: http(url),
      paymaster: pimlico,
      pollingInterval: POLL,
      userOperation: { estimateFeesPerGas: async () => (await pimlico.getUserOperationGasPrice()).fast },
    })
    // viem only puts a placeholder 7702 authorization on the first move, so sign the real one.
    let upgraded = false
    const upgrade = async () => {
      if (upgraded || (upgraded = await account.isDeployed())) return undefined
      return owner.signAuthorization({ address: account.authorization.address, chainId: chain.id, nonce: await pub.getTransactionCount({ address: owner.address }) })
    }
    const prepare = async ({ gas, ...call }: Call) =>
      client.prepareUserOperation({ calls: [{ ...call, value: 0n }], authorization: await upgrade(), ...(gas ? { callGasLimit: gas } : {}) })
    const submit = async (op: Op) => {
      const signature = await account.signUserOperation(op)
      return client.request({ method: 'eth_sendUserOperation', params: [formatUserOperationRequest({ ...op, signature }), entryPoint.address] })
    }
    /** Waits for the move's receipt, checking now and then that the bundler hasn't dropped it. */
    const landed = async (hash: Hex) => {
      const until = Date.now() + 150_000
      for (let i = 0; Date.now() < until; i++) {
        const r = await client.getUserOperationReceipt({ hash }).catch(() => null)
        if (r) return r
        if (i % 8 === 7) {
          const status = await pimlico.getUserOperationStatus({ hash }).catch(() => null)
          if (status?.status === 'rejected') return 'rejected' as const
        }
        await new Promise((ok) => setTimeout(ok, POLL))
      }
      throw new Error('The move is taking too long to land. Try again in a moment.')
    }

    // One user operation at a time: the 7702 upgrade and the account nonce can't be shared.
    let queue: Promise<unknown> = Promise.resolve()
    const send = (call: Call, ready?: Promise<Op>, onSent?: () => void) => {
      const next = queue.then(async () => {
        // A move built ahead of time may be stale (nonce, sponsorship window). If the bundler
        // turns it down it was never sent, so a fresh one is safe.
        const early = await ready?.catch(() => undefined)
        let hash = (early && (await submit(early).catch(() => undefined))) || (await submit(await prepare(call)))
        onSent?.()
        let r = await landed(hash)
        // A bundler can still drop a move it accepted: build it once more from fresh state.
        if (r === 'rejected') r = await landed((hash = await submit(await prepare(call))))
        if (r === 'rejected') throw new Error('The network dropped the move. Try again in a moment.')
        if (!r.success) throw new Error(r.reason ?? 'The move failed on-chain')
        upgraded = true
        return r.receipt
      })
      queue = next.catch(() => undefined)
      return next
    }
    return { prepare, send }
  })()
  sender.catch(() => senders.delete(key))
  senders.set(key, sender)
  return sender
}
