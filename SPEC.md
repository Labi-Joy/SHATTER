# SHATTER: build spec for Claude Code

A confidential, first-person glass-bridge trust game for the Zama Developer Program Season 5 (Confidential Gaming).
Deadline: **December 14, 2026, 23:59 AOE**. Network: **Sepolia**. Target: fully playable end to end by Dec 8, then docs, video and submission.

---

## 0. Working agreement (read first, follow strictly)

The goal is to ship without wasting time or credits.

1. **First reply only:** read this file and the docs in section 2, then answer with (a) a plan of 15 lines or fewer and (b) any blocking questions. Write no code until I say "go".
2. **Docs beat this spec on API details.** Function names, imports, config and relayer SDK usage below are hedged on purpose. If current Zama docs differ, follow the docs and log the difference in `DECISIONS.md` (one line each).
3. **Work milestone by milestone** (section 13). After each milestone: run its tests, commit, tick `PROGRESS.md`, then post a 5-line report. Do not start the next milestone before I confirm.
4. **Keep `PROGRESS.md` updated** (checkbox list of milestones and sub-tasks) so work can resume cleanly if context is lost.
5. **Minimal edits.** Do not rewrite whole files to change a few lines. Do not refactor, rename or reformat code you were not asked to touch.
6. **No new dependencies** beyond section 10 without asking me first.
7. **Do not build anything in sections 14 or 15** until M6 is complete and I approve.
8. **Run only the tests relevant to what you changed**, then the full suite once at the end of each milestone.
9. **Ask instead of guessing** when a rule here is ambiguous. One short question, with your recommended answer.
10. Never commit private keys. Bot keys and deployer key live in `.env` files that are gitignored; provide `.env.example`.

---

## 1. What we are building

**Shatter** is a 4-player social deduction game on a glass bridge.

- One player is the **jumper** and must cross a bridge of 6 rows. Each row has 2 glass panes: one safe, one fragile.
- The jumper knows nothing about the bridge.
- Three **teammates** each privately know the safe pane for 2 of the rows (together they cover all 6 rows).
- **One teammate is a secret imposter** who may lie to make the jumper fall.
- The jumper hears advice, decides who to trust, and jumps. Wrong pane means the pane shatters and the jumper falls.

### Why confidentiality is essential (this is what the judges score)
If the safe path, the roles and the per-player knowledge were public, there would be nothing to memorize, nothing to lie about and no game. Encrypted state is the game.

### Judging criteria (from the Zama announcement) and how we answer each
| Criterion | Our answer |
|---|---|
| Gameplay and UX | Bluffing and trust per row, bots for solo play, first-person cinematic POV, at most one signature popup per session for decrypts |
| Confidentiality design | Safe path, imposter identity and per-player access are encrypted. Game breaks if public |
| Fairness | Path and imposter are generated onchain with FHE randomness. After the game, everything is revealed and verifiable in a Verify panel |
| Functionality | A full round can be played and verified on Sepolia, solo vs bots or with real players |
| Demo quality | Cinematic POV, split-screen "public chain vs ours" moment (video is made by me, not you) |
| Code quality | Tests, clean structure, documentation (sections 11 and 12) |

### Submission requirements
Smart contract and frontend, clear documentation, 3-minute real-person video pitch (I record it), X post (I write it).

---

## 2. Read these first (once, then work from memory notes in `DECISIONS.md`)

- Zama Protocol docs: https://docs.zama.org/protocol
- Quick start tutorial: https://docs.zama.org/protocol/solidity-guides/getting-started/quick-start-tutorial
- Encrypted random numbers: https://docs.zama.org/protocol/solidity-guides/smart-contract/operations/random
- Hardhat template for FHEVM (use this as the contracts project base): https://github.com/zama-ai/fhevm-hardhat-template
- FHEVM examples: https://docs.zama.org/protocol/examples/
- OpenZeppelin Confidential Contracts (stretch goal only): https://github.com/OpenZeppelin/openzeppelin-confidential-contracts
- Testnet confidential token registry (stretch goal only): https://docs.zama.org/protocol/protocol-apps/addresses/testnet/sepolia

