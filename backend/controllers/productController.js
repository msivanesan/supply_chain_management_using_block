// backend/controllers/productController.js
const express = require('express');
const router = express.Router();
const multer = require('multer');
const fetch = require('node-fetch'); // v2
const mongoose = require('mongoose');
const nodemailer = require('nodemailer');

const authMiddleware = require('../middleware/authMiddleware');
const User = require('../models/User');
const Product = require('../models/Product');

const { getClient, uploadJsonToIpfs } = require('../services/ipfs');
const {
  createProductWithSigner,
  assignProductWithSigner,
  confirmReceiveWithSigner,
  provider
} = require('../blockchain/productService');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } }); // 10MB

// ---------- Helpers ----------
const OBJECTID_RE = /^[0-9a-fA-F]{24}$/;

async function fetchMetadataFromIpfs(cid) {
  if (!cid) throw new Error('cid required');

  // try local ipfs node first
  try {
    const client = await getClient();
    const stream = client.cat(cid);
    let data = '';
    for await (const chunk of stream) data += chunk.toString();
    try { return JSON.parse(data); } catch (e) { return data; }
  } catch (err) {
    // fallback to gateway
  }

  const gateway = process.env.IPFS_GATEWAY || 'https://ipfs.io/ipfs';
  const url = `${gateway}/${cid}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Gateway fetch failed ${res.status} ${res.statusText}`);
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('application/json')) return res.json();
  return res.text();
}

function buildQueryFilters(query = {}) {
  const filters = {};
  if (query.productId) filters.productId = query.productId.toString();
  if (query.pending === 'true') filters.pendingReceiver = { $ne: null };
  else if (query.pending === 'false') filters.pendingReceiver = null;
  if (query.q) {
    const q = query.q;
    filters.$or = [
      { 'metadataSnapshot.name': { $regex: q, $options: 'i' } },
      { 'metadataSnapshot.sku': { $regex: q, $options: 'i' } },
      { metadataCid: { $regex: q, $options: 'i' } }
    ];
  }
  return filters;
}

async function resolveProductByIdOrOnchain(idOrOnchain) {
  if (idOrOnchain === undefined || idOrOnchain === null) {
    const e = new Error('missing id');
    e.code = 'INVALID_ID_FORMAT';
    throw e;
  }
  const str = String(idOrOnchain).trim();
  if (OBJECTID_RE.test(str)) {
    const prod = await Product.findById(str);
    if (!prod) {
      const e = new Error('product not found (mongo id)');
      e.code = 'NOT_FOUND';
      throw e;
    }
    return prod;
  }
  const asNum = Number(str);
  if (!Number.isNaN(asNum) && Number.isFinite(asNum)) {
    const prod = await Product.findOne({ productId: asNum.toString() });
    if (!prod) {
      const e = new Error('product not found (on-chain id)');
      e.code = 'NOT_FOUND';
      throw e;
    }
    return prod;
  }
  const e = new Error('invalid product id format');
  e.code = 'INVALID_ID_FORMAT';
  throw e;
}

function normalizeAddress(a) {
  if (!a) return '';
  return String(a).toLowerCase();
}

// ---------- Email setup ----------
// Use same env keys you already have from test
const smtpHost = process.env.SMTP_HOST || 'smtp.gmail.com';
const smtpPort = Number(process.env.SMTP_PORT || 465);
const smtpSecure = (process.env.SMTP_SECURE === 'true');
const smtpUser = process.env.SMTP_USER;
const smtpPass = process.env.SMTP_PASS;
const emailFrom = process.env.EMAIL_FROM || (smtpUser ? `"SCM App" <${smtpUser}>` : 'SCM App <no-reply@example.com>');

let transporter;
try {
  transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpSecure,
    auth: smtpUser && smtpPass ? { user: smtpUser, pass: smtpPass } : undefined
  });
} catch (err) {
  console.error('Failed to create nodemailer transporter:', err);
  transporter = null;
}

// Helper: find user by wallet address (case-insensitive)
async function findUserByWallet(address) {
  if (!address) return null;
  const norm = normalizeAddress(address);
  return User.findOne({ walletAddress: { $regex: new RegExp(`^${norm}$`, 'i') } }).lean();
}

