import { describe, expect, it } from 'vitest'
import { keyFromSecret } from './passkey'

const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n

describe('passkey wallet', () => {
  it('derives the same valid key from the same passkey secret', () => {
    const secret = new Uint8Array(32).fill(7)
    const a = keyFromSecret(secret)
    expect(keyFromSecret(secret)).toBe(a)
    expect(BigInt(a) > 0n && BigInt(a) < N).toBe(true)
  })

  it('gives different keys for different passkeys', () => {
    expect(keyFromSecret(new Uint8Array(32).fill(1))).not.toBe(keyFromSecret(new Uint8Array(32).fill(2)))
  })
})
