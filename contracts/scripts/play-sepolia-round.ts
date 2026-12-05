// npx hardhat run --network sepolia scripts/play-sepolia-round.ts
// Scripted smoke test: deploys (or loads) Shatter, runs one full round with
// the deployer as jumper and the 3 bots as teammates, finalizes, and prints
// final balances. Requires DEPLOYER + 3 BOT_KEYs funded on Sepolia and a
// deployed Shatter contract address in NEXT_PUBLIC_SHATTER_ADDRESS.

import { ethers, fhevm } from "hardhat";
import { Shatter, Shatter__factory } from "../types";

async function loadContract(): Promise<Shatter> {
  const addr = process.env.NEXT_PUBLIC_SHATTER_ADDRESS;
  if (!addr) throw new Error("NEXT_PUBLIC_SHATTER_ADDRESS not set in .env");
  const [signer] = await ethers.getSigners();
  return (await Shatter__factory.connect(addr, signer)) as unknown as Shatter;
}

function signerFromPk(pk: string) {
  return new ethers.Wallet(pk, ethers.provider);
}

async function main() {
  const [jumper] = await ethers.getSigners();
  const t1 = signerFromPk(process.env.BOT_KEY_1!);
  const t2 = signerFromPk(process.env.BOT_KEY_2!);
  const t3 = signerFromPk(process.env.BOT_KEY_3!);

  const c = await loadContract();
  const addr = await c.getAddress();
  console.log(`Shatter at ${addr}, jumper=${jumper.address}`);

  const stake = 0n; // practice-style round on Sepolia for the smoke test

  console.log("createGame");
  await (await c.connect(jumper).createGame(stake, { value: stake })).wait();
  const id = await c.nextGameId();
  console.log(`gameId=${id}`);

  console.log("joins");
  await (await c.connect(t1).joinGame(id, { value: stake })).wait();
  await (await c.connect(t2).joinGame(id, { value: stake })).wait();
  await (await c.connect(t3).joinGame(id, { value: stake })).wait();

  console.log("startGame");
  await (await c.connect(jumper).startGame(id)).wait();

  // Read the encrypted path via each owner's user decrypt
  console.log("teammates decrypt their rows");
  const path: boolean[] = [];
  const owners = [t1, t2, t3];
  for (let r = 0; r < 6; r++) {
    const h = await c.getPathHandle(id, r);
    const owner = owners[Math.floor(r / 2)];
    const v = (await fhevm.userDecryptEbool(h, addr, owner)) as boolean;
    path.push(v);
    console.log(`  row ${r}: safe=${v ? "RIGHT" : "LEFT"}`);
  }

  // Discover imposter
  let imposter = 0;
  for (let s = 1; s <= 3; s++) {
    const h = await c.getImposterFlag(id, s);
    const owner = owners[s - 1];
    const v = (await fhevm.userDecryptEbool(h, addr, owner)) as boolean;
    if (v) imposter = s;
  }
  console.log(`imposter seat=${imposter}`);

  // Walk the bridge honestly, resolving each jump via public decrypt
  for (let row = 0; row < 6; row++) {
    // teammates advise
    for (let s = 1; s <= 3; s++) {
      const owns = Math.floor(row / 2) === s - 1;
      const side = owns ? (path[row] ? 1 : 0) : 2;
      await (await c.connect(owners[s - 1]).submitAdvice(id, side)).wait();
    }
    const safeSide = path[row] ? 1 : 0;
    await (await c.connect(jumper).jump(id, safeSide)).wait();

    const pendingHandle = await c.getPendingSafeHandle(id);
    const pub = await (fhevm as unknown as {
      publicDecrypt: (h: string[]) => Promise<{
        abiEncodedClearValues: string;
        decryptionProof: string;
      }>;
    }).publicDecrypt([pendingHandle]);
    await (await c.connect(jumper).resolveJump(id, pub.abiEncodedClearValues, pub.decryptionProof)).wait();
    console.log(`  row ${row} resolved safe`);
  }

  // Finalize via public reveal
  console.log("finalize");
  const handles: string[] = [];
  for (let r = 0; r < 6; r++) handles.push(await c.getPathHandle(id, r));
  handles.push(await c.getImposterSeatHandle(id));
  const pub = await (fhevm as unknown as {
    publicDecrypt: (h: string[]) => Promise<{
      abiEncodedClearValues: string;
      decryptionProof: string;
    }>;
  }).publicDecrypt(handles);
  await (
    await c
      .connect(jumper)
      .finalize(
        id,
        path as [boolean, boolean, boolean, boolean, boolean, boolean],
        imposter,
        pub.abiEncodedClearValues,
        pub.decryptionProof,
      )
  ).wait();

  console.log("done. state =", await c.getState(id));
  console.log("revealed imposter =", await c.getRevealedImposterSeat(id));
  for (const s of [jumper, t1, t2, t3]) {
    console.log(`  balance ${s.address}:`, await c.balances(s.address));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
