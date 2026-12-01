// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Script.sol";
import "../src/OwoFlex.sol";
import "../src/OwoLock.sol";
import "../src/OwoGoal.sol";
import "../src/OwoSave.sol";

/// @notice Deploy the OwoVest MVP vaults to QoreChain Diana testnet (EVM 9800).
/// Usage (throwaway test account only, funded from the faucet):
///   forge script script/Deploy.s.sol --rpc-url https://evm-testnet.qore.host \
///     --broadcast --private-key $DEPLOYER_PRIVATE_KEY
/// The deployer becomes the owner of each vault. Use a throwaway testnet
/// account funded only with test QOR; never use a production private key.
contract Deploy is Script {
    function run() external {
        require(block.chainid == 9800, "wrong chain: use Diana testnet");
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address deployer = vm.addr(deployerKey);
        vm.startBroadcast(deployerKey);

        OwoFlex flex = new OwoFlex(deployer);
        OwoLock lock = new OwoLock(deployer, block.timestamp + 30 days, "Rent");
        OwoGoal goal = new OwoGoal(deployer, 10 ether, block.timestamp + 60 days, "New laptop");
        OwoSave save = new OwoSave(deployer, address(flex), 1 ether, 7 days, block.timestamp + 7 days, 0);

        vm.stopBroadcast();

        console.log("OwoFlex:", address(flex));
        console.log("OwoLock:", address(lock));
        console.log("OwoGoal:", address(goal));
        console.log("OwoSave:", address(save));
        console.log("Owner (deployer):", deployer);
    }
}
