# Blockchain Supply Chain Management (SCM) System

A robust, decentralized supply chain management solution that combines the speed of **Web2 (MERN Stack)** with the security and immutability of **Web3 (Ethereum/Hardhat)**. This application tracks product lifecycles, authenticates ownership transfers, and ensures transparency from manufacturer to end-user.

## 🚀 Features

*   **Product Registry**: Mint unique products on the blockchain with immutable metadata.
*   **Secure Ownership Transfer**: Two-step verification protocol (`Assign` -> `Confirm Receive`) to prevent authorized transfers.
*   **Hybrid Architecture**:
    *   **On-Chain**: Critical ownership data & metadata hashes (Smart Contracts).
    *   **Off-Chain**: Detailed product analytics, user authentication, and strictly cached data for performance (MongoDB).
*   **Role-Based Access**: Specialized roles for Manufacturers, Distributors, and Retailers.
*   **QR Code Integration**: Scan and verify product history instantly.
*   **PDF Reports**: Generate transaction and history reports.

## 🛠️ Technology Stack

### **Blockchain Layer** (`/local-scms`)
*   **Framework**: Hardhat
*   **Language**: Solidity (Smart Contracts)
*   **Network**: Localhost (Ganache/Hardhat Node)

### **Backend Layer** (`/backend`)
*   **Runtime**: Node.js & Express.js
*   **Database**: MongoDB (Mongoose)
*   **Authentication**: Custom Session/Cookie-based Auth
*   **Storage**: IPFS (for decentralized metadata storage)

### **Frontend Layer** (`/frontend`)
*   **Framework**: React 18 (Vite)
*   **Styling**: Tailwind CSS
*   **State Management**: Zustand & TanStack Query
*   **Utilities**: `html5-qrcode`, `jspdf`

---

## 📦 Installation & Setup

Follow these steps to get the entire system running locally.

### 1. Prerequisites
*   Node.js (v16+)
*   MongoDB (Local or Atlas)
*   Git

### 2. Setup Blockchain (Local Network)
Initialize the local blockchain and deploy contracts.

```bash
cd local-scms
npm install

# Start the local Blockchain node (Ganache)
# Keep this terminal running!
npm run run
```

Open a **new terminal** to deploy contracts:
```bash
cd local-scms
# Deploy to the local network
npm run deploy:local
```
*Note: Copy the deployed **Contract Address** needed for the Backend `.env`.*

### 3. Setup Backend
Configure and start the API server.

```bash
cd backend
npm install
```

Create a `.env` file in `backend/` (based on `.env.example` if available):
```env
PORT=4000
MONGO_URI=mongodb://127.0.0.1:27017/scm_db
# Add your deployed contract address and RPC URL
CONTRACT_ADDRESS=<PASTE_YOUR_CONTRACT_ADDRESS>
RPC_URL=http://127.0.0.1:8545
```

Start the server:
```bash
npm run run
```
*Server runs on `http://localhost:4000`*

#### Optional: Data Seeding
To quickly populate the app with demo users, products, and transfers:
```bash
# In /backend directory
node scripts/seedDataWithImagesAndTransfers.js
```
*This creates demo users (manu_seed_1, dist_seed_1, etc.) and simulates product movements.*

### 4. Setup Frontend
Launch the user interface.

```bash
cd frontend/scm-frontend
npm install

# Start development server
# Start development server
npm run run
```
*App runs on `http://localhost:5173`*

## 📜 Available Command Scripts

The project includes several key scripts defined in `package.json` files to streamline development.

### Backend (`/backend/package.json`)
| Script | Command | Description |
| :--- | :--- | :--- |
| `run` | `npm run run` | Starts the Express API server on port 4000. |
| `sync` | `npm run sync` | Starts a **Real-Time Data Sync** service that listens to Blockchain events (`ProductCreated`, `Transfer`) and updates the MongoDB database automatically. |
| `test` | `npm test` | Placeholder for backend tests. |

### Blockchain (`/local-scms/package.json`)
| Script | Command | Description |
| :--- | :--- | :--- |
| `run` | `npm run run` | Starts the local Ganache Blockchain node at `http://127.0.0.1:8545`. |
| `node` | `npm run node` | Starts a standard Hardhat node (alternative). |
| `deploy:local` | `npm run deploy:local` | Deploys contracts to the local network. |
| `compile` | `npm run compile` | Compiles Solidity contracts. |

### Frontend (`/frontend/scm-frontend/package.json`)
| Script | Command | Description |
| :--- | :--- | :--- |
| `run` | `npm run run` | Starts the Vite development server. |
| `build` | `npm run build` | Builds the app for production. |

---

## 📜 Usage

1.  **Register/Login**: Create an account (Manufacturer role required for creating products).
2.  **Create Product**: Go to the dashboard and mint a new product. This creates a record on the Blockchain.
3.  **Transfer Ownership**:
    *   **Owner side**: Select a product and "Assign" it to another user's wallet address.
    *   **Receiver side**:  Log in, see the "Pending Receive" notification, and "Confirm" the transfer.
4.  **View History**: improved transparency with full custodial history.

## 📂 Project Structure

```
/
├── backend/          # Express API & MongoDB Models
├── frontend/         # React application (Vite)
└── local-scms/       # Hardhat project (Smart Contracts)
```
