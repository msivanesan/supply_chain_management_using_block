const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("ProductRegistry transfer flow", function () {
  it("assign -> confirmReceive should update owner and emit events", async function () {
    const [deployer, manufacturer, distributor] = await ethers.getSigners();

    // deploy contract from deployer
    const PR = await ethers.getContractFactory("ProductRegistry", deployer);
    const pr = await PR.deploy();
    await pr.waitForDeployment();

    // grant MINTER_MANIFACTURER role to manufacturer so they can create products
    // read role constant from contract (safer across ethers versions)
    const MANIF_ROLE = await pr.MINTER_MANIFACTURER();

    await pr.grantRole(MANIF_ROLE, manufacturer.address);

    // manufacturer creates productId = 1
    await pr
      .connect(manufacturer)
      .createProduct(1, "ipfs://meta1", manufacturer.address);

    // manufacturer assigns to distributor
    await expect(pr.connect(manufacturer).assignTo(1, distributor.address))
      .to.emit(pr, "ProductAssigned")
      .withArgs(1, manufacturer.address, distributor.address);

    // pending receiver should be distributor
    expect(await pr.pendingReceivers(1)).to.equal(distributor.address);

    // distributor confirms receipt
    await expect(pr.connect(distributor).confirmReceive(1))
      .to.emit(pr, "ProductReceived")
      .withArgs(1, distributor.address);

    // owner should now be distributor
    const prod = await pr.products(1);
    expect(prod.owner).to.equal(distributor.address);
  });
});
