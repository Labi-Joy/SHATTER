import { NextResponse } from "next/server";
import {
  BOTS,
  CONTRACT,
  botAccount,
  botDecryptBool,
  botWallet,
  honestAdvice,
  imposterAdvice,
  ownsRow,
  publicClient,
  thinkingDelayMs,
} from "../_lib";


function wait(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const gameId = BigInt(body.gameId);

    const pc = publicClient();
    const [state, row, players] = await Promise.all([
      pc.readContract({ ...CONTRACT(), functionName: "getState", args: [gameId] }) as Promise<number>,
      pc.readContract({ ...CONTRACT(), functionName: "getCurrentRow", args: [gameId] }) as Promise<number>,
      pc.readContract({ ...CONTRACT(), functionName: "getPlayers", args: [gameId] }) as Promise<readonly `0x${string}`[]>,
    ]);

    if (state !== 1) {
      return NextResponse.json({ ok: true, skipped: "not-in-progress", state });
    }

    const currentRow = Number(row);
    const ops: Record<string, unknown>[] = [];

    for (const bot of BOTS) {
      const account = botAccount(bot);
      const seatIdx = players.findIndex((p) => p.toLowerCase() === account.address.toLowerCase());
      if (seatIdx < 1 || seatIdx > 3) {
        ops.push({ bot, skipped: "not-seated" });
        continue;
      }
      const seat = seatIdx as 1 | 2 | 3;

      const already = (await pc.readContract({
        ...CONTRACT(),
        functionName: "getAdvice",
        args: [gameId, currentRow, seat],
      })) as number;
      if (Number(already) !== 255) {
        ops.push({ bot, seat, skipped: "already-advised" });
        continue;
      }

      let truth: boolean | null = null;
      if (ownsRow(bot, currentRow)) {
        const handle = (await pc.readContract({
          ...CONTRACT(),
          functionName: "getPathHandle",
          args: [gameId, currentRow],
        })) as string;
        truth = await botDecryptBool(bot, handle);
      }

      const impHandle = (await pc.readContract({
        ...CONTRACT(),
        functionName: "getImposterFlag",
        args: [gameId, seat],
      })) as string;
      const isImposter = await botDecryptBool(bot, impHandle);

      const side = isImposter ? imposterAdvice(bot, currentRow, truth) : honestAdvice(bot, currentRow, truth);

      await wait(thinkingDelayMs());

      const wc = botWallet(bot);
      const hash = await wc.writeContract({ ...CONTRACT(), chain: wc.chain, account: wc.account!, functionName: "submitAdvice", args: [gameId, side] });
      await pc.waitForTransactionReceipt({ hash });
      ops.push({ bot, seat, side, hash, isImposter });
    }

    return NextResponse.json({ ok: true, row: currentRow, ops });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