// Helper: send email (non-blocking failure)
async function sendEmail({ to, subject, text, html }) {
  if (!transporter) {
    console.warn('Email transporter not configured - skipping sendEmail');
    return;
  }
  if (!to) {
    console.warn('sendEmail: missing "to" address');
    return;
  }
  try {
    const info = await transporter.sendMail({
      from: emailFrom,
      to,
      subject,
      text,
      html
    });
    console.log(`Email sent to ${to} subject="${subject}" messageId=${info.messageId}`);
  } catch (err) {
    console.warn(`Failed to send email to ${to}:`, err && err.message ? err.message : err);
  }
}

// Compose simple templates
function createdEmailTemplate({ productId, metadata, ownerAddress, ownerUser }) {
  const name = metadata?.name || `Product ${productId}`;
  const txt = `Product created: ${name}\nProduct ID: ${productId}\nOwner: ${ownerAddress}\n\nMetadata snapshot: ${JSON.stringify(metadata, null, 2)}`;
  const html = `<p><strong>Product created</strong></p>
    <p><b>${name}</b> (Product ID: ${productId}) has been created.</p>
    <p>Owner: ${ownerUser ? ownerUser.username + ' (' + ownerAddress + ')' : ownerAddress}</p>
    <pre style="white-space:pre-wrap">${JSON.stringify(metadata, null, 2)}</pre>`;
  return { subject: `SCM: Product created (${productId})`, text: txt, html };
}

function assignEmailTemplate({ productId, metadata, fromAddress, fromUser, toAddress, toUser }) {
  const name = metadata?.name || `Product ${productId}`;
  const txtSender = `You initiated a transfer of product ${name} (ID: ${productId}) to ${toAddress}.`;
  const htmlSender = `<p>You initiated a transfer of <b>${name}</b> (Product ID: ${productId}) to <b>${toUser ? toUser.username : toAddress}</b> (${toAddress}).</p>`;
  const txtReceiver = `You have been assigned product ${name} (ID: ${productId}). Please confirm receive in the app.`;
  const htmlReceiver = `<p>You have been assigned <b>${name}</b> (Product ID: ${productId}) by <b>${fromUser ? fromUser.username : fromAddress}</b>. Please confirm receive in the app.</p>`;
  return {
    sender: { subject: `SCM: Transfer initiated (${productId})`, text: txtSender, html: htmlSender },
    receiver: { subject: `SCM: Product assigned to you (${productId})`, text: txtReceiver, html: htmlReceiver }
  };
}

function confirmEmailTemplate({ productId, metadata, prevOwnerAddr, prevOwnerUser, newOwnerAddr, newOwnerUser }) {
  const name = metadata?.name || `Product ${productId}`;
  const txtReceiver = `You confirmed receiving product ${name} (ID: ${productId}).`;
  const htmlReceiver = `<p>You have confirmed receiving <b>${name}</b> (Product ID: ${productId}).</p>`;
  const txtPrevOwner = `Your transfer of product ${name} (ID: ${productId}) to ${newOwnerAddr} was confirmed.`;
  const htmlPrevOwner = `<p>Your transfer of <b>${name}</b> (Product ID: ${productId}) to <b>${newOwnerUser ? newOwnerUser.username : newOwnerAddr}</b> (${newOwnerAddr}) was confirmed.</p>`;
  return {
    receiver: { subject: `SCM: Receive confirmed (${productId})`, text: txtReceiver, html: htmlReceiver },
    prevOwner: { subject: `SCM: Transfer confirmed (${productId})`, text: txtPrevOwner, html: htmlPrevOwner }
  };
}

// ---------- Public routes ----------

/**
 * GET /api/products
 * General listing with filters: page, limit, owner, productId, q, pending, role, sort
 */
