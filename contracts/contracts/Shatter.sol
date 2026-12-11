// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint8, externalEbool} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title Shatter: a glass bridge crossed by four players. Nobody is dealt a role: whoever
///        bluffs (calls a pane they never saw) or lies (calls their own pane wrong) is an imposter.
/// @notice The bridge, who saw which steps, every jump and who bluffed stay encrypted. Only each
///         step's result (who fell, which side held) and finally the imposters are revealed, each
///         with a KMS proof checked here. A wrong call is public the moment its step lands; a
///         lucky bluff only shows at the end.
contract Shatter is ZamaMultiChainConfig {
    uint8 public constant SEATS = 4;
    uint8 public constant STEPS = 8;
    uint8 public constant LEFT = 0;
    uint8 public constant RIGHT = 1;
    uint8 public constant QUIET = 2;
    uint8 public constant NO_CALL = 3;
    uint64 public constant TURN = 120;

    enum Stage {
        Lobby,
        Playing,
        Revealing,
        Done
    }

    enum Winner {
        None,
        Crew,
        Imposter
    }

    struct Room {
        Stage stage;
        uint8 step;
        uint8 aliveMask;
        uint8 humanMask;
        uint8 jumpedMask;
        /// Revealed at the end: everyone who bluffed or lied (bit per seat). Zero means a fair crossing.
        uint8 imposters;
        /// Players whose public call turned out wrong, known as soon as the step lands.
        uint8 liedMask;
        Winner winner;
        uint64 deadline;
        address[4] players;
        uint8[4] calls;
        /// Bit s is the safe side of step s (1 = right).
        euint8 layout;
        /// Seats whose bot will lie on its own pane, if a bot plays them. Never revealed.
        euint8 liars;
        /// Who bluffed, or (for bots) lied: the hidden half of the imposter verdict.
        euint8 cheats;
        /// Per seat: pair (bits 0-1), safe sides of that pair (bits 2-3).
        euint8[4] info;
        ebool[4] jumps;
        /// Bots shout like players do: QUIET, or the side they claim. Publicly decryptable.
        euint8[4] botCalls;
        /// Pending step result: who fell (bits 0-3) and the safe side (bit 4).
        euint8 result;
    }

    uint256 public roomCount;
    mapping(uint256 => Room) private _rooms;

    event RoomCreated(uint256 indexed room, address indexed host);
    event Joined(uint256 indexed room, uint8 seat, address indexed player);
    event Left(uint256 indexed room, uint8 seat, address indexed player);
    event Started(uint256 indexed room, uint8 humanMask);
    event StepOpened(uint256 indexed room, uint8 step, uint64 deadline);
    event Called(uint256 indexed room, uint8 step, uint8 seat, uint8 side);
    event Jumped(uint256 indexed room, uint8 step, uint8 seat);
    event StepPending(uint256 indexed room, uint8 step, bytes32 result);
    event StepResolved(uint256 indexed room, uint8 step, uint8 safe, uint8 fellMask);
    event Finished(uint256 indexed room, uint8 imposters, Winner winner, uint8 survivors);

    error NotInRoom();
    error WrongStage();
    error RoomFull();
    error NotHost();
    error AlreadyJumped();
    error AlreadyCalled();
    error BadSide();
    error TooEarly();
    error Out();

    // ---- Rooms ----

    function createRoom() public returns (uint256 id) {
        id = ++roomCount;
        Room storage r = _rooms[id];
        r.players[0] = msg.sender;
        r.humanMask = 1;
        emit RoomCreated(id, msg.sender);
        emit Joined(id, 0, msg.sender);
    }

    function join(uint256 id) external {
        Room storage r = _rooms[id];
        if (r.stage != Stage.Lobby || r.players[0] == address(0)) revert WrongStage();
        if (r.players[0] == msg.sender) return;
        for (uint8 i = 1; i < SEATS; i++) {
            if (r.players[i] == msg.sender) return;
            if (r.players[i] == address(0)) {
                r.players[i] = msg.sender;
                r.humanMask |= uint8(1 << i);
                emit Joined(id, i, msg.sender);
                return;
            }
        }
        revert RoomFull();
    }

    /// @notice Leaves a room. In the lobby the seat opens again (a leaving host hands over to the
    ///         next player, or closes an empty room). Mid-match a bot takes over the seat, with its
    ///         pair and role, so nobody else's game stalls.
    function leave(uint256 id) external {
        Room storage r = _rooms[id];
        if (r.stage == Stage.Done) revert WrongStage();
        uint8 seat = _seatOf(r, msg.sender);
        emit Left(id, seat, msg.sender);

        if (r.stage == Stage.Lobby) {
            r.players[seat] = address(0);
            r.humanMask &= ~uint8(1 << seat);
            if (seat != 0) return;
            for (uint8 i = 1; i < SEATS; i++) {
                address next = r.players[i];
                if (next == address(0)) continue;
                r.players[0] = next;
                r.players[i] = address(0);
                r.humanMask = (r.humanMask & ~uint8(1 << i)) | 1;
                emit Left(id, i, next);
                emit Joined(id, 0, next);
                return;
            }
            return;
        }

        r.humanMask &= ~uint8(1 << seat);
        // Everyone still playing has jumped already: the step lands now.
        uint8 waiting = r.humanMask & r.aliveMask;
        if (r.stage == Stage.Playing && r.jumpedMask & waiting == waiting) _resolve(r, id);
    }

    /// @notice Starts the match; empty seats are played by the contract.
    function start(uint256 id) public {
        Room storage r = _rooms[id];
        if (r.players[0] != msg.sender) revert NotHost();
        if (r.stage != Stage.Lobby) revert WrongStage();
        r.stage = Stage.Playing;
        r.aliveMask = 0x0f;
        _deal(r, id);
        emit Started(id, r.humanMask);
        _openStep(r, id);
        euint8 none;
        _prepareBotCalls(r, 0, none);
    }

    /// @notice One transaction to a solo match against three contract-run players.
    function playSolo() external returns (uint256 id) {
        id = createRoom();
        start(id);
    }

    // ---- Playing ----

    /// @notice Shout a side for the current step, or say you'll stay quiet. Calls are public.
    function call(uint256 id, uint8 side) public {
        Room storage r = _rooms[id];
        uint8 seat = _livingSeat(r);
        if (r.stage != Stage.Playing) revert WrongStage();
        if (side > QUIET) revert BadSide();
        if (r.calls[seat] != NO_CALL) revert AlreadyCalled();
        r.calls[seat] = side;
        emit Called(id, r.step, seat, side);
        // Calling a pane you never saw is a bluff, even if it turns out right.
        if (side != QUIET) {
            ebool bluff = FHE.ne(FHE.and(r.info[seat], 3), r.step / 2);
            r.cheats = FHE.select(bluff, FHE.or(r.cheats, uint8(1 << seat)), r.cheats);
            FHE.allowThis(r.cheats);
        }
    }

    /// @notice Jump in secret. Optionally calls first (pass NO_CALL to skip).
    ///         Carries the previous step's result and proof when it hasn't been posted yet, so a
    ///         step costs one transaction. The last living player to jump resolves the step.
    function jump(uint256 id, uint8 callSide, externalEbool encRight, bytes calldata proof, bytes calldata prevClear, bytes calldata prevProof) external {
        Room storage r = _rooms[id];
        if (r.stage == Stage.Revealing) _applyReveal(r, id, prevClear, prevProof);
        uint8 seat = _livingSeat(r);
        if (r.stage != Stage.Playing) revert WrongStage();
        if (r.jumpedMask & (1 << seat) != 0) revert AlreadyJumped();
        if (callSide != NO_CALL && r.calls[seat] == NO_CALL) call(id, callSide);

        r.jumps[seat] = FHE.fromExternal(encRight, proof);
        FHE.allowThis(r.jumps[seat]);
        r.jumpedMask |= uint8(1 << seat);
        emit Jumped(id, r.step, seat);

        uint8 waiting = r.humanMask & r.aliveMask;
        if (r.jumpedMask & waiting == waiting) _resolve(r, id);
    }

    /// @notice Anyone may resolve a step once its time is up; missing jumps land at random.
    function resolve(uint256 id) external {
        Room storage r = _rooms[id];
        if (r.stage != Stage.Playing) revert WrongStage();
        if (block.timestamp < r.deadline) revert TooEarly();
        _resolve(r, id);
    }

    /// @notice Publishes a step's result with the KMS proof for the pending handle.
    function reveal(uint256 id, bytes calldata cleartexts, bytes calldata proof) external {
        Room storage r = _rooms[id];
        if (r.stage != Stage.Revealing) revert WrongStage();
        _applyReveal(r, id, cleartexts, proof);
    }

    /// @notice Settles the match: the last step's result and who bluffed, verified in one proof.
    ///         If everyone fell before the last step, only the bluffs are left to prove.
    function finish(uint256 id, bytes calldata cleartexts, bytes calldata proof) external {
        Room storage r = _rooms[id];
        if (r.stage != Stage.Revealing) revert WrongStage();
        if (r.aliveMask == 0) return _finishEmpty(r, id, cleartexts, proof);
        if (r.step != STEPS - 1) revert WrongStage();
        bytes32[] memory handles = new bytes32[](2);
        handles[0] = FHE.toBytes32(r.result);
        handles[1] = FHE.toBytes32(r.cheats);
        FHE.checkSignatures(handles, cleartexts, proof);
        (uint8 clear, uint8 cheats) = abi.decode(cleartexts, (uint8, uint8));

        uint8 fell = clear & r.aliveMask & 0x0f;
        uint8 safe = (clear >> 4) & 1;
        r.aliveMask &= ~fell;
        _markLies(r, safe);
        emit StepResolved(id, r.step, safe, fell);
        _settle(r, id, cheats);
    }

    /// @dev Imposters are everyone who bluffed or lied. They win if one of them crosses with at
    ///      most one honest player beside them; otherwise the honest players who crossed share it.
    function _settle(Room storage r, uint256 id, uint8 cheats) private {
        uint8 imps = (cheats | r.liedMask) & 0x0f;
        uint8 honest = _count(r.aliveMask & ~imps);
        bool impCrossed = r.aliveMask & imps != 0;
        r.imposters = imps;
        r.winner = impCrossed && honest < 2 ? Winner.Imposter : honest > 0 ? Winner.Crew : Winner.None;
        r.stage = Stage.Done;
        emit Finished(id, imps, r.winner, r.aliveMask);
    }

    /// @dev A public call that turned out wrong is a lie or a failed bluff: either way, an imposter.
    function _markLies(Room storage r, uint8 safe) private {
        for (uint8 i = 0; i < SEATS; i++) {
            uint8 c = r.calls[i];
            if (c <= RIGHT && c != safe) r.liedMask |= uint8(1 << i);
        }
    }

    function _finishEmpty(Room storage r, uint256 id, bytes calldata cleartexts, bytes calldata proof) private {
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = FHE.toBytes32(r.cheats);
        FHE.checkSignatures(handles, cleartexts, proof);
        _settle(r, id, abi.decode(cleartexts, (uint8)));
    }

    function _applyReveal(Room storage r, uint256 id, bytes calldata cleartexts, bytes calldata proof) private {
        // Nobody left: the match waits for `finish`, and this proof can't be replayed.
        if (r.step == STEPS - 1 || r.aliveMask == 0) revert WrongStage();
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = FHE.toBytes32(r.result);
        FHE.checkSignatures(handles, cleartexts, proof);
        uint8 clear = abi.decode(cleartexts, (uint8));

        uint8 fell = clear & r.aliveMask & 0x0f;
        uint8 safe = (clear >> 4) & 1;
        r.aliveMask &= ~fell;
        _markLies(r, safe);
        emit StepResolved(id, r.step, safe, fell);

        // Everyone fell: there is nothing left to cross, so the bluffs can be revealed now.
        if (r.aliveMask == 0) {
            FHE.makePubliclyDecryptable(r.cheats);
            return;
        }

        r.step++;
        r.stage = Stage.Playing;
        _openStep(r, id);
        // With nobody left to jump, the bots cross on the next reveal without waiting for the timer.
        if (r.humanMask & r.aliveMask == 0) _resolve(r, id);
    }

    // ---- Views ----

    function room(uint256 id)
        external
        view
        returns (
            Stage stage,
            uint8 step,
            uint8 aliveMask,
            uint8 humanMask,
            uint8 jumpedMask,
            uint64 deadline,
            address[4] memory players,
            uint8[4] memory calls,
            uint8 imposters,
            Winner winner
        )
    {
        Room storage r = _rooms[id];
        return (r.stage, r.step, r.aliveMask, r.humanMask, r.jumpedMask, r.deadline, r.players, r.calls, r.imposters, r.winner);
    }

    /// @notice Your encrypted panes; only your address can decrypt it.
    function infoOf(uint256 id, uint8 seat) external view returns (euint8) {
        return _rooms[id].info[seat];
    }

    function botCalls(uint256 id) external view returns (euint8[4] memory) {
        return _rooms[id].botCalls;
    }

    function pendingResult(uint256 id) external view returns (euint8) {
        return _rooms[id].result;
    }

    /// @notice Players whose public call has already turned out wrong.
    function wrongCalls(uint256 id) external view returns (uint8) {
        return _rooms[id].liedMask;
    }

    /// @notice Who bluffed: decryptable by anyone once the match is over.
    function cheatsHandle(uint256 id) external view returns (euint8) {
        return _rooms[id].cheats;
    }

    // ---- Internals ----

    function _deal(Room storage r, uint256) private {
        r.layout = FHE.randEuint8();
        FHE.allowThis(r.layout);
        // About one bot in four plans to lie; a match can have several imposters, or none.
        r.liars = FHE.and(FHE.and(FHE.randEuint8(), FHE.randEuint8()), 0x0f);
        FHE.allowThis(r.liars);
        r.cheats = FHE.asEuint8(0);
        FHE.allowThis(r.cheats);
        euint8 offset = FHE.randEuint8(SEATS);

        for (uint8 seat = 0; seat < SEATS; seat++) {
            euint8 pair = FHE.and(FHE.add(offset, seat), 3);
            euint8 sides = FHE.and(FHE.shr(r.layout, FHE.shl(pair, 1)), 3);
            euint8 info = FHE.or(pair, FHE.shl(sides, 2));
            FHE.allowThis(info);
            if (r.humanMask & (1 << seat) != 0) FHE.allow(info, r.players[seat]);
            r.info[seat] = info;
        }
    }

    function _openStep(Room storage r, uint256 id) private {
        r.jumpedMask = 0;
        r.deadline = uint64(block.timestamp) + TURN;
        for (uint8 i = 0; i < SEATS; i++) r.calls[i] = NO_CALL;
        emit StepOpened(id, r.step, r.deadline);
    }

    /// @dev What each living bot will shout on `step`, ready before that step opens.
    ///      A bot calls the steps it saw; a lying bot lies on the second of its pair, which makes
    ///      it an imposter. `fell` marks bots that just fell (encrypted), who stay quiet.
    function _prepareBotCalls(Room storage r, uint8 step, euint8 fell) private {
        uint8 bots = ~r.humanMask & r.aliveMask & 0x0f;
        if (bots == 0) return;
        euint8 safe = FHE.and(FHE.shr(r.layout, step), 1);
        euint8 wrong = FHE.xor(safe, 1);
        for (uint8 seat = 0; seat < SEATS; seat++) {
            if (bots & (1 << seat) == 0) continue;
            euint8 side = safe;
            if (step % 2 == 1) side = FHE.select(FHE.ne(FHE.and(r.liars, uint8(1 << seat)), 0), wrong, safe);
            euint8 code = FHE.select(FHE.eq(FHE.and(r.info[seat], 3), step / 2), side, FHE.asEuint8(QUIET));
            if (FHE.isInitialized(fell)) code = FHE.select(FHE.ne(FHE.and(fell, uint8(1 << seat)), 0), FHE.asEuint8(QUIET), code);
            if (step % 2 == 1) {
                r.cheats = FHE.select(FHE.eq(code, wrong), FHE.or(r.cheats, uint8(1 << seat)), r.cheats);
                FHE.allowThis(r.cheats);
            }
            FHE.allowThis(code);
            FHE.makePubliclyDecryptable(code);
            r.botCalls[seat] = code;
        }
    }

    function _resolve(Room storage r, uint256 id) private {
        euint8 safe = _safeSide(r);
        ebool safeRight = FHE.eq(safe, RIGHT);
        euint8 out = FHE.shl(safe, 4);

        for (uint8 seat = 0; seat < SEATS; seat++) {
            uint8 bit = uint8(1 << seat);
            if (r.aliveMask & bit == 0) continue;
            ebool right;
            if (r.humanMask & bit == 0) right = _botJump(r, seat, safeRight);
            else if (r.jumpedMask & bit != 0) right = r.jumps[seat];
            else right = FHE.randEbool();
            out = FHE.or(out, FHE.shl(FHE.asEuint8(FHE.ne(right, safeRight)), seat));
        }

        r.result = out;
        FHE.allowThis(out);
        FHE.makePubliclyDecryptable(out);
        r.stage = Stage.Revealing;
        if (r.step + 1 < STEPS) _prepareBotCalls(r, r.step + 1, out);
        // The last step settles together with the bluffs, in one proof.
        else FHE.makePubliclyDecryptable(r.cheats);
        emit StepPending(id, r.step, FHE.toBytes32(out));
    }

    /// @dev A bot jumps where it knows; otherwise with the louder side among the other calls.
    function _botJump(Room storage r, uint8 seat, ebool safeRight) private returns (ebool) {
        uint8 plainRight;
        uint8 plainLeft;
        euint8 right = FHE.asEuint8(0);
        euint8 left = FHE.asEuint8(0);
        for (uint8 j = 0; j < SEATS; j++) {
            uint8 bit = uint8(1 << j);
            if (j == seat || r.aliveMask & bit == 0) continue;
            if (r.humanMask & bit != 0) {
                if (r.calls[j] == RIGHT) plainRight++;
                else if (r.calls[j] == LEFT) plainLeft++;
            } else if (FHE.isInitialized(r.botCalls[j])) {
                right = FHE.add(right, FHE.asEuint8(FHE.eq(r.botCalls[j], RIGHT)));
                left = FHE.add(left, FHE.asEuint8(FHE.eq(r.botCalls[j], LEFT)));
            }
        }
        right = FHE.add(right, plainRight);
        left = FHE.add(left, plainLeft);
        ebool follow = FHE.select(FHE.gt(right, left), FHE.asEbool(true), FHE.select(FHE.gt(left, right), FHE.asEbool(false), FHE.randEbool()));
        return FHE.select(_knows(r, seat), safeRight, follow);
    }

    function _safeSide(Room storage r) private returns (euint8) {
        return FHE.and(FHE.shr(r.layout, r.step), 1);
    }

    function _knows(Room storage r, uint8 seat) private returns (ebool) {
        return FHE.eq(FHE.and(r.info[seat], 3), r.step / 2);
    }

    function _livingSeat(Room storage r) private view returns (uint8) {
        uint8 i = _seatOf(r, msg.sender);
        if (r.aliveMask & (1 << i) == 0) revert Out();
        return i;
    }

    /// @dev Your seat, as long as you still hold it (a player who left mid-match has handed it to a bot).
    function _seatOf(Room storage r, address who) private view returns (uint8) {
        for (uint8 i = 0; i < SEATS; i++) {
            if (r.players[i] == who && r.humanMask & (1 << i) != 0) return i;
        }
        revert NotInRoom();
    }

    function _count(uint8 mask) private pure returns (uint8 n) {
        for (; mask != 0; mask &= mask - 1) n++;
    }
}
