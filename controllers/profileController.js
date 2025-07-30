const UserProfile = require('../models/UserProfile');
const { normalizeIndianPhone } = require('../utils/phoneUtils');

exports.saveOrUpdateProfile = async (req, res) => {
  console.log('Profile update request:', req.body);
  let { uid, name, phone, dob, age, place, photoURL, email, username } = req.body;
  const defaultAvatar = 'https://placehold.co/55x55';
  
  // Normalize phone number and handle null/empty values
  phone = phone ? normalizeIndianPhone(phone) : null;
  
  // Convert empty strings to null for unique fields
  if (email === '') email = null;
  if (username === '') username = null;
  if (phone === '') phone = null;
  
  try {
    // Check for duplicate phone (other than self) - only if phone is not null
    if (phone) {
      const existingPhone = await UserProfile.findOne({ phone, uid: { $ne: uid } });
      if (existingPhone) {
        return res.status(400).json({ error: 'Phone number already in use.' });
      }
    }
    
    // Check for duplicate username (other than self) - only if username is not null
    if (username) {
      const existingUsername = await UserProfile.findOne({ username, uid: { $ne: uid } });
      if (existingUsername) {
        return res.status(400).json({ error: 'Username already in use.' });
      }
    }
    
    // Check for duplicate email (other than self) - only if email is not null
    if (email) {
      const existingEmail = await UserProfile.findOne({ email, uid: { $ne: uid } });
      if (existingEmail) {
        return res.status(400).json({ error: 'Email already in use.' });
      }
    }
    
    const profile = await UserProfile.findOneAndUpdate(
      { uid },
      { 
        name, 
        phone, 
        dob, 
        age, 
        place, 
        photoURL: photoURL || defaultAvatar, 
        email, 
        username,
        lastUpdated: new Date()
      },
      { upsert: true, new: true }
    );
    res.json(profile);
  } catch (err) {
    console.error('Profile update error:', err);
    
    // Handle duplicate key errors specifically
    if (err.code === 11000) {
      const field = Object.keys(err.keyPattern)[0];
      return res.status(400).json({ 
        error: `${field.charAt(0).toUpperCase() + field.slice(1)} already in use.` 
      });
    }
    
    res.status(500).json({ error: 'Failed to save profile' });
  }
};

exports.getProfile = async (req, res) => {
  console.log('Profile fetch for UID:', req.params.uid);
  try {
    const profile = await UserProfile.findOne({ uid: req.params.uid });
    if (!profile) {
      return res.status(404).json({ error: 'Profile not found' });
    }
    res.json(profile);
  } catch (err) {
    console.error('Profile fetch error:', err);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
};

// Update profile picture specifically
exports.updateProfilePicture = async (req, res) => {
  try {
    const { uid, photoURL, telegramFileId } = req.body;
    
    if (!uid || !photoURL) {
      return res.status(400).json({ error: 'uid and photoURL are required' });
    }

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
    console.error('Error updating profile picture:', error);
    
    // Handle duplicate key errors specifically
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern)[0];
      return res.status(400).json({ 
        error: `${field.charAt(0).toUpperCase() + field.slice(1)} already in use.` 
      });
    }
    
    res.status(500).json({ error: 'Failed to update profile picture' });
  }
};

// Get profile picture for a user
exports.getProfilePicture = async (req, res) => {
  try {
    const { uid } = req.params;
    const profile = await UserProfile.findOne({ uid }, 'photoURL telegramFileId lastUpdated');
    
    if (!profile) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    res.json({
      photoURL: profile.photoURL || 'https://placehold.co/55x55',
      telegramFileId: profile.telegramFileId,
      lastUpdated: profile.lastUpdated
    });
  } catch (error) {
    console.error('Error fetching profile picture:', error);
    res.status(500).json({ error: 'Failed to fetch profile picture' });
  }
};

exports.savePushToken = async (req, res) => {
  const { uid, pushToken } = req.body;
  if (!uid || !pushToken) return res.status(400).json({ error: 'uid and pushToken required' });
  try {
    await UserProfile.findOneAndUpdate(
      { uid },
      { pushToken },
      { upsert: true }
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save push token' });
  }
};

exports.findUserByEmailOrPhone = async (req, res) => {
  const { email, phone } = req.body;
  if (!email && !phone) return res.status(400).json({ error: 'email or phone required' });
  try {
    let query = {};
    if (email) query.email = email;
    if (phone) {
      const normalized = normalizeIndianPhone(phone);
      if (!normalized) return res.status(404).json({ error: 'Invalid phone number' });
      query.phone = normalized;
    }
    const user = await UserProfile.findOne(query);
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: 'Failed to find user' });
  }
};

// Star/Unstar message
exports.toggleStarMessage = async (req, res) => {
  const { messageId, starred } = req.body;
  if (messageId === undefined || starred === undefined) {
    return res.status(400).json({ error: 'messageId and starred required' });
  }
  try {
    const message = await UserMessages.findByIdAndUpdate(
      messageId,
      { starred },
      { new: true }
    );
    if (!message) {
      return res.status(404).json({ error: 'Message not found' });
    }
    res.json(message);
  } catch (err) {
    console.error('Star message error:', err);
    res.status(500).json({ error: 'Failed to star message' });
  }
};

