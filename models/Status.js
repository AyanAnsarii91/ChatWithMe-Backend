const mongoose = require('mongoose');

const StatusSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  mediaUrl: { type: String, required: true },
  mediaType: { type: String, enum: ['image', 'video'], required: true },
  timestamp: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true },
  telegramMediaId: { type: mongoose.Schema.Types.ObjectId, ref: 'TelegramMedia' }, // Reference to TelegramMedia
});

module.exports = mongoose.model('Status', StatusSchema); 