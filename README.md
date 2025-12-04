# Mafia-style Game with FHE-encrypted Sub-teams 🎭🔐

This project introduces a thrilling Mafia-style game where secrecy and strategy meet **Zama's Fully Homomorphic Encryption technology**. Players engage in a classic social deduction game, now enhanced with FHE-encrypted secret sub-teams, creating a unique layer of complexity and enhancing the gaming experience.

## The Challenge of Secrecy and Trust 🤔

In social deduction games like Mafia, players often have to navigate through uncertainty and deception. Traditional setups can lead to disadvantages for certain roles and reveal crucial information that can be exploited by opponents. This lack of privacy can diminish the depth of strategy and create an unbalanced gaming experience. The challenge is how to maintain the intrigue and confidential alliances without compromising the game's integrity.

## Our FHE-Powered Solution 🌟

Leveraging **Zama's Fully Homomorphic Encryption** (FHE), this game introduces encrypted sub-teams, such as couples, who share secret victory objectives. Each team's membership and goal are encrypted, allowing for homomorphic evaluation of win conditions without exposing private information. This innovative approach not only enriches the gameplay but also ensures that player relationships and roles are nuanced and multifaceted, enhancing both strategy and replay value.

Implemented using Zama's open-source libraries, including **Concrete** and the **zama-fhe SDK**, this game provides robust security while allowing exhilarating gameplay dynamics.

## Key Features ✨

- **Encrypted Team Dynamics:** Secret two-person teams with encrypted objectives increase strategic complexity.
- **Confidential Win Conditions:** Homomorphic evaluation allows the game to determine win conditions without revealing team secrets.
- **Enhanced Strategy:** Adding encrypted roles fosters a deeper layer of interaction between players, pushing them to think critically.
- **High Replay Value:** The randomized nature of sub-teams and objectives means that no two games are ever the same.

## Technology Stack ⚙️

- **Zama's Fully Homomorphic Encryption SDK** (Concrete, TFHE-rs)
- **Ethereum Smart Contracts** (Solidity)
- **Node.js** for backend processes
- **Hardhat** for development and testing

## Project Directory Structure 📂

Here's the structure of the project files to help you navigate through the codebase:

```
Mafia_FHE_Teams/
├── contracts/
│   └── Mafia_FHE_Teams.sol
├── scripts/
│   └── deploy.js
├── test/
│   └── Mafia_FHE_Teams.test.js
├── package.json
├── hardhat.config.js
└── README.md
```

## Installation Steps 🚀

To set up the project on your local environment, follow these steps:

1. Ensure you have **Node.js** and **npm** installed on your machine.
2. Navigate to the project root directory where you have downloaded the files.
3. Run the following command to install dependencies:
   ```bash
   npm install
   ```
   This will fetch all required libraries, including Zama FHE libraries.
4. Follow additional setup instructions in the project documentation if needed.

## Build and Run Instructions 🔧

Once you have installed the necessary packages, you can compile the smart contract and run the testing suite with the following commands:

1. **Compile the Smart Contract:**
   ```bash
   npx hardhat compile
   ```
2. **Run Tests:**
   ```bash
   npx hardhat test
   ```
3. **Deploy the Smart Contract:**
   ```bash
   npx hardhat run scripts/deploy.js
   ```

Here's a simple code snippet showcasing how to interact with the encrypted sub-teams:

```solidity
// Sample Solidity Code
pragma solidity ^0.8.0;

contract Mafia_FHE_Teams {
    function checkWinCondition(bytes encryptedTeamData) public view returns (bool) {
        // Homomorphic evaluation of the win condition
        // (Implementation details would leverage Zama's FHE)
    }
}
```

## Acknowledgements 🙏

Powered by **Zama** - We extend our gratitude to the Zama team for their innovative contributions and open-source tools that empower developers like us to create confidential blockchain applications. Their technology makes it possible to explore new horizons in game design and interactive experiences.

---

Dive into the world of intrigue, strategy, and secret alliances with **Mafia-style Game with FHE-encrypted Sub-teams**. Embrace the challenge and transform your gameplay experience with the security of Zama's encryption!
