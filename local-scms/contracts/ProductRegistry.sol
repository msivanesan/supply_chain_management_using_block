// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/access/AccessControl.sol";

/// @title ProductRegistry (SCM core) with simple on-chain auto-increment id
contract ProductRegistry is AccessControl {
    uint256 private _productIdCounter; // simple counter

    // Role identifiers
    bytes32 public constant MANUFACTURER_ROLE = keccak256("MANUFACTURER_ROLE");

    // Events
    event ProductCreated(uint256 indexed productId, address indexed owner, string metadataHash);
    event ProductAssigned(uint256 indexed productId, address indexed from, address indexed to);
    event ProductReceived(uint256 indexed productId, address indexed receiver);

    error CallerNotManufacturer(address caller);

    struct Product {
        uint256 id;
        address owner;
        string metadataHash;
    }

    mapping(uint256 => Product) public products;
    mapping(uint256 => address) public pendingReceivers;

    /// @notice Create a new product with auto-generated id
    function createProduct(string calldata metadataHash, address owner) external returns (uint256 productId) {
        if (!hasRole(MANUFACTURER_ROLE, msg.sender)) {
            revert CallerNotManufacturer(msg.sender);
        }
        require(owner != address(0), "invalid owner");

        // increment counter and assign id
        _productIdCounter += 1;
        productId = _productIdCounter;

        products[productId] = Product(productId, owner, metadataHash);

        emit ProductCreated(productId, owner, metadataHash);
        return productId;
    }

    function assignTo(uint256 productId, address to) external {
        require(products[productId].id != 0, "product not exists");
        require(products[productId].owner == msg.sender, "you are not the current owner");
        require(to != address(0), "invalid receiver");

        pendingReceivers[productId] = to;
        emit ProductAssigned(productId, msg.sender, to);
    }

    function confirmReceive(uint256 productId) external {
        address pending = pendingReceivers[productId];
        require(pending != address(0), "no pending transfer");
        require(pending == msg.sender, "only pending receiver can confirm");

        products[productId].owner = msg.sender;
        delete pendingReceivers[productId];

        emit ProductReceived(productId, msg.sender);
    }

    constructor() {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    /// @notice returns number of created products
    function totalProducts() external view returns (uint256) {
        return _productIdCounter;
    }
}
