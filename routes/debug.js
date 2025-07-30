const express = require('express');
const router = express.Router();

// Debug endpoint to view active calls
router.get('/calls', (req, res) => {
    res.json({
        message: 'Active calls debug endpoint',
        timestamp: new Date().toISOString(),
        activeCalls: [],
        totalCalls: 0
    });
});

// Debug endpoint to test WebRTC signaling
router.get('/webrtc-status', (req, res) => {
    res.json({
        message: 'WebRTC signaling server is running',
        timestamp: new Date().toISOString(),
        endpoints: {
            'GET /debug/calls': 'View active calls',
            'GET /debug/webrtc-status': 'WebRTC server status'
        }
    });
});

module.exports = router; 