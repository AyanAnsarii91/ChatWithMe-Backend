const mongoose = require('mongoose');

const GroupSchema = new mongoose.Schema({
  name: { type: String, required: true },
  description: { type: String },
  image: { type: String }, // URL to group image
  telegramFileId: { type: String }, // Telegram file ID for group DP
  createdBy: { type: String, required: true }, // userId of creator
  admins: [{ type: String, required: true }], // userIds
  members: [{ type: String, required: true }], // userIds
  inviteLink: { type: String }, // Optional invite link
  events: [
    {
      type: { type: String, required: true }, // e.g., 'created', 'name_changed', 'member_added', etc.
      user: { type: String }, // userId who performed the action
      target: { type: String }, // userId or info about the target (e.g., added/removed/promoted user)
      value: { type: String }, // e.g., new name/description
      timestamp: { type: Date, default: Date.now },
    }
  ],
}, { timestamps: true });

module.exports = mongoose.model('Group', GroupSchema); 