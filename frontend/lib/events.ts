"use client";

import type { PublicClient } from "viem";
import { shatterAbi } from "./shatter-abi";
import { requireShatterAddress } from "./env";

type Hex = `0x${string}`;

export type RoundTimeline = {
  createdTx?: Hex;
  startedTx?: Hex;
  finishedTx?: Hex;
  rows: { row: number; side: 0 | 1; safe: boolean; tx?: Hex }[];
  adviceByRowSeat: Record<number, Record<number, 0 | 1 | 2>>;
};

function fromBlockEnv(): bigint {
  const raw = process.env.NEXT_PUBLIC_DEPLOY_BLOCK;
  if (!raw) return BigInt(0);
  try {
    return BigInt(raw);
  } catch {
    return BigInt(0);
  }
}

export async function fetchTimeline(pc: PublicClient, gameId: bigint): Promise<RoundTimeline> {
  const address = requireShatterAddress();
  const fromBlock = fromBlockEnv();

  const [created, started, finished, jumps, advices] = await Promise.all([
    pc.getContractEvents({ address, abi: shatterAbi, eventName: "GameCreated", args: { gameId }, fromBlock }),
    pc.getContractEvents({ address, abi: shatterAbi, eventName: "GameStarted", args: { gameId }, fromBlock }),
    pc.getContractEvents({ address, abi: shatterAbi, eventName: "Finished", args: { gameId }, fromBlock }),
    pc.getContractEvents({ address, abi: shatterAbi, eventName: "JumpResolved", args: { gameId }, fromBlock }),
    pc.getContractEvents({ address, abi: shatterAbi, eventName: "AdviceSubmitted", args: { gameId }, fromBlock }),
  ]);

  const rows = jumps
    .map((l) => {
      const a = l.args as { row?: bigint | number; side?: bigint | number; safe?: boolean };
      return {
        row: Number(a.row ?? 0),
        side: (Number(a.side ?? 0) === 1 ? 1 : 0) as 0 | 1,
        safe: Boolean(a.safe),
        tx: l.transactionHash as Hex | undefined,
      };
    })
    .sort((x, y) => x.row - y.row);

  const adviceByRowSeat: RoundTimeline["adviceByRowSeat"] = {};
  for (const a of advices) {
    const args = a.args as { row?: number | bigint; seat?: number | bigint; side?: number | bigint };
    const row = Number(args.row ?? 0);
    const seat = Number(args.seat ?? 0);
    const side = Number(args.side ?? 2);
    const clamped = (side === 0 ? 0 : side === 1 ? 1 : 2) as 0 | 1 | 2;
    adviceByRowSeat[row] = { ...(adviceByRowSeat[row] ?? {}), [seat]: clamped };
  }

  return {
    createdTx: created[0]?.transactionHash as Hex | undefined,
    startedTx: started[0]?.transactionHash as Hex | undefined,
    finishedTx: finished[0]?.transactionHash as Hex | undefined,
    rows,
    adviceByRowSeat,
  };
}

export function sepoliaTxUrl(hash?: Hex) {
  if (!hash) return undefined;
  return `https://sepolia.etherscan.io/tx/${hash}`;
}
