# Shatter architecture

This doc walks through the three moving parts: the Solidity contract state machine, the per-row sequence (advice → jump → public decrypt → resolve), the frontend data flow, and the bot design.

---

## 1. Contract state machine

```mermaid
stateDiagram-v2
    [*] --> Lobby: createGame
    Lobby --> Lobby: joinGame (filled < 4)
    Lobby --> InProgress: startGame (randomness + ACL)

    InProgress --> AwaitingJumpResult: jump
    AwaitingJumpResult --> InProgress: resolveJump (safe, row + 1)
    AwaitingJumpResult --> AwaitingReveal: resolveJump (safe, row 5 cleared → crossed)
    AwaitingJumpResult --> AwaitingAccusation: resolveJump (fragile)

    AwaitingAccusation --> AwaitingReveal: accuse (seat 1..3)
    AwaitingAccusation --> AwaitingReveal: skipAccusation (after ACCUSE_DEADLINE)

    AwaitingReveal --> Finished: finalize (proof)

    Lobby --> Aborted: abort (after INACTIVITY_TIMEOUT)
    InProgress --> Aborted: abort (after INACTIVITY_TIMEOUT)
    AwaitingJumpResult --> Aborted: abort (after INACTIVITY_TIMEOUT)
    AwaitingAccusation --> Aborted: abort (after INACTIVITY_TIMEOUT)
    AwaitingReveal --> Aborted: abort (after INACTIVITY_TIMEOUT)

    Finished --> [*]
    Aborted --> [*]
```

Each state transition emits a typed event (`GameCreated`, `PlayerJoined`, `GameStarted`, `JumpSubmitted`, `JumpResolved`, `Accused`, `AccusationSkipped`, `Revealed`, `Finished`, `Aborted`, `Withdrawn`).

---

## 2. One row end-to-end

```mermaid
sequenceDiagram
    participant J as Jumper (seat 0)
    participant T as Teammates (seats 1-3)
    participant C as Shatter.sol
    participant K as KMS / Relayer

    Note over T: Each teammate owns 2 rows.<br/>Owner can privately decrypt pathRight[r].
    T->>C: submitAdvice(gameId, side)    (plaintext left/right/unsure)
    T->>C: submitAdvice(gameId, side)
    T->>C: submitAdvice(gameId, side)
    J->>C: jump(gameId, side)             (state → AwaitingJumpResult)
    Note over C: safe = side==1 ? pathRight[r] : !pathRight[r]<br/>FHE.makePubliclyDecryptable(safe)
    C-->>K: publishes handle for public decrypt
    K->>K: KMS signs the cleartext
    J->>K: publicDecrypt([handle])
    K-->>J: {cleartext, signatures, proof}
    J->>C: resolveJump(gameId, cleartexts, proof)
    Note over C: FHE.checkSignatures(...) reverts on bad proof.<br/>If safe → state → InProgress, currentRow++<br/>If fragile → state → AwaitingAccusation
    C-->>J: emits JumpResolved(gameId, row, side, safe)
```

### Reveal flow at the end

On crossing OR after `accuse` / `skipAccusation`, the contract marks every `pathRight[r]` and `imposterSeat` as publicly decryptable, then anyone can call `finalize`:

- Fetch cleartexts via the relayer SDK (`publicDecrypt`).
- Submit path + imposter + the proof to `finalize(...)`.
- `FHE.checkSignatures` verifies onchain, cleartexts are stored, payouts credit `balances`, state → `Finished`.

---

## 3. Frontend data flow

```mermaid
graph LR
    subgraph Browser
      LOBBY[Lobby page /]
      GAME[GameView /game/:id]
      TEAM[TeammatePanel]
      POV[JumperPOV + BridgeScene]
      RESULT[ResultOverlay + Verify + Replay]
      STORE[Zustand game store]
    end

    LOBBY -- create / join / practice --> CHAIN[(Shatter.sol on Sepolia)]
    LOBBY -- practice mode POST --> BOTS[/api/bots/join/]
    GAME -- 3s poll (viem readContract) --> CHAIN
    GAME -- POST every row while InProgress --> ADV[/api/bots/advise/]
    POV -- lazy relayer SDK --> KMS[Zama KMS + Relayer]
    POV -- resolveJump --> CHAIN
    TEAM -- lazy relayer SDK --> KMS
    TEAM -- userDecrypt handles --> KMS
    RESULT -- getContractEvents (JumpResolved, AdviceSubmitted, ...) --> CHAIN
    RESULT -- publicDecrypt --> KMS
    RESULT -- finalize / withdraw --> CHAIN

    STORE -. derived state .- POV
    STORE -. derived state .- TEAM
```

Key design choices:

- **State is the contract.** Everything the UI shows is read from onchain reads or emitted events. No off-chain database, no server session.
- **One signature per decrypt session.** `lib/decrypt.ts` caches an ephemeral keypair + EIP-712 signature in module scope so a teammate signs exactly once per visit.
- **Lazy-load the relayer SDK.** The ~3 MB WASM is dynamic-imported on first use (mobile addendum), with a visible status on the Reveal / Peek / Finalize buttons.
- **Polling, not subscriptions.** 3 s `setInterval` snapshot is enough for a 4-player turn-based game and avoids WebSocket reconnect complexity on mobile Safari.
- **Idempotent bot triggers.** `GameView` fires `/api/bots/advise` once per row; the route checks `getAdvice` first, so retries are safe.

---

## 4. Bot design

```mermaid
graph TD
    CLIENT[Lobby / GameView]
    JOIN[/api/bots/join/]
    ADVISE[/api/bots/advise/]
    LIB[app/api/bots/_lib.ts]
    BOT1[Bot 1 viem wallet] & BOT2[Bot 2 viem wallet] & BOT3[Bot 3 viem wallet]
    SDK[relayer-sdk/node]
    CHAIN[(Shatter on Sepolia)]

    CLIENT --> JOIN --> LIB
    CLIENT --> ADVISE --> LIB
    LIB -->|writeContract joinGame / submitAdvice| BOT1
    LIB -->|writeContract| BOT2
    LIB -->|writeContract| BOT3
    LIB -->|userDecrypt handle| SDK
    SDK --> CHAIN
    BOT1 --> CHAIN
    BOT2 --> CHAIN
    BOT3 --> CHAIN
```

- **Three burner wallets** on Sepolia (`BOT_KEY_1..3`), funded via `scripts/fund-bots.ts`. The contract has no notion of bots; they are ordinary players.
- **Honest policy:** on an owned row, advise the true safe side; on a non-owned row, 70 % "not sure", 30 % random.
- **Imposter policy:** on an owned row, advise the wrong side 75 % of the time, honest otherwise (so lies are not constant). On non-owned rows, behave like an honest bot.
- **Session cache:** each bot's EIP-712 signature + ephemeral keypair is kept in-process so the first row pays the signing cost and the next five rows are instant.
- **Idempotency:** `/api/bots/join` skips already-seated addresses; `/api/bots/advise` skips bots whose advice is already recorded for the current row. Safe to retry on timeouts.
- **Thinking delay:** 1.5 – 4 s random pause before submitting, so bots feel like humans and the UX isn't jarring.

---

## 5. What is deliberately left out

Per SPEC §15: real-money mainnet deployment, accounts or databases, off-chain game servers beyond the bot routes, admin panel, NFTs, custom 3D models, voice chat. Stretch goals in §14 (cUSDT stakes, rotating jumpers, Three.js realism) are deferred until after M6 is stable.
