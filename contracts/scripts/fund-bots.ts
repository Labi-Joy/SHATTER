// npx hardhat run --network sepolia scripts/fund-bots.ts
// Sends a small amount of Sepolia ETH to each of the 3 bot addresses for gas.

import { ethers } from "hardhat";

const DEFAULT_AMOUNT = "0.01"; // ETH per bot

async function main() {
  const [funder] = await ethers.getSigners();

  const bots = [
    process.env.BOT_ADDRESS_1,
    process.env.BOT_ADDRESS_2,
    process.env.BOT_ADDRESS_3,
  ].filter((a): a is string => !!a);

  if (bots.length !== 3) {
    throw new Error("Expected BOT_ADDRESS_1/2/3 in .env");
  }

  const amount = ethers.parseEther(process.env.FUND_PER_BOT ?? DEFAULT_AMOUNT);
  console.log(`Funder: ${funder.address}`);
  console.log(`Each bot gets ${ethers.formatEther(amount)} ETH`);

  for (const to of bots) {
    const balBefore = await ethers.provider.getBalance(to);
    const tx = await funder.sendTransaction({ to, value: amount });
    const rc = await tx.wait();
    const balAfter = await ethers.provider.getBalance(to);
    console.log(
      `-> ${to} tx=${rc!.hash} before=${ethers.formatEther(balBefore)} after=${ethers.formatEther(balAfter)}`,
    );
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
