// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title OwoSave — prefunded recurring savings schedule for OwoVest
/// @notice The owner prefunds this contract with QOR. A schedule moves a
/// fixed amount per cycle into a destination vault (an address that accepts
/// QOR, e.g. an OwoLock / OwoGoal / OwoFlex vault) when the cycle is due.
/// A keeper (anyone) may call executeCycle, but the keeper CANNOT change
/// the amount, destination, frequency or end date, cannot withdraw to
/// itself, cannot execute a cycle twice, and cannot execute before it is due.
/// A paused schedule never executes. A cycle with insufficient prefund is
/// recorded as missed (no debt, no catch-up charge) and the schedule moves on.
contract OwoSave {
    address public immutable owner;
    address public immutable destination;
    uint256 public immutable amountPerCycle;
    uint256 public immutable interval;
    uint256 public immutable endTime; // 0 = no end
    uint256 public nextRun;
    uint256 public cycleId; // number of cycles already processed
    uint256 public executedCycles;
    uint256 public missedCycles;
    bool public paused;
    bool private locked;

    event ScheduleCreated(
        address indexed owner, address indexed destination, uint256 amountPerCycle, uint256 interval, uint256 firstRun
    );
    event CycleExecuted(uint256 indexed cycleId, uint256 amount, uint256 nextRun);
    event CycleMissed(uint256 indexed cycleId, uint256 amount, uint256 nextRun);
    event SchedulePaused(address indexed by);
    event ScheduleResumed(address indexed by);
    event Prefunded(address indexed payer, uint256 amount);

    error NotOwner();
    error NotDue(uint256 now_, uint256 nextRun);
    error IsPaused();
    error ZeroAmount();
    error BadDestination();
    error TransferFailed();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier nonReentrant() {
        require(!locked, "reentrancy");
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
        require(_owner != address(0), "owner zero");
        require(_destination != address(0), "destination zero");
        require(_amountPerCycle > 0, "amount zero");
        require(_interval > 0, "interval zero");
        require(_firstRun >= block.timestamp, "first run in past");
        owner = _owner;
        destination = _destination;
        amountPerCycle = _amountPerCycle;
        interval = _interval;
        nextRun = _firstRun;
        endTime = _endTime;
        emit ScheduleCreated(_owner, _destination, _amountPerCycle, _interval, _firstRun);
    }

    /// @notice Prefund the schedule with QOR. Anyone may fund it; only the
    /// schedule rules can move funds, and only to `destination`.
    function prefund() external payable {
        if (msg.value == 0) revert ZeroAmount();
        emit Prefunded(msg.sender, msg.value);
    }

    /// @notice Keeper entry point. Callable by anyone, but fully constrained
    /// by the on-chain schedule. Idempotent: each cycleId executes at most once.
    function executeCycle() external nonReentrant returns (bool executed) {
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
        executedCycles += 1;
        (bool ok, ) = payable(destination).call{value: amountPerCycle}("");
        if (!ok) revert TransferFailed();
        emit CycleExecuted(thisCycle, amountPerCycle, nextRun);
        return true;
    }

    function pause() external onlyOwner {
        paused = true;
        emit SchedulePaused(msg.sender);
    }

    function resume() external onlyOwner {
        paused = false;
        emit ScheduleResumed(msg.sender);
    }

    function prefundedBalance() external view returns (uint256) {
        return address(this).balance;
    }

    receive() external payable {
        if (msg.value == 0) revert ZeroAmount();
        emit Prefunded(msg.sender, msg.value);
    }
}