Things to confirm from the docs before designing in detail, and record answers in `DECISIONS.md`:
- Current Solidity library import and config contract name for Sepolia.
- Encrypted types and ops available: `ebool`, `euint8`, `FHE.eq`, `FHE.not`, `FHE.select`, `FHE.rem`, and random generators (`randEbool`, `randEuint8`).
- ACL functions (`allow`, `allowThis`, transient allow) and how a contract grants one address access to one ciphertext.
- **Public decryption pattern** currently recommended (e.g. mark a handle publicly decryptable, fetch the cleartext and proof with the relayer SDK, then verify onchain with a signature check), versus the older oracle callback. Use whichever the docs prescribe today.
- **User (private) decryption** with the relayer SDK in the browser, including EIP-712 signing and how long a signature stays valid.
- Per-transaction FHE compute limits (HCU). If `startGame` exceeds them, split it (see section 5).
- Whether the relayer SDK can run in Node (needed for bots).

---

## 3. Game rules (locked, do not change without asking)

- **Players:** 4 seats. Seat 0 is the jumper (the game creator). Seats 1 to 3 are teammates.
- **Bridge:** 6 rows (indices 0 to 5), 2 panes per row (0 = left, 1 = right). Exactly one pane per row is safe. The safe side per row is random and encrypted.
- **Row ownership:** teammate seat 1 knows rows 0 and 1, seat 2 knows rows 2 and 3, seat 3 knows rows 4 and 5.
- **Imposter:** exactly one of seats 1 to 3, chosen at random and encrypted. Everyone knows an imposter exists. Only the imposter knows it is them (honest teammates do not know who it is).
- **Turn loop for each row, starting at row 0:**
  1. Teammates may each submit advice for the current row: left (0), right (1) or not sure (2). Any teammate may advise on any row (honest teammates should say "not sure" for rows they do not own; the imposter may say anything).
  2. The jumper reads the advice and jumps: left (0) or right (1).
  3. The contract checks the jump against the encrypted safe side and the result is revealed.
  4. Safe: the jumper moves to the next row. Fragile: the jumper falls and the round ends.
- **Win condition for the jumper:** cross all 6 rows.
- **If the jumper falls:** the jumper must accuse one teammate seat (1 to 3) as the imposter.
- **Memorize window (UI rule, not a security claim):** a teammate can reveal their rows for 5 seconds, max 2 peeks. Enforced in the UI only. Document this honestly in the README.
- **Advice record:** after each resolved row, the UI shows each teammate's record this round (for example "2 of 3 correct"). A piece of advice is correct if the pane it named was safe, or if it named the other pane and the jumper's pane was fragile. "Not sure" is not counted. Derived in the frontend from events, not stored onchain.

### Money (v1: simple and plain)
- `stake` is set at game creation; every player must send exactly `stake` in native Sepolia ETH when joining. `stake = 0` is allowed (practice mode, no value).
- `pot = 4 * stake`. All of the following values live in named constants:
  - **Jumper crosses:** the three non-imposters (jumper plus two honest teammates) split the pot equally. The imposter gets 0.
  - **Jumper falls and accuses correctly:** imposter gets 0. The jumper gets their stake back. The other two non-imposters split the rest equally.
  - **Jumper falls and accuses wrongly (or does not accuse before the deadline):** imposter gets 70% of the pot. The two honest teammates split the other 30% equally. The jumper gets 0.
  - Rounding dust goes to the first paid seat.
- Pull payments: winners call `withdraw()`. No pushing ETH inside game logic.
- **Stage 2 stretch (section 14):** stakes in Zama's confidential token (ERC-7984 cUSDT) so amounts are encrypted too.

---

## 4. Confidentiality design (this table goes in the README)