// Get starred messages for a user
exports.getStarredMessages = async (req, res) => {
  const { userId } = req.params;
  try {
    const messages = await UserMessages.find({
      $or: [
        { sender: userId },
        { receiver: userId }
      ],
      starred: true
    }).sort({ time: -1 });
    res.json(messages);
  } catch (err) {
    console.error('Get starred messages error:', err);
    res.status(500).json({ error: 'Failed to get starred messages' });
  }
};

// Get last seen for a user by UID
exports.getLastSeen = async (req, res) => {
  try {
    const profile = await UserProfile.findOne({ uid: req.params.uid }, 'lastSeen');
    if (!profile) return res.status(404).json({ error: 'User not found' });
    res.json({ lastSeen: profile.lastSeen });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch last seen' });
  }
};

// --- Live Location Endpoints ---
exports.updateLocation = async (req, res) => {
  const { uid, latitude, longitude, updatedAt } = req.body;
  if (!uid || latitude === undefined || longitude === undefined) {
    return res.status(400).json({ error: 'uid, latitude, and longitude required' });
  }
  try {
    const profile = await UserProfile.findOneAndUpdate(
      { uid },
      {
        $set: {
          'location.latitude': latitude,
          'location.longitude': longitude,
          'location.updatedAt': updatedAt || new Date(),
        }
      },
      { new: true }
    );
    if (!profile) return res.status(404).json({ error: 'User not found' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update location' });
  }
};

exports.getAllLocations = async (req, res) => {
  try {
    const users = await UserProfile.find({ isLocationSharingEnabled: true, 'location.latitude': { $ne: null }, 'location.longitude': { $ne: null } },
      'uid name photoURL location');
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch locations' });
  }
};

// --- Username search for login/global search ---
exports.searchUserByUsername = async (req, res) => {
  const { username, currentUserId } = req.query;
  if (!username) return res.status(400).json({ error: 'username required' });
  try {
    // Build query to exclude blocked users and current user
    let query = { username: { $regex: username, $options: 'i' } };
    
    if (currentUserId) {
      // Get current user's blocked users
      const currentUser = await UserProfile.findOne({ uid: currentUserId }, 'blockedUsers');
      if (currentUser && currentUser.blockedUsers && currentUser.blockedUsers.length > 0) {
        query.uid = { 
          $nin: [currentUserId, ...currentUser.blockedUsers] 
        };
      } else {
        query.uid = { $ne: currentUserId };
      }
    }
    
    const users = await UserProfile.find(query).select('username photoURL name uid email');
    if (!users || users.length === 0) return res.status(404).json({ error: 'No users found' });
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: 'Failed to search user' });
  }
};

// --- Contact syncing: find registered users from contacts ---
exports.findRegisteredContacts = async (req, res) => {
  let { phones, emails } = req.body;
  if ((!phones || phones.length === 0) && (!emails || emails.length === 0)) {
    return res.status(400).json({ error: 'phones or emails required' });
  }
  try {
    phones = (phones || []).map(normalizeIndianPhone).filter(Boolean);
    let users = [];
    if (phones.length > 0) {
      users = await UserProfile.find({ phone: { $in: phones } });
    }
    if (emails && emails.length > 0) {
      const emailUsers = await UserProfile.find({ email: { $in: emails } });
      // Merge and deduplicate
      users = [
        ...users,
        ...emailUsers.filter(eu => !users.some(u => u.uid === eu.uid))
      ];
    }
    // Only return users that matched by phone or email
    return res.json(users);
  } catch (err) {
    res.status(500).json({ error: 'Failed to find registered contacts' });
  }
};

// Block user
exports.blockUser = async (req, res) => {
  const { uid, blockedUserId } = req.body;
  if (!uid || !blockedUserId) {
    return res.status(400).json({ error: 'uid and blockedUserId required' });
  }
  try {
    await UserProfile.findOneAndUpdate(
      { uid },
      { $addToSet: { blockedUsers: blockedUserId } }
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to block user' });
  }
};

// Unblock user
exports.unblockUser = async (req, res) => {
  const { uid, blockedUserId } = req.body;
  if (!uid || !blockedUserId) {
    return res.status(400).json({ error: 'uid and blockedUserId required' });
  }
  try {
    await UserProfile.findOneAndUpdate(
      { uid },
      { $pull: { blockedUsers: blockedUserId } }
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to unblock user' });
  }
};

// Get blocked users
exports.getBlockedUsers = async (req, res) => {
  const { uid } = req.params;
  try {
    const profile = await UserProfile.findOne({ uid }, 'blockedUsers');
    if (!profile) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json({ blockedUsers: profile.blockedUsers || [] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to get blocked users' });
  }
}; 