const mongoose = require('mongoose');

const UserMessagesSchema = new mongoose.Schema({
  sender: { type: String, required: true },
  senderId: { type: String, required: true }, // Add senderId field
  receiver: { type: String }, // For user-to-user
  receiverId: { type: String, required: true }, // Add receiverId field
  group: { type: String },    // For group messages
  text: {
    type: String,
    required: function() { return !this.isFile; },
    default: function() {
      if (this.isFile) {
        if (this.fileCategory === 'image') return '📷 Photo';
        if (this.fileCategory === 'video') return '🎥 Video';
        if (this.fileCategory === 'audio') return '🎵 Audio';
        return this.fileName || '📄 Document';
      }
      return '';
    }
  },
  time: { type: Date, default: Date.now },
  type: { type: String, enum: ['user', 'group'], required: true },
  starred: { type: Boolean, default: false }, // New field for starred messages
  messageId: { type: String }, // Unique message ID for status tracking
  status: { type: String, enum: ['sent', 'delivered', 'read'], default: 'sent' }, // Message status
  telegramMediaId: { type: mongoose.Schema.Types.ObjectId, ref: 'TelegramMedia' }, // Reference to TelegramMedia
  // File and media fields
  isFile: { type: Boolean, default: false },
  fileName: { type: String },
  fileType: { type: String },
  fileCategory: { type: String }, // image, video, audio, document
  mediaUrl: { type: String },
  // Enhanced tracking fields for offline delivery
  sentAt: { type: Date, default: Date.now },
  deliveredAt: { type: Date },
  readAt: { type: Date },
  retryCount: { type: Number, default: 0 },
  lastDeliveryAttempt: { type: Date },
  // Reply tracking
  replyTo: {
    id: { type: String },
    text: { type: String },
    sender: { type: String },
    isFile: { type: Boolean },
    fileName: { type: String },
    fileType: { type: String },
    fileCategory: { type: String },
  },
});

// Index for better query performance
UserMessagesSchema.index({ receiverId: 1, status: 1, sentAt: 1 });
UserMessagesSchema.index({ messageId: 1 });
UserMessagesSchema.index({ senderId: 1, receiverId: 1 });

module.exports = mongoose.model('UserMessages', UserMessagesSchema); 