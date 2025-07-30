const mongoose = require('mongoose');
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

// Recreate indexes
const recreateIndexes = async () => {
  try {
    console.log('🔧 Starting to recreate indexes...');
    
    // Drop existing indexes
    console.log('🗑️ Dropping existing indexes...');
    await UserProfile.collection.dropIndexes();
    console.log('✅ Existing indexes dropped');
    
    // Create new indexes with sparse configuration
    console.log('🔨 Creating new indexes...');
    
    // Create sparse unique index for phone
    await UserProfile.collection.createIndex(
      { phone: 1 }, 
      { 
        unique: true, 
        sparse: true,
        name: 'phone_1_sparse'
      }
    );
    console.log('✅ Phone index created');
    
    // Create sparse unique index for email
    await UserProfile.collection.createIndex(
      { email: 1 }, 
      { 
        unique: true, 
        sparse: true,
        name: 'email_1_sparse'
      }
    );
    console.log('✅ Email index created');
    
    // Create sparse unique index for username
    await UserProfile.collection.createIndex(
      { username: 1 }, 
      { 
        unique: true, 
        sparse: true,
        name: 'username_1_sparse'
      }
    );
    console.log('✅ Username index created');
    
    // Create unique index for uid (this should already exist)
    await UserProfile.collection.createIndex(
      { uid: 1 }, 
      { 
        unique: true,
        name: 'uid_1'
      }
    );
    console.log('✅ UID index created');
    
    console.log('✅ All indexes recreated successfully');
    
    // List all indexes to verify
    const indexes = await UserProfile.collection.getIndexes();
    console.log('📋 Current indexes:', Object.keys(indexes));
    
  } catch (error) {
    console.error('❌ Error recreating indexes:', error);
  }
};

// Run the index recreation
const runIndexRecreation = async () => {
  await connectDB();
  await recreateIndexes();
  console.log('✅ Index recreation completed');
  process.exit(0);
};

runIndexRecreation(); 