# Shatter — Tech Stack

> Locked before M0. Any addition requires approval per SPEC §0.6.

---

## Smart contracts (`contracts/`)

Base: **zama-ai/fhevm-hardhat-template** (cloned as-is, npm, standalone package).

| Layer | Choice | Version | Why |
|---|---|---|---|
| Language | Solidity | 0.8.27 (pinned by template) | Template default; no reason to fight it |
| Dev framework | Hardhat | 2.28.6 | Template default |
| FHE library | `@fhevm/solidity` | 0.11.1 | Current Zama Solidity lib; provides `FHE.sol`, `ZamaConfig.sol` |
| Config contract | `ZamaEthereumConfig` | from `@fhevm/solidity/config` | Inherited by `Shatter.sol` for Sepolia FHEVM wiring |
| Testing | Hardhat + `@fhevm/hardhat-plugin` mock | — | Fast FHE mock for unit tests; final run on Sepolia |
| Deploy | `hardhat-deploy` | template default | Determinstic deploys + address book for frontend |
| Package manager | **npm** | >= 7 | Template enforces npm; do not switch |
| Target network | **Sepolia** (chainId 11155111) | — | Bounty requirement |
| RPC | Infura (via `INFURA_API_KEY` env) | — | Template default |
| Verification | Etherscan (Sepolia) | — | Required for Verify panel links |
| Keys | fresh deployer + 3 fresh bot burners | — | All in `.env` (gitignored); `.env.example` shipped |

**Not using (yet):** OpenZeppelin Confidential Contracts, ERC-7984 cUSDT. Both are §14 stretch; cUSDT may move to M6 pending your call.

---

## Frontend (`frontend/`)

Standalone Next.js app, deployed to Vercel.

| Layer | Choice | Version target | Why |
|---|---|---|---|
| Framework | **Next.js** (App Router) | 15.x | SPEC §7; API routes for bots |
| Language | TypeScript | 5.x strict | Catch encrypted-type confusion early |
| Package manager | **pnpm** | 9.x | User preference, matches existing projects |
| Node | 22.x | — | Matches Lightwick/other active projects |
| Styling | Tailwind CSS | 3.x | SPEC §7 |
| UI primitives | shadcn/ui | latest | SPEC §7; lobby + modals + toasts |
| State | Zustand | 4.x | SPEC §7; `useGameStore` |
| Animation | Framer Motion | 11.x | SPEC §8; camera moves, pane states |
| 3D scene | **CSS 3D transforms only** | — | SPEC §8 — no Three.js unless §14 approved |
| Confetti | `canvas-confetti` | latest | Win flourish |
| Audio | Howler | 2.x | SPEC §9; CC0 assets in `public/audio` |
| Wallet | wagmi + viem + RainbowKit | wagmi 2.x, viem 2.x | Standard Sepolia wallet UX |
| FHE SDK | **`@zama-fhe/relayer-sdk`** | 0.4.1 | User decrypt in browser + Node bots |
| Icons | lucide-react | latest | shadcn default |
| Form/validation | zod | 3.x | Stake input, join-code validation |
| Env | `@t3-oss/env-nextjs` | optional | Only if env sprawl warrants it; otherwise plain `process.env` |

**Not using:** no DB, no auth, no backend server beyond Next.js API routes (SPEC §15).

---

## Bots (Next.js route handlers under `frontend/app/api/bots/*`)

| Concern | Choice |
|---|---|
| Runtime | Next.js Node.js runtime (not Edge — relayer SDK needs Node) |
| Keys | 3 burner privkeys in server env (`BOT_KEY_1..3`), never shipped |
| Signer | viem `privateKeyToAccount` + `walletClient` |
| Decryption | `@zama-fhe/relayer-sdk` in Node |
| Scheduling | Frontend triggers per row; routes idempotent |
| Funding | `scripts/fund-bots.ts` in `contracts/` (small Sepolia ETH each) |

---

## Deployment

| Target | Service |
|---|---|
| Contracts | Sepolia via Hardhat deploy + Etherscan verify |
| Frontend + bot routes | Vercel (single project, `frontend/` as root) |
| Repo | `github.com/Labi-Joy/shatter` (private during build, public before submission) |

---

## Tooling defaults (do not reformat existing template files)

- Lint/format: whatever each sub-project ships with (template's eslint + prettier for contracts; Next.js defaults + prettier for frontend).
- Git hooks: none added by me unless requested.
- CI: none initially; add a minimal GitHub Action in M7 only if time allows.

---

## Required disclaimer (per bounty rules, lives in README + app footer)

> This project is not audited, endorsed or operated by Zama. Use at your own risk.

---

## Open stack decisions

1. **cUSDT (ERC-7984) stakes** — ETH for M2, swap during M6 recommended. Awaiting your call.
2. **RainbowKit vs ConnectKit** — defaulting to RainbowKit unless you push back.
3. **Etherscan API key** — need yours or I generate a fresh one for the submission account.
