/**
 * WebRTC Signaling Handler
 * Manages all WebRTC-related socket events for video calls
 */

class WebRTCSignalingHandler {
  constructor(io, onlineUsers) {
    this.io = io;
    this.onlineUsers = onlineUsers;
    this.activeCalls = new Map(); // Track active calls
  }

  /**
   * Get socket ID by user ID
   */
  getSocketIdByUserId(userId) {
    if (!userId) {
      return null;
    }
    
    const socketId = Object.keys(this.onlineUsers).find(
      socketId => this.onlineUsers[socketId]?.uid === userId
    );
    return socketId;
  }

  /**
   * Get user ID by socket ID
   */
  getUserIdBySocketId(socketId) {
    return this.onlineUsers[socketId]?.uid;
  }

  /**
   * Handle WebRTC offer
   */
  handleWebRTCOffer(socket, { to, offer }) {
    const fromUserId = this.getUserIdBySocketId(socket.id);
    const toSocketId = this.getSocketIdByUserId(to);

    if (!toSocketId) {
      socket.emit('webrtc-error', { 
        type: 'user_offline', 
        message: 'User is not online' 
      });
      return;
    }

    // Track the call
    const callId = `${fromUserId}-${to}`;
    this.activeCalls.set(callId, {
      from: fromUserId,
      to: to,
      status: 'offering',
      timestamp: Date.now()
    });

    // Relay offer to recipient
    this.io.to(toSocketId).emit('webrtc-offer', {
      from: fromUserId,
      offer: offer
    });
  }

  /**
   * Handle WebRTC answer
   */
  handleWebRTCAnswer(socket, { to, answer }) {
    const fromUserId = this.getUserIdBySocketId(socket.id);
    const toSocketId = this.getSocketIdByUserId(to);

    if (!toSocketId) {
      return;
    }

    // Update call status
    const callId = `${to}-${fromUserId}`;
    const call = this.activeCalls.get(callId);
    if (call) {
      call.status = 'connected';
      call.timestamp = Date.now();
    }

    // Relay answer to recipient
    this.io.to(toSocketId).emit('webrtc-answer', {
      from: fromUserId,
      answer: answer
    });
  }

  /**
   * Handle WebRTC ICE candidate
   */
  handleWebRTCIceCandidate(socket, { to, candidate }) {
    const fromUserId = this.getUserIdBySocketId(socket.id);
    const toSocketId = this.getSocketIdByUserId(to);

    if (!toSocketId) {
      return;
    }

    // Relay ICE candidate to recipient
    this.io.to(toSocketId).emit('webrtc-ice-candidate', {
      from: fromUserId,
      candidate: candidate
    });
  }

  /**
   * Handle incoming call notification
   */
  async handleIncomingCall(socket, { to, from, callerName }) {
    
    const toSocketId = this.getSocketIdByUserId(to);
    const fromUserId = this.getUserIdBySocketId(socket.id);

    if (!toSocketId) {
      socket.emit('call-error', { 
        type: 'user_offline', 
        message: 'User is not online' 
      });
      return;
    }

    // Track the incoming call
    const callId = `${fromUserId || from}-${to}`;
    this.activeCalls.set(callId, {
      from: fromUserId || from,
      to: to,
      status: 'incoming',
      timestamp: Date.now()
    });

    // Send incoming call notification
    const notificationData = {
      from: fromUserId || from,
      callerName: callerName || 'Unknown'
    };
    
    this.io.to(toSocketId).emit('incoming-call', notificationData);

    // Send push notification for incoming call
    try {
      const UserProfile = require('../models/UserProfile');
      const { sendPushNotification } = require('./notification');
      const recipient = await UserProfile.findOne({ uid: to });
      
      if (recipient && recipient.pushToken) {
        console.log('📞 Sending push notification for incoming call to:', to);
        
        await sendPushNotification(
          recipient.pushToken,
          `Incoming Video Call`,
          `${callerName || 'Someone'} is calling you`,
          {
            type: 'incoming_call',
            callerId: fromUserId || from,
            callerName: callerName || 'Unknown',
            callId: callId
          }
        );
        
        console.log('✅ Push notification sent for incoming call');
      } else {
        console.log('⚠️ No push token found for user:', to);
      }
    } catch (error) {
      console.error('❌ Error sending push notification for incoming call:', error);
    }
  }

