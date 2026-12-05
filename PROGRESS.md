# Shatter — Progress

> One checkbox per sub-task. Update at the end of every milestone, then post a 5-line report.

## M0 — Repo, template, config, docs, keys
- [x] `SPEC.md` + `CLAUDE.md` saved at repo root
- [x] Mobile-first addendum added to SPEC §7
- [x] Submission checklist updated (public repo, disclaimer, naming, email match)
- [x] `STACK.md` written
- [x] `fhevm-hardhat-template` cloned into `contracts/` (template v0.4.1)
- [x] Next.js scaffolded into `frontend/` (Next 16.4.6, React 19.3, Tailwind 4, pnpm)
- [x] `.gitignore` + `.env.example` + `.env` with fresh keys
- [ ] `DECISIONS.md` started (Zama API deltas + stack choices)
- [ ] `contracts/` npm install clean
- [ ] `frontend/` pnpm install clean
- [ ] Dev server starts, root page loads at localhost
- [ ] Git initialised, private `Labi-Joy/shatter` repo pushed
- [ ] 5-line report + wait for "go M1"

## M1 — Contract core (create / join / start, randomness, ACL)
- [x] `Shatter.sol` skeleton + states + events
- [x] `createGame` + `joinGame` + stake accounting
- [x] `startGame`: encrypted `pathRight[6]`, `imposterSeat`, `isImposter[s]`
- [x] ACL grants: per-seat row ownership, per-seat imposter flag, nothing to seat 0
- [x] Tests 1–3 pass (create/join/start, ACL, imposter distribution)

## M2 — Gameplay + payouts + Sepolia
- [x] `submitAdvice`, `jump`, `resolveJump`
- [x] `accuse`, `finalize`, `withdraw`, `abort`, `skipAccusation`
- [x] Payout math (jumper crosses / falls+correct / falls+wrong) with dust
- [x] Tests 4–10 pass (10 of 10)
- [ ] Deployed + verified on Sepolia (blocked on user: fund deployer + fill env)
- [ ] Scripted full round passes on Sepolia (blocked on deploy)

## M3 — Frontend base
- [x] wagmi + viem + RainbowKit wallet connect (Sepolia)
- [x] Lobby (create / join; practice stub until M4)
- [x] Contract client + 3s polling snapshot (event watch planned for M5)
- [x] Relayer SDK decrypt helper (lazy-loaded, one signature per session)
- [x] TeammateView plain UI with peek + role reveal + advice
- [ ] Real-phone WalletConnect + decrypt check, load time logged in `DECISIONS.md` (blocked on Sepolia deploy)

## M4 — Bots
- [x] `/api/bots/join` idempotent
- [x] `/api/bots/advise` idempotent, honest + imposter policies
- [x] `scripts/fund-bots.ts` (done in M2)
- [ ] Solo practice (stake=0) runs full round end-to-end (blocked on Sepolia deploy)

## M5 — JumperView POV
- [x] `<BridgeScene>` + `<BridgeRow>` + `<GlassPane>` + HUD
- [x] Pane states (idle, selected, deciding, safe, shatter)
- [x] Camera moves (stepped, fall, win); intro transition folded into initial state
- [x] Audio wired (CC0 slots, silent no-op if missing) + mute toggle in localStorage
- [x] `prefers-reduced-motion` fallback + low-end shard reduction
- [ ] 60 fps on 390px phone verified (blocked on real-phone session during M6)

## M6 — Result, Verify, replay, mobile pass
- [x] Result overlay + payout summary + withdraw
- [x] Verify panel reads cleartext reveal + Etherscan tx links
- [x] POV replay from JumpResolved events
- [x] Wrong-network banner with useSwitchChain
- [x] Mobile pass (44px targets, dvh, safe-area kept from M3)
- [ ] End-to-end check on a real phone (blocked on Sepolia deploy)

## M7 — Docs, submission
- [x] `README.md` complete (pitch, play, run, addresses, confidentiality table, limitations)
- [x] `docs/ARCHITECTURE.md` with state machine, row sequence, data flow, bot design diagrams (Mermaid)
- [x] NatSpec on every public contract function
- [ ] Screenshots / GIF captured (blocked on Sepolia deploy, placeholder guide in docs/screenshots)
- [ ] Repo made public before submission, git history scanned for leaks
- [x] Disclaimer present in README + app footer
- [ ] Submission form filled before Dec 14 23:59 AOE (target Dec 13)
