import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ethers, fhevm } from "hardhat";
import { expect } from "chai";
import { FhevmType } from "@fhevm/hardhat-plugin";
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

async function createAndFill(c: Shatter, s: Signers, stake: bigint) {
  await (await c.connect(s.jumper).createGame(stake, { value: stake })).wait();
  const gameId = await c.nextGameId();
  await (await c.connect(s.t1).joinGame(gameId, { value: stake })).wait();
  await (await c.connect(s.t2).joinGame(gameId, { value: stake })).wait();
  await (await c.connect(s.t3).joinGame(gameId, { value: stake })).wait();
  return gameId;
}

describe("Shatter M1 - create / join / start, randomness, ACL", function () {
  let signers: Signers;

  before(async function () {
    const eth = await ethers.getSigners();
    signers = { jumper: eth[0], t1: eth[1], t2: eth[2], t3: eth[3], outsider: eth[4] };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn("Shatter M1 tests require the FHEVM mock");
      this.skip();
    }
  });

  describe("Test 1: create, join, start flow", function () {
    it("creator takes seat 0, 3 teammates join, start succeeds", async function () {
      const { c, addr } = await deploy();
      const stake = ethers.parseEther("0.01");

      await expect(c.connect(signers.jumper).createGame(stake, { value: stake }))
        .to.emit(c, "GameCreated")
        .and.to.emit(c, "PlayerJoined");

      const gameId = await c.nextGameId();
      expect(await c.getStake(gameId)).to.eq(stake);
      expect(await c.getFilled(gameId)).to.eq(1);
      expect(await c.getState(gameId)).to.eq(0); // Lobby

      await c.connect(signers.t1).joinGame(gameId, { value: stake });
      await c.connect(signers.t2).joinGame(gameId, { value: stake });
      await c.connect(signers.t3).joinGame(gameId, { value: stake });
      expect(await c.getFilled(gameId)).to.eq(4);

      await expect(c.connect(signers.outsider).startGame(gameId)).to.emit(c, "GameStarted");
      expect(await c.getState(gameId)).to.eq(1); // InProgress

      const players = await c.getPlayers(gameId);
      expect(players[0]).to.eq(signers.jumper.address);
      expect(players[1]).to.eq(signers.t1.address);
      expect(players[2]).to.eq(signers.t2.address);
      expect(players[3]).to.eq(signers.t3.address);

      // used to silence unused-var
      expect(addr).to.be.a("string");
    });

    it("cannot start with fewer than 4 players", async function () {
      const { c } = await deploy();
      const stake = 0n;
      await c.connect(signers.jumper).createGame(stake);
      const gameId = await c.nextGameId();
      await c.connect(signers.t1).joinGame(gameId);
      await c.connect(signers.t2).joinGame(gameId);
      await expect(c.connect(signers.jumper).startGame(gameId)).to.be.revertedWithCustomError(
        c,
        "NotEnoughPlayers",
      );
    });

    it("rejects wrong stake on create and on join", async function () {
      const { c } = await deploy();
      const stake = ethers.parseEther("0.01");
      await expect(
        c.connect(signers.jumper).createGame(stake, { value: 0n }),
      ).to.be.revertedWithCustomError(c, "WrongStake");

      await c.connect(signers.jumper).createGame(stake, { value: stake });
      const gameId = await c.nextGameId();
      await expect(
        c.connect(signers.t1).joinGame(gameId, { value: stake - 1n }),
      ).to.be.revertedWithCustomError(c, "WrongStake");
    });

    it("rejects double-join by same address and join after full", async function () {
      const { c } = await deploy();
      const stake = 0n;
      await c.connect(signers.jumper).createGame(stake);
      const gameId = await c.nextGameId();
      await c.connect(signers.t1).joinGame(gameId);
      await expect(c.connect(signers.t1).joinGame(gameId)).to.be.revertedWithCustomError(
        c,
        "AlreadyJoined",
      );
      await c.connect(signers.t2).joinGame(gameId);
      await c.connect(signers.t3).joinGame(gameId);
      await expect(c.connect(signers.outsider).joinGame(gameId)).to.be.revertedWithCustomError(
        c,
        "GameFull",
      );
    });

    it("rejects join or start on unknown game", async function () {
      const { c } = await deploy();
      await expect(c.connect(signers.t1).joinGame(999)).to.be.revertedWithCustomError(
        c,
        "UnknownGame",
      );
      await expect(c.connect(signers.t1).startGame(999)).to.be.revertedWithCustomError(
        c,
        "UnknownGame",
      );
    });
  });

  describe("Test 2: ACL per seat", function () {
    it("each teammate decrypts their 2 rows; others cannot; jumper gets nothing; non-player gets nothing", async function () {
      const { c, addr } = await deploy();
      const stake = 0n;
      const gameId = await createAndFill(c, signers, stake);
      await c.connect(signers.outsider).startGame(gameId);

      // seat 1 owns rows 0 and 1
      for (const r of [0, 1]) {
        const handle = await c.getPathHandle(gameId, r);
        const clear = await fhevm.userDecryptEbool(handle, addr, signers.t1);
        expect(typeof clear).to.eq("boolean");
      }
      // seat 1 cannot decrypt row 2 (owned by seat 2)
      const h2 = await c.getPathHandle(gameId, 2);
      let threw = false;
      try {
        await fhevm.userDecryptEbool(h2, addr, signers.t1);
      } catch {
        threw = true;
      }
      expect(threw, "seat 1 should not decrypt row 2").to.eq(true);

      // seat 2 owns rows 2 and 3
      for (const r of [2, 3]) {
        const h = await c.getPathHandle(gameId, r);
        await fhevm.userDecryptEbool(h, addr, signers.t2);
      }

      // seat 3 owns rows 4 and 5
      for (const r of [4, 5]) {
        const h = await c.getPathHandle(gameId, r);
        await fhevm.userDecryptEbool(h, addr, signers.t3);
      }

      // jumper cannot decrypt any row
      for (let r = 0; r < 6; r++) {
        const h = await c.getPathHandle(gameId, r);
        let caught = false;
        try {
          await fhevm.userDecryptEbool(h, addr, signers.jumper);
        } catch {
          caught = true;
        }
        expect(caught, `jumper should not decrypt row ${r}`).to.eq(true);
      }

      // outsider (non-player) cannot decrypt any row
      const hAny = await c.getPathHandle(gameId, 0);
      let outCaught = false;
      try {
        await fhevm.userDecryptEbool(hAny, addr, signers.outsider);
      } catch {
        outCaught = true;
      }
      expect(outCaught, "outsider should not decrypt").to.eq(true);
    });

    it("each teammate decrypts only their own imposter flag; jumper has no flag", async function () {
      const { c, addr } = await deploy();
      const gameId = await createAndFill(c, signers, 0n);
      await c.connect(signers.outsider).startGame(gameId);

      const tms = [signers.t1, signers.t2, signers.t3];
      for (let s = 0; s < 3; s++) {
        const handle = await c.getImposterFlag(gameId, s + 1);
        // own flag: allowed
        await fhevm.userDecryptEbool(handle, addr, tms[s]);
        // other seats: not allowed
        for (let other = 0; other < 3; other++) {
          if (other === s) continue;
          let caught = false;
          try {
            await fhevm.userDecryptEbool(handle, addr, tms[other]);
          } catch {
            caught = true;
          }
          expect(caught).to.eq(true);
        }
      }

      // seat 0 flag handle is zero (never set)
      const jumperHandle = await c.getImposterFlag(gameId, 0);
      expect(jumperHandle).to.eq(ethers.ZeroHash);
    });
  });

  describe("Test 3: imposter distribution", function () {
    it("imposter seat is in {1,2,3} and all three appear across games", async function () {
      const { c, addr } = await deploy();

      const seen = new Set<number>();
      const N = 15;
      for (let i = 0; i < N; i++) {
        const gameId = await createAndFill(c, signers, 0n);
        await c.connect(signers.outsider).startGame(gameId);

        // One of the three flags will decrypt to true for its owning seat.
        const tms = [signers.t1, signers.t2, signers.t3];
        let hits = 0;
        for (let s = 0; s < 3; s++) {
          const h = await c.getImposterFlag(gameId, s + 1);
          const v = (await fhevm.userDecryptEbool(h, addr, tms[s])) as boolean;
          if (v) {
            seen.add(s + 1);
            hits++;
          }
        }
        expect(hits, `exactly one imposter per game (iter ${i})`).to.eq(1);
      }
      expect(seen.size, "all three seats should appear as imposter at least once").to.eq(3);
    });
  });
});
