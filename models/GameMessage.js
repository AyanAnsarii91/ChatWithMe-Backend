const mongoose = require('mongoose');

const GameMessageSchema = new mongoose.Schema({
  gameId: { type: mongoose.Schema.Types.ObjectId, ref: 'Game', required: true },
  sender: { type: String, required: true }, // userId
  username: { type: String },
  message: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('GameMessage', GameMessageSchema); 