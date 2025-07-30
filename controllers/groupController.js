// Placeholder group controller for groupRoutes.js

const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const Group = require('../models/Group');
const crypto = require('crypto');
const UserProfile = require('../models/UserProfile');

// Dummy in-memory store for group messages (replace with DB in production)
const groupMessagesStore = {};

exports.createGroup = async (req, res) => {
  try {
    let { name, description, image, createdBy, members, imageBase64, imageType, imageName } = req.body;
    if (!name || !createdBy || !Array.isArray(members) || members.length === 0) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    // Handle base64 image upload
    let imageUrl = image;
    if (imageBase64 && imageType && imageName) {
      // Save base64 image to uploads folder
      const uploadsDir = path.join(__dirname, '../uploads');
      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir);
      }
      const ext = imageType.split('/')[1] || 'jpg';
      const safeName = imageName.replace(/[^a-zA-Z0-9.\-_]/g, '');
      const uniqueName = uuidv4() + '-' + safeName;
      const filePath = path.join(uploadsDir, uniqueName);
      const fileBuffer = Buffer.from(imageBase64, 'base64');
      fs.writeFileSync(filePath, fileBuffer);
      imageUrl = `${req.protocol}://${req.get('host')}/uploads/${uniqueName}`;
    }
    // Add creator to admins and members if not already present
    const uniqueMembers = Array.from(new Set([...members, createdBy]));
    const group = await Group.create({
      name,
      description,
      image: imageUrl,
      createdBy,
      admins: [createdBy],
      members: uniqueMembers,
    });
    res.status(201).json(group);
  } catch (e) {
    res.status(500).json({ error: 'Failed to create group', details: e.message });
  }
};

exports.getGroup = async (req, res) => {
  try {
    const { groupId } = req.params;
    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ error: 'Group not found' });
    // Populate admins and members with user info
    const adminProfiles = await UserProfile.find({ uid: { $in: group.admins } }, 'uid username name photoURL email');
    const memberProfiles = await UserProfile.find({ uid: { $in: group.members } }, 'uid username name photoURL email');
    res.json({
      ...group.toObject(),
      admins: adminProfiles,
      members: memberProfiles,
    });
  } catch (e) {
    res.status(500).json({ error: 'Failed to fetch group', details: e.message });
  }
};

// Edit group info (name, description, image)
exports.editGroup = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { userId, name, description, image } = req.body;
    console.log('EditGroup request:', req.body);
    const group = await Group.findById(groupId);
    console.log('Found group:', group);
    if (!group) return res.status(404).json({ error: 'Group not found' });
    if (!group.admins.includes(userId)) return res.status(403).json({ error: 'Only admins can edit group' });
    if (typeof name !== 'undefined') group.name = name;
    if (typeof description !== 'undefined') group.description = description;
    if (typeof image !== 'undefined') group.image = image;
    console.log('Updated group before save:', group);
    group.events.push({ type: 'group_edited', user: userId, value: `${name ? 'Name' : ''} ${description ? 'Description' : ''} ${image ? 'Image' : ''}`.trim(), timestamp: new Date() });
    await group.save();
    res.json(group);
  } catch (e) {
    console.error('EditGroup error:', e);
    res.status(500).json({ error: 'Failed to edit group', details: e.message });
  }
};

// Delete group
exports.deleteGroup = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { userId } = req.body;
    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ error: 'Group not found' });
    if (group.createdBy !== userId) return res.status(403).json({ error: 'Only creator can delete group' });
    
    // Delete the group and also clean up related data
    await Group.findByIdAndDelete(groupId);
    
    // Also clean up any group messages
    const UserMessages = require('../models/UserMessages');
    await UserMessages.deleteMany({ group: groupId, type: 'group' });
    
    // Emit socket event for real-time updates
    const { io } = require('../server');
    if (io) {
      io.emit('group_deleted', { groupId });
    }
    
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: 'Failed to delete group', details: e.message });
  }
};

// Add member
exports.addMember = async (req, res) => {
  try {
    const { groupId } = req.params;
    let { userId, newMemberId } = req.body;
    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ error: 'Group not found' });
    if (!group.admins.includes(userId)) return res.status(403).json({ error: 'Only admins can add members' });
    // Support array or single value
    const newMembers = Array.isArray(newMemberId) ? newMemberId : [newMemberId];
    let added = [];
    for (const memberId of newMembers) {
      if (memberId && !group.members.includes(memberId)) {
        group.members.push(memberId);
        group.events.push({ type: 'member_added', user: userId, target: memberId, timestamp: new Date() });
        added.push(memberId);
      }
    }
    await group.save();
    res.json({ group, added });
  } catch (e) {
    res.status(500).json({ error: 'Failed to add member', details: e.message });
  }
};

// Remove member
exports.removeMember = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { userId, removeMemberId } = req.body;
    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ error: 'Group not found' });
    if (!group.admins.includes(userId)) return res.status(403).json({ error: 'Only admins can remove members' });
    group.members = group.members.filter(m => m !== removeMemberId);
    group.admins = group.admins.filter(a => a !== removeMemberId);
    group.events.push({ type: 'member_removed', user: userId, target: removeMemberId, timestamp: new Date() });
    await group.save();
    res.json(group);
  } catch (e) {
    res.status(500).json({ error: 'Failed to remove member', details: e.message });
  }
};

// Promote admin
exports.promoteAdmin = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { userId, promoteId } = req.body;
    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ error: 'Group not found' });
    if (!group.admins.includes(userId)) return res.status(403).json({ error: 'Only admins can promote admins' });
    if (!group.admins.includes(promoteId)) {
      group.admins.push(promoteId);
      group.events.push({ type: 'admin_promoted', user: userId, target: promoteId, timestamp: new Date() });
      await group.save();
    }
    res.json(group);
  } catch (e) {
    res.status(500).json({ error: 'Failed to promote admin', details: e.message });
  }
};

// Demote admin
exports.demoteAdmin = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { userId, demoteId } = req.body;
    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ error: 'Group not found' });
    if (!group.admins.includes(userId)) return res.status(403).json({ error: 'Only admins can demote admins' });
    group.admins = group.admins.filter(a => a !== demoteId);
    group.events.push({ type: 'admin_demoted', user: userId, target: demoteId, timestamp: new Date() });
    await group.save();
    res.json(group);
  } catch (e) {
    res.status(500).json({ error: 'Failed to demote admin', details: e.message });
  }
};

// Leave group
exports.leaveGroup = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { userId } = req.body;
    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ error: 'Group not found' });
    group.members = group.members.filter(m => m !== userId);
    group.admins = group.admins.filter(a => a !== userId);
    group.events.push({ type: 'member_left', user: userId, timestamp: new Date() });
    await group.save();
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: 'Failed to leave group', details: e.message });
  }
};

// Change group image
exports.changeGroupImage = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { userId, image } = req.body;
    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ error: 'Group not found' });
    if (!group.admins.includes(userId)) return res.status(403).json({ error: 'Only admins can change group image' });
    group.image = image;
    group.events.push({ type: 'image_changed', user: userId, value: image, timestamp: new Date() });
    await group.save();
    res.json(group);
  } catch (e) {
    res.status(500).json({ error: 'Failed to change group image', details: e.message });
  }
};

// Update group image and telegramFileId
exports.updateGroupImage = async (req, res) => {
  const { groupId } = req.params;
  const { image, telegramFileId } = req.body;
  if (!image || !telegramFileId) {
    return res.status(400).json({ error: 'image and telegramFileId are required' });
  }
  try {
    const group = await Group.findByIdAndUpdate(
      groupId,
      { image, telegramFileId, updatedAt: new Date() },
      { new: true }
    );
    if (!group) {
      return res.status(404).json({ error: 'Group not found' });
    }
    res.json(group);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update group image' });
  }
};

// Get group events
exports.getGroupEvents = async (req, res) => {
  try {
    const { groupId } = req.params;
    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ error: 'Group not found' });
    res.json(group.events || []);
  } catch (e) {
    res.status(500).json({ error: 'Failed to fetch group events', details: e.message });
  }
};

// Generate/invalidate invite link
exports.inviteLink = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { userId, action } = req.body; // action: 'generate' or 'invalidate'
    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ error: 'Group not found' });
    if (!group.admins.includes(userId)) return res.status(403).json({ error: 'Only admins can manage invite link' });
    if (action === 'generate') {
      group.inviteLink = crypto.randomBytes(12).toString('hex');
      group.events.push({ type: 'invite_link_generated', user: userId, value: group.inviteLink, timestamp: new Date() });
    } else if (action === 'invalidate') {
      group.inviteLink = undefined;
      group.events.push({ type: 'invite_link_invalidated', user: userId, timestamp: new Date() });
    }
    await group.save();
    res.json({ inviteLink: group.inviteLink });
  } catch (e) {
    res.status(500).json({ error: 'Failed to manage invite link', details: e.message });
  }
};

exports.getUserGroups = async (req, res) => {
  try {
    const { userId } = req.params;
    const groups = await Group.find({ members: userId });
    res.json(groups);
  } catch (e) {
    res.status(500).json({ error: 'Failed to fetch groups' });
  }
};

exports.getGroupMessages = async (req, res) => {
  const { groupId } = req.params;
  res.json(groupMessagesStore[groupId] || []);
}; 