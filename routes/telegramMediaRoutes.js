const express = require('express');
const multer = require('multer');
const FormData = require('form-data');
const telegramMediaController = require('../controllers/telegramMediaController');
const UserProfile = require('../models/UserProfile');
const TelegramMedia = require('../models/TelegramMedia');

const router = express.Router();
const upload = multer(); // Use memory storage for direct buffer upload

// Health check endpoint
router.get('/telegram-media/health', (req, res) => {
  const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;
  const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;
  
  const config = {
    telegramToken: TELEGRAM_TOKEN ? 'Configured' : 'Missing',
    telegramChatId: TELEGRAM_CHAT_ID ? 'Configured' : 'Missing',
    backendUrl: process.env.BACKEND_URL || 'Not set',
    nodeEnv: process.env.NODE_ENV || 'development'
  };
  
  res.json({
    status: 'ok',
    message: 'Telegram media service is running',
    config,
    timestamp: new Date().toISOString()
  });
});

// Simple connectivity test endpoint
router.get('/telegram-media/test', (req, res) => {
  res.json({
    success: true,
    message: 'Backend is reachable',
    timestamp: new Date().toISOString()
  });
});

// POST /api/telegram-media/upload
router.post('/telegram-media/upload', upload.single('media'), async (req, res) => {
  try {
    const { file_type, userId } = req.body;
    const file = req.file;

    if (!file || !file_type) {
      return res.status(400).json({ error: 'File and file_type are required' });
    }

    // Create FormData for Telegram
    const form = new FormData();
    form.append('chat_id', process.env.TELEGRAM_CHAT_ID || 'YOUR_TELEGRAM_CHAT_ID');

    // Choose the correct field based on file type
    const fieldName = file_type; // 'photo', 'video', 'document', 'audio'
    form.append(fieldName, file.buffer, {
      filename: file.originalname || `file_${Date.now()}`,
      contentType: file.mimetype,
    });

    const axios = require('axios');
    const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN || 'YOUR_TELEGRAM_BOT_TOKEN';

    // Choose endpoint based on file type
    let endpoint = '';
    switch (file_type) {
      case 'photo': endpoint = 'sendPhoto'; break;
      case 'video': endpoint = 'sendVideo'; break;
      case 'document': endpoint = 'sendDocument'; break;
      case 'audio': endpoint = 'sendAudio'; break;
      default:
        return res.status(400).json({ error: 'Unsupported file_type' });
    }

    const response = await axios.post(
      `https://api.telegram.org/bot${TELEGRAM_TOKEN}/${endpoint}`,
      form,
      { headers: form.getHeaders() }
    );

    // Extract file info from Telegram response
    let fileInfo;
    if (file_type === 'photo') {
      const photos = response.data.result.photo;
      fileInfo = photos[photos.length - 1]; // Get highest quality
    } else {
      fileInfo = response.data.result[file_type];
    }

    // Save metadata to MongoDB
    const mediaDoc = await TelegramMedia.create({
      file_id: fileInfo.file_id,
      file_unique_id: fileInfo.file_unique_id,
      file_type,
      mime_type: file.mimetype,
      file_size: fileInfo.file_size,
      original_name: file.originalname,
      uploaded_by: userId || 'unknown',
      extra: fileInfo,
    });

    // Get file URL
    const fileData = await axios.get(
      `https://api.telegram.org/bot${TELEGRAM_TOKEN}/getFile?file_id=${fileInfo.file_id}`
    );
    const filePath = fileData.data.result.file_path;
    const fileUrl = `https://api.telegram.org/file/bot${TELEGRAM_TOKEN}/${filePath}`;

    res.json({
      success: true,
      fileId: fileInfo.file_id,
      fileUrl: fileUrl,
      mediaId: mediaDoc._id,
      media: mediaDoc,
      message: 'Media uploaded successfully'
    });

  } catch (error) {
    console.error('❌ Error uploading media:', error);
    res.status(500).json({ error: 'Failed to upload media' });
  }
});

