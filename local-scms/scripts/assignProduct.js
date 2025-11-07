// scripts/assignProduct.js
// Usage: PRODUCT_ID=1 TO_INDEX=2 npx hardhat run scripts/assignProduct.js --network localhost
// Where TO_INDEX is the signer index to assign to (0=deployer,1=manufacturer,2=distributor...)

const CONTRACT_ADDRESS = process.env.CONTRACT_ADDRESS || "0x5FbDB2315678afecb367f032d93F642f64180aa3";
const PRODUCT_ID = Number(process.env.PRODUCT_ID || "2");
const OWNER_INDEX = Number(process.env.OWNER_INDEX || "1"); // signer index of current owner (manufacturer)
const TO_INDEX = Number(process.env.TO_INDEX || "2");       // signer index of assignee (distributor)

async function main() {
  const signers = await ethers.getSigners();
  const owner = signers[OWNER_INDEX];
  const to = signers[TO_INDEX];
  console.log("owner:", owner.address, "assignTo:", to.address);

  const pr = await ethers.getContractAt("ProductRegistry", CONTRACT_ADDRESS);

  // call assignTo as owner
  const tx = await pr.connect(owner).assignTo(PRODUCT_ID, to.address);
  console.log("assign tx hash:", tx.hash);
  await tx.wait();
  console.log("assign mined");

  // verify pendingReceiver
  const pending = await pr.pendingReceivers(PRODUCT_ID);
  console.log("pendingReceiver on-chain:", pending === ethers.ZeroAddress ? null : pending);
}

main().then(()=>process.exit(0)).catch(e=>{console.error(e); process.exit(1);});
