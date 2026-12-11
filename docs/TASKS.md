# Tasks

Each task is done only when it is built, checked in the browser at 390x844 and 1440x900, and has no console errors.

## Track A: core game (practice mode)
- [x] A1 Scaffold: Vite, React 19, TS strict, Tailwind v4, zustand, motion, router, vitest, oxlint
- [x] A2 Rules + engine (pure TS): layout, pairs, imposter, calls, jumps, resolve, win rule. Unit tests
- [x] A3 AI players. Balance over 2,000 seeded matches: crew 65%, imposter 23%, nobody 12%
- [x] A4 Store + match actions (state machine: reveal → call → jump → resolve → ended)
- [x] A5 Plain HUD playable end to end (ugly)

## Track B: teaching
- [x] B1 Calls board (pure function of the log + one-sentence summary). Tests
- [x] B2 Scripted tutorial match with guide bubbles (guided path wins on 50/50 seeds)
- [x] B3 One-time tips, how-to-play screen

## Track C: design system and screens
- [x] C1 Tokens, fonts, Button, Sheet, RowButton, Tag
- [x] C2 Title, mode select, room, role reveal, match HUD, end + imposter reveal
- [x] C3 Profile (device stats), rules, settings, tab bar. Ranks waits for the on-chain leaderboard

## Track D: 3D world
- [x] D1 Bridge scene: void, 8 steps of glass, rails, fog, fixed light rig
- [x] D2 Characters (CC0 robot, tinted per player): idle, call, jump, fall, win
- [x] D3 Glass shatter effect (precomputed shards), camera director per phase
- [x] D4 Performance: 83 draw calls, 13.7k triangles; 4x CPU throttle at 390px: ~119 fps, p99 10 ms

## Track E: polish
- [x] E1 Sound (Web Audio: glass, shatter, jump, timer), haptics, mute
- [x] E2 Boot screen with real progress, reduced motion

## Track F: on-chain (Zama FHEVM, Sepolia)
- [x] F1 Contract: encrypted layout, pairs, imposter, jumps; proof-checked reveals. 8 Hardhat tests. Max 3.9M HCU/tx (limit 20M)
- [x] F2 Contract bots for empty seats (calls and jumps computed in FHE)
- [x] F3 Deployed and verified: 0x51001843E1b4D2910649D50CF3d9039d6c5D22AF (Etherscan, Sourcify)
- [~] F4 Chain engine, game wallet (Pimlico-sponsored, EIP-7702) or own wallet, server-side key proxy. Built; needs the deployed address to test end to end
- [x] F5 README: what is encrypted and why, fairness, flow, HCU, run instructions

## Track G: ship
- [ ] G1 Deploy frontend (when you ask)

## Design pass (from your reference screens)
- [x] Chamfered HUD frames, arrow-shaped jump plates, robot-head avatars, cyan tick on panels
- [x] Full-screen "Shattered" moment with cracked glass, tab bar Lobby / Profile / Rules

## Smooth on-chain play (your request)
- [x] One sponsored transaction per step (jump carries the previous proof); settle with one proof at the end
- [x] Both jumps pre-encrypted; your robot lands on tap; glass creaks while the block mines
- [x] Settlement runs behind the end screen, then links the verified transaction
- [ ] Passkey sign-in so the game wallet follows you across devices
- [ ] Rooms with friends on their own phones
