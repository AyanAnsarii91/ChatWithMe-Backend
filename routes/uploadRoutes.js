const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Status = require('../models/Status');
const { io } = require('../server');
const { v4: uuidv4 } = require('uuid');

const router = express.Router();

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir);
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  },
});

const upload = multer({ storage });

router.post('/upload', upload.single('dp'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }
  const fileUrl = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
  res.json({ url: fileUrl });
});

// Accept JSON body for status creation (no file upload)
router.post('/status', async (req, res) => {
  const { userId, mediaUrl, mediaType } = req.body;
  if (!userId || !mediaUrl || !mediaType) {
    return res.status(400).json({ error: 'Missing userId, mediaUrl, or mediaType' });
  }
  const timestamp = new Date();
  const expiresAt = new Date(timestamp.getTime() + 24 * 60 * 60 * 1000);

  try {
    const Status = require('../models/Status');
    const UserProfile = require('../models/UserProfile');
    
    // Get user profile information
    const userProfile = await UserProfile.findOne({ uid: userId });
    const userName = userProfile?.name || userProfile?.username || 'User';
    const userPhotoURL = userProfile?.photoURL || 'https://placehold.co/55x55';
    
    const status = await Status.create({
      userId,
      mediaUrl,
      mediaType,
      timestamp,
      expiresAt,
    });
    
    // Add user information to the status object
    const statusWithUserInfo = {
      ...status.toObject(),
      userName,
      userPhotoURL
    };
    
    if (io) {
      io.emit('new_status', statusWithUserInfo);
    }
    res.json({ status: statusWithUserInfo });
  } catch (e) {
    res.status(500).json({ error: 'Failed to save status' });
  }
});

// GET /api/statuses - return all non-expired statuses, sorted by timestamp descending
router.get('/statuses', async (req, res) => {
  console.log('Fetching statuses...');
  try {
    const now = new Date();
    const Status = require('../models/Status');
    const UserProfile = require('../models/UserProfile');

    // Get all non-expired statuses
    const statuses = await Status.find({ expiresAt: { $gt: now } }).sort({ timestamp: -1 });

    // Get user profiles for all statuses
    const userIds = [...new Set(statuses.map(s => s.userId))];
    const userProfiles = await UserProfile.find({ uid: { $in: userIds } });
    const userProfileMap = userProfiles.reduce((acc, profile) => {
      acc[profile.uid] = profile;
      return acc;
    }, {});

    // Add user information to each status
    const statusesWithUserInfo = statuses.map(status => {
      const userProfile = userProfileMap[status.userId];
      return {
        ...status.toObject(),
        userName: userProfile?.name || userProfile?.username || 'User',
        userPhotoURL: userProfile?.photoURL || 'https://placehold.co/55x55'
      };
    });

    console.log('Found statuses:', statusesWithUserInfo.length);
    res.json({ statuses: statusesWithUserInfo });
  } catch (e) {
    console.log('Error fetching statuses:', e);
    res.status(500).json({ error: 'Failed to fetch statuses' });
  }
});

// POST /api/status-base64 - Accept base64-encoded image/video, save, and create status
router.post('/status-base64', async (req, res) => {
  const { userId, base64, mediaType, fileName } = req.body;
  if (!userId || !base64 || !mediaType || !fileName) {
    return res.status(400).json({ error: 'Missing userId, base64, mediaType, or fileName' });
  }
  // Check file size (base64 is ~33% larger than binary)
  const base64Size = Buffer.byteLength(base64, 'base64');
  if (base64Size > 5 * 1024 * 1024) {
    return res.status(413).json({ error: 'File too large. Max 5MB allowed.' });
  }
  // Decode and save file
  try {
    const Status = require('../models/Status');
    const UserProfile = require('../models/UserProfile');
    
    const ext = mediaType === 'image' ? '.jpg' : '.mp4';
    const safeName = (fileName || (mediaType === 'image' ? 'status.jpg' : 'status.mp4')).replace(/[^a-zA-Z0-9.\-_]/g, '');
    const uniqueName = uuidv4() + '-' + safeName;
    const filePath = path.join(uploadsDir, uniqueName);
    const fileBuffer = Buffer.from(base64, 'base64');
    fs.writeFileSync(filePath, fileBuffer);
    const fileUrl = `${req.protocol}://${req.get('host')}/uploads/${uniqueName}`;
    
    // Get user profile information
    const userProfile = await UserProfile.findOne({ uid: userId });
    const userName = userProfile?.name || userProfile?.username || 'User';
    const userPhotoURL = userProfile?.photoURL || 'https://placehold.co/55x55';
    
    // Create status
    const timestamp = new Date();
    const expiresAt = new Date(timestamp.getTime() + 24 * 60 * 60 * 1000);
    const status = await Status.create({
      userId,
      mediaUrl: fileUrl,
      mediaType,
      timestamp,
      expiresAt,
    });
    
    // Add user information to the status object
    const statusWithUserInfo = {
      ...status.toObject(),
      userName,
      userPhotoURL
    };
    
    if (io) {
      io.emit('new_status', statusWithUserInfo);
    }
    res.json({ status: statusWithUserInfo });
  } catch (e) {
    res.status(500).json({ error: 'Failed to save status' });
  }
});

// DELETE /api/status/:id - Delete a status by ID
router.delete('/status/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const status = await Status.findByIdAndDelete(id);
    if (!status) return res.status(404).json({ error: 'Status not found' });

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

    // Remove file from disk (for legacy statuses)
    if (status.mediaUrl && status.mediaUrl.includes('/uploads/')) {
      const filePath = path.join(uploadsDir, path.basename(status.mediaUrl));
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    if (io) io.emit('status_deleted', { _id: id });
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: 'Failed to delete status' });
  }
});

module.exports = router; 