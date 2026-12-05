// Lazy loader for the Zama relayer SDK + a session-scoped user-decrypt helper.
// Goal (SPEC §7 and mobile addendum): load WASM only when the user actually
// needs to decrypt, and reuse the same EIP-712 signature + ephemeral keypair
// for every decrypt in the session so the user signs exactly once.

import type { Signer } from "ethers";

type InstanceLike = {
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

type Session = {
  instance: InstanceLike;
  publicKey: string;
  privateKey: string;
  signature: string;
  userAddress: string;
  contractAddress: string;
  startTimestamp: number;
  durationDays: number;
};

let loadPromise: Promise<unknown> | null = null;
let instance: InstanceLike | null = null;
let session: Session | null = null;

async function loadInstance(): Promise<InstanceLike> {
  if (instance) return instance;
  if (!loadPromise) {
    loadPromise = (async () => {
      const mod = await import("@zama-fhe/relayer-sdk/web");
      // The Web entry exposes initSDK() and createInstance(config). Use the
      // Sepolia preset; the SDK pulls public params and KMS addresses for us.
      const anyMod = mod as unknown as {
        initSDK: () => Promise<void>;
        createInstance: (cfg: unknown) => Promise<InstanceLike>;
        SepoliaConfig: unknown;
      };
      await anyMod.initSDK();
      const inst = await anyMod.createInstance(anyMod.SepoliaConfig);
      instance = inst;
      return inst;
    })();
  }
  const inst = (await loadPromise) as InstanceLike;
  instance = inst;
  return inst;
}

/**
 * Prepare (or reuse) a user-decrypt session. Prompts the wallet exactly once
 * per browser session per contract. Returns a handle-aware decrypt function.
 */
export async function ensureSession(opts: {
  signer: Signer;
  contractAddress: `0x${string}`;
  userAddress: `0x${string}`;
  durationDays?: number;
}) {
  const inst = await loadInstance();

  if (session && session.contractAddress === opts.contractAddress && session.userAddress === opts.userAddress) {
    return session;
  }

  const { publicKey, privateKey } = inst.generateKeypair();
  const startTimestamp = Math.floor(Date.now() / 1000);
  const durationDays = opts.durationDays ?? 7;
  const eip712 = inst.createEIP712(publicKey, [opts.contractAddress], startTimestamp, durationDays);
  // ethers v6 Signer.signTypedData
  const signature = await (opts.signer as unknown as {
    signTypedData: (
      domain: Record<string, unknown>,
      types: Record<string, unknown>,
      message: Record<string, unknown>,
    ) => Promise<string>;
  }).signTypedData(eip712.domain, eip712.types, eip712.message);

  session = {
    instance: inst,
    publicKey,
    privateKey,
    signature,
    userAddress: opts.userAddress,
    contractAddress: opts.contractAddress,
    startTimestamp,
    durationDays,
  };
  return session;
}

export async function userDecryptBool(handle: string, contractAddress: `0x${string}`, signer: Signer, userAddress: `0x${string}`) {
  const s = await ensureSession({ signer, contractAddress, userAddress });
  const res = await s.instance.userDecrypt(
    [{ handle, contractAddress }],
    s.privateKey,
    s.publicKey,
    s.signature,
    [s.contractAddress],
    s.userAddress,
    s.startTimestamp,
    s.durationDays,
  );
  return Boolean(res[handle]);
}
