// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../src/OwoFlex.sol";
import "../src/OwoLock.sol";
import "../src/OwoGoal.sol";
import "../src/OwoSave.sol";

contract FakeOwnerOnlyDestination {
    address public immutable owner;

    constructor(address _owner) {
        owner = _owner;
    }

    receive() external payable {}
}


contract ReentrantVaultOwner {
    OwoFlex public immutable vault;
    bool public reentryBlocked;

    constructor() {
        vault = new OwoFlex(address(this));
    }

    function fund() external payable {
        vault.deposit{value: msg.value}();
    }

    function withdraw(uint256 amount) external {
        vault.withdraw(amount);
    }

    receive() external payable {
        (bool ok, ) = address(vault).call(
            abi.encodeWithSelector(OwoFlex.withdraw.selector, 1 ether)
        );
        reentryBlocked = !ok;
    }
}


contract ReentrantSaveOwner {
    OwoFlex public immutable destination;
    OwoSave public immutable schedule;
    bool public reentryBlocked;

    constructor() {
        destination = new OwoFlex(address(this));
        schedule = new OwoSave(
            address(this), address(destination), 1 ether, 1 days, block.timestamp, 0
        );
    }

    function fund() external payable {
        schedule.prefund{value: msg.value}();
    }

    function cancel() external {
        schedule.cancelAndRefund();
    }

    receive() external payable {
        (bool ok, ) = address(schedule).call(
            abi.encodeWithSelector(OwoSave.cancelAndRefund.selector)
        );
        reentryBlocked = !ok;
    }
}

contract RejectingVaultOwner {
    OwoFlex public immutable vault;

    constructor() {
        vault = new OwoFlex(address(this));
    }

    function fund() external payable {
        vault.deposit{value: msg.value}();
    }

    function withdraw(uint256 amount) external {
        vault.withdraw(amount);
    }

    receive() external payable {
        revert("reject");
    }
}

contract FakeVaultDestination {
    address public immutable owner;
    uint256 public principal;

    constructor(address _owner) {
        owner = _owner;
    }

    receive() external payable {
        principal += msg.value;
    }
}

contract RejectingScheduleOwner {
    OwoSave public schedule;

    function createSchedule(address destination) external {
        schedule = new OwoSave(
            address(this), destination, 1 ether, 1 days, block.timestamp, 0
        );
    }

    function cancel() external {
        schedule.cancelAndRefund();
    }

    receive() external payable {
        revert("reject");
    }
}