| Data | Encrypted? | Who can decrypt | Notes |
|---|---|---|---|
| Safe side per row (6 bits) | Yes | The owning teammate (2 rows each), the contract | Jumper never gets access until the final reveal |
| Imposter seat | Yes | Contract only | Revealed publicly at the end |
| "Am I the imposter" flag per teammate | Yes | That teammate only | Lets the imposter know their role privately |
| Jumper's chosen side | No (plain) | Everyone | Needed for resolution and UX |
| Advice (0, 1 or 2) | No (plain) | Everyone | The jumper must read it; lies stay provable afterward |
| Jump result (safe or fall) | Revealed | Everyone | Revealed through public decryption of one boolean |
| Full path and imposter seat | Revealed at end | Everyone | Fairness verification |

Known limitations to state openly in the README: screenshots during the memorize window, advice is plaintext, the imposter's lies are off-chain behavior, bots are server-controlled.

---

## 5. Smart contract spec (`Shatter.sol`)

One contract managing many games by `gameId`.

### Constants
`NUM_SEATS = 4`, `NUM_ROWS = 6`, `ROWS_PER_TEAMMATE = 2`, `PEEK_SECONDS = 5` (frontend only), `ACCUSE_DEADLINE`, `INACTIVITY_TIMEOUT`, payout basis points (7000 imposter win, 3000 honest split).

### Game struct (suggested)
`stake`, `players[4]`, `state`, `currentRow`, `lastJumpSide`, `accusedSeat`, `createdAt/lastActionAt`, encrypted `pathRight[6]` (`ebool`, true means the RIGHT pane is safe), encrypted `imposterSeat` (`euint8`, value 1 to 3), encrypted `isImposter[4]` (`ebool` per seat), pending reveal handles, plaintext reveal results after finalize, `balances` mapping for pull payments.

### States
`Lobby`, `InProgress`, `AwaitingJumpResult`, `AwaitingAccusation`, `AwaitingReveal`, `Finished`, `Aborted`.

### Functions (names indicative, behavior binding)
- `createGame(uint256 stake) payable returns (uint256 gameId)`: creator takes seat 0 and pays `stake`.
- `joinGame(uint256 gameId) payable`: takes next free seat (1 to 3), pays `stake`. Bots use this exact function. The contract has no concept of bots.
- `startGame(uint256 gameId)`: callable by anyone once 4 seats are filled. Generates randomness and assigns access (below). Moves to `InProgress`, `currentRow = 0`.
  - Draw 6 random bits (`pathRight[r]`).
  - Draw imposter seat uniformly in 1 to 3. Preferred approach: `FHE.rem(<random euint8>, 3) + 1` if scalar rem is supported (bias is about 0.4%, acceptable and documented). Otherwise choose another unbiased-enough method from the docs and log it.
  - For each seat s in 1 to 3: `isImposter[s] = FHE.eq(imposterSeat, s)`.
  - ACL: `allowThis` on everything the contract reuses. Grant `pathRight[r]` only to the owning teammate (seat 1: rows 0 and 1, seat 2: rows 2 and 3, seat 3: rows 4 and 5). Grant `isImposter[s]` only to that seat's player. Grant nothing to seat 0.
  - If this exceeds HCU limits, split into `startGame` (randomness) and `assignRoles` (flags and ACL), with a `RolesAssigned` flag required before `InProgress`.
