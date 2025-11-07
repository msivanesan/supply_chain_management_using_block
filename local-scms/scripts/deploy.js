// scripts/deploy.js
import hardhatpkg from "hardhat";
const { ethers } = hardhatpkg;
import fs from "fs";
import path from "path";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying from:", deployer.address);

  const ProductRegistry = await ethers.getContractFactory("ProductRegistry");
  const pr = await ProductRegistry.deploy();
  const receipt = await pr.waitForDeployment(); // ethers v6

  console.log("ProductRegistry deployed to:", pr.target);
  // Save useful deployment info for backend/other scripts
  const out = {
    deployed_to: pr.target,
    deployer: deployer.address,
    txHash: receipt.transactionHash || null,
    network: (process.env.HARDHAT_NETWORK || "localhost")
  };

  const outDir = path.resolve("./deployments");
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "local.json"), JSON.stringify(out, null, 2));
  console.log("Wrote deployments/local.json");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
