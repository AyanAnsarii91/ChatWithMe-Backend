const express = require('express');
const router = express.Router();
const profileController = require('../controllers/profileController');
const UserProfile = require('../models/UserProfile');

router.post('/', profileController.saveOrUpdateProfile);
router.get('/:uid', profileController.getProfile);
router.post('/push-token', profileController.savePushToken);
router.post('/find-user', profileController.findUserByEmailOrPhone);

// Profile picture routes
router.get('/:uid/picture', profileController.getProfilePicture);
router.put('/update-photo', profileController.updateProfilePicture);

// Star message routes
router.post('/star-message', profileController.toggleStarMessage);
router.get('/starred-messages/:userId', profileController.getStarredMessages);

// Get last seen for a user
router.get('/lastseen/:uid', profileController.getLastSeen);

// Location routes
router.put('/location/update', profileController.updateLocation);
router.get('/location/all', profileController.getAllLocations);

// User search and contact routes
router.get('/users/search', profileController.searchUserByUsername);
router.post('/contacts/registered', profileController.findRegisteredContacts);

// Block/Unblock routes
router.post('/block', profileController.blockUser);
router.post('/unblock', profileController.unblockUser);
router.get('/:uid/blocked', profileController.getBlockedUsers);

module.exports = router;
