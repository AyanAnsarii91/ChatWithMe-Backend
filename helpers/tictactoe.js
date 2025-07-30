// Returns 'draw', userId of winner, or null if game is ongoing
exports.checkWinOrDraw = (moves) => {
    // Board: 0-8
    const board = Array(9).fill(null);
    moves.forEach(m => {
        board[m.index] = m.symbol;
    });
    const lines = [
        [0, 1, 2], [3, 4, 5], [6, 7, 8], // rows
        [0, 3, 6], [1, 4, 7], [2, 5, 8], // cols
        [0, 4, 8], [2, 4, 6] // diags
    ];
    for (const [a, b, c] of lines) {
        if (board[a] && board[a] === board[b] && board[a] === board[c]) {
            // Find the player who made this symbol last
            const lastMove = moves.filter(m => m.symbol === board[a]).slice(-1)[0];
            return lastMove ? lastMove.player : null;
        }
    }
    if (moves.length === 9) return 'draw';
    return null;
}; 