contract OwoVestTest is Test {
    address owner = address(0xA11CE);
    address stranger = address(0xBEEF);

    function setUp() public {
        vm.deal(owner, 100 ether);
        vm.deal(stranger, 100 ether);
    }

    function testFlexWithdrawalBlocksReentrantWithdrawal() public {
        ReentrantVaultOwner vaultOwner = new ReentrantVaultOwner();
        vm.deal(address(this), 2 ether);
        vaultOwner.fund{value: 2 ether}();

        vaultOwner.withdraw(1 ether);

        assertTrue(vaultOwner.reentryBlocked());
        assertEq(vaultOwner.vault().principal(), 1 ether);
        assertEq(address(vaultOwner).balance, 1 ether);
    }

    function testFlexWithdrawalTransferFailurePreservesPrincipal() public {
        RejectingVaultOwner vaultOwner = new RejectingVaultOwner();
        vm.deal(address(this), 2 ether);
        vaultOwner.fund{value: 2 ether}();

        vm.expectRevert(OwoVault.TransferFailed.selector);
        vaultOwner.withdraw(1 ether);

        assertEq(vaultOwner.vault().principal(), 2 ether);
        assertEq(address(vaultOwner.vault()).balance, 2 ether);
    }

    function testSaveRefundFailureLeavesScheduleActiveAndFundsIntact() public {
        RejectingScheduleOwner scheduleOwner = new RejectingScheduleOwner();
        FakeVaultDestination destination = new FakeVaultDestination(address(scheduleOwner));
        scheduleOwner.createSchedule(address(destination));
        OwoSave schedule = OwoSave(payable(address(scheduleOwner.schedule())));

        vm.deal(address(this), 1 ether);
        schedule.prefund{value: 1 ether}();

        vm.expectRevert(OwoSave.TransferFailed.selector);
        scheduleOwner.cancel();

        assertFalse(schedule.cancelled());
        assertEq(address(schedule).balance, 1 ether);
        assertEq(schedule.prefundedBalance(), 1 ether);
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

    function testPauseBlocksDirectDepositsButNotWithdrawals() public {
        vm.prank(owner);
        OwoFlex flex = new OwoFlex(owner);
        vm.prank(owner);
        flex.deposit{value: 2 ether}();
        vm.prank(owner);
        flex.pause();

        vm.prank(owner);
        (bool depositOk, bytes memory reason) = address(flex).call{value: 1 ether}("");
        assertFalse(depositOk);
        assertEq(bytes4(reason), OwoVault.IsPaused.selector);

        vm.prank(owner);
        flex.withdraw(1 ether);
        assertEq(flex.principal(), 1 ether);
    }

    function testFlexZeroDepositReverts() public {
        vm.prank(owner);
        OwoFlex flex = new OwoFlex(owner);
        vm.prank(owner);
        vm.expectRevert(OwoVault.ZeroAmount.selector);
        flex.deposit{value: 0}();
    }

    function testFlexZeroWithdrawalReverts() public {
        vm.prank(owner);
        OwoFlex flex = new OwoFlex(owner);
        vm.prank(owner);
        flex.deposit{value: 1 ether}();
        vm.prank(owner);
        vm.expectRevert(OwoVault.ZeroAmount.selector);
        flex.withdraw(0);
    }

    function testOnlyOwnerCanPauseVault() public {
        vm.prank(owner);
        OwoFlex flex = new OwoFlex(owner);
        vm.prank(stranger);
        vm.expectRevert(OwoVault.NotOwner.selector);
        flex.pause();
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

        vm.prank(owner);
        vm.expectRevert();
        goal.withdraw(1 ether);

        vm.prank(owner);
        goal.deposit{value: 6 ether}();
        assertEq(goal.progressBps(), 10_000);
        assertTrue(goal.isReached());

        vm.prank(owner);
        goal.withdraw(10 ether);
        assertEq(goal.principal(), 0);
    }

    function testGoalStaysUnlockedAfterPartialWithdrawal() public {
        vm.prank(owner);
        OwoGoal goal = new OwoGoal(owner, 10 ether, block.timestamp + 60 days, "Laptop");
        vm.prank(owner);
        goal.deposit{value: 10 ether}();

        vm.prank(owner);
        goal.withdraw(5 ether);

        assertTrue(goal.goalReached());
        assertTrue(goal.isReached());
        assertEq(goal.progressBps(), 10_000);

        vm.prank(owner);
        goal.withdraw(5 ether);
        assertEq(goal.principal(), 0);
    }

    function testDirectGoalTransferCountsTowardTarget() public {
        vm.prank(owner);
        OwoGoal goal = new OwoGoal(owner, 10 ether, block.timestamp + 60 days, "Trip");
        vm.prank(owner);
        (bool depositOk, ) = address(goal).call{value: 10 ether}("");
        assertTrue(depositOk);

        assertEq(goal.principal(), 10 ether);
        assertTrue(goal.goalReached());
        assertEq(goal.progressBps(), 10_000);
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

    function testSaveRefundBlocksReentrantCancellation() public {
        ReentrantSaveOwner saveOwner = new ReentrantSaveOwner();
        vm.deal(address(this), 1 ether);
        saveOwner.fund{value: 1 ether}();

        saveOwner.cancel();

        assertTrue(saveOwner.reentryBlocked());
        assertTrue(saveOwner.schedule().cancelled());
        assertEq(address(saveOwner.schedule()).balance, 0);
        assertEq(address(saveOwner).balance, 1 ether);
    }

    function testSaveExecutesOnceWhenDue() public {
        vm.prank(owner);
        OwoFlex dest = new OwoFlex(owner);
        OwoSave save = _makeSave(address(dest));

        vm.expectRevert();
        save.executeCycle();

        vm.warp(block.timestamp + 7 days);
        bool ok = save.executeCycle();
        assertTrue(ok);
        assertEq(save.executedCycles(), 1);
        assertEq(save.cycleId(), 1);
        assertEq(dest.principal(), 1 ether);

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
        save.prefund{value: 1 ether}();
        vm.warp(block.timestamp + 7 days);

        bool ok = save.executeCycle();
        assertFalse(ok);
        assertEq(save.missedCycles(), 1);
        assertEq(save.executedCycles(), 0);
        assertEq(save.cycleId(), 1);
        assertEq(dest.principal(), 0);
    }

    function testSaveKeeperCannotChangeDestinationOrDrain() public {
        vm.prank(owner);
        OwoFlex dest = new OwoFlex(owner);
        OwoSave save = _makeSave(address(dest));
        vm.warp(block.timestamp + 7 days);
        vm.prank(stranger);
        save.executeCycle();

        assertEq(dest.principal(), 1 ether);
        assertEq(stranger.balance, 100 ether);

        vm.prank(stranger);
        vm.expectRevert(OwoSave.NotOwner.selector);
        save.pause();
    }

    function testSaveCancelRefundsRemainingPrefund() public {
        vm.prank(owner);
        OwoFlex dest = new OwoFlex(owner);
        OwoSave save = _makeSave(address(dest));

        vm.warp(block.timestamp + 7 days);
        assertTrue(save.executeCycle());
        assertEq(address(save).balance, 2 ether);

        uint256 before = owner.balance;
        vm.prank(owner);
        save.cancelAndRefund();

        assertTrue(save.cancelled());
        assertEq(address(save).balance, 0);
        assertEq(owner.balance, before + 2 ether);

        vm.expectRevert(OwoSave.AlreadyCancelled.selector);
        save.executeCycle();
        vm.prank(owner);
        vm.expectRevert(OwoSave.AlreadyCancelled.selector);
        save.prefund{value: 1 ether}();
    }

    function testSaveRejectsDestinationOwnedByAnotherWallet() public {
        vm.prank(stranger);
        OwoFlex wrongOwnerVault = new OwoFlex(stranger);

        vm.prank(owner);
        vm.expectRevert(OwoSave.WrongDestinationOwner.selector);
        new OwoSave(owner, address(wrongOwnerVault), 1 ether, 1 days, block.timestamp + 1 days, 0);
    }

    function testSaveRejectsExternallyOwnedDestination() public {
        vm.prank(owner);
        vm.expectRevert(OwoSave.BadDestination.selector);
        new OwoSave(owner, stranger, 1 ether, 1 days, block.timestamp + 1 days, 0);
    }

    function testSaveRejectsContractThatOnlyImplementsOwnerGetter() public {
        FakeOwnerOnlyDestination fake = new FakeOwnerOnlyDestination(owner);

        vm.prank(owner);
        vm.expectRevert(OwoSave.BadDestination.selector);
        new OwoSave(owner, address(fake), 1 ether, 1 days, block.timestamp + 1 days, 0);
    }

    function testSaveRejectsEndTimeBeforeFirstRun() public {
        vm.prank(owner);
        OwoFlex dest = new OwoFlex(owner);
        uint256 firstRun = block.timestamp + 2 days;

        vm.prank(owner);
        vm.expectRevert(OwoSave.BadEndTime.selector);
        new OwoSave(owner, address(dest), 1 ether, 1 days, firstRun, firstRun - 1);
    }

    function testGoalPauseBlocksDepositsButOwnerCanWithdraw() public {
        vm.prank(owner);
        OwoGoal goal = new OwoGoal(owner, 1 ether, block.timestamp + 7 days, "Goal");
        vm.prank(owner);
        goal.deposit{value: 1 ether}();
        vm.prank(owner);
        goal.pause();

        vm.prank(owner);
        vm.expectRevert(OwoVault.IsPaused.selector);
        goal.deposit{value: 1 ether}();

        vm.prank(owner);
        (bool directDepositOk, bytes memory reason) = address(goal).call{value: 1 ether}("");
        assertFalse(directDepositOk);
        assertEq(bytes4(reason), OwoVault.IsPaused.selector);

        vm.prank(owner);
        goal.withdraw(1 ether);
        assertEq(goal.principal(), 0);
    }

    function testSaveOnlyOwnerCanPauseOrCancel() public {
        vm.prank(owner);
        OwoFlex dest = new OwoFlex(owner);
        OwoSave save = _makeSave(address(dest));

        vm.prank(stranger);
        vm.expectRevert(OwoSave.NotOwner.selector);
        save.pause();

        vm.prank(stranger);
        vm.expectRevert(OwoSave.NotOwner.selector);
        save.cancelAndRefund();
    }

    function testSaveRejectsExecutionAfterEndTime() public {
        vm.prank(owner);
        OwoFlex dest = new OwoFlex(owner);
        uint256 firstRun = block.timestamp + 1 days;
        vm.prank(owner);
        OwoSave save = new OwoSave(owner, address(dest), 1 ether, 1 days, firstRun, firstRun);
        vm.prank(owner);
        save.prefund{value: 1 ether}();

        vm.warp(firstRun + 1);
        vm.expectRevert(abi.encodeWithSelector(OwoSave.NotDue.selector, block.timestamp, firstRun));
        save.executeCycle();

        assertEq(save.executedCycles(), 0);
        assertEq(dest.principal(), 0);
    }

    function testSaveCanExecuteAtEndTimeButNotAfter() public {
        vm.prank(owner);
        OwoFlex dest = new OwoFlex(owner);
        uint256 firstRun = block.timestamp + 1 days;
        vm.prank(owner);
        OwoSave save = new OwoSave(owner, address(dest), 1 ether, 1 days, firstRun, firstRun);
        vm.prank(owner);
        save.prefund{value: 1 ether}();

        vm.warp(firstRun);
        assertTrue(save.executeCycle());
        assertEq(dest.principal(), 1 ether);

        vm.warp(firstRun + 1 days);
        vm.expectRevert(abi.encodeWithSelector(OwoSave.NotDue.selector, block.timestamp, firstRun));
        save.executeCycle();
    }

    function testSaveZeroPrefundReverts() public {
        vm.prank(owner);
        OwoFlex dest = new OwoFlex(owner);
        vm.prank(owner);
        OwoSave save = new OwoSave(owner, address(dest), 1 ether, 1 days, block.timestamp + 1 days, 0);
        vm.prank(owner);
        vm.expectRevert(OwoSave.ZeroAmount.selector);
        save.prefund{value: 0}();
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
