// backend/scripts/sync.js
require("dotenv").config();
const mongoose = require("mongoose");
const Product = require("../models/Product");
const { ethers } = require("ethers");
const ABI =
  require("../../local-scms/artifacts/contracts/ProductRegistry.sol/ProductRegistry.json").abi;

async function main() {
  await mongoose.connect(process.env.MONGO_URL);
  console.log("Backend Sync: Connected to MongoDB");

  // Prefer WebSocket provider for reliable event subscription in local dev
  // Ensure your Hardhat node is started (npx hardhat node) which exposes ws://127.0.0.1:8545
  const WS =
    process.env.RPC_WS ||
    process.env.RPC_URL?.replace(/^http/, "ws") ||
    "ws://127.0.0.1:8545";
  console.log("Using WS provider:", WS);

  // ethers v6 WebSocket provider
  const provider = new ethers.WebSocketProvider(WS);

  // Recreate contract with WS provider so .on() subscriptions are pushed by the node
  const contract = new ethers.Contract(
    process.env.CONTRACT_ADDRESS,
    ABI,
    provider
  );

  // optional: handle provider errors / reconnect logging
  provider.on("error", (err) => {
    console.error("WS provider error", err);
  });
  provider._websocket?.on("close", (code) => {
    console.warn("WS closed with code", code);
  });

  contract.on("ProductCreated", async (productId, owner, metadataHash) => {
    const id = Number(productId);
    await Product.findByIdAndUpdate(
      id,
      {
        owner,
        metadataHash,
        updatedAt: new Date(),
      },
      { upsert: true, setDefaultsOnInsert: true }
    );
    console.log("Backend Sync: Inserted product", id);
  });

  contract.on("ProductAssigned", async (productId, from, to) => {
    const id = Number(productId);
    await Product.findByIdAndUpdate(
      id,
      {
        pendingReceiver: to,
        updatedAt: new Date(),
      },
      { upsert: true, setDefaultsOnInsert: true }
    );
    console.log("Backend Sync: Pending set", id, "->", to);
  });

  contract.on("ProductReceived", async (productId, receiver) => {
    const id = Number(productId);
    await Product.findByIdAndUpdate(
      id,
      {
        owner: receiver,
        pendingReceiver: null,
        updatedAt: new Date(),
      },
      { upsert: true, setDefaultsOnInsert: true }
    );
    console.log("Backend Sync: Received and owner updated", id);
  });

  console.log("Backend Sync: Listening for events...");
}

main().catch((err) => {
  console.error("Backend Sync error:", err);
  process.exit(1);
});
