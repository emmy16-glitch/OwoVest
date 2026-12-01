// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IOwoVaultDestination {
    function owner() external view returns (address);
    function principal() external view returns (uint256);
}

/// @title OwoSave — prefunded recurring savings schedule for OwoVest
/// @notice A schedule sends a fixed amount to an owner-controlled OwoVest vault
/// when due. Anyone may keep it, but the destination and amount cannot change.
/// The owner can cancel and recover all unspent prefunding at any time.
contract OwoSave {
    address public immutable owner;
    address public immutable destination;
    uint256 public immutable amountPerCycle;
    uint256 public immutable interval;
    uint256 public immutable endTime; // 0 = no end
    uint256 public nextRun;
    uint256 public cycleId;
    uint256 public executedCycles;
    uint256 public missedCycles;
    bool public paused;
    bool public cancelled;
    bool private locked;

    event ScheduleCreated(
        address indexed owner, address indexed destination, uint256 amountPerCycle, uint256 interval, uint256 firstRun
    );
    event CycleExecuted(uint256 indexed cycleId, uint256 amount, uint256 nextRun);
    event CycleMissed(uint256 indexed cycleId, uint256 amount, uint256 nextRun);
    event SchedulePaused(address indexed by);
    event ScheduleResumed(address indexed by);
    event Prefunded(address indexed payer, uint256 amount);
    event ScheduleCancelled(address indexed owner, uint256 refundedAmount);

    error NotOwner();
    error NotDue(uint256 now_, uint256 nextRun);
    error IsPaused();
    error ZeroAmount();
    error BadDestination();
    error WrongDestinationOwner();
    error BadEndTime();
    error AlreadyCancelled();
    error TransferFailed();
    error Reentrancy();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier nonReentrant() {
        if (locked) revert Reentrancy();
        locked = true;
        _;
        locked = false;
    }

    constructor(
        address _owner,
        address _destination,
        uint256 _amountPerCycle,
        uint256 _interval,
        uint256 _firstRun,
        uint256 _endTime
    ) {
        if (_owner == address(0)) revert NotOwner();
        if (_destination.code.length == 0 || _destination == address(this)) revert BadDestination();
        if (_amountPerCycle == 0 || _interval == 0) revert ZeroAmount();
        if (_firstRun < block.timestamp) revert NotDue(block.timestamp, _firstRun);
        if (_endTime != 0 && _endTime < _firstRun) revert BadEndTime();

        (bool ok, bytes memory result) =
            _destination.staticcall(abi.encodeWithSelector(IOwoVaultDestination.owner.selector));
        if (!ok || result.length < 32) revert BadDestination();
        if (abi.decode(result, (address)) != _owner) revert WrongDestinationOwner();

        // Require the destination to expose the shared OwoVault accounting
        // interface as well as an owner getter. This rejects arbitrary
        // contracts that only imitate owner() and would silently keep funds.
        (bool principalOk, bytes memory principalResult) =
            _destination.staticcall(abi.encodeWithSelector(IOwoVaultDestination.principal.selector));
        if (!principalOk || principalResult.length < 32) revert BadDestination();

        owner = _owner;
        destination = _destination;
        amountPerCycle = _amountPerCycle;
        interval = _interval;
        nextRun = _firstRun;
        endTime = _endTime;

        emit ScheduleCreated(_owner, _destination, _amountPerCycle, _interval, _firstRun);
    }

    /// @notice Anyone may add prefunding while the schedule remains active.
    function prefund() external payable {
        if (cancelled) revert AlreadyCancelled();
        if (msg.value == 0) revert ZeroAmount();
        emit Prefunded(msg.sender, msg.value);
    }

    /// @notice Keeper entry point. Each cycle is processed at most once.
    function executeCycle() external nonReentrant returns (bool executed) {
        if (cancelled) revert AlreadyCancelled();
        if (paused) revert IsPaused();
        if (block.timestamp < nextRun) revert NotDue(block.timestamp, nextRun);
        if (endTime != 0 && block.timestamp > endTime) revert NotDue(block.timestamp, endTime);

        uint256 thisCycle = cycleId;
        cycleId += 1;
        nextRun += interval;

        if (address(this).balance < amountPerCycle) {
            missedCycles += 1;
            emit CycleMissed(thisCycle, amountPerCycle, nextRun);
            return false;
        }

        (bool ok, ) = payable(destination).call{value: amountPerCycle}("");
        if (!ok) revert TransferFailed();

        executedCycles += 1;
        emit CycleExecuted(thisCycle, amountPerCycle, nextRun);
        return true;
    }

    function pause() external onlyOwner {
        if (cancelled) revert AlreadyCancelled();
        paused = true;
        emit SchedulePaused(msg.sender);
    }

    function resume() external onlyOwner {
        if (cancelled) revert AlreadyCancelled();
        paused = false;
        emit ScheduleResumed(msg.sender);
    }

    /// @notice Stop future cycles and return all remaining prefunding to the owner.
    function cancelAndRefund() external onlyOwner nonReentrant {
        if (cancelled) revert AlreadyCancelled();

        cancelled = true;
        uint256 refund = address(this).balance;
        if (refund > 0) {
            (bool ok, ) = payable(owner).call{value: refund}("");
            if (!ok) revert TransferFailed();
        }

        emit ScheduleCancelled(owner, refund);
    }

    function prefundedBalance() external view returns (uint256) {
        return address(this).balance;
    }

    receive() external payable {
        if (cancelled) revert AlreadyCancelled();
        if (msg.value == 0) revert ZeroAmount();
        emit Prefunded(msg.sender, msg.value);
    }
}
