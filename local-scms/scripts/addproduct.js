// scripts/addProduct.js
// Usage: npx hardhat run scripts/addProduct.js --network localhost

const CONTRACT_ADDRESS = process.env.CONTRACT_ADDRESS || "0x5FbDB2315678afecb367f032d93F642f64180aa3"; // replace if different
const PRODUCT_ID = Number(process.env.PRODUCT_ID || "2");
const METADATA = process.env.METADATA || "ipfs://meta1";

async function main() {
  const [deployer, manufacturer, distributor, retailer] = await ethers.getSigners();
  console.log("deployer:", deployer.address);
  console.log("manufacturer:", manufacturer.address);

  // get contract instance (uses Hardhat ethers)
  const pr = await ethers.getContractAt("ProductRegistry", CONTRACT_ADDRESS);

  // ensure deployer (admin) grants minter role to manufacturer
  const MINTER_ROLE = await pr.MINTER_MANIFACTURER();
  // check if manufacturer already has role
  const has = await pr.hasRole(MINTER_ROLE, manufacturer.address);
  if (!has) {
    console.log("Granting MINTER role to manufacturer...");
    const txGrant = await pr.connect(deployer).grantRole(MINTER_ROLE, manufacturer.address);
    console.log("grantRole tx hash:", txGrant.hash);
    await txGrant.wait();
    console.log("grantRole mined");
  } else {
    console.log("Manufacturer already has minter role");
  }

  // call createProduct as manufacturer (custodial signer in node)
  console.log(`Creating product ${PRODUCT_ID} with metadata ${METADATA} by manufacturer ${manufacturer.address}...`);
  const txCreate = await pr.connect(manufacturer).createProduct(PRODUCT_ID, METADATA, manufacturer.address);
  console.log("createProduct tx hash:", txCreate.hash);
  await txCreate.wait();
  console.log("createProduct mined");

  // read product struct
  const prod = await pr.products(PRODUCT_ID);
  console.log("on-chain product:", {
    id: prod.id.toString ? prod.id.toString() : prod.id,
    owner: prod.owner,
    metadataHash: prod.metadataHash
  });

  // also show pendingReceiver (should be zero addr)
  const pending = await pr.pendingReceivers(PRODUCT_ID);
  console.log("pendingReceiver:", pending === ethers.ZeroAddress ? null : pending);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("script error:", err);
    process.exit(1);
  });
