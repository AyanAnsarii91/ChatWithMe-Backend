const mongoose = require('mongoose');

const UserProfileSchema = new mongoose.Schema({
  uid: { type: String, required: true, unique: true },
  name: String,
  phone: { 
    type: String, 
    unique: true, 
    sparse: true, // Only index non-null values
    default: null 
  },
  dob: String,
  age: String,
  place: String,
  photoURL: String,
  telegramFileId: String, // Telegram file ID for profile pictures
  email: { 
    type: String, 
    unique: true, 
    sparse: true, // Only index non-null values
    default: null 
  },
  username: { 
    type: String, 
    unique: true, 
    sparse: true, // Only index non-null values
    default: null 
  },
  pushToken: String,
  lastSeen: { type: Date },
  lastUpdated: { type: Date }, // Last time profile was updated
  location: {
    latitude: { type: Number },
    longitude: { type: Number },
    updatedAt: { type: Date },
  },
  isLocationSharingEnabled: { type: Boolean, default: true },
  blockedUsers: [{ type: String }], // Array of blocked user UIDs
});

module.exports = mongoose.model('UserProfile', UserProfileSchema); 