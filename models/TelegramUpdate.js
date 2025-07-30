const mongoose = require('mongoose');

const TelegramUpdateSchema = new mongoose.Schema({
  update_id: { type: Number, required: true, unique: true },
  message: { type: Object }, // Raw Telegram message object
  received_at: { type: Date, default: Date.now },
  chat_id: { type: String },
  user_id: { type: String },
  message_type: { type: String }, // text, photo, video, etc.
});

module.exports = mongoose.model('TelegramUpdate', TelegramUpdateSchema); 