import { describe, expect, it } from 'vitest'
import { allowed } from '../../server/pimlico'
import deployments from './deployments.json'

const execute = (target: string) => '0xb61d27f6' + target.slice(2).toLowerCase().padStart(64, '0') + '00'.repeat(64)

describe('gas sponsorship proxy', () => {
  it('passes read-only bundler calls', () => {
    expect(allowed({ method: 'eth_chainId' })).toBe(true)
    expect(allowed({ method: 'pimlico_getUserOperationGasPrice' })).toBe(true)
  })

  it('refuses unknown methods', () => {
    expect(allowed({ method: 'eth_sendRawTransaction', params: [] })).toBe(false)
  })

  it('sponsors only calls to Shatter, on every network it lives on', () => {
    const other = '0x1111111111111111111111111111111111111111'
    expect(allowed({ method: 'eth_sendUserOperation', params: [{ callData: execute(other) }] })).toBe(false)
    for (const d of Object.values(deployments)) expect(allowed({ method: 'eth_sendUserOperation', params: [{ callData: execute(d.address) }] })).toBe(true)
  })
})
