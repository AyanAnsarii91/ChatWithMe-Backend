const axios = require('axios');
const FormData = require('form-data');
const TelegramMedia = require('../models/TelegramMedia');
const UserProfile = require('../models/UserProfile');

const TELEGRAM_TOKEN = process.env.TEGRAM_TOKEN || 'YOUR_TELEGRAM_BOT_TOKEN';
const CHAT_ID = process.env.TELEGRAM_CHAT_ID || 'YOUR_TELEGRAM_CHAT_ID';

// Validate environment variables
if (TELEGRAM_TOKEN === 'YOUR_TEGRAM_BOT_TOKEN') {
  console.error('❌ TELEGRAM_TOKEN not configured properly');
}
if (CHAT_ID === 'YOUR_TELEGRAM_CHAT_ID') {
  console.error('❌ TELEGRAM_CHAT_ID not configured properly');
}

// Get Telegram file URL
exports.getTelegramFileUrl = async (req, res) => {
  try {
    const { fileId } = req.params;
    
    if (!fileId) {
      return res.status(400).json({ error: 'fileId is required' });
    }

    const response = await axios.get(
      `https://api.telegram.org/bot${TELEGRAM_TOKEN}/getFile?file_id=${fileId}`,
      { timeout: 10000 } // 10 second timeout
    );

    if (!response.data.ok) {
      return res.status(404).json({ error: 'File not found in Telegram' });
    }

    const filePath = response.data.result.file_path;
    const fileUrl = `https://api.telegram.org/file/bot${TELEGRAM_TOKEN}/${filePath}`;

    res.json({ fileUrl });
  } catch (error) {
    console.error('Error getting Telegram file URL:', error);
    
    // Provide more specific error messages
    let errorMessage = 'Failed to get file URL';
    if (error.code === 'ECONNRESET' || error.code === 'ETIMEDOUT') {
      errorMessage = 'Network timeout: Could not reach Telegram API';
    } else if (error.response) {
      errorMessage = `Telegram API error: ${error.response.status} - ${error.response.data?.description || error.response.statusText}`;
    } else if (error.request) {
      errorMessage = 'Network error: Could not reach Telegram API';
    }
    
    res.status(500).json({ error: errorMessage });
  }
};

// Get media metadata
exports.getMediaMetadata = async (req, res) => {
  try {
    const { id } = req.params;
    
    const media = await TelegramMedia.findById(id);
    if (!media) {
      return res.status(404).json({ error: 'Media not found' });
    }

    res.json(media);
  } catch (error) {
    console.error('Error getting media metadata:', error);
    res.status(500).json({ error: 'Failed to get media metadata' });
  }
};

// Get profile picture from Telegram
exports.getProfilePicture = async (req, res) => {
  try {
    const { userId } = req.params;

    console.log('📥 Fetching profile picture for user:', userId);

    // First try to get from UserProfile
    const userProfile = await UserProfile.findOne({ uid: userId });

    if (userProfile && userProfile.telegramFileId) {
      try {
        // Get file info from Telegram with timeout
        const fileData = await axios.get(
          `https://api.telegram.org/bot${TELEGRAM_TOKEN}/getFile?file_id=${userProfile.telegramFileId}`,
          { timeout: 10000 } // 10 second timeout
        );
        
        if (fileData.data.ok) {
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
          return res.status(404).json({ error: 'Profile picture not found in Telegram' });
        }
      } catch (telegramError) {
        console.error('Error fetching from Telegram:', telegramError);
        
        // Provide more specific error messages
        let errorMessage = 'Profile picture not found';
        if (telegramError.code === 'ECONNRESET' || telegramError.code === 'ETIMEDOUT') {
          errorMessage = 'Network timeout: Could not reach Telegram API';
        } else if (telegramError.response) {
          errorMessage = `Telegram API error: ${telegramError.response.status}`;
        } else if (telegramError.request) {
          errorMessage = 'Network error: Could not reach Telegram API';
        }
        
        return res.status(404).json({ error: errorMessage });
      }
    } else {
      return res.status(404).json({ error: 'Profile picture not found' });
    }

  } catch (error) {
    console.error('❌ Error fetching profile picture:', error);
    res.status(500).json({ error: 'Failed to fetch profile picture' });
  }
};