- `submitAdvice(uint256 gameId, uint8 side)`: teammates only, state `InProgress`, advice applies to `currentRow`, `side` in {0,1,2}, one advice per teammate per row. Emits `AdviceSubmitted(gameId, row, seat, side)`.
- `jump(uint256 gameId, uint8 side)`: jumper only, `InProgress`, `side` in {0,1}. Compute encrypted `safe = (side == 1) ? pathRight[row] : FHE.not(pathRight[row])`. Mark `safe` publicly decryptable. State goes to `AwaitingJumpResult`. Emits `JumpSubmitted`.
- `resolveJump(uint256 gameId, <cleartext safe>, <proof>)`: anyone may call. Verify the proof for the pending handle. If safe: `currentRow++`; if that was row 5, state goes to `AwaitingReveal` (crossed), otherwise back to `InProgress`. If fragile: state goes to `AwaitingAccusation`. Emits `JumpResolved(gameId, row, side, safe)`.
- `accuse(uint256 gameId, uint8 seat)`: jumper only, `AwaitingAccusation`, seat in 1 to 3. Stores `accusedSeat`, marks the full path and imposter seat publicly decryptable, state goes to `AwaitingReveal`.
- On crossing (from `resolveJump`), also mark the full path and imposter seat publicly decryptable.
- `finalize(uint256 gameId, <cleartexts>, <proof>)`: anyone may call in `AwaitingReveal`. Verify the proof for the path bits and imposter seat. Store the cleartext reveal (so the Verify panel can read it from the contract). Compute payouts per section 3, credit `balances`, state `Finished`. Emits `Revealed(...)` and `Finished(...)`.
- `withdraw()`: pays out the caller's balance (checks-effects-interactions, reentrancy-safe).
- `abort(uint256 gameId)`: if `block.timestamp - lastActionAt > INACTIVITY_TIMEOUT` and state is not `Finished`, anyone may abort. Refunds every seated player's stake to `balances`. State goes to `Aborted`. Accusation after a fall also uses this timeout; if the jumper does not accuse in time, treat it as a wrong accusation (see section 3) by letting anyone call `skipAccusation` after `ACCUSE_DEADLINE`.

### View helpers
`getGame`, `getPlayers`, `getAdvice(gameId, row)`, `getResults(gameId)`, `getReveal(gameId)`, and handle getters for the encrypted values each teammate needs to decrypt (their rows and their imposter flag).

### Events (all indexed by `gameId`)
`GameCreated`, `PlayerJoined`, `GameStarted`, `AdviceSubmitted`, `JumpSubmitted`, `JumpResolved`, `Accused`, `Revealed`, `Finished`, `Aborted`, `Withdrawn`.

### Edge cases that must have tests and revert reasons
Wrong seat calling a role-only function, wrong state, advice twice, advice outside range, jump out of range, joining a full game, wrong stake amount, double finalize, invalid proof, abort too early, withdraw with zero balance.

---

## 6. Bots

Bots are ordinary wallets controlled by a server so a person can play solo or fill empty seats. The contract does not know they are bots.

- Bot keys: 3 testnet-only burner private keys in server env vars (`BOT_KEY_1..3`). Provide `scripts/fund-bots.ts` that sends a small amount of Sepolia ETH to each (gas only).
- Implement as **Next.js route handlers** under `/api/bots/*`, each call short and idempotent (Vercel time limits):
  - `POST /api/bots/join` with `{ gameId, count }`: bot wallets call `joinGame` until seats are filled, then anyone may start.
  - `POST /api/bots/advise` with `{ gameId }`: for the current row, each bot teammate that has not advised yet decrypts what it owns (via the relayer SDK in Node; confirm support in docs) and submits advice per policy below, after a random 1.5 to 4 s delay (so it feels like people thinking).
- **Honest bot policy:** on a row it owns, advise the true safe side. On a row it does not own, advise "not sure" (2) with 70% probability, otherwise a random guess.
- **Imposter bot policy:** on a row it owns, advise the wrong side with 75% probability (so lies are not constant). On a row it does not own, behave like an honest bot. It learns it is the imposter from its own `isImposter` flag.
- The frontend triggers `/api/bots/advise` once per row after a short delay; it must also be safe to call twice.
- If bots cannot run in the deployed environment, document how to run the same logic locally with `pnpm bots:dev`.
- UI label: bots appear with names (for example "Ada", "Tunde", "Zee") and a small "bot" tag in the seat list, never pretending to be human.

### Lobby modes
1. **Practice vs bots:** create game with `stake = 0`, bots join and fill seats, game starts automatically.
2. **Create online game:** creates a game, shows a share code/link, waits for players. A "Fill empty seats with bots" button lets the host complete the table.
3. **Join with code.**

---

## 7. Frontend spec

