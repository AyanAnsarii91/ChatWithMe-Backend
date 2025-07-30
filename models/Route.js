const mongoose = require('mongoose');

const RouteSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  name: { type: String },
  coordinates: [
    {
      latitude: { type: Number, required: true },
      longitude: { type: Number, required: true },
      timestamp: { type: Date, required: true },
    }
  ],
  groupId: { type: String }, // Optional: for group routes
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Route', RouteSchema); 