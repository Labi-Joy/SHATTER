// Server-only helpers for the bot route handlers. Keep every import that
// touches private keys or the relayer SDK behind this module so no bot code
// gets bundled into the browser.

import "server-only";
import { createPublicClient, createWalletClient, http, type Address, type PublicClient, type WalletClient } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { shatterAbi } from "@/lib/shatter-abi";
import type { Signer } from "ethers";

type BotId = 1 | 2 | 3;

const RPC_URL = process.env.SEPOLIA_RPC_URL || `https://sepolia.infura.io/v3/${process.env.INFURA_API_KEY ?? ""}`;
const SHATTER_ADDRESS = (process.env.NEXT_PUBLIC_SHATTER_ADDRESS ?? "") as Address;

export function shatterAddress(): Address {
  if (!SHATTER_ADDRESS) throw new Error("NEXT_PUBLIC_SHATTER_ADDRESS not set");
  return SHATTER_ADDRESS;
}

export function publicClient(): PublicClient {
  return createPublicClient({ chain: sepolia, transport: http(RPC_URL) });
}

function keyFor(bot: BotId): `0x${string}` {
  const raw =
    bot === 1 ? process.env.BOT_KEY_1 : bot === 2 ? process.env.BOT_KEY_2 : process.env.BOT_KEY_3;
  if (!raw) throw new Error(`BOT_KEY_${bot} not set`);
  return raw as `0x${string}`;
}

export function botAccount(bot: BotId) {
  return privateKeyToAccount(keyFor(bot));
}

export function botWallet(bot: BotId): WalletClient {
  return createWalletClient({ account: botAccount(bot), chain: sepolia, transport: http(RPC_URL) });
}

export const CONTRACT = () => ({ address: shatterAddress(), abi: shatterAbi } as const);

// ---------- Relayer SDK in Node ----------

type RelayerInstance = {
  generateKeypair: () => { publicKey: string; privateKey: string };
  createEIP712: (
    publicKey: string,
    contractAddresses: string[],
    startTimestamp: number,
    durationDays: number,
  ) => { domain: Record<string, unknown>; types: Record<string, unknown>; message: Record<string, unknown> };
  userDecrypt: (
    handles: { handle: string; contractAddress: string }[],
    privateKey: string,
    publicKey: string,
    signature: string,
    contractAddresses: string[],
    userAddress: string,
    startTimestamp: number,
    durationDays: number,
  ) => Promise<Record<string, boolean | bigint | string>>;
};

let instancePromise: Promise<RelayerInstance> | null = null;

async function getInstance(): Promise<RelayerInstance> {
  if (!instancePromise) {
    instancePromise = (async () => {
      const mod = (await import("@zama-fhe/relayer-sdk/node")) as unknown as {
        createInstance: (cfg: unknown) => Promise<RelayerInstance>;
        SepoliaConfig: Record<string, unknown>;
      };
      const base = { ...(mod.SepoliaConfig as Record<string, unknown>) };
      base.network = RPC_URL;
      return mod.createInstance(base);
    })();
  }
  return instancePromise;
}

type Session = {
  publicKey: string;
  privateKey: string;
  signature: string;
  startTimestamp: number;
  durationDays: number;
};

const sessions = new Map<string, Session>(); // key: bot address

async function ensureSession(bot: BotId): Promise<{ instance: RelayerInstance; session: Session; address: Address }> {
  const instance = await getInstance();
  const account = botAccount(bot);
  const addr = account.address;
  const existing = sessions.get(addr);
  if (existing) return { instance, session: existing, address: addr };

  const { publicKey, privateKey } = instance.generateKeypair();
  const startTimestamp = Math.floor(Date.now() / 1000);
  const durationDays = 7;
  const eip712 = instance.createEIP712(publicKey, [shatterAddress()], startTimestamp, durationDays);
  // Use ethers wallet for signing because privateKeyToAccount has its own signer
  const { Wallet } = await import("ethers");
  const w = new Wallet(keyFor(bot));
  const signature = await (w as unknown as Signer as unknown as {
    signTypedData: (d: Record<string, unknown>, t: Record<string, unknown>, m: Record<string, unknown>) => Promise<string>;
  }).signTypedData(eip712.domain, eip712.types, eip712.message);

  const session: Session = { publicKey, privateKey, signature, startTimestamp, durationDays };
  sessions.set(addr, session);
  return { instance, session, address: addr };
}

export async function botDecryptBool(bot: BotId, handle: string): Promise<boolean> {
  const { instance, session, address } = await ensureSession(bot);
  const res = await instance.userDecrypt(
    [{ handle, contractAddress: shatterAddress() }],
    session.privateKey,
    session.publicKey,
    session.signature,
    [shatterAddress()],
    address,
    session.startTimestamp,
    session.durationDays,
  );
  return Boolean(res[handle]);
}

// ---------- Policy ----------

export function ownsRow(seat: BotId, row: number): boolean {
  return Math.floor(row / 2) === seat - 1;
}

/** Honest teammate advice for a row: owned → true side; non-owned → unsure 70%, else random guess. */
export function honestAdvice(seat: BotId, row: number, truth: boolean | null): 0 | 1 | 2 {
  if (ownsRow(seat, row)) return truth ? 1 : 0;
  if (Math.random() < 0.7) return 2;
  return Math.random() < 0.5 ? 0 : 1;
}

/** Imposter advice: owned → wrong side 75%; non-owned → honest-like. */
export function imposterAdvice(seat: BotId, row: number, truth: boolean | null): 0 | 1 | 2 {
  if (ownsRow(seat, row)) {
    if (Math.random() < 0.75) return truth ? 0 : 1;
    return truth ? 1 : 0;
  }
  if (Math.random() < 0.7) return 2;
  return Math.random() < 0.5 ? 0 : 1;
}

export function thinkingDelayMs(): number {
  return 1500 + Math.floor(Math.random() * 2500);
}

export const BOTS = [1, 2, 3] as const;
