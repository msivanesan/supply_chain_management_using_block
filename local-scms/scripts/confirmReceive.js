// scripts/confirmReceive.js
// Usage: PRODUCT_ID=1 RECEIVER_INDEX=2 npx hardhat run scripts/confirmReceive.js --network localhost

const CONTRACT_ADDRESS = process.env.CONTRACT_ADDRESS || "0x5FbDB2315678afecb367f032d93F642f64180aa3";
const PRODUCT_ID = Number(process.env.PRODUCT_ID || "2");
const RECEIVER_INDEX = Number(process.env.RECEIVER_INDEX || "2"); // index of pending receiver

async function main() {
  const signers = await ethers.getSigners();
  const receiver = signers[RECEIVER_INDEX];
  console.log("receiver:", receiver.address);

  const pr = await ethers.getContractAt("ProductRegistry", CONTRACT_ADDRESS);

  const tx = await pr.connect(receiver).confirmReceive(PRODUCT_ID);
  console.log("confirm tx hash:", tx.hash);
  await tx.wait();
  console.log("confirm mined");

  // verify owner and pending
  const prod = await pr.products(PRODUCT_ID);
  console.log("new owner on-chain:", prod.owner);
  const pending = await pr.pendingReceivers(PRODUCT_ID);
  console.log("pendingReceiver on-chain:", pending === ethers.ZeroAddress ? null : pending);
}

main().then(()=>process.exit(0)).catch(e=>{console.error(e); process.exit(1);});
