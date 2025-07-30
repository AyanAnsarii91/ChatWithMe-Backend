const { Expo } = require('expo-server-sdk');
const axios = require('axios');

const expo = new Expo();

async function sendPushNotification(pushToken, title, body, data = {}) {
  if (!pushToken) {
    console.log('⚠️ No push token provided for notification');
    return;
  }
  
  console.log('📱 Sending push notification:', { title, body, data });
  console.log('📱 Push token:', pushToken.substring(0, 20) + '...');
  
  try {
    const response = await axios.post('https://exp.host/--/api/v2/push/send', {
      to: pushToken,
      sound: 'default',
      title,
      body,
      data,
      priority: 'high',
      channelId: 'incoming-calls', // Use the channel we created
    }, {
      headers: {
        'Accept': 'application/json',
        'Accept-encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      timeout: 10000, // 10 second timeout
    });
    
    console.log('✅ Push notification sent successfully:', response.status);
    console.log('📱 Response data:', response.data);
  } catch (error) {
    console.error('❌ Error sending push notification:', error.message);
    if (error.response) {
      console.error('📱 Response status:', error.response.status);
      console.error('📱 Response data:', error.response.data);
    }
  }
}

module.exports = { sendPushNotification }; 