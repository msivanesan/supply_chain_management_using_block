// scripts/seedDataWithImagesAndTransfers.js
// Run: node -r dotenv/config scripts/seedDataWithImagesAndTransfers.js

const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
require('dotenv').config();

// Adjust these paths if your project structure differs
const User = require('../models/User');
const Product = require('../models/Product');
const { uploadJsonToIpfs, getClient } = require('../services/ipfs');
const { grantManufacturerRole } = require('../blockchain/grantRole');
const {
  createProductWithSigner,
  assignProductWithSigner,
  confirmReceiveWithSigner,
  provider
} = require('../blockchain/productService');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/scm_db';
const IMAGES_DIR = path.resolve(__dirname, 'seed-images'); // put images there

async function connectDB() {
  await mongoose.connect(MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true });
  console.log('Connected to MongoDB for seeding');
}

// ensure we have a full Mongoose document (so instance methods exist)
async function ensureFullUserDoc(userLike) {
  if (!userLike) throw new Error('userLike missing');
  if (userLike instanceof mongoose.Model) return userLike;
  if (userLike._id) {
    const doc = await User.findById(userLike._id);
    if (doc) return doc;
  }
  if (userLike.username) {
    const doc = await User.findOne({ username: userLike.username });
    if (doc) return doc;
  }
  if (userLike.walletAddress) {
    const doc = await User.findOne({ walletAddress: userLike.walletAddress });
    if (doc) return doc;
  }
  throw new Error('Could not resolve full user document for ' + JSON.stringify(userLike).slice(0, 200));
}

async function createUserIfNotExists({ username, email, password, role }) {
  let existing = await User.findOne({ username });
  if (existing) {
    console.log(`User ${username} already exists -> ${existing._id}`);
    return existing;
  }

  console.log(`Creating user ${username} (${role})...`);
  const created = await User.createWithHdWallet({
    username,
    email,
    loginPassword: password,
    role,
    walletPassword: 'walletSeedPw'
  });

  const full = await ensureFullUserDoc(created);
  console.log(`Created user ${username} -> ${full._id} (${full.walletAddress})`);

  if (role === 'manufacturer') {
    try {
      await grantManufacturerRole(full.walletAddress);
      console.log(`Granted MANUFACTURER_ROLE to ${full.walletAddress}`);
    } catch (err) {
      console.warn('grantManufacturerRole warning:', err.message || err);
    }
  }

  return full;
}

async function pinImage(filePath) {
  const client = await getClient();
  const buffer = fs.readFileSync(filePath);
  const res = await client.add(buffer, { pin: true });
  const cid = res && (res.cid ? res.cid.toString() : res.path);
  return cid;
}

async function uploadMetadataObj(metadata) {
  return await uploadJsonToIpfs(metadata);
}

async function addProductWithImage(manufacturerLike, metadata, imagePath) {
  try {
    const userDoc = await ensureFullUserDoc(manufacturerLike);

    let imageCid = null;
    if (imagePath) {
      imageCid = await pinImage(imagePath);
      metadata.image = { cid: imageCid, filename: path.basename(imagePath) };
      console.log(`Pinned image ${path.basename(imagePath)} -> ${imageCid}`);
    }

    const metadataCid = await uploadMetadataObj(metadata);
    console.log(`Uploaded metadata -> ${metadataCid}`);

    const wallet = await userDoc.deriveWallet();
    const signer = wallet.connect(provider);

    const { txHash, receipt, productId } = await createProductWithSigner(signer, metadataCid, userDoc.walletAddress);
    console.log(`createProduct txHash=${txHash} productId=${productId}`);

    const prodDoc = await Product.create({
      productId: productId ?? null,
      owner: userDoc.walletAddress,
      metadataCid,
      imageCid,
      metadataSnapshot: metadata,
      txHash: txHash ?? null,
      createdBy: userDoc._id
    });

    console.log(`Saved product in DB _id=${prodDoc._id} productId=${prodDoc.productId}`);
    return prodDoc;
  } catch (err) {
    console.error('addProductWithImage error:', err.message || err);
    throw err;
  }
}