router.get('/', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, parseInt(req.query.limit || '20', 10));
    const skip = (page - 1) * limit;

    const filters = {};

    if (req.query.owner) filters.owner = { $regex: new RegExp(`^${req.query.owner}$`, 'i') };
    if (req.query.productId) filters.productId = req.query.productId.toString();
    if (req.query.pending === 'true') filters.pendingReceiver = { $ne: null };
    else if (req.query.pending === 'false') filters.pendingReceiver = null;
    if (req.query.q) {
      const q = req.query.q;
      filters.$or = [
        { 'metadataSnapshot.name': { $regex: q, $options: 'i' } },
        { 'metadataSnapshot.sku': { $regex: q, $options: 'i' } },
        { metadataCid: { $regex: q, $options: 'i' } }
      ];
    }
    if (req.query.role) {
      const users = await User.find({ role: req.query.role }).select('_id').lean();
      const userIds = users.map(u => u._id);
      filters.createdBy = { $in: userIds };
    }

    let sort = { createdAt: -1 };
    if (req.query.sort) {
      const key = req.query.sort;
      sort = key.startsWith('-') ? { [key.slice(1)]: -1 } : { [key]: 1 };
    }

    const [total, items] = await Promise.all([
      Product.countDocuments(filters),
      Product.find(filters).sort(sort).skip(skip).limit(limit).lean()
    ]);

    return res.json({ meta: { total, page, limit, totalPages: Math.ceil(total / limit) }, data: items });
  } catch (err) {
    console.error('list products error:', err);
    return res.status(500).json({ error: 'failed to list products', details: err.message });
  }
});

/**
 * GET /api/products/by-id/:id
 * Try mongo id first, then on-chain productId (numeric)
 */
router.get('/by-id/:id', async (req, res) => {
  try {
    const { id } = req.params;
    let product = null;
    if (OBJECTID_RE.test(id)) product = await Product.findById(id).lean();
    if (!product) product = await Product.findOne({ productId: id.toString() }).lean();
    if (!product) return res.status(404).json({ error: 'product not found' });
    return res.json({ product });
  } catch (err) {
    console.error('get /by-id error:', err);
    return res.status(500).json({ error: 'failed to fetch product', details: err.message });
  }
});

/**
 * GET /api/products/by-owner/:address
 */
router.get('/by-owner/:address', async (req, res) => {
  try {
    const address = req.params.address;
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, parseInt(req.query.limit || '20', 10));
    const skip = (page - 1) * limit;
    const filters = { owner: { $regex: new RegExp(`^${address}$`, 'i') } };
    const [total, items] = await Promise.all([
      Product.countDocuments(filters),
      Product.find(filters).sort({ createdAt: -1 }).skip(skip).limit(limit).lean()
    ]);
    return res.json({ meta: { total, page, limit }, data: items });
  } catch (err) {
    console.error('by-owner error:', err);
    return res.status(500).json({ error: 'failed', details: err.message });
  }
});

/**
 * GET /api/products/pending
 * All products that have a pendingReceiver
 */
router.get('/pending', async (req, res) => {
  try {
    const items = await Product.find({ pendingReceiver: { $ne: null } }).sort({ createdAt: -1 }).lean();
    return res.json({ count: items.length, data: items });
  } catch (err) {
    console.error('pending products error:', err);
    return res.status(500).json({ error: 'failed to fetch pending products' });
  }
});

// ---------- Protected routes (require auth) ----------

/**
 * POST /api/products/upload
 * multipart/form-data:
 *  - image (file) required
 *  - metadata (json string) optional
 *  - owner optional (address)
 */
