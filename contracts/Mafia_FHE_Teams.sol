pragma solidity ^0.8.24;

import { FHE, euint32, ebool } from "@fhevm/solidity/lib/FHE.sol";
import { SepoliaConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract MafiaFheTeamsFHE is SepoliaConfig {
    using FHE for euint32;
    using FHE for ebool;

    struct DecryptionContext {
        uint256 batchId;
        bytes32 stateHash;
        bool processed;
    }

    struct Team {
        euint32 member1Id;
        euint32 member2Id;
        euint32 secretObjectiveId;
    }

    struct GameState {
        euint32 currentBatchId;
        euint32 numTeams;
        euint32 gamePhase; // 0: setup, 1: active, 2: judging
    }

    address public owner;
    mapping(address => bool) public providers;
    mapping(address => uint256) public lastSubmissionTime;
    mapping(address => uint256) public lastDecryptionRequestTime;
    mapping(uint256 => DecryptionContext) public decryptionContexts;

    bool public paused;
    uint256 public cooldownSeconds;

    GameState public encryptedGameState;
    mapping(uint256 => Team) public encryptedTeams;
    mapping(uint256 => euint32) public encryptedTeamVictoryStatus; // 0 for not met, 1 for met

    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event ProviderAdded(address indexed provider);
    event ProviderRemoved(address indexed provider);
    event Paused(address account);
    event Unpaused(address account);
    event CooldownSet(uint256 oldCooldown, uint256 newCooldown);
    event BatchOpened(uint256 indexed batchId);
    event BatchClosed(uint256 indexed batchId);
    event TeamSubmitted(address indexed provider, uint256 indexed batchId, uint256 indexed teamId);
    event DecryptionRequested(uint256 indexed requestId, uint256 indexed batchId);
    event DecryptionCompleted(uint256 indexed requestId, uint256 indexed batchId, uint256[] teamVictoryStatuses);

    error NotOwner();
    error NotProvider();
    error PausedError();
    error CooldownActive();
    error InvalidBatch();
    error ReplayAttempt();
    error StateMismatch();
    error InvalidProof();
    error NotInitialized();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier onlyProvider() {
        if (!providers[msg.sender]) revert NotProvider();
        _;
    }

    modifier whenNotPaused() {
        if (paused) revert PausedError();
        _;
    }

    modifier checkCooldown(address caller, mapping(address => uint256) storage lastTimeMap) {
        if (block.timestamp < lastTimeMap[caller] + cooldownSeconds) {
            revert CooldownActive();
        }
        _;
    }

    constructor() {
        owner = msg.sender;
        providers[owner] = true;
        cooldownSeconds = 30; // Default cooldown
        _initIfNeeded();
    }

    function _initIfNeeded() internal {
        if (!encryptedGameState.currentBatchId.isInitialized()) {
            encryptedGameState.currentBatchId = FHE.asEuint32(1);
            encryptedGameState.numTeams = FHE.asEuint32(0);
            encryptedGameState.gamePhase = FHE.asEuint32(0); // setup
        }
    }

    function _requireInitialized(euint32 value) internal pure {
        if (!value.isInitialized()) {
            revert NotInitialized();
        }
    }

    function transferOwnership(address newOwner) external onlyOwner {
        address oldOwner = owner;
        owner = newOwner;
        // Add new owner as provider
        providers[newOwner] = true;
        emit OwnershipTransferred(oldOwner, newOwner);
    }

    function addProvider(address provider) external onlyOwner {
        providers[provider] = true;
        emit ProviderAdded(provider);
    }

    function removeProvider(address provider) external onlyOwner {
        providers[provider] = false;
            emit ProviderRemoved(provider);
    }

    function setPaused(bool _paused) external onlyOwner {
        paused = _paused;
        if (_paused) {
            emit Paused(msg.sender);
        } else {
            emit Unpaused(msg.sender);
        }
    }

    function setCooldown(uint256 newCooldown) external onlyOwner {
        uint256 oldCooldown = cooldownSeconds;
        cooldownSeconds = newCooldown;
        emit CooldownSet(oldCooldown, newCooldown);
    }

    function openBatch() external onlyOwner whenNotPaused {
        _initIfNeeded();
        encryptedGameState.currentBatchId = encryptedGameState.currentBatchId.add(FHE.asEuint32(1));
        encryptedGameState.numTeams = FHE.asEuint32(0);
        encryptedGameState.gamePhase = FHE.asEuint32(0); // setup
        emit BatchOpened(encryptedGameState.currentBatchId.toUint32());
    }

    function closeBatch() external onlyOwner whenNotPaused {
        _initIfNeeded();
        encryptedGameState.gamePhase = FHE.asEuint32(1); // active
        emit BatchClosed(encryptedGameState.currentBatchId.toUint32());
    }

    function submitTeam(
        euint32 member1Id,
        euint32 member2Id,
        euint32 secretObjectiveId
    ) external onlyProvider whenNotPaused checkCooldown(msg.sender, lastSubmissionTime) {
        _initIfNeeded();
        _requireInitialized(encryptedGameState.currentBatchId);
        _requireInitialized(encryptedGameState.numTeams);

        uint32 currentBatchId = encryptedGameState.currentBatchId.toUint32();
        uint32 teamId = encryptedGameState.numTeams.toUint32();

        encryptedTeams[teamId] = Team({
            member1Id: member1Id,
            member2Id: member2Id,
            secretObjectiveId: secretObjectiveId
        });
        encryptedGameState.numTeams = encryptedGameState.numTeams.add(FHE.asEuint32(1));

        lastSubmissionTime[msg.sender] = block.timestamp;
        emit TeamSubmitted(msg.sender, currentBatchId, teamId);
    }

    function evaluateTeams() external onlyProvider whenNotPaused checkCooldown(msg.sender, lastDecryptionRequestTime) {
        _initIfNeeded();
        _requireInitialized(encryptedGameState.currentBatchId);
        _requireInitialized(encryptedGameState.numTeams);
        _requireInitialized(encryptedGameState.gamePhase);

        if (encryptedGameState.gamePhase.toUint32() != 1) { // Must be active phase
            revert InvalidBatch();
        }

        uint32 currentBatchId = encryptedGameState.currentBatchId.toUint32();
        uint32 numTeams = encryptedGameState.numTeams.toUint32();

        bytes32[] memory cts = new bytes32[](numTeams);
        for (uint32 i = 0; i < numTeams; i++) {
            // Placeholder for actual encrypted victory condition check
            // e.g., encryptedTeamVictoryStatus[i] = encryptedTeams[i].member1Id.eq(encryptedTeams[i].member2Id); // Example
            encryptedTeamVictoryStatus[i] = FHE.asEuint32(0); // Placeholder
            cts[i] = FHE.toBytes32(encryptedTeamVictoryStatus[i]);
        }

        bytes32 stateHash = keccak256(abi.encode(cts, address(this)));
        uint256 requestId = FHE.requestDecryption(cts, this.myCallback.selector);
        decryptionContexts[requestId] = DecryptionContext({
            batchId: currentBatchId,
            stateHash: stateHash,
            processed: false
        });

        lastDecryptionRequestTime[msg.sender] = block.timestamp;
        emit DecryptionRequested(requestId, currentBatchId);
    }

    function myCallback(
        uint256 requestId,
        bytes memory cleartexts,
        bytes memory proof
    ) public {
        if (decryptionContexts[requestId].processed) {
            revert ReplayAttempt();
        }

        uint32 numTeams = encryptedGameState.numTeams.toUint32();
        bytes32[] memory currentCts = new bytes32[](numTeams);
        for (uint32 i = 0; i < numTeams; i++) {
            currentCts[i] = FHE.toBytes32(encryptedTeamVictoryStatus[i]);
        }
        bytes32 currentStateHash = keccak256(abi.encode(currentCts, address(this)));

        if (currentStateHash != decryptionContexts[requestId].stateHash) {
            revert StateMismatch();
        }

        try FHE.checkSignatures(requestId, cleartexts, proof) {
            uint256[] memory teamVictoryStatuses = new uint256[](numTeams);
            for (uint256 i = 0; i < numTeams; i++) {
                teamVictoryStatuses[i] = abi.decode(cleartexts, (uint32));
                // Advance the pointer for the next element
                cleartexts = cleartexts[32:]:
            }

            decryptionContexts[requestId].processed = true;
            emit DecryptionCompleted(requestId, decryptionContexts[requestId].batchId, teamVictoryStatuses);
        } catch {
            revert InvalidProof();
        }
    }
}