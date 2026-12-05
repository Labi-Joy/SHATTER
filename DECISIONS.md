# Shatter — Decisions log

> One line per decision. API/version deltas from SPEC go here first.

## Stack
- 2026-12-05: Two independent packages (`contracts/` npm, `frontend/` pnpm). No monorepo workspace. Matches `fhevm-hardhat-template` shape.
- 2026-12-05: cUSDT (ERC-7984) strictly deferred per SPEC §14. Revisit after M6 only.
- 2026-12-05: Wallet connect via RainbowKit. WalletConnect project ID in `.env`.
- 2026-12-05: Etherscan API key reuses user's existing key, in gitignored `.env`.

## Zama API versions pinned
- 2026-12-05: `fhevm-hardhat-template@0.4.1` cloned; pins `@fhevm/solidity@^0.11.1`, `@fhevm/hardhat-plugin@^0.4.2`, `@fhevm/mock-utils@^0.4.2`, Solidity 0.8.27, Hardhat via its own peer.
- 2026-12-05: Relayer SDK = `@zama-fhe/relayer-sdk@0.4.1` (frontend + Node bots).

## Zama API deltas / confirmations to resolve during M1
- 2026-12-05: Config contract name — docs suggest `ZamaEthereumConfig` under `@fhevm/solidity/config/ZamaConfig.sol`. Will verify against installed package source before writing `Shatter.sol`.
- 2026-12-05: Randomness API — SPEC assumes `FHE.randEbool()` and `FHE.randEuint8()`. Will confirm exact signatures from `@fhevm/solidity` source; if different, log here.
- 2026-12-05: Public-decryption pattern — SPEC prefers "mark publicly decryptable + relayer fetches + onchain proof verify" over the oracle callback. Will confirm from current docs before implementing `jump`/`finalize`.
- 2026-12-05: Unbiased imposter draw — confirmed. `FHE.randEuint8(upperBound)` reverts with `NotPowerOfTwo()` for bound 3, so implementation uses `FHE.randEuint8()` then `FHE.rem(x, uint8(3)) + 1`. Bias = 256 mod 3 = 1 extra residue-0 per 256 draws (~0.4%). To be noted in README.
- 2026-12-05: Confirmed from installed `@fhevm/solidity@0.11.1` source: inherit `ZamaEthereumConfig` (covers Sepolia chainId 11155111); imports from `@fhevm/solidity/lib/FHE.sol` + `@fhevm/solidity/config/ZamaConfig.sol`; ACL surface = `FHE.allow(value, address)`, `FHE.allowThis(value)`, `FHE.makePubliclyDecryptable(value)`, `FHE.isAllowed`, `FHE.isSenderAllowed`; random = `FHE.randEbool()`, `FHE.randEuint8()`, `FHE.randEuint8(uint8 powerOf2Bound)`.
- 2026-12-05: Workaround for slow network/pnpm timeouts on large tarballs: curl the problem tarballs (`@zama-fhe/relayer-sdk@0.4.1`, `viem@2.58.4`) to `/tmp`, point `pnpm.overrides` at local `file:` paths. `@fhevm/hardhat-plugin` pins `relayer-sdk@0.4.1` exact; using 0.4.5 broke tests with "Invalid relayer-sdk version".

## Frontend
- 2026-12-05: Next.js 16.4.6 + React 19.3 + Tailwind 4 (template default from `create-next-app`). React 19 is new; watch for RainbowKit/wagmi peerdep friction.

## Mobile
- (reserved) M3 real-phone decrypt load time:
- (reserved) M3 WASM lazy-load strategy:
