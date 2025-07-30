const express = require('express');
const router = express.Router();
const groupController = require('../controllers/groupController');

// Create group
router.post('/', groupController.createGroup);
// Get group info
router.get('/:groupId', groupController.getGroup);
// Edit group
router.put('/:groupId', groupController.editGroup);
// Delete group
router.delete('/:groupId', groupController.deleteGroup);
// Add member
router.post('/:groupId/add-member', groupController.addMember);
// Remove member
router.post('/:groupId/remove-member', groupController.removeMember);
// Promote admin
router.post('/:groupId/promote-admin', groupController.promoteAdmin);
// Demote admin
router.post('/:groupId/demote-admin', groupController.demoteAdmin);
// Leave group
router.post('/:groupId/leave', groupController.leaveGroup);
// Invite link
router.post('/:groupId/invite-link', groupController.inviteLink);
// List groups for a user
router.get('/users/:userId/groups', groupController.getUserGroups);
// Get group messages
router.get('/:groupId/messages', groupController.getGroupMessages);
// Get group events
router.get('/:groupId/events', groupController.getGroupEvents);
// Update group image and telegramFileId
router.put('/:groupId/update-image', groupController.updateGroupImage);

module.exports = router; 