// GET /api/telegram-media/file-url/:fileId
router.get('/telegram-media/file-url/:fileId', telegramMediaController.getTelegramFileUrl);

// GET /api/telegram-media/metadata/:id
router.get('/telegram-media/metadata/:id', telegramMediaController.getMediaMetadata);

// GET /api/telegram-media/profile-picture/:userId
router.get('/telegram-media/profile-picture/:userId', telegramMediaController.getProfilePicture);

// Upload profile picture to Telegram (also handles file uploads)
router.post('/telegram-media/upload-profile-picture', upload.single('file'), async (req, res) => {
  try {
    const { userId, file_type } = req.body;
    const file = req.file;

    if (!file || !userId) {
      return res.status(400).json({ error: 'File and userId are required' });
    }

    // Check file size (limit to 50MB for Telegram)
    if (file.size > 50 * 1024 * 1024) {
      return res.status(413).json({ error: 'File too large. Max 50MB allowed.' });
    }

    // Determine if this is a profile picture or general file upload
    const isProfilePicture = !file_type || file_type === 'photo';
    
    // Use the existing telegramMediaController to upload
    const form = new FormData();
    form.append('chat_id', process.env.TELEGRAM_CHAT_ID || 'YOUR_TELEGRAM_CHAT_ID');
    
    // Choose field and endpoint based on ACTUAL file MIME type, not just file_type parameter
    let fieldName = 'photo';
    let endpoint = 'sendPhoto';
    let telegramFileType = 'photo';
    
    // Determine the correct Telegram field and endpoint based on MIME type
    if (file.mimetype && file.mimetype.startsWith('image/')) {
      fieldName = 'photo';
      endpoint = 'sendPhoto';
      telegramFileType = 'photo';
    } else if (file.mimetype && file.mimetype.startsWith('video/')) {
      fieldName = 'video';
      endpoint = 'sendVideo';
      telegramFileType = 'video';
    } else if (file.mimetype && file.mimetype.startsWith('audio/')) {
      fieldName = 'audio';
      endpoint = 'sendAudio';
      telegramFileType = 'audio';
    } else {
      // For all other file types (documents, etc.)
      fieldName = 'document';
      endpoint = 'sendDocument';
      telegramFileType = 'document';
    }
    
    form.append(fieldName, file.buffer, {
      filename: file.originalname || `file_${Date.now()}`,
      contentType: file.mimetype,
    });

    const axios = require('axios');
    const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN || 'YOUR_TELEGRAM_BOT_TOKEN';
    
    const response = await axios.post(
      `https://api.telegram.org/bot${TELEGRAM_TOKEN}/${endpoint}`,
      form,
      { 
        headers: form.getHeaders(),
        timeout: 30000 // 30 second timeout
      }
    );

    // Check if Telegram API returned an error
    if (response.data && !response.data.ok) {
      return res.status(500).json({
        error: `Telegram API error: ${response.data.description || 'Unknown error'}`
      });
    }

    // Extract file info from Telegram response
    let fileInfo;
    if (fieldName === 'photo') {
      const photos = response.data.result.photo;
      fileInfo = photos[photos.length - 1]; // Get highest quality
    } else {
      fileInfo = response.data.result[fieldName];
    }

    // Save metadata to MongoDB
    const mediaDoc = await TelegramMedia.create({
      file_id: fileInfo.file_id,
      file_unique_id: fileInfo.file_unique_id,
      file_type: telegramFileType, // Use the determined Telegram file type
      mime_type: file.mimetype,
      file_size: fileInfo.file_size,
      original_name: file.originalname,
      uploaded_by: userId,
      extra: fileInfo,
    });

    // Get file URL
    const fileData = await axios.get(
      `https://api.telegram.org/bot${TELEGRAM_TOKEN}/getFile?file_id=${fileInfo.file_id}`
    );
    const filePath = fileData.data.result.file_path;
    const fileUrl = `https://api.telegram.org/file/bot${TELEGRAM_TOKEN}/${filePath}`;

    // Only update user profile if this is a profile picture
    if (isProfilePicture) {
      await UserProfile.findOneAndUpdate(
        { uid: userId },
        { 
          photoURL: fileUrl,
          telegramFileId: fileInfo.file_id,
          lastUpdated: new Date()
        },
        { upsert: true }
      );
    }

    res.json({
      success: true,
      fileId: fileInfo.file_id,
      fileUrl: fileUrl,
      mediaId: mediaDoc._id,
      message: isProfilePicture ? 'Profile picture uploaded successfully' : 'File uploaded successfully'
    });

  } catch (error) {
    console.error('❌ Error uploading to Telegram:', error);
    
    // Provide more detailed error information
    let errorMessage = 'Failed to upload to Telegram';
    if (error.response) {
      errorMessage = `Telegram API error: ${error.response.status} - ${error.response.data?.description || error.response.statusText}`;
    } else if (error.request) {
      errorMessage = 'Network error: Could not reach Telegram API';
    } else {
      errorMessage = `Upload error: ${error.message}`;
    }
    
    res.status(500).json({ error: errorMessage });
  }
});

