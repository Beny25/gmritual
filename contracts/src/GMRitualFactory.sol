// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Clones} from "@openzeppelin/contracts/proxy/Clones.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {GMRitual} from "./GMRitual.sol";

/// @title GMRitualFactory
/// @notice Permissionless factory: anyone can deploy their own GM Ritual as a
///         cheap EIP-1167 minimal-proxy clone of the fixed GMRitual
///         implementation. Free at launch — no factory fee, no allowlist.
///         Each clone has its own owner, collector, fee and name.
///         The factory only records the registry + emits RitualCreated.
contract GMRitualFactory is Ownable {
    address public immutable implementation;

    address[] public rituals;

    event RitualCreated(
        address indexed creator,
        address indexed ritual,
        string name,
        uint256 fee,
        address indexed collector
    );

    constructor(address _implementation) Ownable(msg.sender) {
        require(_implementation != address(0), "Invalid implementation");
        implementation = _implementation;
    }

    /// @notice Deploy a new ritual clone.
    /// @param collector Where this ritual's fees are paid (must be non-zero).
    /// @param fee Ritual fee in wei (0 = free ritual). Defaults to
    ///        0.00000033 ether in the UI, creator-chosen on-chain.
    /// @param name Display name / initial message of the ritual.
    /// @return clone Address of the newly deployed ritual clone.
    function createRitual(address collector, uint256 fee, string calldata name)
        external
        returns (address clone)
    {
        require(collector != address(0), "Invalid collector");
        clone = Clones.clone(implementation);
        GMRitual(clone).initialize(msg.sender, collector, fee, name);
        rituals.push(clone);
        emit RitualCreated(msg.sender, clone, name, fee, collector);
    }

    function ritualCount() external view returns (uint256) {
        return rituals.length;
    }

    function getAllRituals() external view returns (address[] memory) {
        return rituals;
    }
}
