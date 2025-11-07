// backend/blockchain/productService.js
const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');
require('dotenv').config();

const PROVIDER_URL = process.env.PROVIDER_URL || 'http://127.0.0.1:8545';
const REGISTRY_ADDRESS = process.env.REGISTRY_ADDRESS;
const ABI_PATH = process.env.CONTRACT_ABI_PATH;

if (!REGISTRY_ADDRESS || !ABI_PATH) {
  throw new Error('Missing REGISTRY_ADDRESS or CONTRACT_ABI_PATH in .env');
}

const artifactPath = path.resolve(ABI_PATH);
if (!fs.existsSync(artifactPath)) {
  throw new Error(`ABI file not found at ${artifactPath}`);
}
const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));
const registryAbi = artifact.abi;

const provider = new ethers.JsonRpcProvider(PROVIDER_URL);
const registry = new ethers.Contract(REGISTRY_ADDRESS, registryAbi, provider);

/**
 * sendTxWithNonce - calls txFunc(overrides) with explicit nonce and retry on nonce errors
 * txFunc: async (overrides) => TransactionResponse
 */
async function sendTxWithNonce(txFunc, signerAddress) {
  const MAX_RETRIES = 2;
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      // use 'pending' to include pending txs in nonce calculation
      const nonce = await provider.getTransactionCount(signerAddress, 'pending');

      const overrides = { nonce };
      const tx = await txFunc(overrides);
      const receipt = await tx.wait();
      return { tx, receipt };
    } catch (err) {
      const msg = (err && (err.message || (err.info && err.info.error && err.info.error.message))) || '';
      const isNonceErr = err && (
        err.code === 'NONCE_EXPIRED' ||
        /nonce too low|nonce has already been used|replacement transaction underpriced|Nonce too low/i.test(msg)
      );
      if (isNonceErr && attempt + 1 < MAX_RETRIES) {
        console.warn('sendTxWithNonce: nonce-related error, retrying once after delay...', msg);
        await new Promise(r => setTimeout(r, 400));
        continue;
      }
      console.error('sendTxWithNonce: unrecoverable error:', msg || err);
      throw err;
    }
  }
}

/**
 * createProductWithSigner
 */
async function createProductWithSigner(signer, metadataHash, ownerAddress) {
  try {
    const registryWithSigner = registry.connect(signer);

    const MANUFACTURER_ROLE = ethers.keccak256(ethers.toUtf8Bytes('MANUFACTURER_ROLE'));
    const signerAddress = await signer.getAddress();
    const hasRole = await registryWithSigner.hasRole(MANUFACTURER_ROLE, signerAddress);

    if (!hasRole) {
      throw new Error('Signer does not have MANUFACTURER_ROLE');
    }

    const txFunc = (overrides) => registryWithSigner.createProduct(metadataHash, ownerAddress, overrides);
    const { tx, receipt } = await sendTxWithNonce(txFunc, signerAddress);

    // try parsing ProductCreated from receipt logs using contract interface
    let productId = null;
    try {
      for (const log of receipt.logs) {
        try {
          const parsed = registry.interface.parseLog(log);
          if (parsed && parsed.name === 'ProductCreated' && parsed.args && parsed.args.productId) {
            productId = parsed.args.productId.toString();
            break;
          }
        } catch (_) { /* skip logs that don't match */ }
      }
    } catch (_e) {
      /* ignore parsing errors */
    }

    return { txHash: tx.hash, receipt, productId };
  } catch (err) {
    console.error('createProductWithSigner failed:', err.message || err);
    throw err;
  }
}

/**
 * assignProductWithSigner
 */
async function assignProductWithSigner(signer, productId, toAddress) {
  try {
    const registryWithSigner = registry.connect(signer);
    const signerAddress = await signer.getAddress();

    const txFunc = (overrides) => registryWithSigner.assignTo(productId, toAddress, overrides);
    const { tx, receipt } = await sendTxWithNonce(txFunc, signerAddress);

    return { txHash: tx.hash, receipt };
  } catch (err) {
    console.error('assignProductWithSigner failed:', err.message || err);
    throw err;
  }
}

/**
 * confirmReceiveWithSigner
 */
async function confirmReceiveWithSigner(signer, productId) {
  try {
    const registryWithSigner = registry.connect(signer);
    const signerAddress = await signer.getAddress();

    const txFunc = (overrides) => registryWithSigner.confirmReceive(productId, overrides);
    const { tx, receipt } = await sendTxWithNonce(txFunc, signerAddress);

    return { txHash: tx.hash, receipt };
  } catch (err) {
    console.error('confirmReceiveWithSigner failed:', err.message || err);
    throw err;
  }
}

module.exports = {
  createProductWithSigner,
  assignProductWithSigner,
  confirmReceiveWithSigner,
  provider,
  registry
};