// Fetch profile picture from Telegram
router.get('/telegram-media/profile-picture/:userId', async (req, res) => {
  try {
    const { userId } = req.params;

    // First try to get from UserProfile
    const userProfile = await UserProfile.findOne({ uid: userId });

    if (userProfile && userProfile.telegramFileId) {
      // Get file info from Telegram
      const axios = require('axios');
      const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN || 'YOUR_TELEGRAM_BOT_TOKEN';

      const fileData = await axios.get(
        `https://api.telegram.org/bot${TELEGRAM_TOKEN}/getFile?file_id=${userProfile.telegramFileId}`
      );
      const filePath = fileData.data.result.file_path;
      const fileUrl = `https://api.telegram.org/file/bot${TELEGRAM_TOKEN}/${filePath}`;

      res.json({
        success: true,
        fileId: userProfile.telegramFileId,
        fileUrl: fileUrl,
        lastUpdated: userProfile.lastUpdated,
        message: 'Profile picture fetched successfully'
      });
    } else {
      return res.status(404).json({ error: 'Profile picture not found' });
    }

  } catch (error) {
    console.error('❌ Error fetching profile picture:', error);
    res.status(500).json({ error: 'Failed to fetch profile picture' });
  }
});

// Upload status to Telegram
router.post('/telegram-media/upload-status', upload.single('file'), async (req, res) => {
  try {
    const { userId, mediaType } = req.body;
    const file = req.file;

    if (!file || !userId || !mediaType) {
      return res.status(400).json({ error: 'File, userId, and mediaType are required' });
    }

    // Check environment variables
    const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;
    const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;

    if (!TELEGRAM_TOKEN || TELEGRAM_TOKEN === 'YOUR_TELEGRAM_BOT_TOKEN') {
      return res.status(500).json({ error: 'Telegram configuration missing' });
    }

    if (!TELEGRAM_CHAT_ID || TELEGRAM_CHAT_ID === 'YOUR_TELEGRAM_CHAT_ID') {
      return res.status(500).json({ error: 'Telegram configuration missing' });
    }

    // Use the existing telegramMediaController to upload
    const form = new FormData();
    form.append('chat_id', TELEGRAM_CHAT_ID);

    // Choose the correct field based on media type
    const fieldName = mediaType === 'image' ? 'photo' : 'video';
    form.append(fieldName, file.buffer, {
      filename: `status_${userId}_${Date.now()}.${mediaType === 'image' ? 'jpg' : 'mp4'}`,
      contentType: file.mimetype,
    });

    const axios = require('axios');

    // Choose endpoint based on media type
    const endpoint = mediaType === 'image' ? 'sendPhoto' : 'sendVideo';

    const response = await axios.post(
      `https://api.telegram.org/bot${TELEGRAM_TOKEN}/${endpoint}`,
      form,
      { headers: form.getHeaders() }
    );

    if (!response.data.ok) {
      return res.status(500).json({ error: 'Telegram upload failed' });
    }

    // Extract file info from Telegram response
    let fileInfo;
    if (mediaType === 'image') {
      const photos = response.data.result.photo;
      fileInfo = photos[photos.length - 1]; // Get highest quality
    } else {
      fileInfo = response.data.result.video;
    }

    // Save metadata to MongoDB
    const mediaDoc = await TelegramMedia.create({
      file_id: fileInfo.file_id,
      file_unique_id: fileInfo.file_unique_id,
      file_type: mediaType === 'image' ? 'photo' : 'video',
      mime_type: file.mimetype,
      file_size: fileInfo.file_size,
      original_name: `status_${userId}_${Date.now()}.${mediaType === 'image' ? 'jpg' : 'mp4'}`,
      uploaded_by: userId,
      extra: fileInfo,
    });

    // Get file URL
    const fileData = await axios.get(
      `https://api.telegram.org/bot${TELEGRAM_TOKEN}/getFile?file_id=${fileInfo.file_id}`
    );
    const filePath = fileData.data.result.file_path;
    const fileUrl = `https://api.telegram.org/file/bot${TELEGRAM_TOKEN}/${filePath}`;

    // Create status in MongoDB
    const Status = require('../models/Status');
    const timestamp = new Date();
    const expiresAt = new Date(timestamp.getTime() + 24 * 60 * 60 * 1000);

    const status = await Status.create({
      userId,
      mediaUrl: fileUrl,
      mediaType,
      timestamp,
      expiresAt,
      telegramMediaId: mediaDoc._id,
    });

    // Emit to socket for real-time updates
    const { io } = require('../server');
    if (io) {
      io.emit('new_status', status);
    }

    res.json({
      success: true,
      fileId: fileInfo.file_id,
      fileUrl: fileUrl,
      mediaId: mediaDoc._id,
      status: status,
      message: 'Status uploaded successfully'
    });

  } catch (error) {
    console.error('❌ Error uploading status:', error);
    res.status(500).json({ 
      error: 'Failed to upload status',
      details: error.message 
    });
  }
});

