const mongoose = require('mongoose');
const UserProfile = require('../models/UserProfile');
require('dotenv').config();

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/chatwithme', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
});

async function addGeminiUser() {
  try {
    // Check if Gemini user already exists
    const existingUser = await UserProfile.findOne({
      $or: [
        { name: 'Gemini' },
        { username: 'gemini' },
        { uid: 'gemini-ai-user' }
      ]
    });

    if (existingUser) {
      console.log('✅ Gemini user already exists:', existingUser.name);
      return;
    }

    // Create Gemini user
    const geminiUser = new UserProfile({
      uid: 'gemini-ai-user',
      name: 'Gemini',
      phone: '+18002428478', // Using the same number as requested
      email: 'gemini@google.com',
      username: 'gemini',
      photoURL: 'Ai8.png',
      lastSeen: new Date(),
      lastUpdated: new Date(),
      isLocationSharingEnabled: false,
      blockedUsers: []
    });

    await geminiUser.save();
    console.log('✅ Gemini user added successfully:', geminiUser.name);
    console.log('📱 Phone:', geminiUser.phone);
    console.log('👤 Username:', geminiUser.username);
    console.log('🆔 UID:', geminiUser.uid);

  } catch (error) {
    console.error('❌ Error adding Gemini user:', error);
  } finally {
    mongoose.connection.close();
    console.log('✅ Database connection closed');
  }
}

// Run the script
addGeminiUser(); 