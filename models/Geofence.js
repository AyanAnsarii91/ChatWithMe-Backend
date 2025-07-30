const mongoose = require('mongoose');

const GeofenceSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  name: { type: String },
  center: {
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
  },
  radius: { type: Number, required: true }, // in meters
  groupId: { type: String }, // Optional: for group geofences
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Geofence', GeofenceSchema); 