// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./OwoVault.sol";

/// @title OwoFlex — liquid balance for OwoVest
/// @notice The liquid hub. Deposit QOR, withdraw any available amount at any
/// time to the owner. No lock, no yield, no fees in the hackathon MVP.
contract OwoFlex is OwoVault {
    constructor(address _owner) OwoVault(_owner) {}

    function withdraw(uint256 amount) external onlyOwner {
        _withdraw(amount);
    }

    function balance() external view returns (uint256) {
        return principal;
    }
}
