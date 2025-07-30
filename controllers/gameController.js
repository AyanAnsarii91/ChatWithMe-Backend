const Game = require('../models/Game');
const GameMessage = require('../models/GameMessage');
const { checkWinOrDraw } = require('../helpers/tictactoe');

// Create a new game room
exports.createGame = async (req, res) => {
  try {
    const { userId, username } = req.body;
    const roomId = Math.random().toString(36).substr(2, 8);
    const game = await Game.create({
      roomId,
      players: [{ userId, username, symbol: 'X' }],
      status: 'waiting',
    });
    res.json(game);
  } catch (err) {
    res.status(500).json({ error: 'Failed to create game' });
  }
};

// Join an existing game room
exports.joinGame = async (req, res) => {
  try {
    const { userId, username } = req.body;
    const { roomId } = req.params;
    const game = await Game.findOne({ roomId });
    if (!game) return res.status(404).json({ error: 'Game not found' });
    if (game.players.length >= 2) return res.status(400).json({ error: 'Game is full' });
    if (game.players.some(p => p.userId === userId)) return res.json(game);
    const symbol = game.players[0].symbol === 'X' ? 'O' : 'X';
    game.players.push({ userId, username, symbol });
    game.status = 'active';
    await game.save();
    res.json(game);
  } catch (err) {
    res.status(500).json({ error: 'Failed to join game' });
  }
};

// Make a move
exports.makeMove = async (req, res) => {
  try {
    const { roomId } = req.params;
    const { userId, index } = req.body;
    const game = await Game.findOne({ roomId });
    if (!game) return res.status(404).json({ error: 'Game not found' });
    if (game.status !== 'active') return res.status(400).json({ error: 'Game is not active' });
    if (game.moves.some(m => m.index === index)) return res.status(400).json({ error: 'Cell already taken' });
    const player = game.players.find(p => p.userId === userId);
    if (!player) return res.status(403).json({ error: 'Not a player in this game' });
    const symbol = player.symbol;
    game.moves.push({ player: userId, index, symbol });
    // Check for win/draw
    const result = checkWinOrDraw(game.moves);
    if (result === 'draw') {
      game.status = 'finished';
      game.winner = 'draw';
    } else if (result) {
      game.status = 'finished';
      game.winner = userId;
    }
    game.updatedAt = new Date();
    await game.save();
    res.json(game);
  } catch (err) {
    res.status(500).json({ error: 'Failed to make move' });
  }
};

// Get a game by roomId
exports.getGame = async (req, res) => {
  try {
    const { roomId } = req.params;
    const game = await Game.findOne({ roomId });
    if (!game) return res.status(404).json({ error: 'Game not found' });
    res.json(game);
  } catch (err) {
    res.status(500).json({ error: 'Failed to get game' });
  }
};

// List all games (optionally filter by user)
exports.listGames = async (req, res) => {
  try {
    const { userId } = req.query;
    let games;
    if (userId) {
      games = await Game.find({ 'players.userId': userId }).sort({ updatedAt: -1 });
    } else {
      games = await Game.find().sort({ updatedAt: -1 });
    }
    res.json(games);
  } catch (err) {
    res.status(500).json({ error: 'Failed to list games' });
  }
}; 