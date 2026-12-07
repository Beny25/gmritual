// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Script, console} from "forge-std/Script.sol";
import {GMRitual} from "../src/GMRitual.sol";
import {GMRitualFactory} from "../src/GMRitualFactory.sol";

/// @title Deploy GM Ritual (fixed) + Factory
/// @notice Deploys, in order: GMRitual implementation -> GMRitualFactory ->
///         flagship ritual (clone #1 via the factory, "GM Ritual - Bandit Squad").
///         Does NOT transfer ownership/collector — that is a separate stage-3
///         step, done by the deployer calling transferOwnership + setCollector
///         on the flagship clone to Beny's main wallet.
/// @dev DO NOT RUN in stage 2. Stage 3 runs it twice:
///      1. Base Sepolia dry run:
///         forge script script/Deploy.s.sol --rpc-url https://sepolia.base.org \
///           --broadcast --verify (needs ETHERSCAN_API_KEY / Basescan key)
///      2. Base mainnet:
///         forge script script/Deploy.s.sol --rpc-url https://mainnet.base.org \
///           --broadcast --verify
///      Required env (never committed to the repo):
///        PRIVATE_KEY       deployer key (VM wallet in stage 3)
///        RITUAL_COLLECTOR  fee collector for the flagship (main wallet 0x4ae7…6542)
///        RITUAL_FEE        flagship fee in wei (330000000000 = 0.00000033 ETH)
contract Deploy is Script {
    function run() external {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        address collector = vm.envAddress("RITUAL_COLLECTOR");
        uint256 fee = vm.envUint("RITUAL_FEE");

        vm.startBroadcast(deployerKey);

        GMRitual implementation = new GMRitual();
        console.log("GMRitual implementation:", address(implementation));

        GMRitualFactory factory = new GMRitualFactory(address(implementation));
        console.log("GMRitualFactory:", address(factory));

        address flagship = factory.createRitual(collector, fee, "GM Ritual - Bandit Squad");
        console.log("Flagship ritual (clone #1):", flagship);
        console.log("Flagship owner (deployer for now):", GMRitual(payable(flagship)).owner());
        console.log("Flagship collector:", GMRitual(payable(flagship)).collector());
        console.log("Flagship fee:", GMRitual(payable(flagship)).fee());

        vm.stopBroadcast();

        console.log("--- STAGE 3 REMINDER ---");
        console.log("Transfer flagship ownership + collector to the main wallet:");
        console.log("  cast send <flagship> 'transferOwnership(address)' <MAIN_WALLET> --private-key $PRIVATE_KEY");
        console.log("  cast send <flagship> 'setCollector(address)' <MAIN_WALLET> --private-key $PRIVATE_KEY");
        console.log("Then update src/logic/contract.js with the new addresses.");
    }
}
