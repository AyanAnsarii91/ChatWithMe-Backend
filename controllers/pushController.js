const { sendPushNotification } = require('../utils/notification');

exports.sendPush = async (req, res) => {
  const { pushToken, title, body, data } = req.body;
  try {
    await sendPushNotification(pushToken, title, body, data);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to send push notification' });
  }
}; 