// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./OwoVault.sol";

/// @title OwoGoal — target savings vault for OwoVest
/// @notice A personal (or group) target: a target amount and a deadline.
/// Progress is public on-chain. Withdrawal is allowed only once the target
/// is reached, or after the deadline has passed (so funds are never trapped
/// forever by an unreachable target). No yield is generated.
contract OwoGoal is OwoVault {
    uint256 public immutable targetAmount;
    uint256 public immutable deadline;
    string public title;

    event GoalCreated(address indexed owner, uint256 targetAmount, uint256 deadline, string title);
    event GoalReached(uint256 principal, uint256 targetAmount);

    error GoalNotReady(uint256 principal, uint256 targetAmount, uint256 now_, uint256 deadline);

    constructor(address _owner, uint256 _targetAmount, uint256 _deadline, string memory _title)
        OwoVault(_owner)
    {
        require(_targetAmount > 0, "target zero");
        require(_deadline > block.timestamp, "deadline must be future");
        targetAmount = _targetAmount;
        deadline = _deadline;
        title = _title;
        emit GoalCreated(_owner, _targetAmount, _deadline, _title);
    }

    function deposit() public payable override whenNotPaused nonReentrant {
        if (msg.value == 0) revert ZeroAmount();
        principal += msg.value;
        emit Deposited(msg.sender, msg.value, principal);
        if (principal >= targetAmount) {
            emit GoalReached(principal, targetAmount);
        }
    }

    function withdraw(uint256 amount) external onlyOwner {
        bool reached = principal >= targetAmount;
        bool pastDeadline = block.timestamp >= deadline;
        if (!reached && !pastDeadline) {
            revert GoalNotReady(principal, targetAmount, block.timestamp, deadline);
        }
        _withdraw(amount);
    }

    function progressBps() external view returns (uint256) {
        if (targetAmount == 0) return 0;
        return (principal * 10_000) / targetAmount;
    }

    function isReached() external view returns (bool) {
        return principal >= targetAmount;
    }
}
