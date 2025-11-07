// backend/controllers/historyController.js
const express = require('express');
const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');
const User = require('../models/User');
const Product = require('../models/Product');
const { getClient } = require('../services/ipfs'); // to optionally fetch metadata fallback

const router = express.Router();

// load contract ABI from env path (same pattern you already use)
const abiPath = process.env.CONTRACT_ABI_PATH;
if (!abiPath) {
  console.warn('HISTORY: CONTRACT_ABI_PATH not set in .env');
}
let registryAbi;
try {
  registryAbi = JSON.parse(fs.readFileSync(path.resolve(abiPath), 'utf8')).abi;
} catch (e) {
  console.error('HISTORY: failed to load contract ABI from', abiPath, e.message);
  registryAbi = null;
}

// helper: simple gateway fetch fallback for metadata (if needed)
async function fetchMetadataFromIpfs(cid) {
  if (!cid) return null;
  // try local client first
  try {
    const client = await getClient();
    const stream = client.cat(cid);
    let data = '';
    for await (const chunk of stream) data += chunk.toString();
    try { return JSON.parse(data); } catch (e) { return data; }
  } catch (err) {
    // fallback gateway
    try {
      const gateway = process.env.IPFS_GATEWAY || 'https://ipfs.io/ipfs';
      const res = await (await import('node-fetch')).default(`${gateway}/${cid}`);
      if (!res.ok) return null;
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('application/json')) return await res.json();
      return await res.text();
    } catch (e) {
      return null;
    }
  }
}

// API key middleware for this route (header: x-api-key)
function requireApiKey(req, res, next) {
  const key = req.header('x-api-key') || '';
  if (!process.env.HISTORY_API_KEY) {
    return res.status(500).json({ error: 'server not configured: HISTORY_API_KEY missing' });
  }
  if (!key || key !== process.env.HISTORY_API_KEY) {
    return res.status(401).json({ error: 'invalid or missing API key' });
  }
  next();
}

