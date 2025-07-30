const express = require('express');
const router = express.Router();
const telegramUpdateController = require('../controllers/telegramUpdateController');

// Telegram webhook endpoint
router.post('/telegram-update/webhook', telegramUpdateController.storeUpdate);

// Fetch all updates for a user (by chat_id or user_id)
router.get('/telegram-update/user/:id', telegramUpdateController.getUpdatesForUser);

module.exports = router; 