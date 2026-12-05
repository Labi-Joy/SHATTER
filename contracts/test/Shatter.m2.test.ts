import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ethers, fhevm, network } from "hardhat";
import { expect } from "chai";
import { Shatter, Shatter__factory } from "../types";

type Signers = {
  jumper: HardhatEthersSigner;
  t1: HardhatEthersSigner;
  t2: HardhatEthersSigner;
  t3: HardhatEthersSigner;
  outsider: HardhatEthersSigner;
};

async function deploy() {
  const factory = (await ethers.getContractFactory("Shatter")) as Shatter__factory;
  const c = (await factory.deploy()) as Shatter;
  return { c, addr: await c.getAddress() };
}

async function fillAndStart(c: Shatter, s: Signers, stake: bigint) {
  await c.connect(s.jumper).createGame(stake, { value: stake });
  const id = await c.nextGameId();
  await c.connect(s.t1).joinGame(id, { value: stake });
  await c.connect(s.t2).joinGame(id, { value: stake });
  await c.connect(s.t3).joinGame(id, { value: stake });
  await c.connect(s.outsider).startGame(id);
  return id;
}

async function readPath(c: Shatter, id: bigint, s: Signers): Promise<boolean[]> {
  const tms = [s.t1, s.t2, s.t3];
  const path: boolean[] = [];
  for (let r = 0; r < 6; r++) {
    const h = await c.getPathHandle(id, r);
    const owner = tms[Math.floor(r / 2)];
    const v = (await fhevm.userDecryptEbool(h, await c.getAddress(), owner)) as boolean;
    path.push(v);
  }
  return path;
}

async function readImposter(c: Shatter, id: bigint, s: Signers): Promise<number> {
  const tms = [s.t1, s.t2, s.t3];
  for (let seat = 1; seat <= 3; seat++) {
    const h = await c.getImposterFlag(id, seat);
    const v = (await fhevm.userDecryptEbool(h, await c.getAddress(), tms[seat - 1])) as boolean;
    if (v) return seat;
  }
  throw new Error("no imposter found");
}

async function resolvePendingJump(c: Shatter, id: bigint, s: Signers) {
  const addr = await c.getAddress();
  const handle = await c.getPendingSafeHandle(id);
  // Grant mock operator access if needed by fetching via publicDecrypt
  const res = await fhevm.publicDecryptEbool(handle);
  const cleartexts = ethers.AbiCoder.defaultAbiCoder().encode(["bool"], [res]);
  const pub = await (fhevm as unknown as {
    publicDecrypt: (h: string[]) => Promise<{ abiEncodedClearValues: string; decryptionProof: string }>;
  }).publicDecrypt([handle]);
  // Use proof from public decrypt result
  const tx = await c.connect(s.outsider).resolveJump(id, cleartexts, pub.decryptionProof);
  await tx.wait();
  return res;
}

async function finalizeGame(c: Shatter, id: bigint, path: boolean[], imposter: number, s: Signers) {
  const addr = await c.getAddress();
  const handles: string[] = [];
  for (let r = 0; r < 6; r++) handles.push(await c.getPathHandle(id, r));
  handles.push(await c.getImposterSeatHandle(id));
  const pub = await (fhevm as unknown as {
    publicDecrypt: (h: string[]) => Promise<{ abiEncodedClearValues: string; decryptionProof: string }>;
  }).publicDecrypt(handles);
  const cleartexts = ethers.AbiCoder.defaultAbiCoder().encode(
    ["bool", "bool", "bool", "bool", "bool", "bool", "uint8"],
    [...path, imposter],
  );
  // Prefer the SDK-provided encoded cleartexts if available
  const payload = pub.abiEncodedClearValues ?? cleartexts;
  await (
    await c.connect(s.outsider).finalize(id, path as [boolean, boolean, boolean, boolean, boolean, boolean], imposter, payload, pub.decryptionProof)
  ).wait();
}