  /**
   * Handle call accepted
   */
  async handleCallAccepted(socket, { to, from }) {
    const toSocketId = this.getSocketIdByUserId(to);
    const fromUserId = this.getUserIdBySocketId(socket.id);

    if (!toSocketId) {
      return;
    }

    // Update call status
    const callId = `${fromUserId || from}-${to}`;
    const call = this.activeCalls.get(callId);
    if (call) {
      call.status = 'accepted';
      call.timestamp = Date.now();
    }

    // Notify caller
    this.io.to(toSocketId).emit('call-accepted', {
      from: fromUserId || from
    });

    // Send push notification to caller that their call was accepted
    try {
      const UserProfile = require('../models/UserProfile');
      const { sendPushNotification } = require('./notification');
      const caller = await UserProfile.findOne({ uid: to });
      
      if (caller && caller.pushToken) {
        console.log('📞 Sending push notification for call accepted to:', to);
        
        await sendPushNotification(
          caller.pushToken,
          `Call Accepted`,
          `Your video call was accepted`,
          {
            type: 'call_accepted',
            callerId: fromUserId || from,
            callId: callId
          }
        );
        
        console.log('✅ Push notification sent for call accepted');
      } else {
        console.log('⚠️ No push token found for caller:', to);
      }
    } catch (error) {
      console.error('❌ Error sending push notification for call accepted:', error);
    }
  }

  /**
   * Handle call rejected
   */
  async handleCallRejected(socket, { to, from }) {
    const toSocketId = this.getSocketIdByUserId(to);
    const fromUserId = this.getUserIdBySocketId(socket.id);

    if (!toSocketId) {
      return;
    }

    // Update call status
    const callId = `${fromUserId || from}-${to}`;
    const call = this.activeCalls.get(callId);
    if (call) {
      call.status = 'rejected';
      call.timestamp = Date.now();
    }

    // Notify caller
    this.io.to(toSocketId).emit('call-rejected', {
      from: fromUserId || from
    });

    // Send push notification to caller that their call was rejected
    try {
      const UserProfile = require('../models/UserProfile');
      const { sendPushNotification } = require('./notification');
      const caller = await UserProfile.findOne({ uid: to });
      
      if (caller && caller.pushToken) {
        console.log('📞 Sending push notification for call rejected to:', to);
        
        await sendPushNotification(
          caller.pushToken,
          `Call Rejected`,
          `Your video call was rejected`,
          {
            type: 'call_rejected',
            callerId: fromUserId || from,
            callId: callId
          }
        );
        
        console.log('✅ Push notification sent for call rejected');
      } else {
        console.log('⚠️ No push token found for caller:', to);
      }
    } catch (error) {
      console.error('❌ Error sending push notification for call rejected:', error);
    }
  }

  /**
   * Handle call ended
   */
  async handleCallEnded(socket, { to, from }) {
    const toSocketId = this.getSocketIdByUserId(to);
    const fromUserId = this.getUserIdBySocketId(socket.id);

    if (!toSocketId) {
      return;
    }

    // Update call status
    const callId = `${fromUserId || from}-${to}`;
    const call = this.activeCalls.get(callId);
    if (call) {
      call.status = 'ended';
      call.timestamp = Date.now();
    }

    // Notify other party
    this.io.to(toSocketId).emit('call-ended', {
      from: fromUserId || from
    });

    // Send push notification to other party that call ended
    try {
      const UserProfile = require('../models/UserProfile');
      const { sendPushNotification } = require('./notification');
      const otherParty = await UserProfile.findOne({ uid: to });
      
      if (otherParty && otherParty.pushToken) {
        console.log('📞 Sending push notification for call ended to:', to);
        
        await sendPushNotification(
          otherParty.pushToken,
          `Call Ended`,
          `The video call has ended`,
          {
            type: 'call_ended',
            callerId: fromUserId || from,
            callId: callId
          }
        );
        
        console.log('✅ Push notification sent for call ended');
      } else {
        console.log('⚠️ No push token found for other party:', to);
      }
    } catch (error) {
      console.error('❌ Error sending push notification for call ended:', error);
    }
  }

  /**
   * Clean up calls when user disconnects
   */
  handleUserDisconnect(socketId) {
    const userId = this.getUserIdBySocketId(socketId);
    if (!userId) return;

    // Remove all calls involving this user
    for (const [callId, call] of this.activeCalls.entries()) {
      if (call.from === userId || call.to === userId) {
        this.activeCalls.delete(callId);
      }
    }
  }

  /**
   * Get active calls for debugging
   */
  getActiveCalls() {
    return Array.from(this.activeCalls.entries());
  }

  /**
   * Setup all WebRTC event handlers for a socket
   */
  setupSocketHandlers(socket) {
    // WebRTC Signaling
    socket.on('webrtc-offer', (data) => this.handleWebRTCOffer(socket, data));
    socket.on('webrtc-answer', (data) => this.handleWebRTCAnswer(socket, data));
    socket.on('webrtc-ice-candidate', (data) => this.handleWebRTCIceCandidate(socket, data));

    // Call Notifications
    socket.on('incoming-call', (data) => this.handleIncomingCall(socket, data));
    socket.on('call-accepted', (data) => this.handleCallAccepted(socket, data));
    socket.on('call-rejected', (data) => this.handleCallRejected(socket, data));
    socket.on('call-ended', (data) => this.handleCallEnded(socket, data));
  }
}

module.exports = WebRTCSignalingHandler; 