// Upload media to Telegram and save metadata
exports.uploadMediaToTelegram = async (req, res) => {
  console.log('Starting Telegram media upload...');
  console.log('Request body:', req.body);
  console.log('Request file:', req.file ? 'File present' : 'No file');
  console.log('Request userId:', req.userId);

  try {
    const { file_type, userId } = req.body;

    if (!req.file || !file_type) {
      console.error('Missing required fields');
      return res.status(400).json({ error: 'File and file_type are required' });
    }

    const form = new FormData();
    form.append('chat_id', CHAT_ID);

    form.append(file_type, req.file.buffer, {
      filename: req.file.originalname,
      contentType: req.file.mimetype,
    });

    // Choose Telegram endpoint based on file_type
    let endpoint = '';
    switch (file_type) {
      case 'photo': endpoint = 'sendPhoto'; break;
      case 'video': endpoint = 'sendVideo'; break;
      case 'document': endpoint = 'sendDocument'; break;
      case 'audio': endpoint = 'sendAudio'; break;
      default:
        console.error('Unsupported file_type:', file_type);
        return res.status(400).json({ error: 'Unsupported file_type' });
    }

    console.log('Making request to Telegram API:', endpoint);
    console.log('Form data keys:', Object.keys(form.getHeaders()));
    console.log('File size:', req.file.size);
    
    const response = await axios.post(
      `https://api.telegram.org/bot${TELEGRAM_TOKEN}/${endpoint}`,
      form,
      { headers: form.getHeaders() }
    );

    console.log('Telegram API response received');
    console.log('Response status:', response.status);
    console.log('Response data keys:', Object.keys(response.data || {}));

    // Check if Telegram API returned an error
    if (response.data && !response.data.ok) {
      console.error('Telegram API error:', response.data);
      return res.status(500).json({
        error: `Telegram API error: ${response.data.description || 'Unknown error'}`
      });
    }

    // Validate Telegram API response
    if (!response.data || !response.data.result) {
      console.error('Invalid Telegram API response:', response.data);
      return res.status(500).json({ error: 'Invalid response from Telegram API' });
    }

    // Extract file info from Telegram response
    let fileInfo;
    if (file_type === 'photo') {
      const photos = response.data.result.photo;
      if (!photos || !Array.isArray(photos) || photos.length === 0) {
        console.error('No photos in Telegram response');
        return res.status(500).json({ error: 'No photos in Telegram response' });
      }
      fileInfo = photos[photos.length - 1]; // Get highest quality
    } else {
      fileInfo = response.data.result[file_type];
      if (!fileInfo) {
        console.error('No file info in Telegram response');
        return res.status(500).json({ error: 'No file info in Telegram response' });
      }
    }

    // Save metadata to MongoDB
    const mediaDoc = await TelegramMedia.create({
      file_id: fileInfo.file_id,
      file_unique_id: fileInfo.file_unique_id,
      file_type,
      mime_type: req.file.mimetype,
      file_size: fileInfo.file_size,
      original_name: req.file.originalname,
      uploaded_by: userId || 'unknown',
      extra: fileInfo,
    });

    // Try to get file URL, but don't fail the entire operation if this fails
    let fileUrl = null;
    try {
      const fileData = await axios.get(
        `https://api.telegram.org/bot${TELEGRAM_TOKEN}/getFile?file_id=${fileInfo.file_id}`,
        { timeout: 10000 } // 10 second timeout
      );
      
      if (fileData.data.ok && fileData.data.result) {
        const filePath = fileData.data.result.file_path;
        fileUrl = `https://api.telegram.org/file/bot${TELEGRAM_TOKEN}/${filePath}`;
        console.log('✅ File URL retrieved successfully:', fileUrl);
      } else {
        console.warn('⚠️ Could not get file URL from Telegram, but upload was successful');
      }
    } catch (fileUrlError) {
      console.warn('⚠️ Error getting file URL from Telegram (upload was successful):', fileUrlError.message);
      // Don't throw error, just log it and continue
    }

    // Return success response even if file URL fetch failed
    res.json({
      success: true,
      fileId: fileInfo.file_id,
      fileUrl: fileUrl, // This might be null if fetch failed
      mediaId: mediaDoc._id,
      media: mediaDoc,
      message: fileUrl ? 'Media uploaded successfully' : 'Media uploaded successfully (file URL temporarily unavailable)'
    });

  } catch (error) {
    console.error('❌ Error uploading media:', error);
    
    // Provide more detailed error information
    let errorMessage = 'Failed to upload media';
    if (error.response) {
      errorMessage = `Telegram API error: ${error.response.status} - ${error.response.data?.description || error.response.statusText}`;
    } else if (error.request) {
      errorMessage = 'Network error: Could not reach Telegram API';
    } else {
      errorMessage = `Upload error: ${error.message}`;
    }
    
    res.status(500).json({ error: errorMessage });
  }
}; 