### Stack
Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, Zustand, Framer Motion, wagmi + viem (+ RainbowKit for wallet connect), Zama relayer SDK (per docs), `canvas-confetti`, Howler (audio).

### Screens
1. **Lobby (`/`)**: title, three mode buttons (section 6), stake input (default 0), short "how to play" strip (3 steps), a visible "state is encrypted" badge.
2. **Game (`/game/[id]`)** renders by role:
   - **JumperView:** first-person POV (section 8) plus advice cards.
   - **TeammateView:** a simple, clear 2D layout, not cinematic: "Your rows: 3 and 4" with a **Reveal my rows** button (5 s countdown, hides afterward, max 2 peeks), a private "Your role" reveal (imposter or honest, decrypted privately), and for the current row three buttons: **Left / Right / Not sure** to submit advice. Show the jumper's progress and results.
   - **SpectatorView:** read-only progress (minimal; stretch).
3. **Result overlay:** outcome, who the imposter was, advice record per teammate, payout summary, **Verify fairness** panel (below), and **Watch POV replay**.

### Verify fairness panel
Reads the stored reveal from the contract and shows the full path (6 rows with the safe side), the imposter seat, links to the creation, start and finalize transactions on Etherscan (Sepolia), and a plain-language line: "Generated onchain with encrypted randomness. Nobody, including the creator, could see it before the end."

### State (Zustand)
`useGameStore`: `gameId`, `seat`, `phase`, `currentRow`, `advice[row][seat]`, `results[]` (row, side, safe), `role` (decrypted privately), `decrypt` status (`idle | signing | decrypting | ready | error`), `ui` (camera row, `isDeciding`, `isFalling`). Hydrate from chain events (`watchContractEvent` plus 3 s polling fallback). Contract is the source of truth.

### Encrypted-state UX rules ("make it feel simple")
- One decrypt signature request per game session at most (use the longest validity the SDK allows). Cache the keypair in memory for the session.
- Always show what is happening: signing, decrypting, waiting for result. Never a bare spinner on the jump wait (section 8).
- Clear error toasts for: wrong network (offer switch to Sepolia), rejected signature, relayer timeout (retry button).
- Mobile-first: everything must work on a 390 px wide phone screen.

### Mobile-first addendum (binding)
- Design at 390x844 portrait first, then scale up to desktop.
- Use `100dvh` and `env(safe-area-inset-*)` paddings; touch targets at least 44x44 px; no hover-only interactions (tap a pane to select, then a clear Jump button).
- Lazy-load the relayer SDK and its WASM only when first needed, behind a visible loading state.
- At M3, do a real-phone check: connect via WalletConnect, run one decrypt, record load time in `DECISIONS.md`.
- Haptics on shatter via `navigator.vibrate` where supported; unlock audio on first user tap.
- Animate only `transform` and `opacity`; reduce shard count on low-end devices (use `navigator.hardwareConcurrency <= 4` as a proxy).

---

## 8. First-person POV animation spec (JumperView)

Goal: it should feel like standing at the start of a glass bridge looking down it, then watching yourself cross. Build with **CSS 3D transforms and Framer Motion only** (no Three.js unless section 14 is approved).

### Palette and mood
Background void `#080c1a`, deep abyss `#04060e`, glass cyan `rgba(127,211,232,0.18)` with edge `rgba(191,243,255,0.7)`, selection amber `#ffc857`, finish green `#7ff0aa`, danger red `#ff4d5e`. Sparse dim stars above, faint distant city lights far below. Vignette on all edges. No Squid Game names, logos or imagery.

### Scene structure
- `<BridgeScene>`: container with `perspective: 800px; perspective-origin: 50% 35%`. Inner wrapper `transform-style: preserve-3d; transform: rotateX(58deg)`.
- 6 `<BridgeRow>` elements placed along Z with `translateZ(-rowIndex * 120px)`; each has two `<GlassPane>` (left/right) separated by a small gap; a start platform in front; a finish platform after row 6 (glowing green edge and the word "Finish").
- Far rows fade and blur with distance (blur 0 to 2 px, opacity 0.55 to 1).
- Foreground: start platform with two dark foot shapes at the bottom center. HUD: top-left "Row X of 6" pill, top-right "You are jumping" pill. Bottom: three advice cards (name, record, advice text) plus the line "Who do you trust?".

