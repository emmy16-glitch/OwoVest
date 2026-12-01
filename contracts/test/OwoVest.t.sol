// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../src/OwoFlex.sol";
import "../src/OwoLock.sol";
import "../src/OwoGoal.sol";
import "../src/OwoSave.sol";

contract OwoVestTest is Test {
    address owner = address(0xA11CE);
    address stranger = address(0xBEEF);

    function setUp() public {
        vm.deal(owner, 100 ether);
        vm.deal(stranger, 100 ether);
    }

    // ---- OwoFlex ----
    function testFlexDepositAndWithdraw() public {
        vm.prank(owner);
        OwoFlex flex = new OwoFlex(owner);
        vm.prank(owner);
        flex.deposit{value: 10 ether}();
        assertEq(flex.principal(), 10 ether);
        uint256 before = owner.balance;
        vm.prank(owner);
        flex.withdraw(4 ether);
        assertEq(flex.principal(), 6 ether);
        assertEq(owner.balance, before + 4 ether);
    }

    function testFlexWithdrawByStrangerReverts() public {
        vm.prank(owner);
        OwoFlex flex = new OwoFlex(owner);
        vm.prank(owner);
        flex.deposit{value: 1 ether}();
        vm.prank(stranger);
        vm.expectRevert(OwoVault.NotOwner.selector);
        flex.withdraw(1 ether);
    }

    function testFlexWithdrawMoreThanBalanceReverts() public {
        vm.prank(owner);
        OwoFlex flex = new OwoFlex(owner);
        vm.prank(owner);
        flex.deposit{value: 1 ether}();
        vm.prank(owner);
        vm.expectRevert(OwoVault.InsufficientBalance.selector);
        flex.withdraw(2 ether);
    }

    // ---- OwoLock ----
    function testLockEarlyWithdrawReverts() public {
        vm.prank(owner);
        OwoLock lock = new OwoLock(owner, block.timestamp + 30 days, "Rent");
        vm.prank(owner);
        lock.deposit{value: 5 ether}();
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(OwoLock.TooEarly.selector, block.timestamp, block.timestamp + 30 days));
        lock.withdraw(1 ether);
    }

    function testLockWithdrawAfterMaturityWorks() public {
        vm.prank(owner);
        OwoLock lock = new OwoLock(owner, block.timestamp + 30 days, "Rent");
        vm.prank(owner);
        lock.deposit{value: 5 ether}();
        vm.warp(block.timestamp + 30 days);
        uint256 before = owner.balance;
        vm.prank(owner);
        lock.withdraw(5 ether);
        assertEq(owner.balance, before + 5 ether);
        assertEq(lock.principal(), 0);
    }

    function testLockWithdrawByStrangerReverts() public {
        vm.prank(owner);
        OwoLock lock = new OwoLock(owner, block.timestamp + 1 days, "Rent");
        vm.prank(owner);
        lock.deposit{value: 1 ether}();
        vm.warp(block.timestamp + 2 days);
        vm.prank(stranger);
        vm.expectRevert(OwoVault.NotOwner.selector);
        lock.withdraw(1 ether);
    }

    // ---- OwoGoal ----
    function testGoalProgressAndWithdrawAtTarget() public {
        vm.prank(owner);
        OwoGoal goal = new OwoGoal(owner, 10 ether, block.timestamp + 60 days, "New laptop");
        vm.prank(owner);
        goal.deposit{value: 4 ether}();
        assertEq(goal.progressBps(), 4000);
        assertFalse(goal.isReached());
        // Not reached and not past deadline: withdraw reverts.
        vm.prank(owner);
        vm.expectRevert();
        goal.withdraw(1 ether);
        vm.prank(owner);
        goal.deposit{value: 6 ether}();
        assertEq(goal.progressBps(), 10000);
        assertTrue(goal.isReached());
        vm.prank(owner);
        goal.withdraw(10 ether);
        assertEq(goal.principal(), 0);
    }

    function testGoalWithdrawAfterDeadlineEvenIfTargetMissed() public {
        vm.prank(owner);
        OwoGoal goal = new OwoGoal(owner, 100 ether, block.timestamp + 7 days, "Trip");
        vm.prank(owner);
        goal.deposit{value: 1 ether}();
        vm.warp(block.timestamp + 8 days);
        vm.prank(owner);
        goal.withdraw(1 ether);
        assertEq(goal.principal(), 0);
    }

    // ---- OwoSave ----
    function _makeSave(address dest) internal returns (OwoSave) {
        vm.prank(owner);
        OwoSave save = new OwoSave(owner, dest, 1 ether, 7 days, block.timestamp + 7 days, 0);
        vm.prank(owner);
        save.prefund{value: 3 ether}();
        return save;
    }

    function testSaveExecutesOnceWhenDue() public {
        vm.prank(owner);
        OwoFlex dest = new OwoFlex(owner);
        OwoSave save = _makeSave(address(dest));
        // Before due: keeper reverts.
        vm.expectRevert();
        save.executeCycle();
        vm.warp(block.timestamp + 7 days);
        bool ok = save.executeCycle();
        assertTrue(ok);
        assertEq(save.executedCycles(), 1);
        assertEq(save.cycleId(), 1);
        assertEq(dest.principal(), 1 ether);
        // Same cycle cannot execute twice: next run is a week later.
        vm.expectRevert();
        save.executeCycle();
        vm.warp(block.timestamp + 7 days);
        assertTrue(save.executeCycle());
        assertEq(save.executedCycles(), 2);
        assertEq(dest.principal(), 2 ether);
    }

    function testSavePauseBlocksNextCycle() public {
        vm.prank(owner);
        OwoFlex dest = new OwoFlex(owner);
        OwoSave save = _makeSave(address(dest));
        vm.prank(owner);
        save.pause();
        vm.warp(block.timestamp + 7 days);
        vm.expectRevert(OwoSave.IsPaused.selector);
        save.executeCycle();
        vm.prank(owner);
        save.resume();
        assertTrue(save.executeCycle());
        assertEq(save.executedCycles(), 1);
    }

    function testSaveMissedCycleWhenInsufficientPrefund() public {
        vm.prank(owner);
        OwoFlex dest = new OwoFlex(owner);
        vm.prank(owner);
        OwoSave save = new OwoSave(owner, address(dest), 5 ether, 7 days, block.timestamp + 7 days, 0);
        vm.prank(owner);
        save.prefund{value: 1 ether}(); // less than one cycle
        vm.warp(block.timestamp + 7 days);
        bool ok = save.executeCycle();
        assertFalse(ok);
        assertEq(save.missedCycles(), 1);
        assertEq(save.executedCycles(), 0);
        assertEq(save.cycleId(), 1); // cycle was consumed, not retried as the same id
        assertEq(dest.principal(), 0);
    }

    function testSaveKeeperCannotChangeDestinationOrDrain() public {
        vm.prank(owner);
        OwoFlex dest = new OwoFlex(owner);
        OwoSave save = _makeSave(address(dest));
        // Keeper is `stranger` here; executeCycle still only pays destination.
        vm.warp(block.timestamp + 7 days);
        vm.prank(stranger);
        save.executeCycle();
        assertEq(dest.principal(), 1 ether);
        assertEq(stranger.balance, 100 ether); // keeper got nothing
        // Only owner can pause.
        vm.prank(stranger);
        vm.expectRevert(OwoSave.NotOwner.selector);
        save.pause();
    }

    function testSaveFuzzAmounts(uint96 amount) public {
        vm.assume(amount >= 0.01 ether && amount <= 10 ether);
        vm.prank(owner);
        OwoFlex dest = new OwoFlex(owner);
        vm.prank(owner);
        OwoSave save = new OwoSave(owner, address(dest), uint256(amount), 1 days, block.timestamp + 1 days, 0);
        vm.prank(owner);
        save.prefund{value: uint256(amount)}();
        vm.warp(block.timestamp + 1 days);
        assertTrue(save.executeCycle());
        assertEq(dest.principal(), uint256(amount));
    }
}
