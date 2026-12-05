import { NextResponse } from "next/server";
import { CONTRACT, botWallet, publicClient } from "../_lib";

// Any address can call resolveJump; using a bot wallet means the human jumper
// only ever signs the jump itself, never the bookkeeping that follows.

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const gameId = BigInt(body.gameId);
    const pc = publicClient();

    const state = (await pc.readContract({
      ...CONTRACT(),
      functionName: "getState",
      args: [gameId],
    })) as number;
    if (Number(state) !== 2) {
      return NextResponse.json({ ok: true, skipped: "not-awaiting-result", state });
    }

    const handle = (await pc.readContract({
      ...CONTRACT(),
      functionName: "getPendingSafeHandle",
      args: [gameId],
    })) as `0x${string}`;

    const mod = (await import("@zama-fhe/relayer-sdk/node")) as unknown as {
      createInstance: (cfg: unknown) => Promise<{
        publicDecrypt: (h: string[]) => Promise<{
          abiEncodedClearValues: `0x${string}`;
          decryptionProof: `0x${string}`;
        }>;
      }>;
      SepoliaConfig: Record<string, unknown>;
    };
    const cfg = { ...(mod.SepoliaConfig as Record<string, unknown>) };
    cfg.network = process.env.SEPOLIA_RPC_URL || `https://sepolia.infura.io/v3/${process.env.INFURA_API_KEY ?? ""}`;
    const inst = await mod.createInstance(cfg);
    const res = await inst.publicDecrypt([handle]);

    const wc = botWallet(1);
    const hash = await wc.writeContract({
      ...CONTRACT(),
      chain: wc.chain,
      account: wc.account!,
      functionName: "resolveJump",
      args: [gameId, res.abiEncodedClearValues, res.decryptionProof],
    });
    await pc.waitForTransactionReceipt({ hash });
    return NextResponse.json({ ok: true, hash });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
