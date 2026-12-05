// Client-safe env. Any variable the browser needs must start with NEXT_PUBLIC_.
// Server-only values live in `process.env` and are not exported here.

const publicVars = {
  walletConnectProjectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? "",
  shatterAddress: process.env.NEXT_PUBLIC_SHATTER_ADDRESS as `0x${string}` | undefined,
  chainId: Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? "11155111"),
};

export function env() {
  return publicVars;
}

export function requireShatterAddress(): `0x${string}` {
  if (!publicVars.shatterAddress) {
    throw new Error("NEXT_PUBLIC_SHATTER_ADDRESS not set. Deploy the contract and set it in frontend/.env.local");
  }
  return publicVars.shatterAddress;
}
