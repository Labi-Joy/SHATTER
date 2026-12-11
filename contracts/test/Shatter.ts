import { expect } from 'chai'
import { network } from 'hardhat'

const { ethers, fhevm } = await network.connect()

const NO_CALL = 3
const EMPTY = '0x'

async function deploy() {
  const signers = await ethers.getSigners()
  const game = await ethers.deployContract('Shatter')
  return { game, address: await game.getAddress(), signers }
}

async function decodeInfo(game: any, address: string, id: bigint, seat: number, user: string) {
  const v = await fhevm.helpers.decryptUint8({ euint8: await game.infoOf(id, seat), contractAddress: address, userAddress: user })
  return { pair: v & 3, sides: [(v >> 2) & 1, (v >> 3) & 1] }
}

const encJump = (address: string, user: string, right: boolean) => fhevm.helpers.encryptBool({ value: right, contractAddress: address, userAddress: user })

/**
 * Plays a solo match the way the app does: one `jump` per step carrying the previous step's
 * proof; after falling, one `reveal` per step; then `finish` with the last result and the bluffs.
 * `say` is what you shout with each jump (NO_CALL to stay quiet).
 */
async function playSolo(
  game: any,
  address: string,
  id: bigint,
  me: any,
  pick: (step: number) => boolean,
  onStep?: (step: number, result: number) => void | Promise<void>,
  say: (step: number) => number = () => NO_CALL,
) {
  let prev = { clear: EMPTY, proof: EMPTY }
  let dead = false
  for (let step = 0; step < 8; step++) {
    if (!dead) {
      const e = await encJump(address, me.address, pick(step))
      await (await game.connect(me).jump(id, say(step), e.externalEbool, e.inputProof, prev.clear, prev.proof)).wait()
    } else {
      await (await game.reveal(id, prev.clear, prev.proof)).wait()
      // Everyone fell: the match settles with the bluffs alone.
      if (Number((await game.room(id)).aliveMask) === 0) {
        const imp = await fhevm.helpers.decryptPublicUint8WithSignatures({ euint8: await game.cheatsHandle(id) })
        await (await game.finish(id, imp.checkSignaturesArgs.abiEncodedCleartexts, imp.checkSignaturesArgs.decryptionProof)).wait()
        break
      }
    }
    expect(Number((await game.room(id)).stage)).to.eq(2)
    const h = await game.pendingResult(id)
    if (step === 7) {
      const out = await fhevm.client.decryptPublicValuesWithSignatures({ encryptedValues: [h, await game.cheatsHandle(id)] })
      await onStep?.(step, Number(await fhevm.cleartextDb.readUint8({ euint8: h })))
      await (await game.finish(id, out.checkSignaturesArgs.abiEncodedCleartexts, out.checkSignaturesArgs.decryptionProof)).wait()
      break
    }
    const { clearValue, checkSignaturesArgs } = await fhevm.helpers.decryptPublicUint8WithSignatures({ euint8: h })
    await onStep?.(step, clearValue)
    prev = { clear: checkSignaturesArgs.abiEncodedCleartexts, proof: checkSignaturesArgs.decryptionProof }
    if (clearValue & 1) dead = true
  }
}

