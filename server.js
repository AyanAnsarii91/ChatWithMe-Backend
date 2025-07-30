// backend/server.js
require('dotenv').config();
const express = require("express");
const http = require("http");
const socketIO = require("socket.io");
const cors = require("cors");
const path = require('path');
const connectDB = require('./config/db');
const routes = require('./routes');
const { checkAllConfig } = require('./utils/configChecker');
const UserProfile = require('./models/UserProfile');
const UserMessages = require('./models/UserMessages');
const { sendPushNotification } = require('./utils/notification');
const { sendChatNotificationToUser } = require('./utils/chatNotification');
const TelegramMedia = require('./models/TelegramMedia');
const Group = require('./models/Group');
const Game = require('./models/Game');
const GameMessage = require('./models/GameMessage');
const WebRTCSignalingHandler = require('./utils/webrtcSignaling');

const app = express();

// Check configuration on startup
checkAllConfig();

// Connect to MongoDB
connectDB();

// Middleware
app.use(cors());
app.use(express.json({ limit: '6mb' }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// API Routes
app.use('/', routes);

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('❌ Server error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// 404 handler
app.use((req, res) => {
  console.log('❌ 404 Not Found:', req.method, req.url);
  res.status(404).json({ error: 'Endpoint not found' });
});

const server = http.createServer(app);
const io = socketIO(server, {
  cors: { origin: "*" },
});

const onlineUsers = {}; // socket.id => userInfo
const disconnectTimers = {};

// Initialize WebRTC signaling handler
const webrtcHandler = new WebRTCSignalingHandler(io, onlineUsers);

io.on("connection", (socket) => {
  // Setup WebRTC signaling handlers
  webrtcHandler.setupSocketHandlers(socket);

  // Helper to emit only contacts-based users
  async function emitContactsBasedUsers(userContacts) {
    try {
      if (!userContacts || (!userContacts.phones && !userContacts.emails)) {
        // If no contacts provided, emit empty array
        io.emit('contacts_users', []);
        return;
      }

      const { phones, emails } = userContacts;
      let users = [];

      if (phones && phones.length > 0) {
        const normalizedPhones = phones.map(phone => {
          const { normalizeIndianPhone } = require('./utils/phoneUtils');
          return normalizeIndianPhone(phone);
        }).filter(Boolean);

        if (normalizedPhones.length > 0) {
          const phoneUsers = await UserProfile.find({ phone: { $in: normalizedPhones } });
          users = [...users, ...phoneUsers];
        }
        
        // Also check for Gemini's phone number
        const geminiPhone = '+18002428478';
        if (phones.includes(geminiPhone)) {
          const geminiUser = await UserProfile.findOne({ phone: geminiPhone });
          if (geminiUser && !users.some(u => u.uid === geminiUser.uid)) {
            users.push(geminiUser);
          }
        }

      }

      if (emails && emails.length > 0) {
        const emailUsers = await UserProfile.find({ email: { $in: emails } });
        // Merge and deduplicate
        users = [
          ...users,
          ...emailUsers.filter(eu => !users.some(u => u.uid === eu.uid))
        ];
      }

      // Always include Gemini user
      const geminiUser = await UserProfile.findOne({ 
        $or: [
          { name: 'Gemini' },
          { username: 'gemini' }
        ]
      });

      if (geminiUser && !users.some(u => u.uid === geminiUser.uid)) {
        users.push(geminiUser);
      }

      // Map to frontend format
      const mappedUsers = users.map(u => ({
        uid: u.uid,
        name: u.name || u.email,
        avatar: u.photoURL || 'https://placehold.co/55x55',
        email: u.email,
        phone: u.phone,
        lastSeen: u.lastSeen,
      }));

      io.emit('contacts_users', mappedUsers);
    } catch (e) {
      console.error('Failed to fetch contacts-based users:', e);
      io.emit('contacts_users', []);
    }
  }

  // Step 1: Handle user registration
  socket.on("register_user", (userData) => {
    onlineUsers[socket.id] = userData;
    // Emit online users with avatar property and lastSeen
    io.emit("online_users", Object.values(onlineUsers).map(u => ({
      ...u,
      avatar: u.avatar || u.photoURL || u.profilePic || 'https://placehold.co/55x55',
      lastSeen: u.lastSeen,
    })));
    // Cancel any pending disconnect timer for this socket
    if (disconnectTimers[socket.id]) {
      clearTimeout(disconnectTimers[socket.id]);
      delete disconnectTimers[socket.id];
    }
  });

  // New event: Update user contacts and get matching users
  socket.on("update_contacts", async (contactsData) => {
    await emitContactsBasedUsers(contactsData);
  });

  // Step 1.5: Handle DP update and broadcast
  socket.on('update_user_dp', async (photoURL) => {
    const user = onlineUsers[socket.id];
    if (user) {
      user.avatar = photoURL;
      // Update in DB if needed
      try {
        await UserProfile.findOneAndUpdate({ uid: user.uid }, { photoURL });
      } catch (e) {
        console.error('Failed to update user DP in DB:', e);
      }
      // Broadcast to all clients
      io.emit('user_dp_updated', { uid: user.uid, photoURL });
    }
  });

  // No longer emit all users on connection - contacts are handled by update_contacts event

      // Step 2: Chat message
    socket.on("send_message", async (data) => {
      // Ensure sender is present
      if (!data.sender) {
        const userInfo = onlineUsers[socket.id];
        data.sender = userInfo && userInfo.name ? userInfo.name : 'Unknown';
      }
      if (!data.senderId && onlineUsers[socket.id]?.uid) {
        data.senderId = onlineUsers[socket.id].uid;
      }

      // Check if this is a message to Gemini AI
      const isToGemini = data.receiverId === 'gemini-ai-user' || data.receiver === 'gemini';
      
      if (isToGemini) {
        // Handle Gemini AI response
        try {
          const { askGeminiWithAxios } = require('./utils/geminiService');
          const geminiResponse = await askGeminiWithAxios(data.text);
          
          // Save user message to DB
          const userMessage = await UserMessages.create({
            sender: data.sender,
            senderId: data.senderId,
            receiver: 'Gemini',
            receiverId: 'gemini-ai-user',
            text: data.text,
            time: new Date(),
            type: 'user',
            messageId: data.id,
            status: 'delivered',
            sentAt: new Date(),
            deliveredAt: new Date(),
          });

          // Save Gemini response to DB
          const geminiMessage = await UserMessages.create({
            sender: 'Gemini',
            senderId: 'gemini-ai-user',
            receiver: data.sender,
            receiverId: data.senderId,
            text: geminiResponse,
            time: new Date(),
            type: 'user',
            messageId: `gemini_${Date.now()}`,
            status: 'sent',
            sentAt: new Date(),
          });

          // Emit user message to sender
          socket.emit("receive_message", {
            ...userMessage.toObject(),
            senderId: data.senderId,
            receiverId: 'gemini-ai-user',
          });

          // Emit Gemini response to sender
          setTimeout(() => {
            socket.emit("receive_message", {
              ...geminiMessage.toObject(),
              senderId: 'gemini-ai-user',
              receiverId: data.senderId,
            });
          }, 1000);

          return; // Don't proceed with normal message handling
        } catch (error) {
          console.error('Gemini AI Error:', error);
          socket.emit("message_error", { error: 'Failed to get AI response' });
          return;
        }
      }

    // --- Media message validation ---
    if (data.isFile) {
      const requiredMediaFields = ['fileCategory', 'mediaUrl', 'fileName'];
      const missingFields = requiredMediaFields.filter(f => !data[f]);
      if (missingFields.length > 0) {
        console.error('❌ Media message missing required fields:', missingFields, data);
        socket.emit("message_error", { error: `Media message missing fields: ${missingFields.join(', ')}` });
        return;
      }
      // Optionally, check if mediaUrl is a valid URL
      try {
        new URL(data.mediaUrl);
      } catch (e) {
        console.error('❌ Invalid mediaUrl in media message:', data.mediaUrl);
        socket.emit("message_error", { error: 'Invalid mediaUrl in media message.' });
        return;
      }
    }

    // Block check: prevent sending if sender is blocked by receiver
    try {
      let receiverProfile = null;
      if (data.receiverId) {
        receiverProfile = await UserProfile.findOne({ uid: data.receiverId });
      } else if (data.receiver) {
        receiverProfile = await UserProfile.findOne({ username: data.receiver });
      }
      if (receiverProfile && receiverProfile.blockedUsers && receiverProfile.blockedUsers.includes(data.senderId)) {
        socket.emit("message_blocked", { reason: "You are blocked by this user." });
        return;
      }
    } catch (e) {
      console.error('Block check error:', e);
    }

    // Save message to MongoDB with enhanced tracking
    let savedMessage;
    try {
      savedMessage = await UserMessages.create({
        sender: data.sender,
        senderId: data.senderId,
        receiver: data.receiver,
        receiverId: data.receiverId,
        group: data.group, // if group chat
        text: data.text,
        time: new Date(),
        type: data.group ? 'group' : 'user',
        messageId: data.id,
        status: 'sent', // Will be updated to 'delivered' when received
        telegramMediaId: data.telegramMediaId || undefined,
        // File and media fields
        isFile: data.isFile || false,
        fileName: data.fileName,
        fileType: data.fileType,
        fileCategory: data.fileCategory,
        mediaUrl: data.mediaUrl,
        // Enhanced tracking fields
        sentAt: new Date(),
        deliveredAt: null,
        readAt: null,
        retryCount: 0,
        lastDeliveryAttempt: null,
      });
    } catch (e) {
      console.error('Failed to save message to DB:', e);
      socket.emit("message_error", { error: 'Failed to save message' });
      return;
    }

    // Check if recipient is online
    const recipientSocketId = Object.keys(onlineUsers).find(
      socketId => onlineUsers[socketId].uid === data.receiverId ||
        onlineUsers[socketId].name === data.receiver
    );



    // Always emit senderId and receiverId in the message object
    const emitMessage = {
      ...savedMessage.toObject(),
      senderId: data.senderId,
      receiverId: data.receiverId,
    };

    if (recipientSocketId) {
      // Recipient is online - emit message directly to recipient
      io.to(recipientSocketId).emit("receive_message", emitMessage);

      // Mark as delivered in DB immediately
      try {
        await UserMessages.updateOne(
          { messageId: data.id },
          {
            $set: {
              status: 'delivered',
              deliveredAt: new Date(),
              lastDeliveryAttempt: new Date()
            }
          }
        );
      } catch (e) {
        console.error('Failed to update message status to delivered:', e);
      }

      // Emit delivered status to sender
      socket.emit("message_delivered", { messageId: data.id });

      // Emit delivered status to recipient after a short delay
      setTimeout(() => {
        io.to(recipientSocketId).emit("message_delivered", { messageId: data.id });
      }, 1000);
    } else {
      // Recipient is offline - store for later delivery

      // Send push notification if available
      try {
        if (data.receiverId) {
          await sendChatNotificationToUser(
            data.receiverId,
            data.sender,
            data.text,
            {
              senderId: data.senderId,
              receiverId: data.receiverId,
              messageId: data.id,
              sender: data.sender,
              receiver: data.receiver
            }
          );
        }
      } catch (e) {
        console.error('Push notification error:', e);
      }
    }
  });

  // Enhanced missed messages fetch with better tracking
  socket.on("fetch_missed_messages", async (userId) => {
    try {
      // Find all messages for this user that are not delivered or read
      const missedMessages = await UserMessages.find({
        receiverId: userId,
        status: { $in: ['sent'] },
        // Only fetch messages from last 30 days to avoid performance issues
        sentAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
      }).sort({ sentAt: 1 }); // Sort by sent time ascending

      if (missedMessages.length > 0) {
        // Always emit senderId and receiverId in missed messages
        const emitMissed = missedMessages.map(m => ({
          ...m.toObject(),
          senderId: m.senderId,
          receiverId: m.receiverId
        }));

        socket.emit("missed_messages", emitMissed);

        // Mark as delivered only after emitting
        const messageIds = missedMessages.map(m => m.messageId);
        await UserMessages.updateMany(
          { messageId: { $in: messageIds } },
          {
            $set: {
              status: 'delivered',
              deliveredAt: new Date(),
              lastDeliveryAttempt: new Date()
            }
          }
        );

        // Emit delivered status for each message
        messageIds.forEach(messageId => {
          setTimeout(() => {
            socket.emit("message_delivered", { messageId });
          }, 500);
        });
      }
    } catch (e) {
      console.error('Failed to fetch or update missed messages:', e);
      socket.emit("message_error", { error: 'Failed to fetch missed messages' });
    }
  });

  // Enhanced message read status
  socket.on("mark_as_read", async (data) => {
    try {
      // Update message status in DB
      await UserMessages.updateOne(
        { messageId: data.messageId },
        {
          $set: {
            status: 'read',
            readAt: new Date()
          }
        }
      );

      // Emit read status to all connected clients
      io.emit("message_read", { messageId: data.messageId });
    } catch (e) {
      console.error('Failed to mark message as read:', e);
    }
  });

  // New: Handle user coming online - deliver pending messages
  socket.on("user_online", async (userId) => {
    try {
      // Find all pending messages for this user
      const pendingMessages = await UserMessages.find({
        receiverId: userId,
        status: 'sent',
        sentAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
      }).sort({ sentAt: 1 });

      if (pendingMessages.length > 0) {
        const emitPending = pendingMessages.map(m => ({
          ...m.toObject(),
          senderId: m.senderId,
          receiverId: m.receiverId
        }));

        socket.emit("pending_messages", emitPending);

        // Mark as delivered
        const messageIds = pendingMessages.map(m => m.messageId);
        await UserMessages.updateMany(
          { messageId: { $in: messageIds } },
          {
            $set: {
              status: 'delivered',
              deliveredAt: new Date(),
              lastDeliveryAttempt: new Date()
            }
          }
        );

        // Emit delivered status
        messageIds.forEach(messageId => {
          setTimeout(() => {
            socket.emit("message_delivered", { messageId });
          }, 500);
        });
      }
    } catch (e) {
      console.error('Failed to deliver pending messages:', e);
    }
  });

  // --- Real-time location sharing ---
  socket.on('update_location', async (data) => {
    // data: { uid, latitude, longitude, updatedAt, photoURL, name }
    try {
      await UserProfile.findOneAndUpdate(
        { uid: data.uid },
        {
          $set: {
            'location.latitude': data.latitude,
            'location.longitude': data.longitude,
            'location.updatedAt': data.updatedAt || new Date(),
            'photoURL': data.photoURL,
            'name': data.name,
          }
        },
        { new: true }
      );
      // Broadcast with the correct structure
      const payload = {
        uid: data.uid,
        name: data.name,
        photoURL: data.photoURL,
        location: {
          latitude: data.latitude,
          longitude: data.longitude,
          updatedAt: data.updatedAt || new Date(),
        }
      };
      socket.broadcast.emit('friend_location_update', payload);
    } catch (e) {
      console.error('Failed to update/broadcast location:', e);
    }
  });

  // Step 3: Disconnect cleanup
  socket.on("disconnect", async () => {
    const user = onlineUsers[socket.id];
    if (user && user.uid) {
      // Store lastSeen in MongoDB immediately
      try {
        const lastSeenDate = new Date();
        await UserProfile.findOneAndUpdate(
          { uid: user.uid },
          { lastSeen: lastSeenDate }
        );
        // Broadcast lastSeen update to all clients immediately
        io.emit('user_last_seen_updated', { uid: user.uid, lastSeen: lastSeenDate });
      } catch (e) {
        console.error('Failed to update lastSeen in DB:', e);
      }
    }
    // Wait 30 seconds before removing user from onlineUsers
    disconnectTimers[socket.id] = setTimeout(async () => {
      delete onlineUsers[socket.id];
      // Emit online users with lastSeen
      io.emit("online_users", Object.values(onlineUsers).map(u => ({
        ...u,
        avatar: u.avatar || u.photoURL || u.profilePic || 'https://placehold.co/55x55',
        lastSeen: u.lastSeen,
      })));
      delete disconnectTimers[socket.id];
    }, 30000); // 30 seconds
  });

  // Join group room
  socket.on("join_group", async ({ groupId, userId }) => {
    try {
      const group = await Group.findById(groupId);
      if (!group) return;
      if (!group.members.includes(userId)) return;
      socket.join(groupId);
      socket.emit("joined_group", { groupId });
    } catch (e) {
      console.error('Join group error:', e);
    }
  });

  // Leave group room
  socket.on("leave_group", ({ groupId }) => {
    socket.leave(groupId);
    socket.emit("left_group", { groupId });
  });

  // Send group message
  socket.on("send_group_message", async (data) => {
    // data: { groupId, sender, text, ... }
    try {
      const group = await Group.findById(data.groupId);
      if (!group || !group.members.includes(data.sender)) return;
      // Save message
      await UserMessages.create({
        sender: data.sender,
        senderId: data.sender, // Add senderId field
        receiverId: data.groupId, // Add receiverId field for group messages
        group: data.groupId,
        text: data.text,
        time: new Date(),
        type: 'group',
        messageId: data.id,
        status: 'sent',
        telegramMediaId: data.telegramMediaId || undefined,
      });
      // Emit to group room only
      io.to(data.groupId).emit("receive_group_message", data);
    } catch (e) {
      console.error('Group message error:', e);
    }
  });

  // Group events (member added/removed, admin changes)
  socket.on("group_event", ({ groupId, event, payload }) => {
    io.to(groupId).emit("group_event", { event, payload });
  });

  // ===== TIC TAC TOE REAL-TIME EVENTS =====

  // Join game room
  socket.on("join_game", async ({ roomId, userId, username }) => {
    try {
      let game = await Game.findOne({ roomId });

      if (!game) {
        // Create new game
        game = new Game({
          roomId,
          players: [{ userId, username, symbol: 'X' }],
          status: 'waiting'
        });
        await game.save();
      } else if (game.status === 'waiting' && game.players.length < 2) {
        // Join existing game
        const symbol = game.players[0].symbol === 'X' ? 'O' : 'X';
        game.players.push({ userId, username, symbol });
        if (game.players.length === 2) {
          game.status = 'active';
        }
        await game.save();
      }

      socket.join(roomId);
      socket.emit("game_joined", { roomId, game });
    } catch (error) {
      console.error('Join game error:', error);
      socket.emit("game_error", { message: "Failed to join game" });
    }
  });

  // Make a move
  socket.on("make_move", async ({ roomId, userId, index }) => {
    try {
      const game = await Game.findOne({ roomId });
      if (!game || game.status !== 'active') {
        socket.emit("game_error", { message: "Game not found or not active" });
        return;
      }

      // Check if it's player's turn
      const player = game.players.find(p => p.userId === userId);
      if (!player) {
        socket.emit("game_error", { message: "You are not a player in this game" });
        return;
      }

      // Check if position is already taken
      const existingMove = game.moves.find(m => m.index === index);
      if (existingMove) {
        socket.emit("game_error", { message: "Position already taken" });
        return;
      }

      // Check if it's player's turn (alternate between players)
      const currentPlayerIndex = game.moves.length % 2;
      const currentPlayer = game.players[currentPlayerIndex];
      if (currentPlayer.userId !== userId) {
        socket.emit("game_error", { message: "Not your turn" });
        return;
      }

      // Make the move
      const move = {
        player: userId,
        index,
        symbol: player.symbol
      };

      game.moves.push(move);
      game.updatedAt = new Date();

      // Check for win or draw
      const { checkWinOrDraw } = require('./helpers/tictactoe');
      const result = checkWinOrDraw(game.moves);

      if (result) {
        game.status = 'finished';
        game.winner = result;
      }

      await game.save();

      // Emit move to all players in room
      io.to(roomId).emit("move_made", {
        move,
        game,
        gameOver: result ? true : false,
        winner: result
      });
    } catch (error) {
      console.error('Make move error:', error);
      socket.emit("game_error", { message: "Failed to make move" });
    }
  });

  // Leave game room
  socket.on("leave_game", ({ roomId, userId }) => {
    socket.leave(roomId);
    socket.emit("game_left", { roomId });
  });

  // Get game state
  socket.on("get_game_state", async ({ roomId }) => {
    try {
      const game = await Game.findOne({ roomId });
      if (game) {
        socket.emit("game_state", { game });
      } else {
        socket.emit("game_error", { message: "Game not found" });
      }
    } catch (error) {
      console.error('Get game state error:', error);
      socket.emit("game_error", { message: "Failed to get game state" });
    }
  });

  // Reset game
  socket.on("reset_game", async ({ roomId, userId }) => {
    try {
      const game = await Game.findOne({ roomId });
      if (!game) {
        socket.emit("game_error", { message: "Game not found" });
        return;
      }

      // Check if user is a player
      const player = game.players.find(p => p.userId === userId);
      if (!player) {
        socket.emit("game_error", { message: "You are not a player in this game" });
        return;
      }

      // Reset game
      game.moves = [];
      game.status = 'active';
      game.winner = null;
      game.updatedAt = new Date();
      await game.save();

      io.to(roomId).emit("game_reset", { game });
    } catch (error) {
      console.error('Reset game error:', error);
      socket.emit("game_error", { message: "Failed to reset game" });
    }
  });

  // ===== GAME CHAT EVENTS =====

  // Send game chat message
  socket.on("send_game_message", async ({ roomId, senderId, senderName, text }) => {
    try {
      // Find the game first
      const game = await Game.findOne({ roomId });
      if (!game) {
        socket.emit("game_error", { message: "Game not found" });
        return;
      }

      const gameMessage = new GameMessage({
        gameId: game._id,
        sender: senderId,
        username: senderName,
        message: text,
        createdAt: new Date()
      });
      await gameMessage.save();

      // Emit the message with the correct structure
      const messageData = {
        _id: gameMessage._id,
        gameId: gameMessage.gameId,
        sender: gameMessage.sender,
        username: gameMessage.username,
        message: gameMessage.message,
        createdAt: gameMessage.createdAt,
        roomId: roomId // Add roomId for frontend convenience
      };

      io.to(roomId).emit("receive_game_message", messageData);
    } catch (error) {
      console.error('Send game message error:', error);
      socket.emit("game_error", { message: "Failed to send message" });
    }
  });

  // Get game chat history
  socket.on("get_game_chat", async ({ roomId }) => {
    try {
      const game = await Game.findOne({ roomId });
      if (!game) {
        socket.emit("game_error", { message: "Game not found" });
        return;
      }

      const messages = await GameMessage.find({ gameId: game._id })
        .sort({ createdAt: 1 })
        .limit(50);

      // Add roomId to each message for frontend convenience
      const messagesWithRoomId = messages.map(msg => ({
        ...msg.toObject(),
        roomId: roomId
      }));

      socket.emit("game_chat_history", { roomId, messages: messagesWithRoomId });
    } catch (error) {
      console.error('Get game chat error:', error);
      socket.emit("game_error", { message: "Failed to get chat history" });
    }
  });
});

server.listen(3000, '0.0.0.0', () => {
  // Only keep this log for server startup
  console.log("🚀 Server running on http://localhost:3000");
});

// Add debug endpoint to check active calls
app.get('/debug/calls', (req, res) => {
  res.json({
    activeCalls: webrtcHandler.getActiveCalls(),
    onlineUsers: Object.keys(onlineUsers).length
  });
});

// Export io for use in other modules
module.exports = { server, io };

// --- Utility: Update all users with missing photoURL to have default avatar ---
if (process.env.UPDATE_DEFAULT_AVATAR === '1') {
  (async () => {
    const defaultAvatar = 'https://placehold.co/55x55';
    const result = await UserProfile.updateMany(
      { $or: [{ photoURL: { $exists: false } }, { photoURL: '' }, { photoURL: null }] },
      { $set: { photoURL: defaultAvatar } }
    );
    // Only keep this log for batch update
    console.log('Updated users missing photoURL:', result.modifiedCount);
    process.exit(0);
  })();
}