// simulate one assign + optionally confirm
async function simulateTransfer(productDoc, fromUserLike, toUserLikeOrAddress, autoConfirm = true) {
  const fromUser = await ensureFullUserDoc(fromUserLike);

  // resolve toAddress and optional recipient doc
  let toAddress = null;
  let toUserDoc = null;
  if (typeof toUserLikeOrAddress === 'string') {
    toAddress = toUserLikeOrAddress;
    toUserDoc = await User.findOne({ walletAddress: toAddress });
  } else {
    toUserDoc = await ensureFullUserDoc(toUserLikeOrAddress);
    toAddress = toUserDoc.walletAddress;
  }

  console.log(`Assigning productId=${productDoc.productId} from ${fromUser.username} -> ${toAddress}`);

  const fromWallet = await fromUser.deriveWallet();
  const fromSigner = fromWallet.connect(provider);

  const assignRes = await assignProductWithSigner(fromSigner, productDoc.productId, toAddress);
  console.log('assign txHash:', assignRes.txHash);

  productDoc.txHash = assignRes.txHash;
  await productDoc.save();

  // small delay before confirm to let node update state
  await new Promise(r => setTimeout(r, 600));

  if (autoConfirm && toUserDoc) {
    const toWallet = await toUserDoc.deriveWallet();
    const toSigner = toWallet.connect(provider);

    const confirmRes = await confirmReceiveWithSigner(toSigner, productDoc.productId);
    console.log('confirm txHash:', confirmRes.txHash);

    productDoc.owner = toAddress;
    productDoc.txHash = confirmRes.txHash;
    await productDoc.save();

    console.log(`Confirmed: productId=${productDoc.productId} now owned by ${toAddress}`);
  } else {
    console.log(`Assigned (pending confirm) productId=${productDoc.productId} -> ${toAddress}`);
  }
}

// retry wrapper for simulateTransfer
async function safeSimulateTransfer(productDoc, fromUser, toUser, autoConfirm = true, maxAttempts = 2) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await simulateTransfer(productDoc, fromUser, toUser, autoConfirm);
      return;
    } catch (err) {
      console.warn(`safeSimulateTransfer attempt ${attempt} failed:`, err.message || err);
      if (attempt === maxAttempts) throw err;
      await new Promise(r => setTimeout(r, 700));
    }
  }
}

async function runSeed() {
  try {
    await connectDB();

    // create users
    const manu1 = await createUserIfNotExists({ username: 'manu_seed_1', email: 'manu1@seed.local', password: '123456789', role: 'manufacturer' });
    const manu2 = await createUserIfNotExists({ username: 'manu_seed_2', email: 'manu2@seed.local', password: '123456789', role: 'manufacturer' });

    const dist1 = await createUserIfNotExists({ username: 'dist_seed_1', email: 'dist1@seed.local', password: '123456789', role: 'distributor' });
    const dist2 = await createUserIfNotExists({ username: 'dist_seed_2', email: 'dist2@seed.local', password: '123456789', role: 'distributor' });

    const retail1 = await createUserIfNotExists({ username: 'retail_seed_1', email: 'ret1@seed.local', password: '123456789', role: 'retailer' });
    const retail2 = await createUserIfNotExists({ username: 'retail_seed_2', email: 'ret2@seed.local', password: '123456789', role: 'retailer' });

    // images
    let imageFiles = [];
    if (fs.existsSync(IMAGES_DIR)) {
      imageFiles = fs.readdirSync(IMAGES_DIR).filter(f => /\.(jpe?g|png|webp|gif)$/i.test(f));
    }
    console.log('Images found:', imageFiles.length);

    // create products for each manufacturer (2 each)
    const allProducts = [];
    const manufacturers = [manu1, manu2];
    let imgIdx = 0;
    for (const m of manufacturers) {
      for (let i = 1; i <= 2; i++) {
        const metadata = {
          name: `Seed Product ${m.username} #${i}`,
          sku: `SEED-${m.username}-${i}`,
          batch: `BATCH-${Date.now()}-${i}`,
          createdAt: new Date().toISOString(),
          manufacturer: m.username,
          description: `Auto-seeded product ${i} for ${m.username}`
        };
        const imagePath = imageFiles.length ? path.join(IMAGES_DIR, imageFiles[imgIdx % imageFiles.length]) : null;
        imgIdx++;
        const prod = await addProductWithImage(m, metadata, imagePath);
        allProducts.push(prod);
      }
    }

    // transfers:
    if (allProducts.length >= 1) {
      const p0 = allProducts[0];
      await safeSimulateTransfer(p0, manu1, dist1, true);
      await safeSimulateTransfer(p0, dist1, retail1, true);
    }
    if (allProducts.length >= 3) {
      const p2 = allProducts[2];
      await safeSimulateTransfer(p2, manu2, dist2, false); // assigned but not confirmed
    }

    console.log('\nSeeding finished. Products summary:');
    for (const p of allProducts) {
      console.log({ dbId: p._id.toString(), productId: p.productId, owner: p.owner, metadataCid: p.metadataCid });
    }
  } catch (err) {
    console.error('Seeding failed:', err);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB');
    process.exit(0);
  }
}

runSeed();
