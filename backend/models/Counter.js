// src/models/Counter.js
const mongoose = require('mongoose');

const CounterSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  value: { type: Number, default: 0 }
});

CounterSchema.statics.getNext = async function (name) {
  const res = await this.findOneAndUpdate(
    { name },
    { $inc: { value: 1 } },
    { new: true, upsert: true }
  );
  return res.value;
};

module.exports = mongoose.model('Counter', CounterSchema);
