const GameMessage = require('../models/GameMessage');

// Send a chat message in a game room
exports.sendMessage = async (req, res) => {
  try {
    const { gameId } = req.params;
    const { sender, username, message } = req.body;
    const msg = await GameMessage.create({
      gameId,
      sender,
      username,
      message,
    });
    res.json(msg);
  } catch (err) {
    res.status(500).json({ error: 'Failed to send message' });
  }
};

// Fetch all chat messages for a game room
exports.getMessages = async (req, res) => {
  try {
    const { gameId } = req.params;
    const messages = await GameMessage.find({ gameId }).sort({ createdAt: 1 });
    res.json(messages);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
}; 