import { createPublicClient, createWalletClient, custom, fallback, http, toHex, type Address, type Chain, type PublicClient, type WalletClient } from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { polygonAmoy, sepolia } from 'viem/chains'
import { NETWORKS, type Net } from './networks'

/** "game": a key on this device (or from a passkey), gas sponsored. "own": a browser wallet that pays its own gas. */
export type Kind = 'game' | 'own'

export interface Wallet {
  kind: Kind
  net: Net
  address: Address
  wallet: WalletClient
  pub: PublicClient
}

export const CHAINS: Record<Net, Chain> = { amoy: polygonAmoy, sepolia }
const KEY = 'shatter:gameKey'
const SEPOLIA_RPC = import.meta.env.VITE_SEPOLIA_RPC_URL as string | undefined

/** Free public nodes stall, so fall back through several. */
const rpc = (net: Net) =>
  fallback(
    [...(net === 'sepolia' && SEPOLIA_RPC ? [SEPOLIA_RPC] : []), ...NETWORKS[net].rpcs].map((u) => http(u, { timeout: 20_000 })),
    { retryCount: 1 },
  )

export const publicClient = (net: Net) => createPublicClient({ chain: CHAINS[net], transport: rpc(net) }) as PublicClient

function gameKey(): `0x${string}` {
  try {
    const k = localStorage.getItem(KEY)
    if (k && /^0x[0-9a-fA-F]{64}$/.test(k)) return k as `0x${string}`
    const fresh = generatePrivateKey()
    localStorage.setItem(KEY, fresh)
    return fresh
  } catch {
    return generatePrivateKey() // private mode: a wallet for this visit only
  }
}

export const gameAccount = () => privateKeyToAccount(gameKey())

/** Puts a key in place: one unlocked by a passkey. */
export function setGameKey(key: `0x${string}`) {
  try {
    localStorage.setItem(KEY, key)
  } catch {
    // Private mode: the key lives for this visit only.
  }
}

export function gameWallet(net: Net): Wallet {
  const account = gameAccount()
  return { kind: 'game', net, address: account.address, wallet: createWalletClient({ account, chain: CHAINS[net], transport: rpc(net) }), pub: publicClient(net) }
}

type Eip1193 = { request(a: { method: string; params?: unknown[] }): Promise<unknown> }

export async function ownWallet(net: Net): Promise<Wallet> {
  const eth = (window as unknown as { ethereum?: Eip1193 }).ethereum
  if (!eth) throw new Error('No browser wallet found. Use a passkey instead: no setup needed.')
  const [address] = (await eth.request({ method: 'eth_requestAccounts' })) as Address[]
  try {
    await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: toHex(NETWORKS[net].id) }] })
  } catch {
    throw new Error(`Switch your wallet to ${NETWORKS[net].name}, then try again.`)
  }
  return { kind: 'own', net, address, wallet: createWalletClient({ account: address, chain: CHAINS[net], transport: custom(eth) }), pub: publicClient(net) }
}
