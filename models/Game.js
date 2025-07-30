const mongoose = require('mongoose');

const MoveSchema = new mongoose.Schema({
  player: { type: String, required: true }, // userId
  index: { type: Number, required: true }, // 0-8 for board position
  symbol: { type: String, enum: ['X', 'O'], required: true },
  createdAt: { type: Date, default: Date.now },
});

const GameSchema = new mongoose.Schema({
  roomId: { type: String, required: true, unique: true },
  players: [{
    userId: { type: String, required: true },
    username: String,
    symbol: { type: String, enum: ['X', 'O'] },
  }],
  moves: [MoveSchema],
  status: { type: String, enum: ['waiting', 'active', 'finished'], default: 'waiting' },
  winner: { type: String }, // userId of winner or 'draw'
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
}, { timestamps: true });

module.exports = mongoose.model('Game', GameSchema); 