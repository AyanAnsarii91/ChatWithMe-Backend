const mongoose = require('mongoose');

const UserMessagesSchema = new mongoose.Schema({
  sender: { type: String, required: true },
  receiver: { type: String }, // For user-to-user
  group: { type: String },    // For group messages
  text: { type: String, required: true },
  time: { type: Date, default: Date.now },
  type: { type: String, enum: ['user', 'group'], required: true },
});

module.exports = mongoose.model('UserMessages', UserMessagesSchema); 