const mongoose = require('mongoose');

const TelegramMediaSchema = new mongoose.Schema({
  file_id: { type: String, required: true },
  file_unique_id: { type: String, required: true },
  file_type: { type: String, enum: ['photo', 'video', 'document', 'audio'], required: true },
  mime_type: { type: String },
  file_size: { type: Number },
  original_name: { type: String },
  uploaded_by: { type: String, required: true }, // userId or sender
  uploaded_at: { type: Date, default: Date.now },
  chat_message_id: { type: String }, // Link to UserMessages if needed
  extra: { type: Object }, // For any additional Telegram fields
});

module.exports = mongoose.model('TelegramMedia', TelegramMediaSchema); 