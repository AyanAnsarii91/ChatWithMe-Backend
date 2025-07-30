const TelegramUpdate = require('../models/TelegramUpdate');

// Store Telegram webhook update
exports.storeUpdate = async (req, res) => {
  try {
    const update = req.body;
    if (!update.update_id) return res.status(400).json({ error: 'Missing update_id' });
    const message = update.message || {};
    const chat_id = message.chat?.id ? String(message.chat.id) : undefined;
    const user_id = message.from?.id ? String(message.from.id) : undefined;
    let message_type = 'unknown';
    if (message.text) message_type = 'text';
    else if (message.photo) message_type = 'photo';
    else if (message.video) message_type = 'video';
    else if (message.audio) message_type = 'audio';
    else if (message.document) message_type = 'document';
    await TelegramUpdate.findOneAndUpdate(
      { update_id: update.update_id },
      {
        update_id: update.update_id,
        message,
        chat_id,
        user_id,
        message_type,
        received_at: new Date(),
      },
      { upsert: true, new: true }
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Fetch all updates for a user (by chat_id or user_id)
exports.getUpdatesForUser = async (req, res) => {
  const { id } = req.params;
  try {
    const updates = await TelegramUpdate.find({ $or: [ { chat_id: id }, { user_id: id } ] }).sort({ received_at: -1 });
    res.json({ updates });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}; 