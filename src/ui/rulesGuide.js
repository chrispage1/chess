// Interactive-looking, booklet-style Rules Reference with crisp SVG movement diagrams
// Inspired by the classic black-and-white chess rules guide.

import { getPieceDataUrl } from './pieces.js';

function buildGridSvg(cols, rows, arrows, { cell = 18 } = {}) {
  const w = cols * cell;
  const h = rows * cell;
  const light = '#EAEAEA';
  const dark = '#BDBDBD';

  let rects = '';
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const fill = ((r + c) & 1) === 0 ? light : dark;
      rects += `<rect x="${c * cell}" y="${r * cell}" width="${cell}" height="${cell}" fill="${fill}"/>`;
    }
  }

  const markerId = `arr-${cols}x${rows}-${Math.random().toString(36).slice(2, 7)}`;

  let paths = '';
  for (const a of arrows) {
    if (a.type === 'dot') {
      const cx = (a.c + 0.5) * cell;
      const cy = (a.r + 0.5) * cell;
      paths += `<circle cx="${cx}" cy="${cy}" r="${cell * 0.16}" fill="#111111"/>`;
    } else if (a.type === 'line') {
      const x1 = (a.c1 + 0.5) * cell;
      const y1 = (a.r1 + 0.5) * cell;
      const x2 = (a.c2 + 0.5) * cell;
      const y2 = (a.r2 + 0.5) * cell;
      const dash = a.dashed ? `stroke-dasharray="3 2.5"` : '';
      const marker = a.head !== false ? `marker-end="url(#${markerId})"` : '';
      paths += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#111111" stroke-width="2" stroke-linecap="round" ${dash} ${marker}/>`;
    } else if (a.type === 'polyline') {
      const pts = a.points
        .map(([c, r]) => `${(c + 0.5) * cell},${(r + 0.5) * cell}`)
        .join(' ');
      paths += `<polyline points="${pts}" fill="none" stroke="#111111" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" marker-end="url(#${markerId})"/>`;
    }
  }

  return `<svg class="rule-grid-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">
    <defs>
      <marker id="${markerId}" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="4.8" markerHeight="4.8" orient="auto-start-reverse">
        <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#111111"/>
      </marker>
    </defs>
    ${rects}
    ${paths}
  </svg>`;
}

function createPawnDiagrams() {
  // Regular move (1 forward, 1 diagonal capture)
  const regular = buildGridSvg(3, 2, [
    { type: 'dot', c: 1, r: 1 },
    { type: 'line', c1: 1, r1: 1, c2: 1, r2: 0.18 },
    { type: 'line', c1: 1, r1: 1, c2: 0.22, r2: 0.22, dashed: true },
    { type: 'line', c1: 1, r1: 1, c2: 1.78, r2: 0.22, dashed: true },
  ], { cell: 22 });

  // First move (up to 2 forward, 1 diagonal capture)
  const firstMove = buildGridSvg(3, 3, [
    { type: 'dot', c: 1, r: 2 },
    { type: 'line', c1: 1, r1: 2, c2: 1, r2: 0.18 },
    { type: 'line', c1: 1, r1: 2, c2: 0.22, r2: 1.22, dashed: true },
    { type: 'line', c1: 1, r1: 2, c2: 1.78, r2: 1.22, dashed: true },
  ], { cell: 22 });

  return `<div class="rule-diagram-pair">
    <div class="rule-diagram-sub">${regular}<span>Normal</span></div>
    <div class="rule-diagram-sub">${firstMove}<span>First move</span></div>
  </div>`;
}

function createKnightDiagram() {
  // 5x5 grid with classic L-shape paths from center (2,2)
  return buildGridSvg(5, 5, [
    { type: 'dot', c: 2, r: 2 },
    // Up 2 then left/right
    { type: 'polyline', points: [[2, 2], [2, 0], [1.15, 0]] },
    { type: 'polyline', points: [[2, 2], [2, 0], [2.85, 0]] },
    // Down 2 then left/right
    { type: 'polyline', points: [[2, 2], [2, 4], [1.15, 4]] },
    { type: 'polyline', points: [[2, 2], [2, 4], [2.85, 4]] },
    // Left 2 then up/down
    { type: 'polyline', points: [[2, 2], [0, 2], [0, 1.15]] },
    { type: 'polyline', points: [[2, 2], [0, 2], [0, 2.85]] },
    // Right 2 then up/down
    { type: 'polyline', points: [[2, 2], [4, 2], [4, 1.15]] },
    { type: 'polyline', points: [[2, 2], [4, 2], [4, 2.85]] },
  ], { cell: 18 });
}

