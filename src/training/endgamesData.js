// Curated Playable Endgame Practice Scenarios vs. Robot (100% Offline)
// Each challenge starts from a winning endgame position where the player practices delivering checkmate.

export const ENDGAMES = [
  {
    id: 'endgame-ladder',
    title: 'Two Rooks Ladder',
    subtitle: 'K + 2 Rooks vs King',
    fen: '8/8/8/4k3/8/8/R6R/4K3 w - - 0 1',
    difficulty: 'easy',
    prompt: 'Use your two Rooks like a ladder to push the Black King from the center to the edge for checkmate!',
    tip: 'Take turns moving one Rook one row higher than the other — don\'t let the King slip back!',
  },
  {
    id: 'endgame-queen-rook',
    title: 'Queen & Rook Team',
    subtitle: 'K + Queen + Rook vs King',
    fen: '8/8/8/4k3/8/8/3Q3R/4K3 w - - 0 1',
    difficulty: 'easy',
    prompt: 'Team up your Queen and Rook to drive the Black King to the edge and deliver checkmate!',
    tip: 'Watch out for stalemate — make sure Black\'s King has a move until the final checkmate!',
  },
  {
    id: 'endgame-queen',
    title: 'King & Queen Mate',
    subtitle: 'K + Queen vs King',
    fen: '4k3/8/8/8/8/8/3Q4/4K3 w - - 0 1',
    difficulty: 'easy',
    prompt: 'Push the Black King to the edge, bring your King up to help, and deliver checkmate!',
    tip: 'Your Queen alone cannot checkmate — bring your King close to protect her!',
  },
  {
    id: 'endgame-rook',
    title: 'King & Rook Box',
    subtitle: 'K + Rook vs King',
    fen: '4k3/8/8/8/8/8/R7/4K3 w - - 0 1',
    difficulty: 'easy',
    prompt: 'Shrink the "box" with your Rook and walk your King up to trap the Black King on the edge!',
    tip: 'Cut off a row with your Rook, then march your King across to face the enemy King.',
  },
  {
    id: 'endgame-pawn-queen',
    title: 'Escort the Pawn',
    subtitle: 'K + Pawn vs King',
    fen: '8/4k3/8/4K3/4P3/8/8/8 w - - 0 1',
    difficulty: 'easy',
    prompt: 'Your King is leading the way! Escort your Pawn to promotion and deliver checkmate!',
    tip: 'Keep your King ahead of your Pawn so it clears a safe path all the way to the top row.',
  },
  {
    id: 'endgame-two-pawns',
    title: 'Connected Pawns',
    subtitle: 'K + 2 Pawns vs K + Pawn',
    fen: '8/5k2/5p2/8/3PP3/4K3/8/8 w - - 0 1',
    difficulty: 'medium',
    prompt: 'Push your two Pawns together, promote one into a Queen, and checkmate the Black King!',
    tip: 'Two pawns side-by-side protect each other as they march up the board.',
  },
];
