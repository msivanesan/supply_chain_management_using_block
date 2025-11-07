// backend/models/Product.js
const mongoose = require('mongoose');

const ProductSchema = new mongoose.Schema({
  productId: { type: String },               // on-chain product id (string for safety)
  owner: { type: String, required: true },   // owner address stored at creation
  metadataCid: { type: String, required: true }, // CID for metadata JSON
  imageCid: { type: String },                // CID for product image (optional)
  metadataSnapshot: { type: mongoose.Schema.Types.Mixed }, // optional JSON copy for quick reads
  txHash: { type: String },
  pendingReceiver: { type: String, default: null, index: true },              
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // user who created
  createdAt: { type: Date, default: () => new Date() },
  updatedAt: { type: Date, default: () => new Date() }
});
ProductSchema.index({ owner: 1, productId: 1 });
// update updatedAt on save
ProductSchema.pre('save', function (next) {
  this.updatedAt = new Date();
  next();
});

module.exports = mongoose.model('Product', ProductSchema);
