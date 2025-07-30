const express = require('express');
const router = express.Router();
const gameController = require('../controllers/gameController');
const gameMessageController = require('../controllers/gameMessageController');

// Health check for game server
router.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    message: 'Game server is running',
    timestamp: new Date().toISOString(),
    endpoints: {
      createGame: 'POST /api/game/games',
      joinGame: 'POST /api/game/games/:roomId/join',
      makeMove: 'POST /api/game/games/:roomId/move',
      getGame: 'GET /api/game/games/:roomId',
      listGames: 'GET /api/game/games',
      sendMessage: 'POST /api/game/games/:gameId/messages',
      getMessages: 'GET /api/game/games/:gameId/messages'
    }
  });
});

// Game routes
router.post('/games', gameController.createGame);
router.post('/games/:roomId/join', gameController.joinGame);
router.post('/games/:roomId/move', gameController.makeMove);
router.get('/games/:roomId', gameController.getGame);
router.get('/games', gameController.listGames);

// Chat message routes
router.post('/games/:gameId/messages', gameMessageController.sendMessage);
router.get('/games/:gameId/messages', gameMessageController.getMessages);

module.exports = router; 