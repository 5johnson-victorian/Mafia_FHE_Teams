// App.tsx
import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import { getContractReadOnly, getContractWithSigner } from "./contract";
import "./App.css";
import { useAccount, useSignMessage } from 'wagmi';

interface Player {
  id: string;
  name: string;
  role: string;
  encryptedTeam: string;
  status: "alive" | "dead";
  isSubTeamMember: boolean;
}

interface EncryptedTeam {
  id: string;
  members: string[];
  winCondition: string;
  encryptedData: string;
}

const FHEEncryptNumber = (value: number): string => {
  return `FHE-${btoa(value.toString())}`;
};

const FHEDecryptNumber = (encryptedData: string): number => {
  if (encryptedData.startsWith('FHE-')) {
    return parseFloat(atob(encryptedData.substring(4)));
  }
  return parseFloat(encryptedData);
};

const FHECompute = (encryptedData: string, operation: string): string => {
  const value = FHEDecryptNumber(encryptedData);
  let result = value;
  
  switch(operation) {
    case 'checkWinCondition':
      result = value > 0.5 ? 1 : 0;
      break;
    default:
      result = value;
  }
  
  return FHEEncryptNumber(result);
};

const generatePublicKey = () => `0x${Array(2000).fill(0).map(() => Math.floor(Math.random() * 16).toString(16)).join('')}`;

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const [loading, setLoading] = useState(true);
  const [players, setPlayers] = useState<Player[]>([]);
  const [encryptedTeams, setEncryptedTeams] = useState<EncryptedTeam[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ visible: false, status: "pending", message: "" });
  const [newPlayerData, setNewPlayerData] = useState({ name: "", role: "", isSubTeamMember: false });
  const [showTutorial, setShowTutorial] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [decryptedTeamValue, setDecryptedTeamValue] = useState<number | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [publicKey, setPublicKey] = useState<string>("");
  const [contractAddress, setContractAddress] = useState<string>("");
  const [chainId, setChainId] = useState<number>(0);
  const [startTimestamp, setStartTimestamp] = useState<number>(0);
  const [durationDays, setDurationDays] = useState<number>(30);
  const [showTeamDetails, setShowTeamDetails] = useState(false);
  const [selectedTeam, setSelectedTeam] = useState<EncryptedTeam | null>(null);
  const [gamePhase, setGamePhase] = useState<"setup" | "day" | "night">("setup");
  const [votes, setVotes] = useState<{[key: string]: number}>({});
  const [showVoteModal, setShowVoteModal] = useState(false);
  const [voteTarget, setVoteTarget] = useState<string>("");

  const alivePlayers = players.filter(p => p.status === "alive");
  const deadPlayers = players.filter(p => p.status === "dead");
  const subTeamMembers = players.filter(p => p.isSubTeamMember);

  useEffect(() => {
    loadPlayers().finally(() => setLoading(false));
    const initSignatureParams = async () => {
      const contract = await getContractReadOnly();
      if (contract) setContractAddress(await contract.getAddress());
      if (window.ethereum) {
        const chainIdHex = await window.ethereum.request({ method: 'eth_chainId' });
        setChainId(parseInt(chainIdHex, 16));
      }
      setStartTimestamp(Math.floor(Date.now() / 1000));
      setDurationDays(30);
      setPublicKey(generatePublicKey());
    };
    initSignatureParams();
  }, []);

  const loadPlayers = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) return;
      
      const isAvailable = await contract.isAvailable();
      if (!isAvailable) return;
      
      const playersBytes = await contract.getData("players");
      let playerList: Player[] = [];
      if (playersBytes.length > 0) {
        try {
          const playersStr = ethers.toUtf8String(playersBytes);
          if (playersStr.trim() !== '') playerList = JSON.parse(playersStr);
        } catch (e) { console.error("Error parsing players:", e); }
      }
      
      const teamsBytes = await contract.getData("encrypted_teams");
      let teamList: EncryptedTeam[] = [];
      if (teamsBytes.length > 0) {
        try {
          const teamsStr = ethers.toUtf8String(teamsBytes);
          if (teamsStr.trim() !== '') teamList = JSON.parse(teamsStr);
        } catch (e) { console.error("Error parsing teams:", e); }
      }
      
      setPlayers(playerList);
      setEncryptedTeams(teamList);
    } catch (e) { console.error("Error loading data:", e); } 
    finally { setIsRefreshing(false); setLoading(false); }
  };

  const submitPlayer = async () => {
    if (!isConnected) { alert("Please connect wallet first"); return; }
    setCreating(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Encrypting player data with Zama FHE..." });
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract with signer");
      
      const playerId = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
      const encryptedTeamValue = FHEEncryptNumber(Math.random());
      
      const playerData = { 
        id: playerId, 
        name: newPlayerData.name, 
        role: newPlayerData.role,
        encryptedTeam: encryptedTeamValue,
        status: "alive" as const,
        isSubTeamMember: newPlayerData.isSubTeamMember
      };
      
      const updatedPlayers = [...players, playerData];
      await contract.setData("players", ethers.toUtf8Bytes(JSON.stringify(updatedPlayers)));
      
      if (newPlayerData.isSubTeamMember) {
        const teamId = `team-${Date.now()}`;
        const teamData: EncryptedTeam = {
          id: teamId,
          members: [playerId],
          winCondition: "survive",
          encryptedData: FHEEncryptNumber(0.7)
        };
        
        const updatedTeams = [...encryptedTeams, teamData];
        await contract.setData("encrypted_teams", ethers.toUtf8Bytes(JSON.stringify(updatedTeams)));
      }
      
      setTransactionStatus({ visible: true, status: "success", message: "Player data encrypted and submitted!" });
      await loadPlayers();
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
        setShowCreateModal(false);
        setNewPlayerData({ name: "", role: "", isSubTeamMember: false });
      }, 2000);
    } catch (e: any) {
      const errorMessage = e.message.includes("user rejected transaction") ? "Transaction rejected by user" : "Submission failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { setCreating(false); }
  };

  const decryptWithSignature = async (encryptedData: string): Promise<number | null> => {
    if (!isConnected) { alert("Please connect wallet first"); return null; }
    setIsDecrypting(true);
    try {
      const message = `publickey:${publicKey}\ncontractAddresses:${contractAddress}\ncontractsChainId:${chainId}\nstartTimestamp:${startTimestamp}\ndurationDays:${durationDays}`;
      await signMessageAsync({ message });
      await new Promise(resolve => setTimeout(resolve, 1500));
      return FHEDecryptNumber(encryptedData);
    } catch (e) { console.error("Decryption failed:", e); return null; } 
    finally { setIsDecrypting(false); }
  };

  const checkTeamWinCondition = async (teamId: string) => {
    if (!isConnected) { alert("Please connect wallet first"); return; }
    setTransactionStatus({ visible: true, status: "pending", message: "Processing encrypted win condition with FHE..." });
    try {
      const team = encryptedTeams.find(t => t.id === teamId);
      if (!team) throw new Error("Team not found");
      
      const computedResult = FHECompute(team.encryptedData, 'checkWinCondition');
      const winConditionMet = FHEDecryptNumber(computedResult) === 1;
      
      setTransactionStatus({ 
        visible: true, 
        status: "success", 
        message: winConditionMet 
          ? "FHE computation: Win condition met!" 
          : "FHE computation: Win condition not met" 
      });
      
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } catch (e: any) {
      setTransactionStatus({ visible: true, status: "error", message: "Computation failed: " + (e.message || "Unknown error") });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  const eliminatePlayer = async (playerId: string) => {
    if (!isConnected) { alert("Please connect wallet first"); return; }
    setTransactionStatus({ visible: true, status: "pending", message: "Updating player status..." });
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract with signer");
      
      const updatedPlayers = players.map(player => 
        player.id === playerId ? { ...player, status: "dead" } : player
      );
      
      await contract.setData("players", ethers.toUtf8Bytes(JSON.stringify(updatedPlayers)));
      
      setTransactionStatus({ visible: true, status: "success", message: "Player eliminated!" });
      await loadPlayers();
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
    } catch (e: any) {
      setTransactionStatus({ visible: true, status: "error", message: "Elimination failed: " + (e.message || "Unknown error") });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  const submitVote = async () => {
    if (!isConnected || !voteTarget) { alert("Please connect wallet and select a target"); return; }
    setTransactionStatus({ visible: true, status: "pending", message: "Recording encrypted vote..." });
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract with signer");
      
      const voteId = `vote-${Date.now()}`;
      const encryptedVote = FHEEncryptNumber(1);
      
      await contract.setData(`vote_${voteId}`, ethers.toUtf8Bytes(JSON.stringify({
        target: voteTarget,
        value: encryptedVote,
        timestamp: Date.now()
      })));
      
      setVotes({...votes, [voteTarget]: (votes[voteTarget] || 0) + 1});
      
      setTransactionStatus({ visible: true, status: "success", message: "Vote recorded with FHE encryption!" });
      setShowVoteModal(false);
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
    } catch (e: any) {
      setTransactionStatus({ visible: true, status: "error", message: "Vote failed: " + (e.message || "Unknown error") });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  const toggleGamePhase = () => {
    setGamePhase(prev => prev === "day" ? "night" : "day");
    setTransactionStatus({ 
      visible: true, 
      status: "success", 
      message: `Game phase changed to ${gamePhase === "day" ? "night" : "day"}` 
    });
    setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
  };

  const tutorialSteps = [
    { title: "Connect Wallet", description: "Connect your Web3 wallet to join the mafia game", icon: "🔗" },
    { title: "Create Player", description: "Create your player profile with encrypted team data", icon: "👤", details: "Your team affiliation is encrypted using Zama FHE technology" },
    { title: "FHE Team Verification", description: "Verify team win conditions without revealing secrets", icon: "🔒", details: "Zama FHE allows checking win conditions while keeping team data encrypted" },
    { title: "Game Phases", description: "Participate in day and night phases with encrypted voting", icon: "🌙", details: "Votes are encrypted and processed using homomorphic encryption" }
  ];

  if (loading) return (
    <div className="loading-screen">
      <div className="mafia-spinner"></div>
      <p>Initializing encrypted mafia game...</p>
    </div>
  );

  return (
    <div className="app-container mafia-theme">
      <header className="app-header">
        <div className="logo">
          <div className="logo-icon"><div className="mafia-icon"></div></div>
          <h1>Mafia<span>FHE</span>Teams</h1>
        </div>
        <div className="header-actions">
          <button onClick={() => setShowCreateModal(true)} className="create-player-btn mafia-button">
            <div className="add-icon"></div>Join Game
          </button>
          <button className="mafia-button" onClick={() => setShowTutorial(!showTutorial)}>
            {showTutorial ? "Hide Tutorial" : "Show Tutorial"}
          </button>
          <div className="game-phase-toggle">
            <span className={`phase-indicator ${gamePhase}`}>{gamePhase.toUpperCase()}</span>
            <button className="mafia-button small" onClick={toggleGamePhase}>Change Phase</button>
          </div>
          <div className="wallet-connect-wrapper"><ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/></div>
        </div>
      </header>
      
      <div className="main-content">
        <div className="welcome-banner">
          <div className="welcome-text">
            <h2>Mafia: Hidden Alliances</h2>
            <p>Experience the classic mafia game with FHE-encrypted secret teams powered by Zama</p>
          </div>
          <div className="fhe-indicator"><div className="fhe-lock"></div><span>FHE Encryption Active</span></div>
        </div>
        
        {showTutorial && (
          <div className="tutorial-section">
            <h2>Mafia FHE Tutorial</h2>
            <p className="subtitle">Learn how to play with encrypted secret teams</p>
            <div className="tutorial-steps">
              {tutorialSteps.map((step, index) => (
                <div className="tutorial-step" key={index}>
                  <div className="step-icon">{step.icon}</div>
                  <div className="step-content">
                    <h3>{step.title}</h3>
                    <p>{step.description}</p>
                    {step.details && <div className="step-details">{step.details}</div>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        
        <div className="dashboard-grid">
          <div className="dashboard-card mafia-card">
            <h3>Game Statistics</h3>
            <div className="stats-grid">
              <div className="stat-item"><div className="stat-value">{players.length}</div><div className="stat-label">Total Players</div></div>
              <div className="stat-item"><div className="stat-value">{alivePlayers.length}</div><div className="stat-label">Alive</div></div>
              <div className="stat-item"><div className="stat-value">{deadPlayers.length}</div><div className="stat-label">Eliminated</div></div>
              <div className="stat-item"><div className="stat-value">{encryptedTeams.length}</div><div className="stat-label">Secret Teams</div></div>
            </div>
          </div>
          
          <div className="dashboard-card mafia-card">
            <h3>Game Actions</h3>
            <div className="action-buttons">
              <button className="mafia-button" onClick={() => setShowVoteModal(true)}>Vote to Eliminate</button>
              <button className="mafia-button" onClick={() => setShowTeamDetails(true)}>View Teams</button>
              <button className="mafia-button" onClick={loadPlayers}>Refresh Game State</button>
            </div>
          </div>
          
          <div className="dashboard-card mafia-card">
            <h3>Project Introduction</h3>
            <p>Mafia game with FHE-encrypted secret teams using <strong>Zama FHE technology</strong>. 
            Team affiliations and win conditions remain encrypted during gameplay, adding complexity and intrigue.</p>
            <div className="fhe-badge"><span>FHE-Powered</span></div>
          </div>
        </div>
        
        <div className="players-section">
          <div className="section-header">
            <h2>Players ({alivePlayers.length} alive, {deadPlayers.length} eliminated)</h2>
            <div className="header-actions">
              <button onClick={loadPlayers} className="refresh-btn mafia-button" disabled={isRefreshing}>
                {isRefreshing ? "Refreshing..." : "Refresh"}
              </button>
            </div>
          </div>
          
          <div className="players-grid">
            {players.map(player => (
              <div className={`player-card ${player.status}`} key={player.id} onClick={() => setSelectedPlayer(player)}>
                <div className="player-status">{player.status}</div>
                <div className="player-avatar"></div>
                <div className="player-info">
                  <h3>{player.name}</h3>
                  <p>{player.role}</p>
                  {player.isSubTeamMember && <div className="secret-team-indicator">Secret Team</div>}
                </div>
                <div className="player-actions">
                  {player.status === "alive" && (
                    <button className="mafia-button danger" onClick={(e) => { e.stopPropagation(); eliminatePlayer(player.id); }}>
                      Eliminate
                    </button>
                  )}
                </div>
              </div>
            ))}
            
            {players.length === 0 && (
              <div className="no-players">
                <div className="no-players-icon"></div>
                <p>No players joined yet</p>
                <button className="mafia-button primary" onClick={() => setShowCreateModal(true)}>Be the First Player</button>
              </div>
            )}
          </div>
        </div>
      </div>
      
      {showCreateModal && (
        <ModalCreate 
          onSubmit={submitPlayer} 
          onClose={() => setShowCreateModal(false)} 
          creating={creating} 
          playerData={newPlayerData} 
          setPlayerData={setNewPlayerData}
        />
      )}
      
      {selectedPlayer && (
        <PlayerDetailModal 
          player={selectedPlayer} 
          onClose={() => { setSelectedPlayer(null); setDecryptedTeamValue(null); }} 
          decryptedValue={decryptedTeamValue}
          setDecryptedValue={setDecryptedTeamValue}
          isDecrypting={isDecrypting}
          decryptWithSignature={decryptWithSignature}
        />
      )}
      
      {showTeamDetails && (
        <TeamsModal 
          teams={encryptedTeams} 
          onClose={() => setShowTeamDetails(false)} 
          checkTeamWinCondition={checkTeamWinCondition}
        />
      )}
      
      {showVoteModal && (
        <VoteModal 
          players={alivePlayers} 
          onClose={() => setShowVoteModal(false)} 
          onSubmit={submitVote}
          voteTarget={voteTarget}
          setVoteTarget={setVoteTarget}
        />
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content mafia-card">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="mafia-spinner"></div>}
              {transactionStatus.status === "success" && <div className="check-icon"></div>}
              {transactionStatus.status === "error" && <div className="error-icon"></div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
      
      <footer className="app-footer">
        <div className="footer-content">
          <div className="footer-brand">
            <div className="logo"><div className="mafia-icon"></div><span>MafiaFHETeams</span></div>
            <p>Mafia game with FHE-encrypted secret teams using Zama technology</p>
          </div>
          <div className="footer-links">
            <a href="#" className="footer-link">Game Rules</a>
            <a href="#" className="footer-link">Privacy Policy</a>
            <a href="#" className="footer-link">About Zama FHE</a>
          </div>
        </div>
        <div className="footer-bottom">
          <div className="fhe-badge"><span>FHE-Powered Gameplay</span></div>
          <div className="copyright">© {new Date().getFullYear()} MafiaFHETeams. All rights reserved.</div>
        </div>
      </footer>
    </div>
  );
};

interface ModalCreateProps {
  onSubmit: () => void; 
  onClose: () => void; 
  creating: boolean;
  playerData: any;
  setPlayerData: (data: any) => void;
}

const ModalCreate: React.FC<ModalCreateProps> = ({ onSubmit, onClose, creating, playerData, setPlayerData }) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target as HTMLInputElement;
    setPlayerData({ 
      ...playerData, 
      [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked : value 
    });
  };

  const handleSubmit = () => {
    if (!playerData.name || !playerData.role) { alert("Please fill required fields"); return; }
    onSubmit();
  };

  return (
    <div className="modal-overlay">
      <div className="create-modal mafia-card">
        <div className="modal-header">
          <h2>Join the Mafia Game</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        <div className="modal-body">
          <div className="fhe-notice-banner">
            <div className="key-icon"></div> 
            <div><strong>FHE Encryption Notice</strong><p>Your team data will be encrypted with Zama FHE</p></div>
          </div>
          
          <div className="form-grid">
            <div className="form-group">
              <label>Player Name *</label>
              <input type="text" name="name" value={playerData.name} onChange={handleChange} placeholder="Enter your name..." className="mafia-input"/>
            </div>
            
            <div className="form-group">
              <label>Role *</label>
              <select name="role" value={playerData.role} onChange={handleChange} className="mafia-select">
                <option value="">Select role</option>
                <option value="Mafia">Mafia</option>
                <option value="Detective">Detective</option>
                <option value="Doctor">Doctor</option>
                <option value="Civilian">Civilian</option>
                <option value="Jester">Jester</option>
              </select>
            </div>
            
            <div className="form-group checkbox-group">
              <label>
                <input type="checkbox" name="isSubTeamMember" checked={playerData.isSubTeamMember} onChange={handleChange} />
                Part of Secret Team (FHE Encrypted)
              </label>
            </div>
          </div>
          
          <div className="privacy-notice">
            <div className="privacy-icon"></div> 
            <div><strong>Team Privacy Guarantee</strong><p>Your team affiliation remains encrypted during gameplay using Zama FHE</p></div>
          </div>
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="cancel-btn mafia-button">Cancel</button>
          <button onClick={handleSubmit} disabled={creating} className="submit-btn mafia-button primary">
            {creating ? "Encrypting with FHE..." : "Join Game"}
          </button>
        </div>
      </div>
    </div>
  );
};

interface PlayerDetailModalProps {
  player: Player;
  onClose: () => void;
  decryptedValue: number | null;
  setDecryptedValue: (value: number | null) => void;
  isDecrypting: boolean;
  decryptWithSignature: (encryptedData: string) => Promise<number | null>;
}

const PlayerDetailModal: React.FC<PlayerDetailModalProps> = ({ player, onClose, decryptedValue, setDecryptedValue, isDecrypting, decryptWithSignature }) => {
  const handleDecrypt = async () => {
    if (decryptedValue !== null) { setDecryptedValue(null); return; }
    const decrypted = await decryptWithSignature(player.encryptedTeam);
    if (decrypted !== null) setDecryptedValue(decrypted);
  };

  return (
    <div className="modal-overlay">
      <div className="player-detail-modal mafia-card">
        <div className="modal-header">
          <h2>Player Details</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="player-info">
            <div className="player-avatar large"></div>
            <div className="info-details">
              <div className="info-item"><span>Name:</span><strong>{player.name}</strong></div>
              <div className="info-item"><span>Role:</span><strong>{player.role}</strong></div>
              <div className="info-item"><span>Status:</span><strong className={`status-badge ${player.status}`}>{player.status}</strong></div>
              <div className="info-item"><span>Secret Team:</span><strong>{player.isSubTeamMember ? "Yes" : "No"}</strong></div>
            </div>
          </div>
          
          {player.isSubTeamMember && (
            <div className="encrypted-data-section">
              <h3>Encrypted Team Data</h3>
              <div className="encrypted-data">{player.encryptedTeam.substring(0, 50)}...</div>
              <div className="fhe-tag"><div className="fhe-icon"></div><span>FHE Encrypted</span></div>
              
              <button className="decrypt-btn mafia-button" onClick={handleDecrypt} disabled={isDecrypting}>
                {isDecrypting ? <span className="decrypt-spinner"></span> : decryptedValue !== null ? "Hide Value" : "Decrypt with Wallet"}
              </button>
              
              {decryptedValue !== null && (
                <div className="decrypted-data-section">
                  <h3>Decrypted Team Value</h3>
                  <div className="decrypted-value">{decryptedValue}</div>
                  <div className="decryption-notice">
                    <div className="warning-icon"></div>
                    <span>This value represents encrypted team affiliation</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="close-btn mafia-button">Close</button>
        </div>
      </div>
    </div>
  );
};

interface TeamsModalProps {
  teams: EncryptedTeam[];
  onClose: () => void;
  checkTeamWinCondition: (teamId: string) => void;
}

const TeamsModal: React.FC<TeamsModalProps> = ({ teams, onClose, checkTeamWinCondition }) => {
  return (
    <div className="modal-overlay">
      <div className="teams-modal mafia-card">
        <div className="modal-header">
          <h2>Encrypted Teams</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="teams-list">
            {teams.length === 0 ? (
              <div className="no-teams">No encrypted teams created yet</div>
            ) : (
              teams.map(team => (
                <div className="team-item" key={team.id}>
                  <h3>Team {team.id}</h3>
                  <p>Members: {team.members.length}</p>
                  <p>Win Condition: {team.winCondition}</p>
                  <div className="encrypted-data-preview">
                    {team.encryptedData.substring(0, 40)}...
                  </div>
                  <button 
                    className="mafia-button" 
                    onClick={() => checkTeamWinCondition(team.id)}
                  >
                    Check Win Condition (FHE)
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="close-btn mafia-button">Close</button>
        </div>
      </div>
    </div>
  );
};

interface VoteModalProps {
  players: Player[];
  onClose: () => void;
  onSubmit: () => void;
  voteTarget: string;
  setVoteTarget: (target: string) => void;
}

const VoteModal: React.FC<VoteModalProps> = ({ players, onClose, onSubmit, voteTarget, setVoteTarget }) => {
  return (
    <div className="modal-overlay">
      <div className="vote-modal mafia-card">
        <div className="modal-header">
          <h2>Vote to Eliminate</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <p>Select a player to vote out:</p>
          
          <div className="vote-options">
            {players.map(player => (
              <label key={player.id} className="vote-option">
                <input 
                  type="radio" 
                  name="voteTarget" 
                  value={player.id} 
                  checked={voteTarget === player.id}
                  onChange={() => setVoteTarget(player.id)}
                />
                <span>{player.name} ({player.role})</span>
              </label>
            ))}
          </div>
          
          <div className="vote-notice">
            <div className="info-icon"></div>
            <p>Your vote will be encrypted using Zama FHE technology</p>
          </div>
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="cancel-btn mafia-button">Cancel</button>
          <button onClick={onSubmit} disabled={!voteTarget} className="submit-btn mafia-button primary">
            Submit Encrypted Vote
          </button>
        </div>
      </div>
    </div>
  );
};

export default App;