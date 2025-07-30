const { Expo } = require('expo-server-sdk');
const fetch = require('node-fetch');

const expo = new Expo();

// Send chat push notification only
async function sendChatPushNotification(pushToken, senderName, messageText, chatData = {}) {
    if (!pushToken) {
        return false;
    }

    // Validate the push token
    if (!Expo.isExpoPushToken(pushToken)) {
        console.error('❌ Invalid Expo push token for chat notification:', pushToken);
        return false;
    }

    try {
        const message = {
            to: pushToken,
            sound: 'default',
            title: `New message from ${senderName}`,
            body: messageText,
            data: {
                type: 'chat',
                senderId: chatData.senderId,
                receiverId: chatData.receiverId,
                messageId: chatData.messageId,
                screen: 'Chat',
                timestamp: new Date().toISOString(),
                ...chatData
            },
            priority: 'high',
            channelId: 'chat-messages',
        };

        const response = await fetch('https://exp.host/--/api/v2/push/send', {
            method: 'POST',
            headers: {
                Accept: 'application/json',
                'Accept-encoding': 'gzip, deflate',
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(message),
        });

        if (response.ok) {
            const result = await response.json();
            return true;
        } else {
            const errorText = await response.text();
            console.error('❌ Failed to send chat push notification:', response.status, errorText);
            return false;
        }
    } catch (error) {
        console.error('❌ Error sending chat push notification:', error);
        return false;
    }
}

// Send chat notification to a specific user
async function sendChatNotificationToUser(receiverId, senderName, messageText, chatData = {}) {
    try {
        const UserProfile = require('../models/UserProfile');
        const receiver = await UserProfile.findOne({ uid: receiverId });

        if (!receiver || !receiver.pushToken) {
            return false;
        }

        const success = await sendChatPushNotification(
            receiver.pushToken,
            senderName,
            messageText,
            {
                senderId: chatData.senderId,
                receiverId: receiverId,
                messageId: chatData.messageId,
                ...chatData
            }
        );

        return success;
    } catch (error) {
        console.error('❌ Error sending chat notification to user:', error);
        return false;
    }
}

// Send chat notification to multiple users (for group chats)
async function sendChatNotificationToUsers(userIds, senderName, messageText, chatData = {}) {
    try {
        const UserProfile = require('../models/UserProfile');
        const users = await UserProfile.find({ uid: { $in: userIds } });

        const messages = users
            .filter(user => user.pushToken && Expo.isExpoPushToken(user.pushToken))
            .map(user => ({
                to: user.pushToken,
                sound: 'default',
                title: `New message from ${senderName}`,
                body: messageText,
                data: {
                    type: 'chat',
                    senderId: chatData.senderId,
                    receiverId: user.uid,
                    messageId: chatData.messageId,
                    screen: 'Chat',
                    timestamp: new Date().toISOString(),
                    ...chatData
                },
                priority: 'high',
                channelId: 'chat-messages',
            }));

        if (messages.length === 0) {
            return false;
        }

        // Send messages in chunks
        const chunks = expo.chunkPushNotifications(messages);
        const tickets = [];

        for (const chunk of chunks) {
            try {
                const ticketChunk = await expo.sendPushNotificationsAsync(chunk);
                tickets.push(...ticketChunk);
            } catch (error) {
                console.error('❌ Error sending chunk of chat notifications:', error);
            }
        }

        // Check for errors
        const errors = tickets.filter(ticket => ticket.status === 'error');
        if (errors.length > 0) {
            console.error('❌ Some chat push notifications failed:', errors);
        }

        return errors.length === 0;
    } catch (error) {
        console.error('❌ Error sending chat notifications to users:', error);
        return false;
    }
}

module.exports = {
    sendChatPushNotification,
    sendChatNotificationToUser,
    sendChatNotificationToUsers
}; 