const mongoose = require('mongoose');
const Status = require('../models/Status');
const UserProfile = require('../models/UserProfile');

// Connect to MongoDB
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/test');
    console.log('MongoDB connected');
  } catch (error) {
    console.error('MongoDB connection error:', error);
    process.exit(1);
  }
};

// Test status fetching
const testStatuses = async () => {
  try {
    console.log('🔧 Testing status fetching...');
    
    // Get all statuses
    const statuses = await Status.find({}).sort({ timestamp: -1 });
    console.log(`Found ${statuses.length} total statuses`);
    
    if (statuses.length === 0) {
      console.log('❌ No statuses found in database');
      return;
    }
    
    // Get user profiles
    const userIds = [...new Set(statuses.map(s => s.userId))];
    console.log(`Unique user IDs: ${userIds.join(', ')}`);
    
    const userProfiles = await UserProfile.find({ uid: { $in: userIds } });
    console.log(`Found ${userProfiles.length} user profiles`);
    
    // Check each status
    statuses.forEach((status, index) => {
      const userProfile = userProfiles.find(p => p.uid === status.userId);
      console.log(`Status ${index + 1}:`);
      console.log(`  - ID: ${status._id}`);
      console.log(`  - User ID: ${status.userId}`);
      console.log(`  - Media URL: ${status.mediaUrl}`);
      console.log(`  - Media Type: ${status.mediaType}`);
      console.log(`  - Timestamp: ${status.timestamp}`);
      console.log(`  - User Profile Found: ${userProfile ? 'Yes' : 'No'}`);
      if (userProfile) {
        console.log(`  - User Name: ${userProfile.name || userProfile.username || 'N/A'}`);
        console.log(`  - User Photo: ${userProfile.photoURL || 'N/A'}`);
      }
      console.log('');
    });
    
    // Test the API endpoint
    console.log('🔧 Testing API endpoint...');
    const now = new Date();
    const validStatuses = await Status.find({ expiresAt: { $gt: now } }).sort({ timestamp: -1 });
    console.log(`Found ${validStatuses.length} valid (non-expired) statuses`);
    
    // Get user profiles for valid statuses
    const validUserIds = [...new Set(validStatuses.map(s => s.userId))];
    const validUserProfiles = await UserProfile.find({ uid: { $in: validUserIds } });
    const userProfileMap = validUserProfiles.reduce((acc, profile) => {
      acc[profile.uid] = profile;
      return acc;
    }, {});
    
    // Add user information to each status
    const statusesWithUserInfo = validStatuses.map(status => {
      const userProfile = userProfileMap[status.userId];
      return {
        ...status.toObject(),
        userName: userProfile?.name || userProfile?.username || 'User',
        userPhotoURL: userProfile?.photoURL || 'https://placehold.co/55x55'
      };
    });
    
    console.log('✅ Statuses with user info:');
    statusesWithUserInfo.forEach((status, index) => {
      console.log(`  ${index + 1}. ${status.userName} - ${status.userPhotoURL}`);
    });
    
  } catch (error) {
    console.error('❌ Error testing statuses:', error);
  }
};

// Run the test
const runTest = async () => {
  await connectDB();
  await testStatuses();
  console.log('✅ Test completed');
  process.exit(0);
};

runTest(); 