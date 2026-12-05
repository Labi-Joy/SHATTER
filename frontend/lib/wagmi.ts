import { getDefaultConfig } from "@rainbow-me/rainbowkit";
import { sepolia } from "wagmi/chains";
import { env } from "./env";

const projectId = env().walletConnectProjectId || "shatter-dev";

export const wagmiConfig = getDefaultConfig({
  appName: "Shatter",
  projectId,
  chains: [sepolia],
  ssr: true,
});

export const SEPOLIA_CHAIN_ID = sepolia.id;
