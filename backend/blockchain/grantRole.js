// backend/blockchain/grantRole.js
const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');
require('dotenv').config();

const RPC = process.env.PROVIDER_URL || 'http://127.0.0.1:8545';
const REGISTRY_ADDRESS = process.env.REGISTRY_ADDRESS;
const ABI_PATH = process.env.CONTRACT_ABI_PATH;
const DEPLOYER_PK = process.env.PRIVATE_KEY_DEPLOYER || null;

if (!REGISTRY_ADDRESS) {
  console.error('❌ REGISTRY_ADDRESS missing in .env');
  process.exit(1);
}
if (!ABI_PATH) {
  console.error('❌ CONTRACT_ABI_PATH missing in .env');
  process.exit(1);
}

// load ABI
let registryAbi;
try {
  const artifactPath = path.resolve(ABI_PATH);
  const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));
  registryAbi = artifact.abi;
  console.log('✅ Loaded ABI from', artifactPath);
} catch (err) {
  console.error('❌ Failed to load ABI:', err.message || err);
  process.exit(1);
}

const provider = new ethers.JsonRpcProvider(RPC);
function getRegistryContract() {
  return new ethers.Contract(REGISTRY_ADDRESS, registryAbi, provider);
}

/**
 * Robust admin signer resolution:
 * - If PRIVATE_KEY_DEPLOYER present -> use Wallet(privateKey)
 * - Else ask the node for eth_accounts and use provider.getSigner(accountAddress)
 */
async function getAdminSigner() {
  if (DEPLOYER_PK) {
    const wallet = new ethers.Wallet(DEPLOYER_PK, provider);
    console.log('✅ Using admin wallet from PRIVATE_KEY_DEPLOYER:', wallet.address);
    return wallet;
  }

  // Ask node for accounts
  let accounts = [];
  try {
    accounts = await provider.send('eth_accounts', []);
  } catch (e) {
    console.warn('Could not call eth_accounts on provider:', e.message || e);
  }

  if (Array.isArray(accounts) && accounts.length > 0) {
    const addr = accounts[0];
    // use provider.getSigner(address) which is stable
    try {
      const signer = provider.getSigner(addr);
      console.log('✅ Using provider account as admin signer:', addr);
      return signer;
    } catch (e) {
      console.warn('provider.getSigner(addr) failed, falling back to walletless signer:', e.message || e);
    }
  }

  throw new Error('No admin signer available: set PRIVATE_KEY_DEPLOYER in .env or run a node that exposes eth_accounts (e.g., Hardhat/Ganache).');
}

// role hash
const MANUFACTURER_ROLE = ethers.keccak256(ethers.toUtf8Bytes('MANUFACTURER_ROLE'));

async function grantManufacturerRole(address) {
  const registry = getRegistryContract();

  // ensure contract exists at address
  const code = await provider.getCode(REGISTRY_ADDRESS);
  if (!code || code === '0x') {
    throw new Error(`No contract code found at ${REGISTRY_ADDRESS} on ${RPC}`);
  }

  // resolve signer
  const signer = await getAdminSigner();

  // connect registry to signer for write & read (ethers v6)
  const registryWithSigner = registry.connect(signer);

  // check if already has role (try connected call, fallback to provider call)
  try {
    const has = await registryWithSigner.hasRole(MANUFACTURER_ROLE, address);
    if (has) {
      console.log(`ℹ️ ${address} already has MANUFACTURER_ROLE`);
      return { granted: false, alreadyHad: true };
    }
  } catch (err) {
    console.warn('hasRole on connected registry failed:', err.message || err);
    // fallback provider-only
    try {
      const providerOnly = getRegistryContract();
      const has2 = await providerOnly.hasRole(MANUFACTURER_ROLE, address);
      if (has2) {
        console.log(`ℹ️ ${address} already has MANUFACTURER_ROLE (provider check)`);
        return { granted: false, alreadyHad: true };
      }
    } catch (err2) {
      console.warn('provider.hasRole fallback also failed:', err2.message || err2);
      // continue to attempt grant
    }
  }

  // finally attempt grantRole transaction
  const tx = await registryWithSigner.grantRole(MANUFACTURER_ROLE, address);
  const receipt = await tx.wait();
  console.log(`✅ Granted MANUFACTURER_ROLE to ${address} — tx ${receipt.hash}`);
  return { granted: true, txHash: receipt.transactionHash };
}

/**
 * Revoke MANUFACTURER_ROLE from an address (idempotent)
 */
async function revokeManufacturerRole(address) {
  const registry = getRegistryContract();

  // ensure contract exists
  const code = await provider.getCode(REGISTRY_ADDRESS);
  if (!code || code === '0x') {
    throw new Error(`No contract code found at ${REGISTRY_ADDRESS} on ${RPC}`);
  }

  const signer = await getAdminSigner();
  const registryWithSigner = registry.connect(signer);

  // Check hasRole first (optional, avoids gas if not needed)
  try {
    const has = await registryWithSigner.hasRole(MANUFACTURER_ROLE, address);
    if (!has) {
      console.log(`ℹ️ ${address} does not have MANUFACTURER_ROLE — nothing to revoke`);
      return { revoked: false, alreadyAbsent: true };
    }
  } catch (err) {
    // If read fails, continue to attempt revoke (we'll catch tx errors)
    console.warn('Warning: hasRole check failed before revoke:', err.message || err);
  }

  // Execute revokeRole transaction
  try {
    const tx = await registryWithSigner.revokeRole(MANUFACTURER_ROLE, address);
    console.log('revokeRole tx response:', { hash: tx.hash });
    let receipt;
    try { receipt = await tx.wait(); } catch (e) { console.warn('tx.wait() failed:', e.message || e); }
    const txHash = (receipt && (receipt.transactionHash || receipt.transactionHash === '')) ? receipt.transactionHash : tx.hash;
    console.log(`✅ Revoked MANUFACTURER_ROLE from ${address} — txHash: ${txHash}`);
    return { revoked: true, txHash };
  } catch (err) {
    console.error('❌ revokeManufacturerRole failed:', err);
    throw err;
  }
}

module.exports = { grantManufacturerRole, revokeManufacturerRole, MANUFACTURER_ROLE, getRegistryContract };
  