// Play a scripted full round, following the honest path.
async function playRound(
  c: Shatter,
  id: bigint,
  s: Signers,
  jumps: ("safe" | "fall")[], // what the jumper does, one per row until fall
) {
  const path = await readPath(c, id, s);
  const imposter = await readImposter(c, id, s);

  let fellAtRow = -1;
  for (let i = 0; i < jumps.length; i++) {
    const row = i;
    // teammates submit advice
    const tms = [s.t1, s.t2, s.t3];
    for (let seat = 1; seat <= 3; seat++) {
      const owns = Math.floor(row / 2) === seat - 1;
      const side = owns ? (path[row] ? 1 : 0) : 2;
      await c.connect(tms[seat - 1]).submitAdvice(id, side);
    }

    const safeSide = path[row] ? 1 : 0;
    const jumpSide = jumps[i] === "safe" ? safeSide : 1 - safeSide;
    await c.connect(s.jumper).jump(id, jumpSide);
    const wasSafe = await resolvePendingJump(c, id, s);
    if (!wasSafe) {
      fellAtRow = row;
      break;
    }
  }

  return { path, imposter, fellAtRow };
}

describe("Shatter M2 - gameplay, payouts, lifecycle", function () {
  let signers: Signers;

  before(async function () {
    const eth = await ethers.getSigners();
    signers = { jumper: eth[0], t1: eth[1], t2: eth[2], t3: eth[3], outsider: eth[4] };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) this.skip();
  });

  describe("Test 4: advice rules", function () {
    it("teammate submits once per row; wrong caller, bad range, wrong state all revert", async function () {
      const { c } = await deploy();
      const id = await fillAndStart(c, signers, 0n);

      await expect(c.connect(signers.jumper).submitAdvice(id, 0)).to.be.revertedWithCustomError(
        c,
        "NotTeammate",
      );
      await expect(c.connect(signers.outsider).submitAdvice(id, 0)).to.be.revertedWithCustomError(
        c,
        "NotTeammate",
      );
      await expect(c.connect(signers.t1).submitAdvice(id, 3)).to.be.revertedWithCustomError(
        c,
        "InvalidAdvice",
      );

      await c.connect(signers.t1).submitAdvice(id, 0);
      await expect(c.connect(signers.t1).submitAdvice(id, 1)).to.be.revertedWithCustomError(
        c,
        "AlreadyAdvised",
      );

      expect(await c.getAdvice(id, 0, 1)).to.eq(0);
      expect(await c.getAdvice(id, 0, 2)).to.eq(255);
    });
  });

  describe("Test 5: jump resolves safe and fragile; wrong caller, state, side revert", function () {
    it("wrong caller / wrong side / wrong state revert", async function () {
      const { c } = await deploy();
      const id = await fillAndStart(c, signers, 0n);

      await expect(c.connect(signers.t1).jump(id, 1)).to.be.revertedWithCustomError(c, "NotJumper");
      await expect(c.connect(signers.jumper).jump(id, 2)).to.be.revertedWithCustomError(c, "InvalidSide");

      await c.connect(signers.jumper).jump(id, 1);
      await expect(c.connect(signers.jumper).jump(id, 0)).to.be.revertedWithCustomError(c, "WrongState");
      await expect(c.connect(signers.t1).submitAdvice(id, 0)).to.be.revertedWithCustomError(c, "WrongState");
    });

    it("safe jump advances currentRow; fragile jump enters AwaitingAccusation", async function () {
      const { c } = await deploy();
      const id = await fillAndStart(c, signers, 0n);
      const path = await readPath(c, id, signers);

      await c.connect(signers.jumper).jump(id, path[0] ? 1 : 0);
      await resolvePendingJump(c, id, signers);
      expect(await c.getState(id)).to.eq(1n); // InProgress
      expect(await c.getCurrentRow(id)).to.eq(1n);

      // Force a fall on row 1
      await c.connect(signers.jumper).jump(id, path[1] ? 0 : 1);
      await resolvePendingJump(c, id, signers);
      expect(await c.getState(id)).to.eq(3n); // AwaitingAccusation
    });
  });

  describe("Test 6: crossing all 6 rows + finalize + payouts (crossed)", function () {
    it("jumper plus 2 honest split pot equally; imposter 0", async function () {
      const { c } = await deploy();
      const stake = ethers.parseEther("0.01");
      const id = await fillAndStart(c, signers, stake);
      const { path, imposter, fellAtRow } = await playRound(c, id, signers, Array(6).fill("safe"));
      expect(fellAtRow).to.eq(-1);
      expect(await c.getState(id)).to.eq(4n); // AwaitingReveal

      await finalizeGame(c, id, path, imposter, signers);
      expect(await c.getState(id)).to.eq(5n); // Finished
      expect(await c.isCrossed(id)).to.eq(true);
      expect(await c.getRevealedImposterSeat(id)).to.eq(imposter);

      const pot = stake * 4n;
      const each = pot / 3n;
      const dust = pot - each * 3n;

      const seats = [signers.jumper, signers.t1, signers.t2, signers.t3];
      for (let s = 0; s < 4; s++) {
        const bal = await c.balances(seats[s].address);
        if (s === 0) expect(bal).to.eq(each + dust);
        else if (s === imposter) expect(bal).to.eq(0n);
        else expect(bal).to.eq(each);
      }
    });
  });

  describe("Test 7a: fall then correct accusation", function () {
    it("imposter 0, jumper refunded stake, 2 honest split rest; dust to first", async function () {
      const { c } = await deploy();
      const stake = ethers.parseEther("0.01");
      const id = await fillAndStart(c, signers, stake);
      const { path, imposter, fellAtRow } = await playRound(c, id, signers, ["fall"]);
      expect(fellAtRow).to.eq(0);
      expect(await c.getState(id)).to.eq(3n);

      await c.connect(signers.jumper).accuse(id, imposter);
      expect(await c.getState(id)).to.eq(4n);

      await finalizeGame(c, id, path, imposter, signers);

      const pot = stake * 4n;
      const rest = pot - stake;
      const each = rest / 2n;
      const dust = rest - each * 2n;

      const seats = [signers.jumper, signers.t1, signers.t2, signers.t3];
      expect(await c.balances(seats[0].address)).to.eq(stake);
      expect(await c.balances(seats[imposter].address)).to.eq(0n);
      let firstPaidSeen = false;
      for (let s = 1; s <= 3; s++) {
        if (s === imposter) continue;
        const expected = each + (firstPaidSeen ? 0n : dust);
        expect(await c.balances(seats[s].address)).to.eq(expected);
        firstPaidSeen = true;
      }
    });
  });

  describe("Test 7b: fall then wrong accusation", function () {
    it("imposter gets 70%, 2 honest split 30%, jumper 0", async function () {
      const { c } = await deploy();
      const stake = ethers.parseEther("0.01");
      const id = await fillAndStart(c, signers, stake);
      const { path, imposter, fellAtRow } = await playRound(c, id, signers, ["fall"]);
      expect(fellAtRow).to.eq(0);

      // pick any teammate != imposter
      const wrongSeat = imposter === 1 ? 2 : 1;
      await c.connect(signers.jumper).accuse(id, wrongSeat);
      await finalizeGame(c, id, path, imposter, signers);

      const pot = stake * 4n;
      const impShare = (pot * 7000n) / 10000n;
      const honestPool = pot - impShare;
      const each = honestPool / 2n;
      const dust = honestPool - each * 2n;

      const seats = [signers.jumper, signers.t1, signers.t2, signers.t3];
      expect(await c.balances(seats[0].address)).to.eq(0n);
      expect(await c.balances(seats[imposter].address)).to.eq(impShare);
      let firstPaidSeen = false;
      for (let s = 1; s <= 3; s++) {
        if (s === imposter) continue;
        const expected = each + (firstPaidSeen ? 0n : dust);
        expect(await c.balances(seats[s].address)).to.eq(expected);
        firstPaidSeen = true;
      }
    });
  });

  describe("Test 7c: fall then skip accusation", function () {
    it("skip after deadline pays like a wrong accusation", async function () {
      const { c } = await deploy();
      const stake = ethers.parseEther("0.01");
      const id = await fillAndStart(c, signers, stake);
      const { path, imposter, fellAtRow } = await playRound(c, id, signers, ["fall"]);
      expect(fellAtRow).to.eq(0);

      await expect(c.connect(signers.outsider).skipAccusation(id)).to.be.revertedWithCustomError(
        c,
        "DeadlineNotReached",
      );

      await network.provider.send("evm_increaseTime", [301]);
      await network.provider.send("evm_mine");

      await c.connect(signers.outsider).skipAccusation(id);
      await finalizeGame(c, id, path, imposter, signers);

      const pot = stake * 4n;
      const impShare = (pot * 7000n) / 10000n;
      const seats = [signers.jumper, signers.t1, signers.t2, signers.t3];
      expect(await c.balances(seats[0].address)).to.eq(0n);
      expect(await c.balances(seats[imposter].address)).to.eq(impShare);
    });
  });

  describe("Test 8: reveal matches what teammates decrypted earlier", function () {
    it("stored revealedPath and revealedImposterSeat match pre-finalize values", async function () {
      const { c } = await deploy();
      const id = await fillAndStart(c, signers, 0n);
      const { path, imposter } = await playRound(c, id, signers, Array(6).fill("safe"));
      await finalizeGame(c, id, path, imposter, signers);

      const revealed = await c.getRevealedPath(id);
      for (let r = 0; r < 6; r++) expect(revealed[r]).to.eq(path[r]);
      expect(await c.getRevealedImposterSeat(id)).to.eq(imposter);
    });
  });

  describe("Test 9: abort and withdraw", function () {
    it("abort refunds all seated players; withdraw works once", async function () {
      const { c } = await deploy();
      const stake = ethers.parseEther("0.01");
      await c.connect(signers.jumper).createGame(stake, { value: stake });
      const id = await c.nextGameId();
      await c.connect(signers.t1).joinGame(id, { value: stake });

      await expect(c.connect(signers.outsider).abort(id)).to.be.revertedWithCustomError(
        c,
        "TimeoutNotReached",
      );

      await network.provider.send("evm_increaseTime", [3601]);
      await network.provider.send("evm_mine");

      await c.connect(signers.outsider).abort(id);
      expect(await c.getState(id)).to.eq(6n); // Aborted
      expect(await c.balances(signers.jumper.address)).to.eq(stake);
      expect(await c.balances(signers.t1.address)).to.eq(stake);

      const balBefore = await ethers.provider.getBalance(signers.t1.address);
      const tx = await c.connect(signers.t1).withdraw();
      const rc = await tx.wait();
      const gas = rc!.gasUsed * rc!.gasPrice;
      const balAfter = await ethers.provider.getBalance(signers.t1.address);
      expect(balAfter).to.eq(balBefore + stake - gas);
      expect(await c.balances(signers.t1.address)).to.eq(0n);

      await expect(c.connect(signers.t1).withdraw()).to.be.revertedWithCustomError(
        c,
        "NothingToWithdraw",
      );
    });
  });

  describe("Test 10: revert reasons coverage", function () {
    it("finalize from wrong state, double-finalize, accuse out-of-range", async function () {
      const { c } = await deploy();
      const id = await fillAndStart(c, signers, 0n);

      const dummy = ethers.AbiCoder.defaultAbiCoder().encode(["bool"], [true]);
      await expect(
        c.finalize(
          id,
          [false, false, false, false, false, false],
          1,
          dummy,
          "0x",
        ),
      ).to.be.revertedWithCustomError(c, "WrongState");

      // Can't accuse from InProgress
      await expect(c.connect(signers.jumper).accuse(id, 1)).to.be.revertedWithCustomError(
        c,
        "WrongState",
      );

      const { path, imposter } = await playRound(c, id, signers, Array(6).fill("safe"));
      await finalizeGame(c, id, path, imposter, signers);

      await expect(
        c.finalize(
          id,
          path as [boolean, boolean, boolean, boolean, boolean, boolean],
          imposter,
          dummy,
          "0x",
        ),
      ).to.be.revertedWithCustomError(c, "WrongState");
    });
  });
});
