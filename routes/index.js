const express = require('express');
const router = express.Router();

// Import route modules
const profileRoutes = require('./profileRoutes');
const gameRoutes = require('./gameRoutes');
const groupRoutes = require('./groupRoutes');
const mapRoutes = require('./mapRoutes');
const telegramMediaRoutes = require('./telegramMediaRoutes');
const telegramUpdateRoutes = require('./telegramUpdateRoutes');
const uploadRoutes = require('./uploadRoutes');
const debugRoutes = require('./debug');
const pushController = require('../controllers/pushController');

// Simple ping endpoint to test connectivity
router.get('/ping', (req, res) => {
  res.json({
    message: 'pong',
    timestamp: new Date().toISOString(),
    status: 'OK'
  });
});

// Health check endpoint
router.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    message: 'Backend is running',
    timestamp: new Date().toISOString(),
    endpoints: {
      ping: '/ping',
      health: '/health',
      profile: '/api/profile',
      telegram: '/api/telegram-media'
    }
  });
});

// Debug routes
router.get('/debug/calls', (req, res) => {
  res.json({
    message: 'Debug calls endpoint',
    timestamp: new Date().toISOString(),
    data: []
  });
});

// User groups route
router.get('/api/users/:userId/groups', async (req, res) => {
  try {
    const { userId } = req.params;
    const Group = require('../models/Group');

    // Find groups where user is a member
    const groups = await Group.find({
      members: userId
    }).select('_id name description image createdBy members admins');

    res.json(groups);
  } catch (error) {
    console.error('Error fetching user groups:', error);
    res.status(500).json({ error: 'Failed to fetch user groups' });
  }
});

// Contacts route
router.post('/api/contacts/registered', async (req, res) => {
  try {
    const { phones, emails } = req.body;

    if ((!phones || phones.length === 0) && (!emails || emails.length === 0)) {
      return res.status(400).json({ error: 'phones or emails required' });
    }

    const UserProfile = require('../models/UserProfile');
    const { normalizeIndianPhone } = require('../utils/phoneUtils');

    let users = [];

    if (phones && phones.length > 0) {
      const normalizedPhones = phones.map(normalizeIndianPhone).filter(Boolean);
      if (normalizedPhones.length > 0) {
        const phoneUsers = await UserProfile.find({ phone: { $in: normalizedPhones } });
        users = [...users, ...phoneUsers];
      }

      // Also check for ChatGPT's original phone number
      const chatGPTPhone = '+18002428478';
      if (phones.includes(chatGPTPhone)) {
        const chatGPTUser = await UserProfile.findOne({ phone: chatGPTPhone });
        if (chatGPTUser && !users.some(u => u.uid === chatGPTUser.uid)) {
          users.push(chatGPTUser);
        }
      }
    }

    if (emails && emails.length > 0) {
      const emailUsers = await UserProfile.find({ email: { $in: emails } });
      // Merge and deduplicate
      users = [
        ...users,
        ...emailUsers.filter(eu => !users.some(u => u.uid === eu.uid))
      ];
    }

    // Always include ChatGPT user in the results
    const chatGPTUser = await UserProfile.findOne({
      $or: [
        { name: 'ChatGPT' },
        { username: 'chatgpt' }
      ]
    });

    if (chatGPTUser && !users.some(u => u.uid === chatGPTUser.uid)) {
      users.push(chatGPTUser);
    }

    res.json(users);
  } catch (error) {
    console.error('Error finding registered contacts:', error);
    res.status(500).json({ error: 'Failed to find registered contacts' });
  }
});