// Upload group profile picture to Telegram
router.post('/telegram-media/upload-group-dp', upload.single('file'), async (req, res) => {
  try {
    const { groupId } = req.body;
    const file = req.file;
    if (!file || !groupId) {
      return res.status(400).json({ error: 'File and groupId are required' });
    }
    const FormData = require('form-data');
    const axios = require('axios');
    const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN || 'YOUR_TELEGRAM_BOT_TOKEN';
    const Group = require('../models/Group');

    // Upload to Telegram
    const form = new FormData();
    form.append('chat_id', process.env.TELEGRAM_CHAT_ID || 'YOUR_TELEGRAM_CHAT_ID');
    form.append('photo', file.buffer, {
      filename: `group_${groupId}_${Date.now()}.jpg`,
      contentType: file.mimetype,
    });
    const response = await axios.post(
      `https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendPhoto`,
      form,
      { headers: form.getHeaders() }
    );
    const photos = response.data.result.photo;
    const fileInfo = photos[photos.length - 1];
    // Get file URL
    const fileData = await axios.get(
      `https://api.telegram.org/bot${TELEGRAM_TOKEN}/getFile?file_id=${fileInfo.file_id}`
    );
    const filePath = fileData.data.result.file_path;
    const fileUrl = `https://api.telegram.org/file/bot${TELEGRAM_TOKEN}/${filePath}`;
    // Update group in MongoDB
    const group = await Group.findByIdAndUpdate(
      groupId,
      {
        image: fileUrl,
        telegramFileId: fileInfo.file_id,
        updatedAt: new Date(),
      },
      { new: true }
    );
    if (!group) {
      return res.status(404).json({ error: 'Group not found' });
    }
    res.json({
      success: true,
      fileId: fileInfo.file_id,
      fileUrl: fileUrl,
      group,
      message: 'Group profile picture uploaded successfully',
    });
  } catch (error) {
    console.error('❌ Error uploading group profile picture:', error);
    res.status(500).json({ error: 'Failed to upload group profile picture' });
  }
});

module.exports = router; 