router.post('/upload', authMiddleware, upload.single('image'), async (req, res) => {
  try {
    const file = req.file;
    const { owner } = req.body || {};
    let metadata = {};

    if (req.body.metadata) {
      try { metadata = JSON.parse(req.body.metadata); } catch (e) { metadata = { note: req.body.metadata }; }
    } else {
      for (const k of Object.keys(req.body || {})) {
        if (k === 'owner') continue;
        metadata[k] = req.body[k];
      }
    }

    if (!file) return res.status(400).json({ error: 'image file is required (field name: image)' });

    const minimalUser = req.user;
    const userDoc = await User.findById(minimalUser.id);
    if (!userDoc) return res.status(404).json({ error: 'user not found' });
    if (userDoc.role !== 'manufacturer') return res.status(403).json({ error: 'only manufacturers can create products' });

    // upload image to IPFS
    const ipfsClient = await getClient();
    const imageResult = await ipfsClient.add(file.buffer, { pin: true });
    const imageCid = (imageResult && (imageResult.cid ? imageResult.cid.toString() : imageResult.path)) || null;
    if (!imageCid) throw new Error('failed to get image CID from IPFS');

    metadata.image = {
      cid: imageCid,
      filename: file.originalname,
      size: file.size,
      mime: file.mimetype
    };

    // upload metadata JSON
    const metadataCid = await uploadJsonToIpfs(metadata);

    // derive wallet & call on-chain createProduct
    const ownerAddress = owner || userDoc.walletAddress;
    const wallet = await userDoc.deriveWallet();
    const signer = wallet.connect(provider);

    const { txHash, receipt, productId } = await createProductWithSigner(signer, metadataCid, ownerAddress);

    // persist
    const prodDoc = await Product.create({
      productId: productId ?? null,
      owner: ownerAddress,
      metadataCid,
      imageCid,
      metadataSnapshot: metadata,
      txHash: txHash ?? null,
      createdBy: userDoc._id
    });

    // --- Send email to owner/manufacturer ---
    (async () => {
      try {
        const ownerUser = await findUserByWallet(ownerAddress);
        const tpl = createdEmailTemplate({ productId, metadata, ownerAddress, ownerUser });
        await sendEmail({ to: ownerUser?.email || ownerAddress, subject: tpl.subject, text: tpl.text, html: tpl.html });
      } catch (e) {
        console.warn('created email send failed:', e && e.message ? e.message : e);
      }
    })();

    return res.status(201).json({
      message: 'product created',
      product: {
        id: prodDoc._id,
        productId: prodDoc.productId,
        metadataCid: prodDoc.metadataCid,
        imageCid: prodDoc.imageCid,
        txHash: prodDoc.txHash
      },
      receipt: receipt ? { blockNumber: receipt.blockNumber, transactionHash: receipt.transactionHash, status: receipt.status } : undefined
    });
  } catch (err) {
    console.error('product upload error:', err);
    if (err.message && err.message.includes('Signer does not have MANUFACTURER_ROLE')) {
      return res.status(403).json({ error: 'on-chain: signer not authorized as manufacturer' });
    }
    return res.status(500).json({ error: 'failed to upload product', details: err.message || String(err) });
  }
});

/**
 * POST /api/products/assign
 * Body: { productId: "<mongoId or onchainId>", to: "0x..." }
 * Only current owner can call.
 */
router.post('/assign', authMiddleware, async (req, res) => {
  try {
    const { productId: pidInput, to } = req.body || {};
    if (!pidInput || !to) return res.status(400).json({ error: 'productId and to address required' });

    let prod;
    try {
      prod = await resolveProductByIdOrOnchain(pidInput);
    } catch (e) {
      if (e.code === 'INVALID_ID_FORMAT') return res.status(400).json({ error: 'invalid product id format' });
      if (e.code === 'NOT_FOUND') return res.status(404).json({ error: 'product not found' });
      throw e;
    }

    const caller = req.user;
    if (!caller) return res.status(401).json({ error: 'not authenticated' });

    const dbOwner = normalizeAddress(prod.owner);
    const callerAddr = normalizeAddress(caller.walletAddress);
    if (dbOwner !== callerAddr) return res.status(403).json({ error: 'only current owner can assign product' });

    const userDoc = await User.findById(caller.id);
    if (!userDoc) return res.status(404).json({ error: 'user not found' });

    const wallet = await userDoc.deriveWallet();
    const signer = wallet.connect(provider);

    const { txHash, receipt } = await assignProductWithSigner(signer, prod.productId, to);

    // update DB with pending receiver
    prod.txHash = txHash;
    prod.pendingReceiver = to;
    await prod.save();

    // --- Notify both sender (owner) and receiver (pending) ---
    (async () => {
      try {
        const fromUser = await findUserByWallet(prod.owner);
        const toUser = await findUserByWallet(to);
        const tpl = assignEmailTemplate({
          productId: prod.productId,
          metadata: prod.metadataSnapshot,
          fromAddress: prod.owner,
          fromUser,
          toAddress: to,
          toUser
        });
        // send to sender (owner)
        await sendEmail({
          to: fromUser?.email || prod.owner,
          subject: tpl.sender.subject,
          text: tpl.sender.text,
          html: tpl.sender.html
        });
        // send to receiver (pending)
        await sendEmail({
          to: toUser?.email || to,
          subject: tpl.receiver.subject,
          text: tpl.receiver.text,
          html: tpl.receiver.html
        });
      } catch (e) {
        console.warn('assign email notification failed:', e && e.message ? e.message : e);
      }
    })();

    return res.json({
      message: 'assign transaction sent',
      productId: prod.productId,
      txHash,
      receipt: receipt ? { blockNumber: receipt.blockNumber, transactionHash: receipt.transactionHash, status: receipt.status } : undefined
    });
  } catch (err) {
    console.error('assign error:', err);
    return res.status(500).json({ error: 'assign failed', details: err.message || String(err) });
  }
});

