import { deploymentOf, NETWORKS, type Net } from './networks'

/** Rooms opened on the contract so far: one raw eth_call, so the lobby needs no chain library. */
export async function roomsOpened(net: Net): Promise<number | null> {
  const d = deploymentOf(net)
  if (!d) return null
  try {
    const res = await fetch(NETWORKS[net].rpcs[0], {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: d.address, data: '0xdf93a4e3' }, 'latest'] }),
    })
    const { result } = (await res.json()) as { result?: string }
    return result ? Number(BigInt(result)) : null
  } catch {
    return null
  }
}
