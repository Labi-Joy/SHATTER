# Shatter

![Shatter: cross the glass with your crew. One of them wants you dead.](docs/media/banner.jpeg)

Cross a glass bridge together. Anyone can lie to you.

Four players stand at the edge of an eight-step glass bridge. Every step has a left and a right pane: one holds, one shatters. Each player has seen the safe side of two steps, and nobody knows who saw which. Before each step, anyone can shout a side. Then everyone jumps at once, in secret. Nobody is dealt a role: whoever bluffs (calls a pane they never saw) or lies (calls their own pane wrong) is an imposter, so a match can have several imposters, or none.

Built on Zama's FHEVM for the Zama Developer Program, Season 5 (Confidential Gaming). Runs on Polygon Amoy (default, about 2 s blocks) and Ethereum Sepolia; the same contract source is deployed to both.

- Polygon Amoy: [`0x1f70A29194EbC3d7d70F0d9a59Bd839F789180Ae`](https://amoy.polygonscan.com/address/0x1f70A29194EbC3d7d70F0d9a59Bd839F789180Ae#code) ([source verified on Sourcify](https://sourcify.dev/server/repo-ui/80002/0x1f70A29194EbC3d7d70F0d9a59Bd839F789180Ae), [match history in Event Logs](https://amoy.polygonscan.com/address/0x1f70A29194EbC3d7d70F0d9a59Bd839F789180Ae#events))
- Ethereum Sepolia: [`0x4b868753Bf7A8Bf0987dAC0B5d97dB0D2Dcf7EdC`](https://sepolia.etherscan.io/address/0x4b868753Bf7A8Bf0987dAC0B5d97dB0D2Dcf7EdC) ([source verified on Sourcify](https://sourcify.dev/server/repo-ui/11155111/0x4b868753Bf7A8Bf0987dAC0B5d97dB0D2Dcf7EdC), [match history in Event Logs](https://sepolia.etherscan.io/address/0x4b868753Bf7A8Bf0987dAC0B5d97dB0D2Dcf7EdC#events))
- See a finalised round on-chain: [`finish` tx on Sepolia](https://sepolia.etherscan.io/tx/0x45dd034bf60fb9fa0cc38507e3f835855586c645f244b4b5d2a9772a39615ebf) and [`finish` tx on Amoy](https://amoy.polygonscan.com/tx/0x7463810102138424a2fd0281fb7ad90d31919d0850d6ad2de39ca20fb947ba21). The logs contain the `Finished` and `StepResolved` events, which hold the cleartext safe side of every step and the imposter mask, verified against Zama's KMS signatures. Gas is sponsored via ERC-4337, so match transactions come from the EntryPoint bundler and appear under Event Logs rather than the Transactions tab.
- Play: **https://shatter-glass-bridge.netlify.app** (phone first, desktop too)
- No install, no faucet: sign in with a passkey and every on-chain move is gas-sponsored.

> This project is not audited, endorsed or operated by Zama. Use at your own risk.

<p align="center">
  <img src="docs/media/lobby.jpeg" alt="Live lobby on mobile: SHATTER wordmark split white and red, 3D glass bridge receding into the dark, Practice and On-chain tabs, big PLAY button, and a live counter of rooms opened on Amoy." width="320" />
</p>

## Why it needs FHE

<p align="center">
  <img src="docs/media/how-to-play.jpeg" alt="In-app explainer: four cards covering Connect & Play, 2 Revealed Panes per Player, Trust or Betray, and Verified On-Chain Randomness, with a shot of two glowing green safe panes on the bridge." width="320" />
</p>

On a transparent chain the game cannot exist: anyone could read the bridge from storage and walk across.

| Secret | Who can read it | If it were public |
| --- | --- | --- |
| The bridge (8 bits from `FHE.randEuint8`) | Nobody. Each step's safe side is revealed only after everyone has jumped | Read it, walk across. No game |
| Which pair of steps you saw | Only you (`FHE.allow` to your address) | Every lie is caught instantly |
| Who bluffed (called a pane they never saw) | Nobody, until the end: the contract checks each call against the caller's encrypted pair | A lucky bluff would be exposed at once, so bluffing would never pay |
| Every jump (`ebool`) | Nobody, until the step resolves | Players copy whoever saw the step |
| The bots' knowledge and jumps | Nobody | Bots would leak the bridge |

The contract computes on these values without decrypting them: each player's panes are cut out of the encrypted bridge with an encrypted shift, the bots decide where to jump in FHE, and the step result (who fell, which side held) is the only thing made public, one step at a time.

## Fairness

<p align="center">
  <img src="docs/media/fairness.jpeg" alt="End screen: IMPOSTER REVEALED — SHATTERED. The imposter was Rook, who crossed with no honest player and takes the pot. Payout +20 coins, 7 of 8 steps cleared, 1 crossed and 3 fell. A Verified on-chain badge sits above a View transaction link." width="320" />
</p>

- **Randomness is on-chain.** The bridge, which bots plan to lie and the seating of knowledge come from `FHE.randEuint8` inside the transaction that starts the match. Nobody, including the deployer, chooses or sees them.
- **Results are proven.** Each step's result and the final bluff mask are publicly decrypted by Zama's KMS and posted with a proof; `reveal` and `finish` check it with `FHE.checkSignatures` against the stored handle. A forged value or a replayed proof is rejected (tested).
- **Anyone can settle.** `reveal`, `finish` and the turn-timer `resolve` are permissionless, so a stalled player can't freeze a room.

## How a match runs on-chain

<p align="center">
  <img src="docs/media/shattered.jpeg" alt="Dramatic end screen after falling through a pane: SHATTERED! You've been eliminated, with a cracked glass overlay covering the screen." width="320" />
</p>

```
playSolo / start         deal: encrypted bridge, pairs → each player's info byte, ACL'd to them; which bots lie
                         bots' calls for step 1 → publicly decryptable
per step (one transaction):
  jump(call, ebool,      checks the previous step's result with its KMS proof, records your call and
       prevClear, proof)   sealed jump; the last living player resolves the step: bots jump in FHE,
                           who fell + the safe side are packed into one euint8 → publicly decryptable,
                           and the bots' calls for the next step are prepared the same way
call(side)               public; in FHE, a call outside your own pair sets your bit in the encrypted bluff mask
reveal / finish          a public call the safe side proves wrong marks you in plaintext (a lie or failed bluff)
finish(clear, proof)     the last result and the bluff mask, verified together in one proof; imposters =
                         bluffs | wrong calls, then the winner is settled (if everyone fell earlier, the
                         bluff mask alone: there is nothing left to cross)
```

In the app every move is signed by the game wallet in the background, so there are no prompts. Both
possible jumps are encrypted, gas-estimated and sponsored while you listen to the calls, so a tap only
signs and sends. Your robot lands straight away; on steps you saw, the game tells you at once that you're
safe. While Zama decrypts the result, the panel shows where your jump is (signed, on-chain, glass), and
then the others land one at a time. The end screen appears as soon as the result is decrypted, and
`finish` settles it on-chain behind it.

Measured on Polygon Amoy: about 3–5 s from tap to block and about 8 s more for Zama's public
decryption, so 10–13 s per step; a full 8-step match takes about two minutes.

Cost per transaction, against Zama's limits of 20M HCU and 5M depth:

| Transaction | HCU | Depth |
| --- | --- | --- |
| `playSolo` | 2.35M | 525k |
| `jump` (first step) | 5.30M | 825k |
| `jump` (with previous proof) | 4.78M | 825k |

## Rules

- Each player is shown the safe side of one pair of steps: 1–2, 3–4, 5–6 or 7–8. Each pair is seen by exactly one player.
- Nobody is dealt a role. Call a pane you never saw (a bluff, even a lucky one) or call your own pane wrong (a lie), and you are an imposter. Staying quiet is always honest. Several players can be imposters, or none.
- Wrong pane, you fall. The step's safe side is then shown to all, which exposes any wrong call. Two people claiming the same pair? At least one is bluffing.
- The honest players who cross share the pot. If an imposter crosses with at most one honest player, the imposters who crossed take it all. Nobody bluffed or lied? No imposter: everyone who crosses wins.

The calls board in the game does the bookkeeping: who called what, which calls were proven lies, and one sentence on what that means right now.

## Playing

- **First visit:** a guided crossing teaches one idea per step and ends with you catching a bluffer.
- **Practice:** you and three AI players, in the browser. Same rules as the contract.
- **On-chain:** you and three contract-run players on Amoy or Sepolia (pick the network in the wallet sheet).
- **Rooms:** create a room and share the link, or pick one from the list of open rooms (lobbies from the last half hour with a free seat). Up to four players, each on their own phone. Leave any time: in the lobby your seat opens again (a leaving host hands over to the next player); mid-match a bot takes your seat with your pair, so nobody is left waiting. Closed the tab by accident? The rooms screen offers to rejoin, and the match is rebuilt from the chain. Empty seats are played by the contract. Calls are posted as they're made, so everyone hears them before jumping; the last living player to jump resolves the step; anyone can force a step after a two-minute turn timer.

Wallets: a **passkey** (Face ID, fingerprint) is the default. The game wallet's key is derived from the passkey's PRF secret, so the same wallet, record and decryption rights come back on any device the passkey syncs to; nothing is stored on a server. A device-only wallet and your own browser wallet are options. Game-wallet moves are EIP-7702 user operations sponsored through Pimlico, so `msg.sender` stays the player and Zama's input proofs and ACLs still work. The Pimlico key lives in a Netlify function that forwards only user operations calling Shatter.

## Project layout

```
contracts/          Hardhat 3 + @fhevm/hardhat-plugin-v3
  contracts/Shatter.sol
  test/             full matches, privacy, timeouts, forged and replayed proofs, HCU report
app/                Vite, React 19, TypeScript, Tailwind v4, three.js via react-three-fiber
  src/game/         pure rules, AI players, calls board, tutorial script (no UI imports, unit tested)
  src/chain/        wallets, sponsorship, Zama SDK, the on-chain engine
  src/world/        the 3D bridge, robots, shatter shader, camera director
  src/hud/          in-match panels, calls board, guide
  server/           Pimlico allowlist, shared by the dev server and the Netlify function
  netlify/functions/ the deployed gas-sponsorship proxy
docs/               brief and task list
```

The match runs against an `Engine` interface. Practice and on-chain implement the same interface, so the 3D world, HUD and tutorial are identical in both.

## Run it

```bash
# contracts
cd contracts && npm install
npx hardhat test

# app
cd app && npm install
cp .env.example .env      # add PIMLICO_API_KEY for gas sponsorship (set it as a secret on Netlify too)
npm run dev               # http://localhost:5181
npm test                  # rules, board, tutorial, balance, match flow, proxy allowlist
```

Deploy your own: `npx hardhat keystore set SEPOLIA_RPC_URL`, `... DEPLOYER_PRIVATE_KEY`, then `npx hardhat run scripts/deploy.ts --network amoy` (or `--network sepolia`). The script writes the address per chain and the ABI into the app.

## Performance

The world is low-poly and built for phones: 83 draw calls and 13.7k triangles per frame; one shatter is one draw call (shards move in the vertex shader). With 4x CPU throttling at 390 px wide it averages about 119 fps, with 99% of frames under 10 ms.

## Credits

**Built on the Zama Protocol.** The game would not be possible without their FHE stack. Specifically:

- [`@fhevm/solidity`](https://docs.zama.ai/protocol/solidity-guides) for the encrypted types, operations, ACL and KMS signature checks used throughout `Shatter.sol`.
- [`@fhevm/hardhat-plugin-v3`](https://docs.zama.ai/protocol) for FHE-aware compile, test and task tooling.
- [`@fhevm/sdk`](https://docs.zama.ai/protocol/relayer-sdk-guides) for encrypted-input packing and user-decrypt in tests and scripts.
- Zama's KMS and the public [relayer](https://docs.zama.ai/protocol/relayer-sdk-guides) on Sepolia and Amoy, which sign the step results and the final bluff mask so the contract can verify them with `FHE.checkSignatures`.

Thanks to the Zama team for running Season 5: Confidential Gaming and for keeping the testnet relayer open.

**Infrastructure**

- [Pimlico](https://pimlico.io) for ERC-4337 bundler and paymaster: lets players sign in with a passkey and skip wallet popups.
- [Polygon Amoy](https://amoy.polygonscan.com) and [Ethereum Sepolia](https://sepolia.etherscan.io) as the two public testnets the game runs on.
- [Netlify](https://www.netlify.com) for hosting and the Edge function that proxies Pimlico.

**Assets**

- Robot model: "RobotExpressive" by Tomás Laulhé (Quaternius), modifications by Don McCurdy. CC0 1.0.
- Fonts: Barlow and Barlow Condensed by Jeremy Tribby (OFL).
- Icons: Lucide (ISC).
- Sound: generated in the browser with the Web Audio API.