/**
 * POST /api/products/confirm
 * Body: { productId: "<mongoId or onchainId>" }
 * Pending receiver calls this to finalize ownership.
 */
router.post('/confirm', authMiddleware, async (req, res) => {
  try {
    const { productId: pidInput } = req.body || {};
    if (!pidInput) return res.status(400).json({ error: 'productId required' });

    let prod;
    try {
      prod = await resolveProductByIdOrOnchain(pidInput);
    } catch (e) {
      if (e.code === 'INVALID_ID_FORMAT') return res.status(400).json({ error: 'invalid product id format' });
      if (e.code === 'NOT_FOUND') return res.status(404).json({ error: 'product not found' });
      throw e;
    }

    const caller = req.user;
    if (!caller) return res.status(401).json({ error: 'not authenticated' });

    const userDoc = await User.findById(caller.id);
    if (!userDoc) return res.status(404).json({ error: 'user not found' });

    const wallet = await userDoc.deriveWallet();
    const signer = wallet.connect(provider);

    const { txHash, receipt } = await confirmReceiveWithSigner(signer, prod.productId);

    // store previous owner before modify
    const prevOwner = prod.owner;

    // update DB owner & clear pendingReceiver
    prod.owner = caller.walletAddress;
    prod.txHash = txHash;
    prod.pendingReceiver = null;
    await prod.save();

    // --- Notify receiver (caller) and previous owner that transfer confirmed ---
    (async () => {
      try {
        const prevOwnerUser = await findUserByWallet(prevOwner);
        const newOwnerUser = await findUserByWallet(caller.walletAddress);
        const tpl = confirmEmailTemplate({
          productId: prod.productId,
          metadata: prod.metadataSnapshot,
          prevOwnerAddr: prevOwner,
          prevOwnerUser,
          newOwnerAddr: caller.walletAddress,
          newOwnerUser
        });
        // to receiver (confirmation)
        await sendEmail({
          to: newOwnerUser?.email || caller.walletAddress,
          subject: tpl.receiver.subject,
          text: tpl.receiver.text,
          html: tpl.receiver.html
        });
        // to previous owner (transfer completed)
        await sendEmail({
          to: prevOwnerUser?.email || prevOwner,
          subject: tpl.prevOwner.subject,
          text: tpl.prevOwner.text,
          html: tpl.prevOwner.html
        });
      } catch (e) {
        console.warn('confirm email notification failed:', e && e.message ? e.message : e);
      }
    })();

    return res.json({
      message: 'confirmReceive executed',
      productId: prod.productId,
      txHash,
      receipt: receipt ? { blockNumber: receipt.blockNumber, transactionHash: receipt.transactionHash, status: receipt.status } : undefined
    });
  } catch (err) {
    console.error('confirm error:', err);
    return res.status(500).json({ error: 'confirm failed', details: err.message || String(err) });
  }
});

/**
 * GET /api/products/my
 * List products owned by authenticated user (owner == req.user.walletAddress)
 * Query params: page, limit, q, pending (true|false), sort
 */
