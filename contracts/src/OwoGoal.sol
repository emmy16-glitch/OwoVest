// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./OwoVault.sol";

/// @title OwoGoal — target savings vault for OwoVest
/// @notice Once the target is reached, the goal stays unlocked even if the
/// owner makes a partial withdrawal. If the target is never reached, funds
/// become withdrawable after the deadline so they cannot be trapped forever.
contract OwoGoal is OwoVault {
    uint256 public immutable targetAmount;
    uint256 public immutable deadline;
    string public title;
    bool public goalReached;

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

    function _recordGoalDeposit(address payer, uint256 amount) internal {
        if (amount == 0) revert ZeroAmount();

        principal += amount;
        emit Deposited(payer, amount, principal);

        if (!goalReached && principal >= targetAmount) {
            goalReached = true;
            emit GoalReached(principal, targetAmount);
        }
    }

    function deposit() public payable override whenNotPaused nonReentrant {
        _recordGoalDeposit(msg.sender, msg.value);
    }

    /// @notice Direct transfers follow the same accounting and unlock rules as deposit().
    receive() external payable override {
        if (paused) revert IsPaused();
        _recordGoalDeposit(msg.sender, msg.value);
    }

    function withdraw(uint256 amount) external onlyOwner {
        if (!goalReached && block.timestamp < deadline) {
            revert GoalNotReady(principal, targetAmount, block.timestamp, deadline);
        }
        _withdraw(amount);
    }

    function progressBps() external view returns (uint256) {
        if (goalReached) return 10_000;
        return (principal * 10_000) / targetAmount;
    }

    function isReached() external view returns (bool) {
        return goalReached;
    }
}
