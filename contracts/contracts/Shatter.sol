// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title  Shatter
/// @notice Confidential glass-bridge trust game. 4 seats: 1 jumper plus 3 teammates,
///         one teammate is a secret imposter. 6 rows, each with one safe pane.
///         The safe path, the imposter identity, and per-seat imposter flags are
///         encrypted; only the owning seat can decrypt its own piece until the end.
///         On accusation or crossing, the full path and imposter seat are marked
///         publicly decryptable so anyone can verify fairness.
contract Shatter is ZamaEthereumConfig {
    uint8 public constant NUM_SEATS = 4;
    uint8 public constant NUM_ROWS = 6;
    uint8 public constant ROWS_PER_TEAMMATE = 2;
    uint16 public constant IMPOSTER_BPS = 7000;
    uint16 public constant BPS_DENOM = 10000;
    uint64 public constant ACCUSE_DEADLINE = 5 minutes;
    uint64 public constant INACTIVITY_TIMEOUT = 1 hours;

    enum State {
        Lobby,
        InProgress,
        AwaitingJumpResult,
        AwaitingAccusation,
        AwaitingReveal,
        Finished,
        Aborted
    }

    struct Game {
        uint256 stake;
        address[NUM_SEATS] players;
        uint8 filled;
        State state;
        uint8 currentRow;
        uint8 lastJumpSide;
        uint8 accusedSeat; // 0 means not accused
        bool crossed;
        bool accusationSkipped;
        uint64 createdAt;
        uint64 lastActionAt;
        ebool[NUM_ROWS] pathRight;
        euint8 imposterSeat;
        ebool[NUM_SEATS] isImposter;
        bytes32 pendingSafeHandle;
        bool[NUM_ROWS] revealedPath;
        uint8 revealedImposterSeat;
        bool finalized;
    }

    uint256 private _nextGameId;
    mapping(uint256 => Game) private _games;
    mapping(address => uint256) public balances;

    // advice[gameId][row][seat] = 1..3 where 1=left, 2=right, 3=not sure; 0 means not submitted.
    mapping(uint256 => mapping(uint8 => mapping(uint8 => uint8))) private _advice;

    event GameCreated(uint256 indexed gameId, address indexed creator, uint256 stake);
    event PlayerJoined(uint256 indexed gameId, address indexed player, uint8 seat);
    event GameStarted(uint256 indexed gameId, uint64 timestamp);
    event AdviceSubmitted(uint256 indexed gameId, uint8 row, uint8 seat, uint8 side);
    event JumpSubmitted(uint256 indexed gameId, uint8 row, uint8 side);
    event JumpResolved(uint256 indexed gameId, uint8 row, uint8 side, bool safe);
    event Accused(uint256 indexed gameId, uint8 seat);
    event AccusationSkipped(uint256 indexed gameId);
    event Revealed(uint256 indexed gameId, bool[NUM_ROWS] path, uint8 imposterSeat);
    event Finished(uint256 indexed gameId, uint8 outcome, uint256 pot);
    event Aborted(uint256 indexed gameId);
    event Withdrawn(address indexed to, uint256 amount);

    error WrongStake();
    error GameFull();
    error AlreadyJoined();
    error NotEnoughPlayers();
    error WrongState();
    error UnknownGame();
    error NotJumper();
    error NotTeammate();
    error InvalidSide();
    error InvalidAdvice();
    error AlreadyAdvised();
    error InvalidAccusation();
    error DeadlineNotReached();
    error AlreadyFinalized();
    error NothingToWithdraw();
    error TimeoutNotReached();

    /// @notice Creates a new game. Caller takes seat 0 (the jumper) and pays stake.
    function createGame(uint256 stake) external payable returns (uint256 gameId) {
        if (msg.value != stake) revert WrongStake();
        gameId = ++_nextGameId;
        Game storage g = _games[gameId];
        g.stake = stake;
        g.players[0] = msg.sender;
        g.filled = 1;
        g.state = State.Lobby;
        g.createdAt = uint64(block.timestamp);
        g.lastActionAt = uint64(block.timestamp);
        emit GameCreated(gameId, msg.sender, stake);
        emit PlayerJoined(gameId, msg.sender, 0);
    }

    /// @notice Joins the next free seat (1..3) of an existing game, paying stake.
    function joinGame(uint256 gameId) external payable {
        Game storage g = _games[gameId];
        if (g.filled == 0) revert UnknownGame();
        if (g.state != State.Lobby) revert WrongState();
        if (msg.value != g.stake) revert WrongStake();
        if (g.filled >= NUM_SEATS) revert GameFull();
        for (uint8 i = 0; i < g.filled; i++) {
            if (g.players[i] == msg.sender) revert AlreadyJoined();
        }
        uint8 seat = g.filled;
        g.players[seat] = msg.sender;
        g.filled = seat + 1;
        g.lastActionAt = uint64(block.timestamp);
        emit PlayerJoined(gameId, msg.sender, seat);
    }

    /// @notice Starts the game once all 4 seats are filled. Draws encrypted randomness
    ///         for the safe path and imposter seat, and grants ACL per seat.
    function startGame(uint256 gameId) external {
        Game storage g = _games[gameId];
        if (g.filled == 0) revert UnknownGame();
        if (g.state != State.Lobby) revert WrongState();
        if (g.filled < NUM_SEATS) revert NotEnoughPlayers();

        for (uint8 r = 0; r < NUM_ROWS; r++) {
            ebool p = FHE.randEbool();
            g.pathRight[r] = p;
            FHE.allowThis(p);
            address owner = g.players[1 + (r / ROWS_PER_TEAMMATE)];
            FHE.allow(p, owner);
        }

        // randEuint8(upperBound) requires a power-of-two bound; draw a full byte
        // and reduce mod 3. 256 mod 3 = 1 so residue 0 is 1 in 256 more likely
        // (~0.4% bias), documented in the README.
        euint8 randByte = FHE.randEuint8();
        euint8 seatIdx = FHE.rem(randByte, uint8(3));
        euint8 imposter = FHE.add(seatIdx, uint8(1));
        g.imposterSeat = imposter;
        FHE.allowThis(imposter);

        for (uint8 s = 1; s < NUM_SEATS; s++) {
            ebool flag = FHE.eq(imposter, uint8(s));
            g.isImposter[s] = flag;
            FHE.allowThis(flag);
            FHE.allow(flag, g.players[s]);
        }

        g.state = State.InProgress;
        g.currentRow = 0;
        g.lastActionAt = uint64(block.timestamp);
        emit GameStarted(gameId, uint64(block.timestamp));
    }

    /// @notice Teammate (seat 1..3) submits plaintext advice for the current row.
    /// @param  side 0 for left, 1 for right, 2 for not sure.
    function submitAdvice(uint256 gameId, uint8 side) external {
        Game storage g = _games[gameId];
        if (g.state != State.InProgress) revert WrongState();
        if (side > 2) revert InvalidAdvice();
        uint8 seat = _seatOf(g, msg.sender);
        if (seat == 0 || seat >= NUM_SEATS) revert NotTeammate();
        if (_advice[gameId][g.currentRow][seat] != 0) revert AlreadyAdvised();
        _advice[gameId][g.currentRow][seat] = side + 1;
        g.lastActionAt = uint64(block.timestamp);
        emit AdviceSubmitted(gameId, g.currentRow, seat, side);
    }

    /// @notice Jumper jumps left (0) or right (1). The contract computes an
    ///         encrypted "was the jump safe" boolean and marks it publicly
    ///         decryptable so anyone can fetch the cleartext from the relayer
    ///         and submit it to resolveJump.
    function jump(uint256 gameId, uint8 side) external {
        Game storage g = _games[gameId];
        if (g.state != State.InProgress) revert WrongState();
        if (msg.sender != g.players[0]) revert NotJumper();
        if (side > 1) revert InvalidSide();

        ebool pr = g.pathRight[g.currentRow];
        ebool safe = side == 1 ? pr : FHE.not(pr);
        FHE.allowThis(safe);
        FHE.makePubliclyDecryptable(safe);
        g.pendingSafeHandle = ebool.unwrap(safe);
        g.lastJumpSide = side;
        g.state = State.AwaitingJumpResult;
        g.lastActionAt = uint64(block.timestamp);
        emit JumpSubmitted(gameId, g.currentRow, side);
    }

    /// @notice Anyone may call to resolve the pending jump by submitting the
    ///         cleartext (abi.encoded as a single bool) and the KMS proof.
    ///         Reverts on bad proof via FHE.checkSignatures.
    function resolveJump(uint256 gameId, bytes memory cleartexts, bytes memory proof) external {
        Game storage g = _games[gameId];
        if (g.state != State.AwaitingJumpResult) revert WrongState();

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = g.pendingSafeHandle;
        FHE.checkSignatures(handles, cleartexts, proof);
        bool safe = abi.decode(cleartexts, (bool));

        emit JumpResolved(gameId, g.currentRow, g.lastJumpSide, safe);
        g.lastActionAt = uint64(block.timestamp);

        if (safe) {
            if (g.currentRow + 1 == NUM_ROWS) {
                g.crossed = true;
                _enterReveal(g);
            } else {
                g.currentRow = g.currentRow + 1;
                g.state = State.InProgress;
            }
        } else {
            g.state = State.AwaitingAccusation;
        }
    }

    /// @notice After a fall, jumper accuses one teammate (1..3) of being the imposter.
    ///         Triggers the public reveal. Accused seat is stored for finalize.
    function accuse(uint256 gameId, uint8 seat) external {
        Game storage g = _games[gameId];
        if (g.state != State.AwaitingAccusation) revert WrongState();
        if (msg.sender != g.players[0]) revert NotJumper();
        if (seat < 1 || seat >= NUM_SEATS) revert InvalidAccusation();
        g.accusedSeat = seat;
        _enterReveal(g);
        emit Accused(gameId, seat);
    }

    /// @notice If the jumper does not accuse within ACCUSE_DEADLINE after falling,
    ///         anyone may skip the accusation. Treated as a wrong accusation in payout.
    function skipAccusation(uint256 gameId) external {
        Game storage g = _games[gameId];
        if (g.state != State.AwaitingAccusation) revert WrongState();
        if (block.timestamp < uint256(g.lastActionAt) + ACCUSE_DEADLINE) revert DeadlineNotReached();
        g.accusationSkipped = true;
        _enterReveal(g);
        emit AccusationSkipped(gameId);
    }

    function _enterReveal(Game storage g) private {
        for (uint8 r = 0; r < NUM_ROWS; r++) {
            FHE.makePubliclyDecryptable(g.pathRight[r]);
        }
        FHE.makePubliclyDecryptable(g.imposterSeat);
        g.state = State.AwaitingReveal;
        g.lastActionAt = uint64(block.timestamp);
    }

    /// @notice Anyone may finalize by submitting cleartexts for all 6 path bits
    ///         and the imposter seat, along with the KMS proof. Reverts on bad
    ///         proof. Stores the reveal, computes payouts, credits balances.
    function finalize(
        uint256 gameId,
        bool[NUM_ROWS] calldata pathClear,
        uint8 imposterClear,
        bytes calldata cleartexts,
        bytes calldata proof
    ) external {
        Game storage g = _games[gameId];
        if (g.state != State.AwaitingReveal) revert WrongState();
        if (g.finalized) revert AlreadyFinalized();
        if (imposterClear < 1 || imposterClear >= NUM_SEATS) revert InvalidAccusation();

        _verifyFinalize(g, pathClear, imposterClear, cleartexts, proof);

        for (uint8 r = 0; r < NUM_ROWS; r++) g.revealedPath[r] = pathClear[r];
        g.revealedImposterSeat = imposterClear;
        g.finalized = true;

        uint8 outcome = _award(g, imposterClear);

        g.state = State.Finished;
        g.lastActionAt = uint64(block.timestamp);

        emit Revealed(gameId, pathClear, imposterClear);
        emit Finished(gameId, outcome, g.stake * NUM_SEATS);
    }

    function _verifyFinalize(
        Game storage g,
        bool[NUM_ROWS] calldata pathClear,
        uint8 imposterClear,
        bytes calldata cleartexts,
        bytes calldata proof
    ) private {
        bytes32[] memory handles = new bytes32[](NUM_ROWS + 1);
        for (uint8 r = 0; r < NUM_ROWS; r++) {
            handles[r] = ebool.unwrap(g.pathRight[r]);
        }
        handles[NUM_ROWS] = euint8.unwrap(g.imposterSeat);
        FHE.checkSignatures(handles, cleartexts, proof);

        bytes memory expected = abi.encode(
            pathClear[0], pathClear[1], pathClear[2],
            pathClear[3], pathClear[4], pathClear[5],
            imposterClear
        );
        require(keccak256(cleartexts) == keccak256(expected), "cleartexts mismatch");
    }

    /// @dev Awards per SPEC section 3. Returns an outcome tag:
    ///      0 = crossed, 1 = fell+correct, 2 = fell+wrong (or skipped).
    function _award(Game storage g, uint8 imp) private returns (uint8 outcome) {
        uint256 pot = g.stake * NUM_SEATS;
        if (pot == 0) {
            return g.crossed ? 0 : ((!g.accusationSkipped && g.accusedSeat == imp) ? 1 : 2);
        }

        if (g.crossed) {
            outcome = 0;
            uint256 each = pot / 3;
            uint256 dust = pot - each * 3;
            // Jumper + 2 honest teammates split. Imposter gets 0.
            balances[g.players[0]] += each + dust; // jumper is the first paid seat
            for (uint8 s = 1; s < NUM_SEATS; s++) {
                if (s != imp) balances[g.players[s]] += each;
            }
        } else if (!g.accusationSkipped && g.accusedSeat == imp) {
            outcome = 1;
            // Jumper gets stake back. Imposter 0. The two honest teammates split the rest.
            balances[g.players[0]] += g.stake;
            uint256 rest = pot - g.stake;
            uint256 each = rest / 2;
            uint256 dust = rest - each * 2;
            bool firstPaid = false;
            for (uint8 s = 1; s < NUM_SEATS; s++) {
                if (s == imp) continue;
                uint256 share = each + (firstPaid ? 0 : dust);
                balances[g.players[s]] += share;
                firstPaid = true;
            }
        } else {
            outcome = 2;
            uint256 impShare = (pot * IMPOSTER_BPS) / BPS_DENOM;
            uint256 honestPool = pot - impShare;
            uint256 each = honestPool / 2;
            uint256 dust = honestPool - each * 2;
            balances[g.players[imp]] += impShare;
            bool firstPaid = false;
            for (uint8 s = 1; s < NUM_SEATS; s++) {
                if (s == imp) continue;
                uint256 share = each + (firstPaid ? 0 : dust);
                balances[g.players[s]] += share;
                firstPaid = true;
            }
        }
    }

    /// @notice Pull payment. Caller withdraws their credited balance.
    function withdraw() external {
        uint256 amount = balances[msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        balances[msg.sender] = 0;
        (bool ok, ) = msg.sender.call{value: amount}("");
        require(ok, "transfer failed");
        emit Withdrawn(msg.sender, amount);
    }

    /// @notice If a game is stuck past INACTIVITY_TIMEOUT and not finished, anyone
    ///         may abort it. Each seated player gets their stake refunded to balances.
    function abort(uint256 gameId) external {
        Game storage g = _games[gameId];
        if (g.filled == 0) revert UnknownGame();
        if (g.state == State.Finished || g.state == State.Aborted) revert WrongState();
        if (block.timestamp < uint256(g.lastActionAt) + INACTIVITY_TIMEOUT) revert TimeoutNotReached();
        for (uint8 s = 0; s < g.filled; s++) {
            balances[g.players[s]] += g.stake;
        }
        g.state = State.Aborted;
        g.lastActionAt = uint64(block.timestamp);
        emit Aborted(gameId);
    }

    function _seatOf(Game storage g, address a) private view returns (uint8) {
        for (uint8 s = 0; s < g.filled; s++) {
            if (g.players[s] == a) return s;
        }
        return type(uint8).max;
    }

    // ---------- Views ----------

    /// @notice Seats 0..3 for a game. Seat 0 is the jumper.
    function getPlayers(uint256 gameId) external view returns (address[NUM_SEATS] memory) {
        return _games[gameId].players;
    }

    /// @notice Current state of the game (see the State enum).
    function getState(uint256 gameId) external view returns (State) {
        return _games[gameId].state;
    }

    /// @notice Per-seat stake set at creation, in wei.
    function getStake(uint256 gameId) external view returns (uint256) {
        return _games[gameId].stake;
    }

    /// @notice How many seats are currently filled (1..4).
    function getFilled(uint256 gameId) external view returns (uint8) {
        return _games[gameId].filled;
    }

    /// @notice Current row (0..5) the jumper must cross.
    function getCurrentRow(uint256 gameId) external view returns (uint8) {
        return _games[gameId].currentRow;
    }

    /// @notice Advice from a single seat for a single row.
    /// @return 0 = left, 1 = right, 2 = not sure, 255 = not submitted.
    function getAdvice(uint256 gameId, uint8 row, uint8 seat) external view returns (uint8) {
        uint8 v = _advice[gameId][row][seat];
        return v == 0 ? type(uint8).max : v - 1;
    }

    /// @notice Encrypted safe-side handle for one row. Only the owning teammate
    ///         has ACL to decrypt it via the relayer SDK; after accusation or
    ///         crossing it is also publicly decryptable.
    function getPathHandle(uint256 gameId, uint8 row) external view returns (ebool) {
        return _games[gameId].pathRight[row];
    }

    /// @notice Encrypted "am I the imposter" flag for a seat. Only that seat's
    ///         player has ACL. Seat 0 is always the zero handle.
    function getImposterFlag(uint256 gameId, uint8 seat) external view returns (ebool) {
        return _games[gameId].isImposter[seat];
    }

    /// @notice Handle of the encrypted "was the last jump safe" boolean.
    ///         Zero until a jump is submitted; made publicly decryptable by `jump`.
    function getPendingSafeHandle(uint256 gameId) external view returns (bytes32) {
        return _games[gameId].pendingSafeHandle;
    }

    /// @notice Handle of the encrypted imposter seat (euint8 in {1,2,3}).
    ///         Made publicly decryptable by `_enterReveal` at the end of the round.
    function getImposterSeatHandle(uint256 gameId) external view returns (euint8) {
        return _games[gameId].imposterSeat;
    }

    /// @notice Cleartext safe path per row, populated by `finalize`.
    function getRevealedPath(uint256 gameId) external view returns (bool[NUM_ROWS] memory) {
        return _games[gameId].revealedPath;
    }

    /// @notice Cleartext imposter seat (1..3), populated by `finalize`.
    function getRevealedImposterSeat(uint256 gameId) external view returns (uint8) {
        return _games[gameId].revealedImposterSeat;
    }

    /// @notice Seat the jumper accused (1..3), or 0 if no accusation was made.
    function getAccusedSeat(uint256 gameId) external view returns (uint8) {
        return _games[gameId].accusedSeat;
    }

    /// @notice True once the jumper has crossed every row.
    function isCrossed(uint256 gameId) external view returns (bool) {
        return _games[gameId].crossed;
    }

    /// @notice True once `finalize` has been called successfully.
    function isFinalized(uint256 gameId) external view returns (bool) {
        return _games[gameId].finalized;
    }

    /// @notice Id of the most recently created game. Next id is this + 1.
    function nextGameId() external view returns (uint256) {
        return _nextGameId;
    }
}