router.get('/my', authMiddleware, async (req, res) => {
  try {
    const caller = req.user;
    if (!caller || !caller.walletAddress) return res.status(401).json({ error: 'not authenticated' });

    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, parseInt(req.query.limit || '20', 10));
    const skip = (page - 1) * limit;

    const filters = buildQueryFilters(req.query);
    filters.owner = { $regex: new RegExp(`^${caller.walletAddress}$`, 'i') };

    let sort = { createdAt: -1 };
    if (req.query.sort) {
      const key = req.query.sort;
      sort = key.startsWith('-') ? { [key.slice(1)]: -1 } : { [key]: 1 };
    }

    const [total, items] = await Promise.all([
      Product.countDocuments(filters),
      Product.find(filters).sort(sort).skip(skip).limit(limit).lean()
    ]);

    return res.json({ meta: { total, page, limit, totalPages: Math.ceil(total / limit) }, data: items });
  } catch (err) {
    console.error('GET /api/products/my error:', err);
    return res.status(500).json({ error: 'failed to list my products', details: err.message });
  }
});

/**
 * GET /api/products/pending-for-me
 * List products where authenticated user is pendingReceiver
 */
router.get('/pending-for-me', authMiddleware, async (req, res) => {
  try {
    const caller = req.user;
    if (!caller || !caller.walletAddress) return res.status(401).json({ error: 'not authenticated' });

    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, parseInt(req.query.limit || '20', 10));
    const skip = (page - 1) * limit;

    const filters = buildQueryFilters(req.query);
    filters.pendingReceiver = { $regex: new RegExp(`^${caller.walletAddress}$`, 'i') };

    const [total, items] = await Promise.all([
      Product.countDocuments(filters),
      Product.find(filters).sort({ createdAt: -1 }).skip(skip).limit(limit).lean()
    ]);

    return res.json({ meta: { total, page, limit, totalPages: Math.ceil(total / limit) }, data: items });
  } catch (err) {
    console.error('GET /api/products/pending-for-me error:', err);
    return res.status(500).json({ error: 'failed to list pending-for-me', details: err.message });
  }
});

/**
 * GET /api/products/pending-owner
 * List products owned by user that have pendingReceiver != null
 */
router.get('/pending-owner', authMiddleware, async (req, res) => {
  try {
    const caller = req.user;
    if (!caller || !caller.walletAddress) return res.status(401).json({ error: 'not authenticated' });

    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, parseInt(req.query.limit || '20', 10));
    const skip = (page - 1) * limit;

    const filters = buildQueryFilters(req.query);
    filters.owner = { $regex: new RegExp(`^${caller.walletAddress}$`, 'i') };
    filters.pendingReceiver = { $ne: null };

    const [total, items] = await Promise.all([
      Product.countDocuments(filters),
      Product.find(filters).sort({ createdAt: -1 }).skip(skip).limit(limit).lean()
    ]);

    return res.json({ meta: { total, page, limit, totalPages: Math.ceil(total / limit) }, data: items });
  } catch (err) {
    console.error('GET /api/products/pending-owner error:', err);
    return res.status(500).json({ error: 'failed to list pending-owner products', details: err.message });
  }
});

// ---------- Strict Mongo-id route (moved to bottom to avoid route shadowing) ----------
/**
 * GET /api/products/doc/:id
 * Fetch by Mongo _id (strict 24-hex ObjectId)
 */
router.get('/doc/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!OBJECTID_RE.test(id)) {
      return res.status(400).json({ error: 'invalid product id format' });
    }
    const product = await Product.findById(id).lean();
    if (!product) return res.status(404).json({ error: 'product not found' });

    let metadata = product.metadataSnapshot;
    try {
      metadata = await fetchMetadataFromIpfs(product.metadataCid);
    } catch (e) {
      // use snapshot if IPFS fetch fails
    }

    const gateway = process.env.IPFS_GATEWAY || 'https://ipfs.io/ipfs';
    const imageUrl = product.imageCid ? `${gateway}/${product.imageCid}` : null;

    return res.json({ product, metadata, imageUrl });
  } catch (err) {
    console.error('get product error:', err);
    return res.status(500).json({ error: 'failed to fetch product', details: err.message || String(err) });
  }
});

module.exports = router;

/*
Quick endpoint examples:
- GET /api/products?limit=10&page=1&q=sku123
- GET /api/products/by-id/14
- GET /api/products/by-owner/0x...
- GET /api/products/pending
- POST /api/products/upload   (multipart, requires auth)
- POST /api/products/assign   { productId: 14, to: "0x..." } (auth)
- POST /api/products/confirm  { productId: 14 } (auth)
- GET /api/products/my        (auth)
- GET /api/products/doc/<mongoId>
*/