### GlassPane states and timings
| State | Visual | Timing |
|---|---|---|
| idle | cyan fill, slow diagonal light sweep | sweep 3 s loop |
| hover/focus | lifts slightly, border brightens | 150 ms |
| selected | amber outline | 120 ms |
| deciding (waiting for result) | pane trembles 1 to 2 px, hairline cracks flicker, vignette pulses, heartbeat sound, caption "The glass is deciding..." | loops until result arrives; minimum display 1200 ms so it never flashes |
| safe | cyan ripple ring (scale 1 to 1.6, opacity .6 to 0), camera advances one row | ripple 500 ms |
| shatter | pane replaced by 8 triangle shards (clip-path polygons) that fall (translateY +600 px, rotate random plus/minus 180 deg, fade), 20 ms stagger | 900 ms |

### Camera moves (animate the scene wrapper, not the page)
- **Step forward:** scene `translateZ += 120px`, spring (stiffness 90, damping 14), plus a head-bob (y +/- 4 px over 400 ms).
- **Fall:** scene moves up and scales, blur grows 0 to 6 px, red vignette fades in, wind sound, ends with 600 ms black then the Result overlay. Total about 2 s.
- **Win:** camera glides to the finish platform (1.2 s), green flash, confetti, then the Result overlay.
- **Start of game:** 2 s intro: fade from black, camera tilts slightly down toward the bridge.

### Replay
After the game, "Watch POV replay" replays the recorded jumps (from events) with the same camera moves at 1.25x speed and no UI controls. This is the clip I will capture for the video.

### Accessibility and performance
Respect `prefers-reduced-motion` (replace camera moves and shards with fades). Keep to 60 fps on a mid-range phone: animate only `transform` and `opacity` (plus the few blur changes above), avoid layout thrash.

### Realism upgrade (only after M6)
Subtle noise texture, beveled pane edges, light refraction highlights, fog layer, parallax on the background lights. Keep it CSS/SVG. No new libraries.

---

## 9. Audio

Use royalty-free (CC0 or equivalent) sounds only, stored in `public/audio` with a `CREDITS.md`. Needed: glass creak (loop), heartbeat (loop), glass crack, shatter, wind fall, safe chime, win sting, UI click. A global mute toggle persists in localStorage. Audio must not autoplay before a user gesture.

---

## 10. Repository structure

```
shatter/
  CLAUDE.md                 # tiny pointer to this file
  SPEC.md                   # this file
  PROGRESS.md               # checklist, updated every milestone
  DECISIONS.md              # API differences and design decisions, one line each
  contracts/                # based on fhevm-hardhat-template
    contracts/Shatter.sol
    test/Shatter.test.ts
    deploy/
    scripts/fund-bots.ts
  frontend/
    app/                    # App Router pages and api/bots routes
    components/             # BridgeScene, BridgeRow, GlassPane, AdviceCards, TeammatePanel, ResultOverlay, VerifyPanel, Lobby
    lib/                    # contract client, relayer/decrypt helpers, bot policy, event hydration
    store/                  # useGameStore
    public/audio/
  docs/
    README.md  ARCHITECTURE.md
```
Package manager: pnpm. Lint and format: whatever the template uses; do not reformat existing files.

---

## 11. Tests (contract, required)

Use the template's FHEVM mock test setup. Minimum cases:

