# Shatter: game brief

> This is the original design brief. The rules changed later: nobody is dealt the imposter role. Anyone who bluffs or lies becomes an imposter, so a match can have several or none. The README has the current rules.

**Name:** Shatter
**Pitch:** Cross a glass bridge with your crew. One of them wants you dead.
**Familiar frame:** The glass bridge, but with an imposter among you.

## Core loop (every ~20 s)
Look at your panes → listen to the calls → call a side → jump → watch the glass.

## Rules
- 4 players. Bridge of 8 steps; each step has a left and a right pane. One holds, one shatters.
- Each player is shown the safe side of 2 adjacent steps (1-2, 3-4, 5-6 or 7-8). Nobody knows who holds which pair.
- One player is the imposter. Nobody knows who, except the imposter.
- Each step has two phases:
  1. **Call:** every living player may call "Left", "Right" or stay quiet. Calls are public.
  2. **Jump:** every living player picks a side in secret. All jumps land together.
- Wrong side: the glass shatters and that player falls. The step's safe side is then shown to all.
- **Win:** reach the far side. If 2 or more crew make it, the crew split the pot and the imposter gets nothing.
  If the imposter makes it and fewer than 2 crew do, the imposter takes the whole pot.
- After the last step the imposter is revealed.

## What makes it fun
Every step is a trust decision with your life on it, and the board lets you catch the liar.

## Concepts the player must learn (taught in this order)
1. Pick left or right; wrong side = fall. (tutorial step 1)
2. You know 2 panes; the rest you must trust others on. (tutorial step 2)
3. Calls; follow the one who knows. (tutorial step 3)
4. Two calls disagree: one is lying. The calls board shows it. (tutorial step 4)
5. The imposter and the win rule. (end of tutorial)

## Reasoning tool: the calls board
Steps down the side, players across. Each cell shows the player's call; after a step resolves, a
call that matched the glass is marked true, one that did not is marked as a lie. One sentence on top:
"Ash and Vex called step 3 differently. One of them is lying."
Deduction aids: each player knows exactly 2 adjacent steps, so a third claim or a proven lie names the imposter.

## Platforms and input
Phone portrait first, desktop too. Tap / click; keyboard: ← → to pick, Enter to confirm.

## Look
3D, stylised low-poly, "cold glass noir": a dark void, cyan tempered glass, red for danger.
Glow lives in the world (glass edges), not in the interface. Interface: solid panels, one accent.

## Modes
- **Practice:** you + 3 AI players, runs in the browser, no wallet. Playable in 10 seconds.
- **On-chain (Sepolia, Zama FHEVM):** rooms of 4, empty seats filled by contract-run bots.

## What must stay secret (why FHE)
| Secret | Who can read it | If it were public |
| --- | --- | --- |
| Bridge layout (8 random bits from `FHE.randEbool`) | Nobody, until each step resolves | Everyone walks across; no game |
| Which pair each player knows | Only that player | Liars are caught instantly |
| The imposter | Only the imposter, until the end | No game |
| Each jump | Nobody until all jumps land | Players copy the knower |

Results (who fell, the step's safe side) are publicly decrypted with a KMS proof and verified on-chain.

## Saving
Device only (localStorage) for stats and settings. Wallet only for on-chain mode.
