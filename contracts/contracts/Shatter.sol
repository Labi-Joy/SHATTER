// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title  Shatter
/// @notice Confidential glass-bridge trust game. 4 seats: 1 jumper + 3 teammates,
///         one of the teammates is a secret imposter. 6 rows, each with one safe pane.
///         The safe path, the imposter identity, and per-seat imposter flags are
///         encrypted; only the owning seat can decrypt its own piece.
/// @dev    M1 scope: createGame, joinGame, startGame (randomness + ACL).
///         Gameplay (advice, jump, resolve, accuse, finalize, withdraw, abort)
///         ships in M2. Keep public surface narrow until then.
contract Shatter is ZamaEthereumConfig {
    uint8 public constant NUM_SEATS = 4;
    uint8 public constant NUM_ROWS = 6;
    uint8 public constant ROWS_PER_TEAMMATE = 2;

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
        uint64 createdAt;
        uint64 lastActionAt;
        ebool[NUM_ROWS] pathRight;
        euint8 imposterSeat;
        ebool[NUM_SEATS] isImposter;
    }

    uint256 private _nextGameId;
    mapping(uint256 => Game) private _games;

    event GameCreated(uint256 indexed gameId, address indexed creator, uint256 stake);
    event PlayerJoined(uint256 indexed gameId, address indexed player, uint8 seat);
    event GameStarted(uint256 indexed gameId, uint64 timestamp);

    error WrongStake();
    error GameFull();
    error AlreadyJoined();
    error NotEnoughPlayers();
    error WrongState();
    error UnknownGame();

    /// @notice Creates a new game. Caller takes seat 0 (the jumper) and pays `stake`.
    /// @param  stake Per-seat stake in wei. Zero means practice mode.
    /// @return gameId The id of the new game.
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

    /// @notice Joins the next free seat (1..3) of an existing game, paying `stake`.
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
    ///         for the safe path and imposter seat, and grants ACL per seat so that
    ///         each teammate can privately decrypt only their own two rows and their
    ///         own imposter flag. Seat 0 (the jumper) gets no decrypt access.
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

        // randEuint8(upperBound) requires power-of-two bounds in the current
        // library; draw a full byte and reduce mod 3 instead. Bias is 256 mod 3
        // = 1 extra occurrence of residue 0 per 256 draws (~0.4%); documented
        // in README and acceptable for a 3-seat choice.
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

    function getPlayers(uint256 gameId) external view returns (address[NUM_SEATS] memory) {
        return _games[gameId].players;
    }

    function getState(uint256 gameId) external view returns (State) {
        return _games[gameId].state;
    }

    function getStake(uint256 gameId) external view returns (uint256) {
        return _games[gameId].stake;
    }

    function getFilled(uint256 gameId) external view returns (uint8) {
        return _games[gameId].filled;
    }

    /// @notice Encrypted safe-side handle for one row of one game.
    ///         Only the owning teammate (per row) can decrypt it via the relayer SDK.
    function getPathHandle(uint256 gameId, uint8 row) external view returns (ebool) {
        return _games[gameId].pathRight[row];
    }

    /// @notice Encrypted "am I the imposter" flag for one seat. Only that seat's
    ///         player can decrypt it. Seat 0 has no flag (always zero handle).
    function getImposterFlag(uint256 gameId, uint8 seat) external view returns (ebool) {
        return _games[gameId].isImposter[seat];
    }

    function nextGameId() external view returns (uint256) {
        return _nextGameId;
    }
}
