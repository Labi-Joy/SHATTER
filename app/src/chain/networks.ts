import deployments from './deployments.json'

/** The chains Zama's FHEVM runs on, as far as Shatter is concerned. Plain data: no chain library here. */
export type Net = 'amoy' | 'sepolia'

export interface Network {
  key: Net
  id: number
  name: string
  short: string
  explorer: string
  rpcs: string[]
  note: string
  /** Average block time, for turning block numbers into "minutes ago". */
  blockSeconds: number
}

export const NETWORKS: Record<Net, Network> = {
  amoy: {
    key: 'amoy',
    id: 80002,
    name: 'Polygon Amoy',
    short: 'Amoy',
    explorer: 'https://amoy.polygonscan.com',
    rpcs: ['https://polygon-amoy-bor-rpc.publicnode.com', 'https://polygon-amoy.gateway.tenderly.co', 'https://poly-amoy-testnet.api.pocket.network'],
    note: 'Fast lane: about 2 second blocks.',
    blockSeconds: 2,
  },
  sepolia: {
    key: 'sepolia',
    id: 11155111,
    name: 'Ethereum Sepolia',
    short: 'Sepolia',
    explorer: 'https://sepolia.etherscan.io',
    rpcs: ['https://ethereum-sepolia-rpc.publicnode.com', 'https://sepolia.gateway.tenderly.co'],
    note: 'Ethereum testnet: about 12 second blocks.',
    blockSeconds: 12,
  },
}

const table = deployments as Record<string, { address: string; block: number } | undefined>

export const deploymentOf = (net: Net) => table[String(NETWORKS[net].id)] ?? null
export const deployedNets = (): Net[] => (['amoy', 'sepolia'] as Net[]).filter((n) => deploymentOf(n))
export const defaultNet = (): Net => deployedNets()[0] ?? 'sepolia'
export const txUrl = (net: Net, tx: string) => `${NETWORKS[net].explorer}/tx/${tx}`
export const addressUrl = (net: Net, a: string) => `${NETWORKS[net].explorer}/address/${a}`