function createKingDiagram() {
  return buildGridSvg(3, 3, [
    { type: 'dot', c: 1, r: 1 },
    { type: 'line', c1: 1, r1: 1, c2: 1, r2: 0.18 },
    { type: 'line', c1: 1, r1: 1, c2: 1, r2: 1.82 },
    { type: 'line', c1: 1, r1: 1, c2: 0.18, r2: 1 },
    { type: 'line', c1: 1, r1: 1, c2: 1.82, r2: 1 },
    { type: 'line', c1: 1, r1: 1, c2: 0.22, r2: 0.22 },
    { type: 'line', c1: 1, r1: 1, c2: 1.78, r2: 0.22 },
    { type: 'line', c1: 1, r1: 1, c2: 0.22, r2: 1.78 },
    { type: 'line', c1: 1, r1: 1, c2: 1.78, r2: 1.78 },
  ], { cell: 24 });
}

function createRookDiagram() {
  return buildGridSvg(7, 7, [
    { type: 'dot', c: 3, r: 3 },
    { type: 'line', c1: 3, r1: 3, c2: 3, r2: 0.18 },
    { type: 'line', c1: 3, r1: 3, c2: 3, r2: 5.82 },
    { type: 'line', c1: 3, r1: 3, c2: 0.18, r2: 3 },
    { type: 'line', c1: 3, r1: 3, c2: 5.82, r2: 3 },
  ], { cell: 16 });
}

function createBishopDiagram() {
  return buildGridSvg(7, 7, [
    { type: 'dot', c: 3, r: 3 },
    { type: 'line', c1: 3, r1: 3, c2: 0.22, r2: 0.22 },
    { type: 'line', c1: 3, r1: 3, c2: 5.78, r2: 0.22 },
    { type: 'line', c1: 3, r1: 3, c2: 0.22, r2: 5.78 },
    { type: 'line', c1: 3, r1: 3, c2: 5.78, r2: 5.78 },
  ], { cell: 16 });
}

function createQueenDiagram() {
  return buildGridSvg(7, 7, [
    { type: 'dot', c: 3, r: 3 },
    { type: 'line', c1: 3, r1: 3, c2: 3, r2: 0.18 },
    { type: 'line', c1: 3, r1: 3, c2: 3, r2: 5.82 },
    { type: 'line', c1: 3, r1: 3, c2: 0.18, r2: 3 },
    { type: 'line', c1: 3, r1: 3, c2: 5.82, r2: 3 },
    { type: 'line', c1: 3, r1: 3, c2: 0.22, r2: 0.22 },
    { type: 'line', c1: 3, r1: 3, c2: 5.78, r2: 0.22 },
    { type: 'line', c1: 3, r1: 3, c2: 0.22, r2: 5.78 },
    { type: 'line', c1: 3, r1: 3, c2: 5.78, r2: 5.78 },
  ], { cell: 16 });
}

