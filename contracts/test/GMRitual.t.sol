// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {GMRitual} from "../src/GMRitual.sol";
import {GMRitualFactory} from "../src/GMRitualFactory.sol";

/// @notice A collector whose receive() does an SSTORE (~20k gas on first
///         write, ~5k warm) — far above the 2300-gas stipend .transfer()
///         gives. Stands in for an EIP-7702-delegated account / smart wallet.
contract ExpensiveReceiver {
    uint256 public counter;

    receive() external payable {
        counter++;
    }
}

/// @notice Minimal copy of the ORIGINAL on-chain GMbanditV2 payout path:
///         payable(collector).transfer(msg.value). Used ONLY to prove the
///         bug — that the old code reverts to an expensive receiver while
///         the fixed code succeeds.
contract OldRitual {
    string public message;
    address public collector;
    uint256 public fee = 0.00000033 ether;

    event RitualPerformed(address indexed user, string message, uint256 timestamp);

    constructor(address _collector) {
        collector = _collector;
        message = "GM Ritual Initiated ";
    }

    function performRitual(string calldata newMessage) external payable {
        require(msg.value >= fee, "Not enough ritual fee");
        message = newMessage;
        payable(collector).transfer(msg.value);
        emit RitualPerformed(msg.sender, newMessage, block.timestamp);
    }
}

contract GMRitualTest is Test {
    uint256 constant FEE = 0.00000033 ether;

    address owner = makeAddr("owner");
    address collector = makeAddr("collector");
    ExpensiveReceiver expensive;
    GMRitual implementation;
    GMRitual ritual;
    GMRitualFactory factory;

    event RitualPerformed(address indexed user, string message, uint256 timestamp);
    event RitualCreated(
        address indexed creator, address indexed ritual, string name, uint256 fee, address indexed collector
    );

    function setUp() public {
        expensive = new ExpensiveReceiver();
        implementation = new GMRitual();
        factory = new GMRitualFactory(address(implementation));
        // The implementation contract itself can never be initialized
        // (constructor calls _disableInitializers) — every ritual,
        // including the flagship, is a factory clone.
        vm.prank(owner);
        address clone = factory.createRitual(collector, FEE, "GM Ritual - Bandit Squad");
        ritual = GMRitual(payable(clone));
    }

    // ---- The bug proof: old code reverts, new code succeeds ----

    function test_oldTransfer_revertsToExpensiveReceiver() public {
        OldRitual oldRitual = new OldRitual(address(expensive));
        vm.expectRevert();
        oldRitual.performRitual{value: FEE}("GM");
    }

    function test_newCall_succeedsToExpensiveReceiver() public {
        vm.prank(owner);
        address clone = factory.createRitual(address(expensive), FEE, "GM Ritual - Bandit Squad");
        GMRitual r = GMRitual(payable(clone));

        uint256 before = address(expensive).balance;
        vm.expectEmit(true, false, false, true, address(r));
        emit RitualPerformed(address(this), "GM", block.timestamp);
        r.performRitual{value: FEE}("GM");

        assertEq(address(expensive).balance, before + FEE, "full fee forwarded");
        assertEq(expensive.counter(), 1, "receiver logic ran (>2300 gas)");
        assertEq(r.message(), "GM");
    }

    function test_performRitual_requiresFee() public {
        vm.expectRevert("Not enough ritual fee");
        ritual.performRitual{value: FEE - 1}("GM");
    }

    function test_performRitual_forwardsFullValueAboveFee() public {
        uint256 before = collector.balance;
        ritual.performRitual{value: FEE * 3}("GM");
        assertEq(collector.balance, before + FEE * 3);
    }

    // ---- Admin ----

    function test_setFee_onlyOwner() public {
        vm.prank(owner);
        ritual.setFee(1 ether);
        assertEq(ritual.fee(), 1 ether);

        vm.prank(address(0xdead));
        vm.expectRevert();
        ritual.setFee(0);
    }

    function test_setCollector_onlyOwnerAndNonZero() public {
        vm.prank(owner);
        ritual.setCollector(address(expensive));
        assertEq(ritual.collector(), address(expensive));

        vm.prank(owner);
        vm.expectRevert("Invalid collector");
        ritual.setCollector(address(0));

        vm.prank(address(0xdead));
        vm.expectRevert();
        ritual.setCollector(collector);
    }

    function test_initialize_onlyOnce() public {
        vm.expectRevert();
        ritual.initialize(owner, collector, FEE, "again");
    }

    function test_implementationCannotBeInitialized() public {
        // The implementation contract locks itself in its constructor
        // (_disableInitializers), so it can never be hijacked/initialized.
        vm.expectRevert();
        implementation.initialize(owner, collector, FEE, "hijack");
    }

    // ---- Factory ----

    function test_factory_createRitual_state() public {
        address creator = makeAddr("creator");
        vm.prank(creator);
        address clone = factory.createRitual(collector, FEE, "My Ritual");

        // setUp already created ritual #1 via the factory, so this is #2.
        assertEq(factory.ritualCount(), 2);
        assertEq(factory.rituals(1), clone);

        GMRitual c = GMRitual(payable(clone));
        assertEq(c.owner(), creator, "clone owner = creator");
        assertEq(c.collector(), collector);
        assertEq(c.fee(), FEE);
        assertEq(c.message(), "My Ritual");

        address[] memory all = factory.getAllRituals();
        assertEq(all.length, 2);
        assertEq(all[1], clone);
    }

    function test_factory_clonesAreIndependent() public {
        address cloneA = factory.createRitual(collector, FEE, "Ritual A");
        address cloneB = factory.createRitual(address(expensive), 0, "Ritual B");

        assertTrue(cloneA != cloneB);
        assertEq(factory.ritualCount(), 3); // +1 from setUp

        // Fee 0 allowed: free ritual works with no value.
        GMRitual(payable(cloneB)).performRitual("GM free");
        assertEq(GMRitual(payable(cloneB)).message(), "GM free");

        // Changing A does not touch B.
        GMRitual(payable(cloneA)).performRitual{value: FEE}("GM A");
        assertEq(GMRitual(payable(cloneA)).message(), "GM A");
        assertEq(GMRitual(payable(cloneB)).message(), "GM free");
    }

    function test_factory_createRitual_rejectsZeroCollector() public {
        vm.expectRevert("Invalid collector");
        factory.createRitual(address(0), FEE, "bad");
    }

    function test_factory_createRitual_paysExpensiveCollector() public {
        address clone = factory.createRitual(address(expensive), FEE, "Expensive");
        uint256 before = address(expensive).balance;
        GMRitual(payable(clone)).performRitual{value: FEE}("GM");
        assertEq(address(expensive).balance, before + FEE);
        assertEq(expensive.counter(), 1);
    }
}
