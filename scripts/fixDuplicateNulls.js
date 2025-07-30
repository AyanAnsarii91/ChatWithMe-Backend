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

// Fix duplicate null values
const fixDuplicateNulls = async () => {
  try {
    console.log('🔧 Starting to fix duplicate null values...');
    
    // Find all profiles with null phone numbers
    const nullPhoneProfiles = await UserProfile.find({ phone: null });
    console.log(`Found ${nullPhoneProfiles.length} profiles with null phone numbers`);
    
    // Find all profiles with null email addresses
    const nullEmailProfiles = await UserProfile.find({ email: null });
    console.log(`Found ${nullEmailProfiles.length} profiles with null email addresses`);
    
    // Find all profiles with null usernames
    const nullUsernameProfiles = await UserProfile.find({ username: null });
    console.log(`Found ${nullUsernameProfiles.length} profiles with null usernames`);
    
    // Update profiles to use unique values for null fields
    let updatedCount = 0;
    
    for (const profile of nullPhoneProfiles) {
      // Generate a unique phone number for profiles with null phone
      const uniquePhone = `temp_${profile.uid}_${Date.now()}`;
      await UserProfile.findByIdAndUpdate(profile._id, { phone: uniquePhone });
      updatedCount++;
    }
    
    for (const profile of nullEmailProfiles) {
      // Generate a unique email for profiles with null email
      const uniqueEmail = `temp_${profile.uid}@temp.com`;
      await UserProfile.findByIdAndUpdate(profile._id, { email: uniqueEmail });
      updatedCount++;
    }
    
    for (const profile of nullUsernameProfiles) {
      // Generate a unique username for profiles with null username
      const uniqueUsername = `temp_${profile.uid}_${Date.now()}`;
      await UserProfile.findByIdAndUpdate(profile._id, { username: uniqueUsername });
      updatedCount++;
    }
    
    console.log(`✅ Updated ${updatedCount} profiles to fix duplicate null values`);
    
    // Verify the fix
    const remainingNullPhones = await UserProfile.find({ phone: null });
    const remainingNullEmails = await UserProfile.find({ email: null });
    const remainingNullUsernames = await UserProfile.find({ username: null });
    
    console.log(`📊 After fix: ${remainingNullPhones.length} null phones, ${remainingNullEmails.length} null emails, ${remainingNullUsernames.length} null usernames`);
    
  } catch (error) {
    console.error('❌ Error fixing duplicate nulls:', error);
  }
};

// Run the fix
const runFix = async () => {
  await connectDB();
  await fixDuplicateNulls();
  console.log('✅ Fix completed');
  process.exit(0);
};

runFix(); 