1. Create, join, start flow; cannot start with fewer than 4 players.
2. **ACL:** jumper cannot decrypt any path bit or role flag; each teammate can decrypt only their own two rows and only their own imposter flag; a non-player can decrypt nothing.
3. Exactly one imposter among seats 1 to 3; over many simulated games all three seats occur.
4. Advice rules (range, duplicates, wrong caller, wrong state).
5. Jump resolves correctly for safe and fragile outcomes on both sides; wrong caller and wrong state revert.
6. Crossing all 6 rows leads to `AwaitingReveal`, then `finalize`, then correct payouts.
7. Fall then accuse correct, and fall then accuse wrong or skip: payout math matches section 3 exactly (including dust).
8. Reveal data matches what teammates decrypted earlier (consistency check).
9. Abort and refund after timeout; withdraw works once and only once.
10. Each revert reason in section 5.

---

## 12. Documentation deliverables

- `README.md`: one-paragraph pitch, the "why this needs encryption" explanation, how to play (3 steps), how to run locally and on Sepolia, deployed addresses and live URL, the confidentiality table from section 4, how fairness is verified, known limitations, screenshots or GIF.
- `ARCHITECTURE.md`: contract state machine diagram (Mermaid), sequence diagram of one row (advice, jump, public decrypt, resolve), frontend data flow, bot design.
- Inline NatSpec comments on every public contract function.

---

## 13. Milestones and definition of done

Dates assume a Dec 5 start. Stop and report after each one.

| # | Milestone | Done when |
|---|---|---|
| M0 | Repo, template, `PROGRESS.md`, `DECISIONS.md`, Sepolia config | Template tests pass; plan reply sent and approved |
| M1 | Contract core: create, join, start (randomness plus ACL) | Tests 1 to 3 pass |
| M2 | Gameplay: advice, jump, resolveJump, accuse, finalize, payouts, abort | Tests 4 to 10 pass; deployed to Sepolia; a scripted full round succeeds on Sepolia |
| M3 | Frontend base: wallet, Lobby, game hydration from events, decrypt helper, TeammateView | A human can play teammate and jumper roles with a plain UI |
| M4 | Bots: join and advise routes, funded wallets, solo practice mode | Solo practice runs a full round with no other humans |
| M5 | JumperView POV, all pane states, camera moves, audio | Section 8 timings met; works on a 390 px phone |
| M6 | Result overlay, Verify panel, POV replay, error states, mobile pass | A full round is playable and verifiable on the deployed site |
| M7 | Docs and polish | README and ARCHITECTURE complete; screenshots captured |

Target dates: M1 to M2 by Dec 6, M3 to M4 by Dec 7, M5 to M6 by Dec 8, M7 by Dec 9. Dec 10 to 13 are reserved for the video, the X post, bug fixes and submitting. No new features after Dec 10.

---

## 14. Stretch goals (only after M6, one at a time, ask first)

1. Stakes in Zama's confidential token (ERC-7984 cUSDT) so amounts are encrypted too.
2. Rotating jumpers over multiple rounds with a scoreboard.
3. Realism upgrade (section 8) or a Three.js version of the scene.
4. Spectator mode with a live public view.
5. Emoji reactions or short quick-chat phrases between teammates and the jumper.

## 15. Out of scope (do not build)

Real-money mainnet deployment, accounts or databases, off-chain game servers beyond the bot routes, an admin panel, NFTs or tokens of our own, custom 3D models, voice chat.

---

## 16. Submission checklist

- [ ] Contract deployed and verified on Sepolia; addresses in README
- [ ] Frontend deployed (Vercel); a full round works there, including bots
- [ ] README and ARCHITECTURE complete; tests pass
- [ ] Verify panel works on a finished game
- [ ] POV replay clip exported for the video
- [ ] 3-minute real-person video recorded by me (split screen: public chain vs Shatter)
- [ ] X post published by me
- [ ] Repo made public before submission (scan full git history for any `.env` or private keys first)
- [ ] Required disclaimer present in README and app footer: "This project is not audited, endorsed or operated by Zama. Use at your own risk."
- [ ] Project name does not include "Zama"
- [ ] Submission email matches the one used to request the Zama API key
- [ ] Submission form completed before **Dec 14, 23:59 AOE** (target: Dec 13). Form cannot be edited after submit.
