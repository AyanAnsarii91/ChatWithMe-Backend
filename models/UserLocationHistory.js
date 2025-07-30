const mongoose = require('mongoose');

const UserLocationHistorySchema = new mongoose.Schema({
  userId: { type: String, required: true, index: true },
  latitude: { type: Number, required: true },
  longitude: { type: Number, required: true },
  timestamp: { type: Date, required: true, index: true },
});

module.exports = mongoose.model('UserLocationHistory', UserLocationHistorySchema); 