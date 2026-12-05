# Shatter

A confidential, first-person glass-bridge trust game. Four players: one jumps, three advise, one of the advisers is a secret imposter. The safe path and the imposter identity are encrypted onchain and only revealed at the end for fairness.

Built for the Zama Developer Program Season 5 — Confidential Gaming.

> This project is not audited, endorsed or operated by Zama. Use at your own risk.

---

## Live

| | |
|---|---|
| Frontend | _(fill in after Vercel deploy)_ |
| Shatter contract (Sepolia) | _(fill in after `hardhat deploy --network sepolia`)_ |
| Network | Sepolia (chainId 11155111) |

Screenshots live in [`docs/screenshots`](docs/screenshots/README.md) — captured from a finished round once the contract is deployed.

---

## Why this needs encryption

If the safe path, the roles, and the per-player knowledge were public, there would be nothing to memorise, nothing to lie about, and no game. **Encrypted state is the game.** A transparent chain would reveal the safe side of every pane and the identity of the imposter at creation time, turning Shatter into a trivial walk.

The encryption gives us three things that are only possible on a confidential chain:

1. Teammates hold private knowledge the jumper does not have (their 2 rows each).
2. One teammate privately knows they are the imposter; others can't tell.
3. The randomness that chooses path and imposter is drawn onchain, so no human — not even the game creator — can bias or peek at it before the round ends.

---

## How to play

1. **Create or join a game.** The creator takes seat 0 (the jumper). Three teammates fill seats 1–3.
2. **Advise and jump, row by row.** Each teammate privately learns the safe pane for 2 of the 6 rows. They advise *left*, *right*, or *not sure* each row. The jumper reads advice and chooses left or right.
3. **Finish or fall.** Cross all 6 rows to win. Fall and the jumper gets one chance to accuse an imposter. Payouts follow a strict schedule (below), and after finalisation the full path and imposter identity are revealed for verification.

Memorise window: a teammate can reveal their rows for 5 seconds, maximum 2 peeks. UI-enforced, documented honestly here.

---

## Confidentiality table

| Data | Encrypted? | Who can decrypt |
|---|---|---|
| Safe side per row (6 bits) | Yes | The owning teammate (2 rows each), the contract |
| Imposter seat | Yes | The contract. Revealed publicly at the end |
| "Am I the imposter" flag per teammate | Yes | That teammate only |
| Jumper's chosen side | No (plain) | Everyone — needed for resolution and UX |
| Advice (0 / 1 / 2) | No (plain) | Everyone — the jumper must read it |
| Jump result (safe / fall) | Revealed per row | Everyone — via public decryption of one boolean |
| Full path + imposter seat | Revealed at the end | Everyone — fairness verification |

**Known limitations** (stated honestly): screenshots during the memorise window, advice is plaintext, the imposter's lies are off-chain behaviour, bots are server-controlled wallets.

---

## Payouts

Stake is set at game creation; every player sends exactly `stake` in Sepolia ETH to join. `pot = 4 × stake`.

- **Jumper crosses:** jumper + 2 honest teammates split the pot equally; imposter gets 0.
- **Fall, accuses correctly:** jumper refunded their stake; imposter 0; the 2 honest teammates split the rest equally.
- **Fall, accuses wrongly or skips:** imposter gets 70 % of the pot; the 2 honest teammates split the other 30 %; jumper gets 0.

Rounding dust goes to the first paid seat. Withdrawals are pull-payment — winners call `withdraw()` themselves.

---

## Fairness: how to verify

After the round finishes, the Verify panel inside the result overlay shows:

- The safe side for each of the 6 rows (reconstructed from the public-decrypt cleartext stored on the contract).
- The imposter seat (same source).
- Links to the creation, start, and finish transactions on Sepolia Etherscan.

To re-verify by hand:

- Read `getRevealedPath(gameId)` and `getRevealedImposterSeat(gameId)` from the deployed contract.
- Cross-check each against the `JumpResolved` events (plaintext safe / fragile per row) and `Finished` event (outcome + pot).
- The `Revealed` event emits the cleartexts the KMS signed; anyone can re-run `FHE.checkSignatures` offline against the KMS signer set on Sepolia if they want full assurance.

---

## Run locally

Prerequisites: Node 22, pnpm 10, npm 7+.

### 1. Contracts

```bash
cd contracts
pnpm install --prefer-offline
npx hardhat compile
npx hardhat test                # 21 tests, FHEVM mock
```

### 2. Deploy to Sepolia

Populate `/.env` (gitignored) at the repo root with the values from `/.env.example`:

```
DEPLOYER_PRIVATE_KEY=0x...
SEPOLIA_RPC_URL=https://sepolia.infura.io/v3/...
INFURA_API_KEY=...
ETHERSCAN_API_KEY=...
BOT_KEY_1=0x...
BOT_KEY_2=0x...
BOT_KEY_3=0x...
```

Then:

```bash
cd contracts
npx hardhat deploy --network sepolia --tags Shatter
npx hardhat verify --network sepolia <deployed-address>
npx hardhat run --network sepolia scripts/fund-bots.ts   # funds the 3 bot wallets with a little ETH
```

Copy the deployed address into `frontend/.env.local`:

```
NEXT_PUBLIC_SHATTER_ADDRESS=0x...
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=...
NEXT_PUBLIC_DEPLOY_BLOCK=<block number of the deploy tx>
NEXT_PUBLIC_CHAIN_ID=11155111
```

### 3. Frontend

```bash
cd frontend
pnpm install --prefer-offline
pnpm dev                        # http://localhost:3000
```

Connect any EVM wallet (MetaMask, Rainbow, Coinbase, WalletConnect), switch to Sepolia, and play.

---

## Repository structure

```
shatter/
  contracts/             # fhevm-hardhat-template base, Solidity 0.8.27
    contracts/Shatter.sol
    test/Shatter.m1.test.ts
    test/Shatter.m2.test.ts
    deploy/shatter.ts
    scripts/fund-bots.ts
    scripts/play-sepolia-round.ts
  frontend/              # Next.js 16, Tailwind 4, pnpm
    app/
      api/bots/          # join and advise route handlers
      game/[id]/
    components/          # Lobby, GameView, JumperPOV, TeammatePanel, pov/*, ResultOverlay, VerifyPanel, PovReplay
    lib/                 # contract, env, wagmi, decrypt, events, audio, shatter-abi
    store/               # useGameStore (Zustand)
  docs/
    ARCHITECTURE.md
    screenshots/
  SPEC.md                # full build spec
  CLAUDE.md
  STACK.md
  PROGRESS.md
  DECISIONS.md
```

---

## Stack

See [`STACK.md`](STACK.md). Highlights: `@fhevm/solidity@0.11.x`, `@zama-fhe/relayer-sdk@0.4.1`, Hardhat 2.28 + hardhat-deploy, Next.js 16 (App Router) + wagmi 2 + viem + RainbowKit, Framer Motion + Howler, no monorepo workspace.

---

## Disclaimer

This project is not audited, endorsed or operated by Zama. Use at your own risk.
