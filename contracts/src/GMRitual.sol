// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";

/// @title GMRitual
/// @notice The fixed GM Ritual implementation, deployable directly (flagship)
///         and as EIP-1167 clones via GMRitualFactory.
/// @dev Initializer-based (not constructor-based) so clones share identical
///      logic. Diff vs the on-chain GMbanditV2 (0x725Ccb4ddCB715f468b301395Dfd1b1efDb5308A)
///      and vs ~/workspace/gmritual-fix/GMbanditV2-fixed.sol is exactly two things:
///        1. constructor -> initialize() (required for cloning)
///        2. performRitual payout: payable(collector).transfer(msg.value)
///           (2300-gas stipend, reverts to EIP-7702-delegated collectors)
///           -> payable(collector).call{value: msg.value}("") + require(ok)
///      Everything else (state, events, admin fns, fee default) is identical.
contract GMRitual is Initializable, OwnableUpgradeable {
    string public message;
    address public collector;
    uint256 public fee;

    event RitualPerformed(address indexed user, string message, uint256 timestamp);
    event CollectorUpdated(address indexed oldCollector, address indexed newCollector);

    /// @dev Prevent anyone from initializing the implementation contract itself.
    constructor() {
        _disableInitializers();
    }

    /// @notice One-time setup. Called by the deployer (flagship) or by
    ///         GMRitualFactory.createRitual (clones).
    /// @param _owner The ritual owner (admin: setFee / setCollector).
    /// @param _collector Where ritual fees are paid.
    /// @param _fee Ritual fee in wei (0 allowed — free rituals).
    /// @param _name Display name / initial message of this ritual.
    function initialize(address _owner, address _collector, uint256 _fee, string calldata _name)
        external
        initializer
    {
        require(_collector != address(0), "Invalid collector");
        __Ownable_init(_owner);
        collector = _collector;
        fee = _fee;
        message = _name;
    }

    function setFee(uint256 _newFee) external onlyOwner {
        fee = _newFee;
    }

    function setCollector(address _newCollector) external onlyOwner {
        require(_newCollector != address(0), "Invalid collector");
        emit CollectorUpdated(collector, _newCollector);
        collector = _newCollector;
    }

    function performRitual(string calldata newMessage) external payable {
        require(msg.value >= fee, "Not enough ritual fee");

        message = newMessage;

        // FIX: .call forwards all remaining gas instead of .transfer()'s
        // 2300-gas stipend, so EIP-7702-delegated / smart collectors can
        // receive the fee without reverting the whole tx.
        (bool ok,) = payable(collector).call{value: msg.value}("");
        require(ok, "Transfer failed");

        emit RitualPerformed(msg.sender, newMessage, block.timestamp);
    }
}