export function renderRulesContent(container, { onPracticePiece = null } = {}) {
  const pieceCards = [
    { name: 'PAWN', piece: 'p', key: 'bp', diagram: createPawnDiagrams() },
    { name: 'KNIGHT', piece: 'n', key: 'bn', diagram: createKnightDiagram() },
    { name: 'KING', piece: 'k', key: 'bk', diagram: createKingDiagram() },
    { name: 'ROOK', piece: 'r', key: 'br', diagram: createRookDiagram() },
    { name: 'BISHOP', piece: 'b', key: 'bb', diagram: createBishopDiagram() },
    { name: 'QUEEN', piece: 'q', key: 'bq', diagram: createQueenDiagram() },
  ];

  const cardsHtml = pieceCards
    .map(
      (p) => `
      <div class="rule-diagram-card">
        <div class="rule-diagram-title">${p.name}</div>
        <div class="rule-diagram-body">
          ${p.diagram}
          <img class="rule-piece-icon" src="${getPieceDataUrl(p.key)}" alt="${p.name}" />
        </div>
        ${onPracticePiece ? `<button class="rule-practice-btn" type="button" data-practice-piece="${p.piece}">Practice &rarr;</button>` : ''}
      </div>
    `
    )
    .join('');

  container.innerHTML = `
    <div class="rules-section">
      <div class="rules-diagram-grid">${cardsHtml}</div>
      <p class="rules-legend">Solid arrows show movement. Dashed arrows show diagonal Pawn captures.</p>
    </div>

    <div class="rules-section">
      <h3>How to play</h3>
      <p>
        The object of chess is to trap your opponent&rsquo;s king in <strong>&lsquo;checkmate&rsquo;</strong>.
        When the king is in direct threat of being taken by the opponent, it is in <strong>&lsquo;check&rsquo;</strong>.
        Check can be interrupted by blocking the attack with another piece, capturing the attacking piece,
        or moving the king out of the path of the attack.
      </p>
      <p>
        If a player advances a pawn all the way across the board, the pawn is promoted to a
        <strong>queen, rook, knight, or bishop</strong>. The choice is not restricted to previously captured
        pieces &mdash; it is possible to have multiple queens or extra rooks, knights, or bishops in play.
      </p>
      <p>
        The <strong>white player</strong> makes the first move, also known as the &ldquo;opening&rdquo;.
      </p>
    </div>

    <div class="rules-section">
      <h3>Piece movements</h3>
      <dl class="rules-pieces-list">
        <dt>PAWNS</dt>
        <dd>
          Move vertically forward one square at a time, except on their first movement where they may move
          two squares forward (both squares must be vacant). Pawns cannot move backwards. To capture pieces,
          a pawn moves forward diagonally one space into an occupied square.
        </dd>

        <dt>ROOKS</dt>
        <dd>
          Move any number of squares horizontally or vertically in a straight line. They cannot jump over
          other pieces and can only capture pieces within their field of movement.
        </dd>

        <dt>KNIGHTS</dt>
        <dd>
          Move two spaces horizontally followed by one vertically, or two spaces vertically followed by one
          horizontally (an &lsquo;L&rsquo; shape). They are the only pieces able to jump over others, and
          capture by landing on a space occupied by an opponent&rsquo;s piece.
        </dd>

        <dt>BISHOPS</dt>
        <dd>
          Move any number of squares diagonally, always staying on the colour squares they began the game on.
          They cannot jump over other pieces and can only capture pieces within their field of movement.
        </dd>

        <dt>KING</dt>
        <dd>
          Moves one square in any direction. The king can capture pieces within one square, provided that
          square is not under threat.
        </dd>

        <dt>QUEEN</dt>
        <dd>
          Moves any number of squares horizontally, vertically, or diagonally. It cannot jump over other
          pieces and can only capture pieces within its field of movement.
        </dd>
      </dl>
    </div>

    <div class="rules-section">
      <h3>Special moves</h3>
      <dl class="rules-pieces-list">
        <dt>CASTLING</dt>
        <dd>
          Once per game, if neither your king nor rook has moved and the squares between them are empty,
          move your king two squares toward the rook and the rook hops over to the other side. You cannot
          castle out of, through, or into check.
        </dd>
        <dt>EN PASSANT</dt>
        <dd>
          If an opponent&rsquo;s pawn leaps two squares forward from its starting square and lands right
          beside your pawn, you may capture it diagonally on the very next turn as if it had only moved one square.
        </dd>
      </dl>
    </div>

    <div class="rules-section">
      <h3>Winning the game</h3>
      <p>
        <strong>Checkmate:</strong> When no moves can be made to protect the king, it is in
        &lsquo;checkmate&rsquo; and the game is over. The first player to secure a checkmate against their
        opponent wins!
      </p>
      <p>
        <strong>Stalemate &amp; Draws:</strong> A stalemate occurs when a king is not in check, but the
        player has no legal move remaining (any move would put their king into check). If this happens,
        the game is declared a draw. Games can also end in a draw by threefold repetition, the 50-move
        rule, or insufficient material to checkmate.
      </p>
    </div>
  `;

  if (onPracticePiece) {
    container.querySelectorAll('[data-practice-piece]').forEach((btn) => {
      btn.addEventListener('click', () => onPracticePiece(btn.dataset.practicePiece));
    });
  }
}