// Direct profile route for backward compatibility
router.get('/api/profile/:uid', async (req, res) => {
  try {
    const { uid } = req.params;
    const UserProfile = require('../models/UserProfile');

    const profile = await UserProfile.findOne({ uid });
    if (!profile) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    res.json(profile);
  } catch (error) {
    console.error('Error fetching profile:', error);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

// Update profile photo route
router.put('/api/profile/update-photo', async (req, res) => {
  try {
    const { uid, photoURL, telegramFileId } = req.body;

    if (!uid || !photoURL) {
      return res.status(400).json({ error: 'uid and photoURL are required' });
    }

    const UserProfile = require('../models/UserProfile');

    const updatedProfile = await UserProfile.findOneAndUpdate(
      { uid },
      {
        photoURL,
        telegramFileId,
        lastUpdated: new Date()
      },
      { upsert: true, new: true }
    );

    if (!updatedProfile) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json(updatedProfile);
  } catch (error) {
    console.error('Error updating profile photo:', error);
    res.status(500).json({ error: 'Failed to update profile photo' });
  }
});

// Get all profiles route - DEPRECATED: This endpoint should not be used for global user discovery
// Use contacts-based discovery instead
router.get('/api/profile', async (req, res) => {
  try {
    // Return empty array to prevent global user discovery
    // Users should only see contacts-based users via socket events
    res.json([]);
  } catch (error) {
    console.error('Error fetching profiles:', error);
    res.status(500).json({ error: 'Failed to fetch profiles' });
  }
});



// Status routes
router.get('/api/statuses', async (req, res) => {
  try {
    const Status = require('../models/Status');
    const UserProfile = require('../models/UserProfile');
    const now = new Date();
    const statuses = await Status.find({ expiresAt: { $gt: now } }).sort({ timestamp: -1 });
    console.log('Found statuses:', statuses.length);

    // Get unique user IDs from statuses
    const userIds = [...new Set(statuses.map(status => status.userId))];

    // Fetch user profiles for all status creators
    const userProfiles = await UserProfile.find({ uid: { $in: userIds } }, 'uid username name photoURL email');
    const userProfileMap = {};
    userProfiles.forEach(profile => {
      userProfileMap[profile.uid] = profile;
    });

    // Add user information to each status
    const statusesWithUserInfo = statuses.map(status => {
      const userProfile = userProfileMap[status.userId];
      return {
        ...status.toObject(),
        userName: userProfile?.name || userProfile?.username || 'User',
        userPhotoURL: userProfile?.photoURL || 'https://placehold.co/55x55'
      };
    });

    res.json({ statuses: statusesWithUserInfo });
  } catch (error) {
    console.error('Error fetching statuses:', error);
    res.status(500).json({ error: 'Failed to fetch statuses' });
  }
});

// Create status route
router.post('/api/status', async (req, res) => {
  try {
    const { userId, mediaUrl, mediaType } = req.body;

    if (!userId || !mediaUrl || !mediaType) {
      return res.status(400).json({ error: 'Missing userId, mediaUrl, or mediaType' });
    }

    const Status = require('../models/Status');
    const timestamp = new Date();
    const expiresAt = new Date(timestamp.getTime() + 24 * 60 * 60 * 1000); // 24 hours

    const status = await Status.create({
      userId,
      mediaUrl,
      mediaType,
      timestamp,
      expiresAt,
    });

    // Get user profile for socket emission
    const UserProfile = require('../models/UserProfile');
    const userProfile = await UserProfile.findOne({ uid: userId }, 'uid username name photoURL email');

    // Create status object with user info
    const statusWithUserInfo = {
      ...status.toObject(),
      userName: userProfile?.name || userProfile?.username || 'User',
      userPhotoURL: userProfile?.photoURL || 'https://placehold.co/55x55'
    };

    // Emit to socket for real-time updates
    const { io } = require('../server');
    if (io) {
      io.emit('new_status', statusWithUserInfo);
    }

    res.json({ status: statusWithUserInfo });
  } catch (error) {
    console.error('Error creating status:', error);
    res.status(500).json({ error: 'Failed to create status' });
  }
});

// Delete status route
router.delete('/api/status/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const Status = require('../models/Status');

    const status = await Status.findByIdAndDelete(id);
    if (!status) {
      return res.status(404).json({ error: 'Status not found' });
    }

    // If status has Telegram media, clean it up
    if (status.telegramMediaId) {
      try {
        const TelegramMedia = require('../models/TelegramMedia');
        await TelegramMedia.findByIdAndDelete(status.telegramMediaId);
        console.log('✅ Telegram media cleaned up for status:', id);
      } catch (telegramError) {
        console.error('⚠️ Failed to clean up Telegram media:', telegramError);
      }
    }

    res.json({ success: true, message: 'Status deleted successfully' });
  } catch (error) {
    console.error('Error deleting status:', error);
    res.status(500).json({ error: 'Failed to delete status' });
  }
});

// Status upload with base64 route
router.post('/api/status-base64', async (req, res) => {
  try {
    const { userId, base64, mediaType, fileName } = req.body;

    if (!userId || !base64 || !mediaType || !fileName) {
      return res.status(400).json({ error: 'Missing userId, base64, mediaType, or fileName' });
    }

    // Check file size (base64 is ~33% larger than binary)
    const base64Size = Buffer.byteLength(base64, 'base64');
    if (base64Size > 5 * 1024 * 1024) {
      return res.status(413).json({ error: 'File too large. Max 5MB allowed.' });
    }

    const fs = require('fs');
    const path = require('path');
    const { v4: uuidv4 } = require('uuid');

    // Decode and save file
    const ext = mediaType === 'image' ? '.jpg' : '.mp4';
    const safeName = fileName.replace(/[^a-zA-Z0-9.\-_]/g, '');
    const uniqueName = uuidv4() + '-' + safeName;
    const uploadsDir = path.join(__dirname, '../uploads');
    const filePath = path.join(uploadsDir, uniqueName);
    const fileBuffer = Buffer.from(base64, 'base64');

    // Ensure uploads directory exists
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    fs.writeFileSync(filePath, fileBuffer);
    const fileUrl = `${req.protocol}://${req.get('host')}/uploads/${uniqueName}`;

    // Create status
    const Status = require('../models/Status');
    const timestamp = new Date();
    const expiresAt = new Date(timestamp.getTime() + 24 * 60 * 60 * 1000);

    const status = await Status.create({
      userId,
      mediaUrl: fileUrl,
      mediaType,
      timestamp,
      expiresAt,
    });

    // Get user profile for socket emission
    const UserProfile = require('../models/UserProfile');
    const userProfile = await UserProfile.findOne({ uid: userId }, 'uid username name photoURL email');

    // Create status object with user info
    const statusWithUserInfo = {
      ...status.toObject(),
      userName: userProfile?.name || userProfile?.username || 'User',
      userPhotoURL: userProfile?.photoURL || 'https://placehold.co/55x55'
    };

    // Emit to socket for real-time updates
    const { io } = require('../server');
    if (io) {
      io.emit('new_status', statusWithUserInfo);
    }

    res.json({ status: statusWithUserInfo });
  } catch (error) {
    console.error('Error uploading status with base64:', error);
    res.status(500).json({ error: 'Failed to upload status' });
  }
});

// Message status and offline delivery routes
router.get('/api/messages/status/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const { status = 'sent' } = req.query;

    const messages = await UserMessages.find({
      receiverId: userId,
      status: status
    }).sort({ sentAt: -1 }).limit(50);

    res.json({ messages });
  } catch (error) {
    console.error('Error fetching message status:', error);
    res.status(500).json({ error: 'Failed to fetch message status' });
  }
});

