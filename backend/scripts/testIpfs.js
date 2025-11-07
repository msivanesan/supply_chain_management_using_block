// scripts/testIpfs.js
require('dotenv').config();
const { uploadJsonToIpfs } = require('../services/ipfs');

(async () => {
  try {
    const sample = { name: "Widget A", batch: "BATCH-2025-10-05", timestamp: new Date().toISOString() };
    const cid = await uploadJsonToIpfs(sample);
    console.log('Uploaded CID:', cid);
  } catch (err) {
    console.error('IPFS upload failed:', err);
  }
})();