describe('Shatter', function () {
  it('deals each player a private pair and its sides, and no role', async function () {
    const { game, address, signers } = await deploy()
    await (await game.connect(signers[0]).playSolo()).wait()
    const info = await decodeInfo(game, address, 1n, 0, signers[0].address)
    expect(info.pair).to.be.within(0, 3)
    // Pairs are a permutation; nobody is told they are an imposter.
    const all = await Promise.all([0, 1, 2, 3].map(async (s) => fhevm.cleartextDb.readUint8({ euint8: await game.infoOf(1n, s) })))
    expect(new Set(all.map((v) => v & 3)).size).to.eq(4)
    expect(all.every((v) => v >> 4 === 0)).to.eq(true)
  })

  it('keeps your info private from other players', async function () {
    const { game, address, signers } = await deploy()
    await (await game.connect(signers[0]).createRoom()).wait()
    await (await game.connect(signers[1]).join(1n)).wait()
    await (await game.connect(signers[0]).start(1n)).wait()
    let failed = false
    try {
      await fhevm.helpers.decryptUint8({ euint8: await game.infoOf(1n, 0), contractAddress: address, userAddress: signers[1].address })
    } catch {
      failed = true
    }
    expect(failed).to.eq(true)
  })

  it('plays a full solo match, one transaction per step, settled with one proof', async function () {
    const { game, address, signers } = await deploy()
    const me = signers[0]
    await (await game.connect(me).playSolo()).wait()
    const mine = await decodeInfo(game, address, 1n, 0, me.address)
    // The bots' calls for the coming step are public before you jump.
    const calls = await game.botCalls(1n)
    for (let seat = 1; seat < 4; seat++) expect(await fhevm.helpers.decryptPublicUint8({ euint8: calls[seat] })).to.be.within(0, 2)

    await playSolo(game, address, 1n, me, (step) => (Math.floor(step / 2) === mine.pair ? mine.sides[step % 2] === 1 : true), (step, result) => {
      if (Math.floor(step / 2) === mine.pair) expect(result & 1, `fell on own step ${step}`).to.eq(0)
    })
    const r = await game.room(1n)
    expect(Number(r.stage)).to.eq(3)
    // It reaches the last step unless everyone fell first.
    if (Number(r.aliveMask) !== 0 || Number(r.step) === 7) expect(Number(r.step)).to.eq(7)
    expect(Number(r.winner)).to.be.within(0, 2)
  })

  it('never drops a crew bot on a step it saw, even after you fall', async function () {
    const { game, address, signers } = await deploy()
    for (let m = 1n; m <= 3n; m++) {
      await (await game.connect(signers[0]).playSolo()).wait()
      const infos = await Promise.all([0, 1, 2, 3].map(async (s) => fhevm.cleartextDb.readUint8({ euint8: await game.infoOf(m, s) })))
      await playSolo(game, address, m, signers[0], () => false, (step, result) => {
        for (let seat = 1; seat < 4; seat++) if ((infos[seat] & 3) === Math.floor(step / 2)) expect((result >> seat) & 1, `bot ${seat} step ${step}`).to.eq(0)
      })
      expect(Number((await game.room(m)).stage)).to.eq(3)
    }
  })

  it('runs a room of humans, with public calls', async function () {
    const { game, address, signers } = await deploy()
    const [a, b] = signers
    await (await game.connect(a).createRoom()).wait()
    await (await game.connect(b).join(1n)).wait()
    await (await game.connect(a).start(1n)).wait()
    await expect(game.connect(b).call(1n, 1)).to.emit(game, 'Called').withArgs(1n, 0, 1, 1)
    await expect(game.connect(b).call(1n, 0)).to.be.revertedWithCustomError(game, 'AlreadyCalled')
    const ea = await encJump(address, a.address, true)
    await (await game.connect(a).jump(1n, NO_CALL, ea.externalEbool, ea.inputProof, EMPTY, EMPTY)).wait()
    expect(Number((await game.room(1n)).stage)).to.eq(1)
    const eb = await encJump(address, b.address, true)
    await expect(game.connect(b).jump(1n, NO_CALL, eb.externalEbool, eb.inputProof, EMPTY, EMPTY)).to.emit(game, 'StepPending')
  })

  it('settles at once when everyone falls early, revealing who bluffed', async function () {
    const { game, address, signers } = await deploy()
    const four = signers.slice(0, 4)
    await (await game.connect(four[0]).createRoom()).wait()
    for (const s of four.slice(1)) await (await game.connect(s).join(1n)).wait()
    await (await game.connect(four[0]).start(1n)).wait()
    // Everyone jumps onto the weak pane of step 1.
    const infos = await Promise.all([0, 1, 2, 3].map(async (s) => fhevm.cleartextDb.readUint8({ euint8: await game.infoOf(1n, s) })))
    const safeRight = ((infos.find((v) => (v & 3) === 0)! >> 2) & 1) === 1
    const wrong = !safeRight
    for (const s of four) {
      const e = await encJump(address, s.address, wrong)
      await (await game.connect(s).jump(1n, NO_CALL, e.externalEbool, e.inputProof, EMPTY, EMPTY)).wait()
    }
    const step = await fhevm.helpers.decryptPublicUint8WithSignatures({ euint8: await game.pendingResult(1n) })
    expect(step.clearValue & 0x0f).to.eq(0x0f)
    await (await game.reveal(1n, step.checkSignaturesArgs.abiEncodedCleartexts, step.checkSignaturesArgs.decryptionProof)).wait()
    // The same proof can't move an empty bridge on.
    await expect(game.reveal(1n, step.checkSignaturesArgs.abiEncodedCleartexts, step.checkSignaturesArgs.decryptionProof)).to.be.revertedWithCustomError(game, 'WrongStage')
    const imp = await fhevm.helpers.decryptPublicUint8WithSignatures({ euint8: await game.cheatsHandle(1n) })
    // Nobody called anything: nobody is an imposter.
    expect(imp.clearValue).to.eq(0)
    await expect(game.finish(1n, imp.checkSignaturesArgs.abiEncodedCleartexts, imp.checkSignaturesArgs.decryptionProof)).to.emit(game, 'Finished').withArgs(1n, 0, 0, 0)
    expect(Number((await game.room(1n)).stage)).to.eq(3)
  })

  it('opens a seat when a guest leaves, hands over or closes when the host leaves', async function () {
    const { game, signers } = await deploy()
    const [a, b, c] = signers
    await (await game.connect(a).createRoom()).wait()
    // The host joining their own room keeps one seat.
    await (await game.connect(a).join(1n)).wait()
    await (await game.connect(b).join(1n)).wait()
    await (await game.connect(c).join(1n)).wait()
    await expect(game.connect(b).leave(1n)).to.emit(game, 'Left').withArgs(1n, 1, b.address)
    let r = await game.room(1n)
    expect(r.players[1]).to.eq(ethers.ZeroAddress)
    expect(Number(r.humanMask)).to.eq(0b101)
    // The host leaves: the next player takes seat 0 and can start.
    await (await game.connect(a).leave(1n)).wait()
    r = await game.room(1n)
    expect(r.players[0]).to.eq(c.address)
    expect(Number(r.humanMask)).to.eq(1)
    await expect(game.connect(a).start(1n)).to.be.revertedWithCustomError(game, 'NotHost')
    // The last player out closes the room.
    await (await game.connect(c).leave(1n)).wait()
    await expect(game.connect(b).join(1n)).to.be.revertedWithCustomError(game, 'WrongStage')
    await expect(game.connect(c).leave(1n)).to.be.revertedWithCustomError(game, 'NotInRoom')
  })

  it('hands a seat to a bot mid-match, and the step lands if everyone else has jumped', async function () {
    const { game, address, signers } = await deploy()
    const [a, b] = signers
    await (await game.connect(a).createRoom()).wait()
    await (await game.connect(b).join(1n)).wait()
    await (await game.connect(a).start(1n)).wait()
    const e = await encJump(address, a.address, true)
    await (await game.connect(a).jump(1n, NO_CALL, e.externalEbool, e.inputProof, EMPTY, EMPTY)).wait()
    // b walks away instead of jumping: a bot takes the seat and the step resolves at once.
    await expect(game.connect(b).leave(1n)).to.emit(game, 'StepPending')
    expect(Number((await game.room(1n)).humanMask)).to.eq(1)
    const eb = await encJump(address, b.address, true)
    let refused = false
    try {
      await (await game.connect(b).jump(1n, NO_CALL, eb.externalEbool, eb.inputProof, EMPTY, EMPTY)).wait()
    } catch {
      refused = true
    }
    expect(refused).to.eq(true)
    await expect(game.connect(b).leave(1n)).to.be.revertedWithCustomError(game, 'NotInRoom')
    // The bot calls for its seat from the next step on.
    const step = await fhevm.helpers.decryptPublicUint8WithSignatures({ euint8: await game.pendingResult(1n) })
    if ((step.clearValue & 0b10) === 0) {
      const calls = await game.botCalls(1n)
      expect(calls[1]).to.not.eq(ethers.ZeroHash)
    }
  })

  it('names exactly the players who bluffed or lied, and nobody else', async function () {
    const { game, address, signers } = await deploy()
    const me = signers[0]
    // Honest (call your own panes right), quiet (never call), bluff (call a pane you never saw), lie (call your own pane wrong).
    for (let round = 0; round < 3; round++)
    for (const style of ['honest', 'quiet', 'bluff', 'lie'] as const) {
      await (await game.connect(me).playSolo()).wait()
      const id = await game.roomCount()
      const infos = await Promise.all([0, 1, 2, 3].map(async (s) => fhevm.cleartextDb.readUint8({ euint8: await game.infoOf(id, s) })))
      const mine = { pair: infos[0] & 3, sides: [(infos[0] >> 2) & 1, (infos[0] >> 3) & 1] }
      const own = (step: number) => Math.floor(step / 2) === mine.pair
      const botWrong = new Set<number>()
      let shouts: number[] = []
      let cheated = false
      const say = (step: number) => {
        const c =
          style === 'quiet' ? NO_CALL
          : style === 'bluff' ? (own(step) ? NO_CALL : 1)
          : style === 'lie' ? (own(step) ? 1 - mine.sides[step % 2] : NO_CALL)
          : own(step) ? mine.sides[step % 2] : NO_CALL
        if (c !== NO_CALL && (style === 'bluff' || style === 'lie')) cheated = true
        return c
      }
      const readShouts = async () => {
        const calls = await game.botCalls(id)
        shouts = await Promise.all([0, 1, 2, 3].map(async (s) => (s === 0 || calls[s] === ethers.ZeroHash ? 2 : Number(await fhevm.cleartextDb.readUint8({ euint8: calls[s] })))))
      }
      await readShouts()
      let alive = 0x0f
      await playSolo(
        game,
        address,
        id,
        me,
        (step) => (own(step) ? mine.sides[step % 2] === 1 : true),
        async (step, result) => {
          const safe = (result >> 4) & 1
          for (let s = 1; s < 4; s++) if (alive & (1 << s) && shouts[s] <= 1 && shouts[s] !== safe) botWrong.add(s)
          alive &= ~result & 0x0f
          if (step < 7) await readShouts()
        },
        say,
      )
      const r = await game.room(id)
      expect(Number(r.stage)).to.eq(3)
      const imps = Number(r.imposters)
      // A bluff or lie only counts if you were still standing to make it.
      expect((imps & 1) === 1, `${style}: you`).to.eq(cheated)
      if (style === 'honest' || style === 'quiet') expect(imps & 1).to.eq(0)
      for (let s = 1; s < 4; s++) expect(((imps >> s) & 1) === 1, `${style}: bot ${s}`).to.eq(botWrong.has(s))
    }
  })

  it('lets anyone resolve after the turn timer, and not before', async function () {
    const { game, signers } = await deploy()
    await (await game.connect(signers[0]).playSolo()).wait()
    await expect(game.resolve(1n)).to.be.revertedWithCustomError(game, 'TooEarly')
    await ethers.provider.send('evm_increaseTime', [200])
    await expect(game.resolve(1n)).to.emit(game, 'StepPending')
  })

  it('rejects a forged result and a replayed proof', async function () {
    const { game, address, signers } = await deploy()
    const me = signers[0]
    await (await game.connect(me).playSolo()).wait()
    const e = await encJump(address, me.address, true)
    await (await game.connect(me).jump(1n, NO_CALL, e.externalEbool, e.inputProof, EMPTY, EMPTY)).wait()
    const { clearValue, checkSignaturesArgs } = await fhevm.helpers.decryptPublicUint8WithSignatures({ euint8: await game.pendingResult(1n) })
    const forged = ethers.AbiCoder.defaultAbiCoder().encode(['uint8'], [clearValue ^ 1])
    await expect(game.reveal(1n, forged, checkSignaturesArgs.decryptionProof)).to.be.revert(ethers)
    await (await game.reveal(1n, checkSignaturesArgs.abiEncodedCleartexts, checkSignaturesArgs.decryptionProof)).wait()
    // Replayed: either the step already moved on, or the proof no longer matches the new pending handle.
    await expect(game.reveal(1n, checkSignaturesArgs.abiEncodedCleartexts, checkSignaturesArgs.decryptionProof)).to.be.revert(ethers)
  })

  it('will not settle before the last step', async function () {
    const { game, address, signers } = await deploy()
    await (await game.connect(signers[0]).playSolo()).wait()
    const e = await encJump(address, signers[0].address, true)
    await (await game.connect(signers[0]).jump(1n, NO_CALL, e.externalEbool, e.inputProof, EMPTY, EMPTY)).wait()
    await expect(game.finish(1n, EMPTY, EMPTY)).to.be.revertedWithCustomError(game, 'WrongStage')
  })
})
