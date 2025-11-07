// scripts/fundAndGrant.cjs
// Run with: npx hardhat run scripts/fundAndGrant.cjs --network localhost

// CommonJS script intended to run inside Hardhat runtime (hre).
// It reads backend/users.json, funds each address, and grants MINTER role to manufacturer.

(async () => {
  try {
    const hre = require("hardhat");
    const ethers = hre.ethers;
    const fs = require("fs");
    const path = require("path");

    // Path to manifest; adjust if your repo layout differs
    const manifestPath = path.join(__dirname, "..","..", "backend", "users.json");
    if (!fs.existsSync(manifestPath)) {
      console.error("users.json not found at:", manifestPath);
      process.exit(1);
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

    // Contract address: prefer env, otherwise default used during our dev flow
    const CONTRACT_ADDRESS = process.env.CONTRACT_ADDRESS || "0x5FbDB2315678afecb367f032d93F642f64180aa3";

    // Get deployed contract handle
    const pr = await ethers.getContractAt("ProductRegistry", CONTRACT_ADDRESS);

    // use the first signer as deployer/admin
    const signers = await ethers.getSigners();
    const deployer = signers[0];
    console.log("Using deployer:", deployer.address);

    // 1) Fund each wallet with 1 ETH
    for (const [role, info] of Object.entries(manifest)) {
      const to = info.address;
      console.log(`Funding ${role} ${to} with 1 ETH...`);
      const tx = await deployer.sendTransaction({ to, value: ethers.parseEther("1.0") });
      await tx.wait();
      const bal = await ethers.provider.getBalance(to);
      console.log(`Balance after fund for ${role}:`, ethers.formatEther(bal), "ETH");
    }

    // 2) Grant MANUFACTURER/MINTER role to manufacturer
    const MANIF_ROLE = await pr.MINTER_MANIFACTURER();
    const manufAddr = manifest.manufacturer.address;
    console.log("Granting MINTER_MANIFACTURER role to manufacturer:", manufAddr);
    const txGrant = await pr.connect(deployer).grantRole(MANIF_ROLE, manufAddr);
    await txGrant.wait();
    console.log("grantRole tx:", txGrant.hash);

    // 3) verify
    const has = await pr.hasRole(MANIF_ROLE, manufAddr);
    console.log("manufacturer has role?", has);

    // print balances summary
    for (const [role, info] of Object.entries(manifest)) {
      const bal = await ethers.provider.getBalance(info.address);
      console.log(`${role} ${info.address} balance: ${ethers.formatEther(bal)} ETH`);
    }

    process.exit(0);
  } catch (err) {
    console.error("fundAndGrant error:", err);
    process.exit(1);
  }
})();
