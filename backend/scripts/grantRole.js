// scripts/grantRole.js
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');

async function main() {
  const PROVIDER_URL = process.env.PROVIDER_URL || 'http://127.0.0.1:8545';
  const REGISTRY_ADDRESS = process.env.REGISTRY_ADDRESS;
  const ABI_PATH = process.env.CONTRACT_ABI_PATH || path.resolve(__dirname, '../artifacts/contracts/ProductRegistry.sol/ProductRegistry.json');
  const PRIVATE_KEY = (process.env.PRIVATE_KEY_DEPLOYER || '').trim();

  if (!REGISTRY_ADDRESS) {
    console.error('❌ REGISTRY_ADDRESS not set in .env');
    process.exit(1);
  }

  // Load ABI
  let abi;
  try {
    const artifact = JSON.parse(fs.readFileSync(path.resolve(ABI_PATH), 'utf8'));
    abi = artifact.abi || artifact;
  } catch (err) {
    console.error('❌ Failed to load ABI from', ABI_PATH, err.message || err);
    process.exit(1);
  }

  // Provider
  const provider = new ethers.JsonRpcProvider(PROVIDER_URL);
  let signer;

  // Decide signer: prefer private key if valid, otherwise use provider's unlocked account
  if (PRIVATE_KEY) {
    // basic validation: hex string and length 66 (0x + 64 hex chars)
    if (!ethers.isHexString(PRIVATE_KEY) || PRIVATE_KEY.length !== 66) {
      console.error('❌ PRIVATE_KEY_DEPLOYER is present but invalid. It must be a 0x-prefixed 64-hex chars private key.');
      process.exit(1);
    }
    try {
      signer = new ethers.Wallet(PRIVATE_KEY, provider);
      console.log('✅ Using PRIVATE_KEY_DEPLOYER as deployer wallet (from .env)');
    } catch (err) {
      console.error('❌ Failed to create Wallet from PRIVATE_KEY_DEPLOYER:', err.message || err);
      process.exit(1);
    }
  } else {
    // no private key: try to use unlocked provider account
    try {
      const accounts = await provider.listAccounts();
      if (!accounts || accounts.length === 0) {
        console.error('❌ No unlocked accounts available from provider and PRIVATE_KEY_DEPLOYER not set.');
        console.error('   - If you run a local node (hardhat/ganache) ensure it is running and has unlocked accounts.');
        console.error('   - Or set PRIVATE_KEY_DEPLOYER in .env to a 0x... private key for the deployer.');
        process.exit(1);
      }
      // provider.getSigner accepts address or index for JsonRpcProvider
      signer = provider.getSigner(accounts[0]);
      console.log(`✅ Using provider unlocked account as deployer: ${accounts[0]}`);
    } catch (err) {
      console.error('❌ Failed to get unlocked account from provider:', err.message || err);
      process.exit(1);
    }
  }

  // Validate CLI arg (target address)
  const target = process.argv[2];
  if (!target) {
    console.error('Usage: node scripts/grantRole.js <address>');
    process.exit(1);
  }
  if (!ethers.isAddress(target)) {
    console.error('❌ target is not a valid Ethereum address:', target);
    process.exit(1);
  }

  // Contract instance with signer
  const contract = new ethers.Contract(REGISTRY_ADDRESS, abi, signer);

  // compute role hash using same string that contract expects
  const MANUFACTURER_ROLE = ethers.keccak256(ethers.toUtf8Bytes('MANUFACTURER_ROLE'));

  // Check contract code exists (helpful error), then attempt to grant
  try {
    const code = await provider.getCode(REGISTRY_ADDRESS);
    if (!code || code === '0x') {
      console.error(`❌ No contract code found at ${REGISTRY_ADDRESS} on ${PROVIDER_URL}`);
      console.error('   - Did you deploy the contract to this network?');
      process.exit(1);
    }
  } catch (err) {
    console.error('❌ Provider.getCode failed:', err.message || err);
    process.exit(1);
  }

  try {
    // optional: check if already has role
    let already = false;
    try {
      // use a read-only call via provider-connected contract (avoid runner limitations)
      const readContract = new ethers.Contract(REGISTRY_ADDRESS, abi, provider);
      already = await readContract.hasRole(MANUFACTURER_ROLE, target);
    } catch (callErr) {
      // if hasRole call fails we still attempt to grant (but log)
      console.warn('⚠️ could not call hasRole (continuing to grant):', callErr.message || callErr);
    }

    if (already) {
      console.log(`ℹ️ ${target} already has MANUFACTURER_ROLE — nothing to do.`);
      process.exit(0);
    }

    console.log(`➡️ Granting MANUFACTURER_ROLE to ${target} ...`);
    const tx = await contract.grantRole(MANUFACTURER_ROLE, target);
    console.log('tx sent:', tx.hash);
    const receipt = await tx.wait();
    console.log('tx confirmed:', receipt.transactionHash);
    console.log('✅ Role granted successfully');
    process.exit(0);
  } catch (err) {
    console.error('❌ Failed to grant role:', err.message || err);
    if (err.cause) console.error('cause:', err.cause);
    process.exit(1);
  }
}

main();