router.put('/api/messages/:messageId/status', async (req, res) => {
  try {
    const { messageId } = req.params;
    const { status } = req.body;

    if (!['sent', 'delivered', 'read'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const updateData = { status };
    if (status === 'delivered') {
      updateData.deliveredAt = new Date();
    } else if (status === 'read') {
      updateData.readAt = new Date();
    }

    await UserMessages.updateOne(
      { messageId },
      { $set: updateData }
    );

    res.json({ success: true, messageId, status });
  } catch (error) {
    console.error('Error updating message status:', error);
    res.status(500).json({ error: 'Failed to update message status' });
  }
});

router.get('/api/messages/pending/:userId', async (req, res) => {
  try {
    const { userId } = req.params;

    const pendingMessages = await UserMessages.find({
      receiverId: userId,
      status: 'sent',
      sentAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
    }).sort({ sentAt: 1 });

    res.json({ messages: pendingMessages });
  } catch (error) {
    console.error('Error fetching pending messages:', error);
    res.status(500).json({ error: 'Failed to fetch pending messages' });
  }
});

router.post('/api/messages/bulk-status', async (req, res) => {
  try {
    const { messageIds, status } = req.body;

    if (!Array.isArray(messageIds) || !['sent', 'delivered', 'read'].includes(status)) {
      return res.status(400).json({ error: 'Invalid request data' });
    }

    const updateData = { status };
    if (status === 'delivered') {
      updateData.deliveredAt = new Date();
    } else if (status === 'read') {
      updateData.readAt = new Date();
    }

    await UserMessages.updateMany(
      { messageId: { $in: messageIds } },
      { $set: updateData }
    );

    res.json({ success: true, updatedCount: messageIds.length });
  } catch (error) {
    console.error('Error updating bulk message status:', error);
    res.status(500).json({ error: 'Failed to update message status' });
  }
});

// Direct profile POST route for saving/updating profile
router.post('/api/profile', async (req, res) => {
  try {
    const { uid, name, phone, dob, age, place, email, username, photoURL } = req.body;

    if (!uid) {
      return res.status(400).json({ error: 'uid is required' });
    }

    const UserProfile = require('../models/UserProfile');
    const { normalizeIndianPhone } = require('../utils/phoneUtils');

    // Normalize phone number if provided
    const normalizedPhone = phone ? normalizeIndianPhone(phone) : phone;

    // Check for duplicate phone (other than self)
    if (normalizedPhone) {
      const existingPhone = await UserProfile.findOne({ phone: normalizedPhone, uid: { $ne: uid } });
      if (existingPhone) {
        return res.status(400).json({ error: 'Phone number already in use.' });
      }
    }

    // Check for duplicate username (other than self)
    if (username) {
      const existingUsername = await UserProfile.findOne({ username, uid: { $ne: uid } });
      if (existingUsername) {
        return res.status(400).json({ error: 'Username already in use.' });
      }
    }

    const profile = await UserProfile.findOneAndUpdate(
      { uid },
      {
        name,
        phone: normalizedPhone,
        dob,
        age,
        place,
        photoURL: photoURL || 'https://placehold.co/55x55',
        email,
        username,
        lastUpdated: new Date()
      },
      { upsert: true, new: true }
    );

    res.json(profile);
  } catch (error) {
    console.error('Error saving profile:', error);
    res.status(500).json({ error: 'Failed to save profile' });
  }
});

// User search endpoint
router.get('/api/users/search', async (req, res) => {
  try {
    const { username } = req.query;
    if (!username) {
      return res.status(400).json({ error: 'username required' });
    }

    const UserProfile = require('../models/UserProfile');

    // Use regex for partial, case-insensitive search
    const users = await UserProfile.find({
      username: { $regex: username, $options: 'i' }
    }).select('username photoURL name uid email');

    if (!users || users.length === 0) {
      return res.status(404).json({ error: 'No users found' });
    }

    res.json(users);
  } catch (error) {
    console.error('Error searching users:', error);
    res.status(500).json({ error: 'Failed to search user' });
  }
});

// Use route modules
router.use('/api/profile', profileRoutes);
router.use('/api/game', gameRoutes);
router.use('/api/groups', groupRoutes);
router.use('/api/map', mapRoutes);
router.use('/api', telegramMediaRoutes);
router.use('/api/telegram-update', telegramUpdateRoutes);
router.use('/api', uploadRoutes);
router.use('/api/debug', debugRoutes);

// Push notification route
router.post('/api/push', pushController.sendPush);

// Push token route
router.post('/api/push-token', async (req, res) => {
  try {
    const { uid, pushToken } = req.body;

    if (!uid || !pushToken) {
      return res.status(400).json({ error: 'uid and pushToken are required' });
    }

    const UserProfile = require('../models/UserProfile');

    const updatedProfile = await UserProfile.findOneAndUpdate(
      { uid },
      {
        pushToken,
        lastUpdated: new Date()
      },
      { upsert: true, new: true }
    );

    if (!updatedProfile) {
      return res.status(404).json({ error: 'User not found' });
    }

    console.log('✅ Push token saved for user:', uid);
    res.json({ success: true, message: 'Push token saved successfully' });
  } catch (error) {
    console.error('Error saving push token:', error);
    res.status(500).json({ error: 'Failed to save push token' });
  }
});

// Debug notification status
router.get('/api/notification-status/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const UserProfile = require('../models/UserProfile');

    const user = await UserProfile.findOne({ uid: userId });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      userId,
      hasPushToken: !!user.pushToken,
      pushToken: user.pushToken ? user.pushToken.substring(0, 20) + '...' : null,
      lastUpdated: user.lastUpdated,
      notificationEnabled: !!user.pushToken
    });
  } catch (error) {
    console.error('Error checking notification status:', error);
    res.status(500).json({ error: 'Failed to check notification status' });
  }
});

module.exports = router; 