// GET /api/history/:productId
// productId is the on-chain numeric id (e.g. 3)
router.get('/:productId', requireApiKey, async (req, res) => {
  try {
    const rawId = req.params.productId;
    if (!rawId) return res.status(400).json({ error: 'productId required' });

    // Try to parse as integer
    const productIdNum = Number(rawId);
    if (!Number.isFinite(productIdNum) || productIdNum <= 0) {
      return res.status(400).json({ error: 'invalid productId (must be positive integer)' });
    }

    // Connect to chain
    if (!process.env.PROVIDER_URL || !process.env.REGISTRY_ADDRESS || !registryAbi) {
      return res.status(500).json({ error: 'blockchain config missing (PROVIDER_URL, REGISTRY_ADDRESS, CONTRACT_ABI_PATH)' });
    }
    const provider = new ethers.JsonRpcProvider(process.env.PROVIDER_URL);
    const contract = new ethers.Contract(process.env.REGISTRY_ADDRESS, registryAbi, provider);

    // Build filters for only this product id
    // Use BigInt if necessary; ethers will accept number for indexed uint256 but BigInt is safest
    const pidBig = BigInt(productIdNum);
    const createdFilter = contract.filters.ProductCreated(pidBig);
    const assignedFilter = contract.filters.ProductAssigned(pidBig);
    const receivedFilter = contract.filters.ProductReceived(pidBig);

    // Query events (from block 0 to latest). On local chain this is fine.
    const [createdEvents, assignedEvents, receivedEvents] = await Promise.all([
      contract.queryFilter(createdFilter, 0, 'latest'),
      contract.queryFilter(assignedFilter, 0, 'latest'),
      contract.queryFilter(receivedFilter, 0, 'latest')
    ]);

    // Normalize and merge events into a single chronological list
    const events = [];

    for (const ev of createdEvents) {
      events.push({
        type: 'created',
        blockNumber: ev.blockNumber,
        txHash: ev.transactionHash,
        args: ev.args // productId, owner, metadataHash
      });
    }
    for (const ev of assignedEvents) {
      events.push({
        type: 'assigned',
        blockNumber: ev.blockNumber,
        txHash: ev.transactionHash,
        args: ev.args // productId, from, to
      });
    }
    for (const ev of receivedEvents) {
      events.push({
        type: 'received',
        blockNumber: ev.blockNumber,
        txHash: ev.transactionHash,
        args: ev.args // productId, receiver
      });
    }

    // sort by block number then by logIndex if available for stable ordering
    events.sort((a, b) => {
      if (a.blockNumber !== b.blockNumber) return a.blockNumber - b.blockNumber;
      return 0;
    });

    // Load DB product record (find by on-chain productId string)
    const dbRecord = await Product.findOne({ productId: productIdNum.toString() }).lean();

    // load metadata (prefer on-chain metadata if created event present; fallback to DB snapshot)
    let metadata = null;
    if (createdEvents.length > 0) {
      // metadataHash == CID in your design
      const firstCreated = createdEvents[0].args?.metadataHash;
      if (firstCreated) {
        // strip if bytes/string weirdness
        const cid = String(firstCreated);
        metadata = await fetchMetadataFromIpfs(cid) || null;
      }
    }
    if (!metadata && dbRecord && dbRecord.metadataSnapshot) metadata = dbRecord.metadataSnapshot;

    // Build participants: collect all addresses appearing in events + dbRecord.owner
    const addrs = new Set();
    if (dbRecord && dbRecord.owner) addrs.add(String(dbRecord.owner).toLowerCase());
    for (const ev of events) {
      const a = ev.args;
      if (!a) continue;
      // on your contract signatures differ per event; map known arg positions/names
      if (ev.type === 'created') {
        if (a.owner) addrs.add(String(a.owner).toLowerCase());
      } else if (ev.type === 'assigned') {
        // args might be [productId, from, to] or named, both should work
        if (a.from) addrs.add(String(a.from).toLowerCase());
        if (a.to) addrs.add(String(a.to).toLowerCase());
      } else if (ev.type === 'received') {
        if (a.receiver) addrs.add(String(a.receiver).toLowerCase());
      }
    }

    // Query user docs in one go
    const addrArray = Array.from(addrs);
    const participants = {};
    if (addrArray.length > 0) {
      // case-insensitive match - use regex anchored
      const regexes = addrArray.map(a => new RegExp(`^${a}$`, 'i'));
      // We can query by walletAddress in $in but case-insensitive requires multiple ORs:
      const orClauses = regexes.map(r => ({ walletAddress: r }));
      const users = await User.find({ $or: orClauses }).lean();
      for (const u of users) {
        if (u.walletAddress) participants[String(u.walletAddress).toLowerCase()] = {
          _id: u._id,
          username: u.username,
          role: u.role,
          walletAddress: u.walletAddress
        };
      }
    }

    // Build transferSequence: map events into human-friendly steps
    const transferSequence = [];
    if (events.length === 0) {
      // if no on-chain events, but DB record exists -> indicate DB owner
      if (dbRecord) {
        transferSequence.push({
          step: 'dbOwner',
          note: 'no on-chain created event — owner from DB',
          owner: dbRecord.owner,
          ownerUser: participants[String(dbRecord.owner || '').toLowerCase()] || null
        });
      }
    } else {
      for (const ev of events) {
        if (ev.type === 'created') {
          const ownerAddr = ev.args?.owner ? String(ev.args.owner) : null;
          transferSequence.push({
            step: 'created',
            blockNumber: ev.blockNumber,
            txHash: ev.txHash,
            owner: ownerAddr,
            ownerUser: ownerAddr ? (participants[String(ownerAddr).toLowerCase()] || null) : null,
            metadataHash: ev.args?.metadataHash ? String(ev.args.metadataHash) : null
          });
        } else if (ev.type === 'assigned') {
          const from = ev.args?.from ? String(ev.args.from) : null;
          const to = ev.args?.to ? String(ev.args.to) : null;
          transferSequence.push({
            step: 'assigned',
            blockNumber: ev.blockNumber,
            txHash: ev.txHash,
            from,
            fromUser: from ? (participants[String(from).toLowerCase()] || null) : null,
            to,
            toUser: to ? (participants[String(to).toLowerCase()] || null) : null
          });
        } else if (ev.type === 'received') {
          const receiver = ev.args?.receiver ? String(ev.args.receiver) : null;
          transferSequence.push({
            step: 'received',
            blockNumber: ev.blockNumber,
            txHash: ev.txHash,
            receiver,
            receiverUser: receiver ? (participants[String(receiver).toLowerCase()] || null) : null
          });
        }
      }
    }

    // Build ownershipChain: stepwise owner snapshot with 'sinceBlock'
    // We'll walk through transferSequence and track owner changes
    const ownershipChain = [];
    let currentOwner = null;
    let sinceBlock = null;

    // If there was a created event first, start from that
    const createdEv = transferSequence.find(s => s.step === 'created');
    if (createdEv) {
      currentOwner = createdEv.owner;
      sinceBlock = createdEv.blockNumber;
      ownershipChain.push({
        address: currentOwner,
        user: currentOwner ? (participants[String(currentOwner).toLowerCase()] || null) : null,
        sinceBlock
      });
    } else if (dbRecord && dbRecord.owner) {
      // if no on-chain created event but DB owner exists, start with DB owner (sinceBlock unknown)
      currentOwner = dbRecord.owner;
      ownershipChain.push({
        address: currentOwner,
        user: participants[String(currentOwner).toLowerCase()] || null,
        sinceBlock: null
      });
    }

    // Now process assigned/received pairs to update owner
    // We process transferSequence in chronological order
    for (const step of transferSequence) {
      if (step.step === 'assigned' && step.to) {
        // assigned sets pendingReceiver; owner remains until received
        // we mark a pending transfer — but ownership only changes on 'received'
        // we don't modify ownershipChain yet
        continue;
      }
      if (step.step === 'received' && step.receiver) {
        // ownership changes to receiver at this block
        const newOwner = step.receiver;
        // only push if different
        const last = ownershipChain.length ? ownershipChain[ownershipChain.length - 1] : null;
        if (!last || String(last.address).toLowerCase() !== String(newOwner).toLowerCase()) {
          ownershipChain.push({
            address: newOwner,
            user: participants[String(newOwner).toLowerCase()] || null,
            sinceBlock: step.blockNumber || null
          });
        }
      }
    }

    return res.json({
      productId: productIdNum,
      dbRecord: dbRecord || null,
      metadata: metadata || null,
      participants,
      transferSequence,
      ownershipChain
    });
  } catch (err) {
    console.error('history error:', err);
    return res.status(500).json({ error: 'failed to fetch product history', details: err.message || String(err) });
  }
});

module.exports = router;
