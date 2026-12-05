import { NextResponse } from "next/server";
import { BOTS, CONTRACT, botWallet, publicClient } from "../_lib";


export async function POST(req: Request) {
  try {
    const body = await req.json();
    const gameId = BigInt(body.gameId);
    const count = Math.min(3, Math.max(0, Number(body.count ?? 3)));

    const pc = publicClient();
    const [state, filled, stake, players] = await Promise.all([
      pc.readContract({ ...CONTRACT(), functionName: "getState", args: [gameId] }) as Promise<number>,
      pc.readContract({ ...CONTRACT(), functionName: "getFilled", args: [gameId] }) as Promise<number>,
      pc.readContract({ ...CONTRACT(), functionName: "getStake", args: [gameId] }) as Promise<bigint>,
      pc.readContract({ ...CONTRACT(), functionName: "getPlayers", args: [gameId] }) as Promise<readonly `0x${string}`[]>,
    ]);

    if (state !== 0) {
      return NextResponse.json({ ok: false, reason: "not-in-lobby", state }, { status: 400 });
    }

    const seated = new Set(players.filter((p) => p && p !== "0x0000000000000000000000000000000000000000").map((p) => p.toLowerCase()));
    const txs: { bot: number; address: string; hash?: string; skipped?: string }[] = [];
    let currentFilled = Number(filled);

    for (const bot of BOTS.slice(0, count)) {
      const wc = botWallet(bot);
      const addr = wc.account!.address.toLowerCase();
      if (seated.has(addr)) {
        txs.push({ bot, address: addr, skipped: "already-seated" });
        continue;
      }
      if (currentFilled >= 4) {
        txs.push({ bot, address: addr, skipped: "game-full" });
        continue;
      }
      const hash = await wc.writeContract({ ...CONTRACT(), chain: wc.chain, account: wc.account!, functionName: "joinGame", args: [gameId], value: stake });
      await pc.waitForTransactionReceipt({ hash });
      currentFilled += 1;
      txs.push({ bot, address: addr, hash });
    }

    // If seats are full, any bot may start the game.
    let startedHash: string | null = null;
    if (currentFilled >= 4) {
      const wc = botWallet(1);
      try {
        const hash = await wc.writeContract({ ...CONTRACT(), chain: wc.chain, account: wc.account!, functionName: "startGame", args: [gameId] });
        await pc.waitForTransactionReceipt({ hash });
        startedHash = hash;
      } catch (e) {
        // It's fine if the game is already started by someone else.
        startedHash = (e instanceof Error ? e.message : String(e)).slice(0, 200);
      }
    }

    return NextResponse.json({ ok: true, txs, filled: currentFilled, startedHash });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
