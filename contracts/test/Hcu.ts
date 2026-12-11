import { network } from 'hardhat'

const { ethers, fhevm } = await network.connect()

/** Reports the FHE cost of each kind of transaction, against the protocol's per-transaction limits. */
describe('HCU budget', function () {
  it('reports cost per transaction', async function () {
    const [me] = await ethers.getSigners()
    const game = await ethers.deployContract('Shatter')
    const address = await game.getAddress()
    const solo = await (await game.playSolo()).wait()
    // Jump the safe side of step 1 (known to whoever holds pair 1–2), so the second jump is measured too.
    const infos = await Promise.all([0, 1, 2, 3].map(async (s) => fhevm.cleartextDb.readUint8({ euint8: await game.infoOf(1n, s) })))
    const right = ((infos.find((v) => (v & 3) === 0)! >> 2) & 1) === 1
    const e = await fhevm.helpers.encryptBool({ value: right, contractAddress: address, userAddress: me.address })
    const first = await (await game.jump(1n, 3, e.externalEbool, e.inputProof, '0x', '0x')).wait()
    const { checkSignaturesArgs } = await fhevm.helpers.decryptPublicUint8WithSignatures({ euint8: await game.pendingResult(1n) })
    const e2 = await fhevm.helpers.encryptBool({ value: true, contractAddress: address, userAddress: me.address })
    const step = await (await game.jump(1n, 3, e2.externalEbool, e2.inputProof, checkSignaturesArgs.abiEncodedCleartexts, checkSignaturesArgs.decryptionProof)).wait()
    for (const [name, r] of [['playSolo', solo], ['first jump', first], ['jump (with proof)', step]] as const) {
      const h = await fhevm.computeTransactionHCU(r!.hash)
      console.log(`${name.padEnd(18)} HCU ${String(h.globalHCU).padStart(9)}  depth ${String(h.maxHCUDepth).padStart(8)}  gas ${r!.gasUsed}`)
    }
  })
})
