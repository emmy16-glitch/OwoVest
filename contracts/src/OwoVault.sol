// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title OwoVault — reusable vault primitive for OwoVest
/// @notice One vault per owner. Holds native QOR (testnet). No admin drain:
/// only the owner can withdraw, and only up to their own recorded balance.
/// Pausing blocks every deposit path but deliberately does not trap withdrawals.
abstract contract OwoVault {
    address public immutable owner;
    uint256 public principal;
    bool public paused;
    bool private locked;

    event Deposited(address indexed payer, uint256 amount, uint256 principalAfter);
    event Withdrawn(address indexed recipient, uint256 amount, uint256 principalAfter);
    event Paused(address indexed by);
    event Unpaused(address indexed by);

    error NotOwner();
    error ZeroAmount();
    error InsufficientBalance();
    error IsPaused();
    error TransferFailed();
    error Reentrancy();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier whenNotPaused() {
        if (paused) revert IsPaused();
        _;
    }

    modifier nonReentrant() {
        if (locked) revert Reentrancy();
        locked = true;
        _;
        locked = false;
    }

    constructor(address _owner) {
        if (_owner == address(0)) revert NotOwner();
        owner = _owner;
    }

    /// @notice Deposit native QOR into this vault.
    function deposit() public payable virtual whenNotPaused nonReentrant {
        if (msg.value == 0) revert ZeroAmount();
        principal += msg.value;
        emit Deposited(msg.sender, msg.value, principal);
    }

    /// @notice Internal withdrawal used by derived vaults after their own rules pass.
    /// Withdrawals remain available while paused so users are not trapped.
    function _withdraw(uint256 amount) internal nonReentrant {
        if (amount == 0) revert ZeroAmount();
        if (amount > principal) revert InsufficientBalance();

        principal -= amount;
        (bool ok, ) = payable(owner).call{value: amount}("");
        if (!ok) revert TransferFailed();

        emit Withdrawn(owner, amount, principal);
    }

    function pause() external onlyOwner {
        paused = true;
        emit Paused(msg.sender);
    }

    function unpause() external onlyOwner {
        paused = false;
        emit Unpaused(msg.sender);
    }

    /// @notice Direct transfers are deposits too, and obey the same pause rule.
    receive() external payable virtual {
        if (paused) revert IsPaused();
        if (msg.value == 0) revert ZeroAmount();

        principal += msg.value;
        emit Deposited(msg.sender, msg.value, principal);
    }
}
