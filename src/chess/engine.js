// Pure, dependency-free Chess Rules Engine
// Board indexing: 0 = a8 (row 0, col 0) ... 63 = h1 (row 7, col 7)

export const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const PIECE_VALUES = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

export const PIECE_NAMES = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

const FILES = 'abcdefgh';
const RANKS = '87654321';

const KNIGHT_DELTAS = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];

const KING_DELTAS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
];

const BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ROOK_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const QUEEN_DIRS = [...BISHOP_DIRS, ...ROOK_DIRS];

export function opposite(color) {
  return color === 'w' ? 'b' : 'w';
}

export function sqToRC(sq) {
  return [sq >> 3, sq & 7];
}

export function rcToSq(r, c) {
  return (r << 3) | c;
}

export function inBounds(r, c) {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

export function squareToAlgebraic(sq) {
  if (sq === null || sq === undefined || sq < 0 || sq > 63) return '-';
  return FILES[sq & 7] + RANKS[sq >> 3];
}

export function algebraicToSquare(alg) {
  if (!alg || alg === '-' || alg.length !== 2) return null;
  const c = FILES.indexOf(alg[0]);
  const r = RANKS.indexOf(alg[1]);
  if (c === -1 || r === -1) return null;
  return rcToSq(r, c);
}

export class ChessEngine {
  constructor(fen = INITIAL_FEN) {
    this.board = new Array(64).fill(null);
    this.turn = 'w';
    this.castling = { wK: true, wQ: true, bK: true, bQ: true };
    this.enPassant = null;
    this.halfMoveClock = 0;
    this.fullMoveNumber = 1;
    this.history = [];
    this.positionCounts = new Map();
    this.loadFEN(fen);
  }

  reset() {
    this.loadFEN(INITIAL_FEN);
  }

  clone() {
    const copy = new ChessEngine();
    copy.board = this.board.slice();
    copy.turn = this.turn;
    copy.castling = { ...this.castling };
    copy.enPassant = this.enPassant;
    copy.halfMoveClock = this.halfMoveClock;
    copy.fullMoveNumber = this.fullMoveNumber;
    copy.history = this.history.map((h) => ({ ...h, prevCastling: { ...h.prevCastling } }));
    copy.positionCounts = new Map(this.positionCounts);
    return copy;
  }

  loadFEN(fen) {
    const parts = fen.trim().split(/\s+/);
    if (parts.length < 4) throw new Error('Invalid FEN: ' + fen);

    const [placement, turn, castlingStr, epStr, halfStr = '0', fullStr = '1'] = parts;
    const rows = placement.split('/');
    if (rows.length !== 8) throw new Error('Invalid FEN placement: ' + fen);

    const newBoard = new Array(64).fill(null);
    for (let r = 0; r < 8; r++) {
      let c = 0;
      for (const ch of rows[r]) {
        if (ch >= '1' && ch <= '8') {
          c += Number(ch);
        } else {
          const isUpper = ch === ch.toUpperCase();
          const color = isUpper ? 'w' : 'b';
          const type = ch.toLowerCase();
          if (!'pnbrqk'.includes(type) || c >= 8) {
            throw new Error('Invalid FEN character: ' + ch);
          }
          newBoard[rcToSq(r, c)] = color + type;
          c++;
        }
      }
      if (c !== 8) throw new Error('Invalid FEN row width');
    }

    this.board = newBoard;
    this.turn = turn === 'b' ? 'b' : 'w';
    this.castling = {
      wK: castlingStr.includes('K'),
      wQ: castlingStr.includes('Q'),
      bK: castlingStr.includes('k'),
      bQ: castlingStr.includes('q'),
    };
    this.enPassant = epStr === '-' ? null : algebraicToSquare(epStr);
    this.halfMoveClock = Number.parseInt(halfStr, 10) || 0;
    this.fullMoveNumber = Number.parseInt(fullStr, 10) || 1;
    this.history = [];
    this.positionCounts = new Map();
    this._recordPosition();
  }

  toFEN() {
    let placement = '';
    for (let r = 0; r < 8; r++) {
      let empty = 0;
      for (let c = 0; c < 8; c++) {
        const piece = this.board[rcToSq(r, c)];
        if (!piece) {
          empty++;
        } else {
          if (empty > 0) {
            placement += empty;
            empty = 0;
          }
          placement += piece[0] === 'w' ? piece[1].toUpperCase() : piece[1];
        }
      }
      if (empty > 0) placement += empty;
      if (r < 7) placement += '/';
    }

    let castlingStr = '';
    if (this.castling.wK) castlingStr += 'K';
    if (this.castling.wQ) castlingStr += 'Q';
    if (this.castling.bK) castlingStr += 'k';
    if (this.castling.bQ) castlingStr += 'q';
    if (!castlingStr) castlingStr = '-';

    const epStr = this.enPassant !== null ? squareToAlgebraic(this.enPassant) : '-';
    return `${placement} ${this.turn} ${castlingStr} ${epStr} ${this.halfMoveClock} ${this.fullMoveNumber}`;
  }

  _hasLegalEnPassant() {
    if (this.enPassant === null) return false;
    const epSq = this.enPassant;
    const [epR, epC] = sqToRC(epSq);
    const moverColor = this.turn;
    const pawnRow = moverColor === 'w' ? epR + 1 : epR - 1;
    if (pawnRow < 0 || pawnRow > 7) return false;

    const ownPawn = moverColor + 'p';
    for (const dc of [-1, 1]) {
      const c = epC + dc;
      if (c < 0 || c > 7) continue;
      const fromSq = rcToSq(pawnRow, c);
      if (this.board[fromSq] !== ownPawn) continue;
      const move = { from: fromSq, to: epSq, enPassant: true, capture: true };
      this._applyMoveRaw(move);
      const illegal = this.isInCheck(moverColor);
      this._unapplyMoveRaw();
      if (!illegal) return true;
    }
    return false;
  }

  _positionKey() {
    const fenParts = this.toFEN().split(' ');
    // FIDE threefold repetition: include en passant square ONLY when a legal en passant capture exists
    const epKey = this._hasLegalEnPassant() ? fenParts[3] : '-';
    return `${fenParts[0]} ${fenParts[1]} ${fenParts[2]} ${epKey}`;
  }

  _recordPosition() {
    const key = this._positionKey();
    this.positionCounts.set(key, (this.positionCounts.get(key) || 0) + 1);
  }

  _unrecordPosition() {
    const key = this._positionKey();
    const count = this.positionCounts.get(key) || 0;
    if (count <= 1) {
      this.positionCounts.delete(key);
    } else {
      this.positionCounts.set(key, count - 1);
    }
  }

  findKing(color) {
    const target = color + 'k';
    for (let i = 0; i < 64; i++) {
      if (this.board[i] === target) return i;
    }
    return -1;
  }

  isSquareAttacked(sq, byColor) {
    const [r, c] = sqToRC(sq);

    // Pawn attacks: a pawn of `byColor` attacks `sq` from one rank behind
    const pawnRow = byColor === 'w' ? r + 1 : r - 1;
    if (pawnRow >= 0 && pawnRow < 8) {
      const pawn = byColor + 'p';
      if (c > 0 && this.board[rcToSq(pawnRow, c - 1)] === pawn) return true;
      if (c < 7 && this.board[rcToSq(pawnRow, c + 1)] === pawn) return true;
    }

    // Knight attacks
    const knight = byColor + 'n';
    for (const [dr, dc] of KNIGHT_DELTAS) {
      const nr = r + dr;
      const nc = c + dc;
      if (inBounds(nr, nc) && this.board[rcToSq(nr, nc)] === knight) return true;
    }

    // King attacks
    const king = byColor + 'k';
    for (const [dr, dc] of KING_DELTAS) {
      const nr = r + dr;
      const nc = c + dc;
      if (inBounds(nr, nc) && this.board[rcToSq(nr, nc)] === king) return true;
    }

    // Diagonal sliders (Bishop / Queen)
    const bishop = byColor + 'b';
    const queen = byColor + 'q';
    for (const [dr, dc] of BISHOP_DIRS) {
      let nr = r + dr;
      let nc = c + dc;
      while (inBounds(nr, nc)) {
        const p = this.board[rcToSq(nr, nc)];
        if (p) {
          if (p === bishop || p === queen) return true;
          break;
        }
        nr += dr;
        nc += dc;
      }
    }

    // Orthogonal sliders (Rook / Queen)
    const rook = byColor + 'r';
    for (const [dr, dc] of ROOK_DIRS) {
      let nr = r + dr;
      let nc = c + dc;
      while (inBounds(nr, nc)) {
        const p = this.board[rcToSq(nr, nc)];
        if (p) {
          if (p === rook || p === queen) return true;
          break;
        }
        nr += dr;
        nc += dc;
      }
    }

    return false;
  }

  isInCheck(color = this.turn) {
    const kingSq = this.findKing(color);
    if (kingSq === -1) return false;
    return this.isSquareAttacked(kingSq, opposite(color));
  }

  _generatePseudoLegalMoves(fromFilter = null) {
    const moves = [];
    const color = this.turn;
    const enemy = opposite(color);

    let start = 0;
    let end = 64;
    if (fromFilter !== null) {
      if (typeof fromFilter !== 'number' || !Number.isInteger(fromFilter) || fromFilter < 0 || fromFilter > 63) {
        return moves;
      }
      start = fromFilter;
      end = fromFilter + 1;
    }

    for (let sq = start; sq < end; sq++) {
      const piece = this.board[sq];
      if (!piece || piece[0] !== color) continue;

      const type = piece[1];
      const [r, c] = sqToRC(sq);

      if (type === 'p') {
        const dir = color === 'w' ? -1 : 1;
        const startRow = color === 'w' ? 6 : 1;
        const promoRow = color === 'w' ? 0 : 7;

        const oneRow = r + dir;
        if (inBounds(oneRow, c)) {
          const oneSq = rcToSq(oneRow, c);
          if (!this.board[oneSq]) {
            if (oneRow === promoRow) {
              for (const promo of ['q', 'r', 'b', 'n']) {
                moves.push({ from: sq, to: oneSq, promotion: promo });
              }
            } else {
              moves.push({ from: sq, to: oneSq });
              // Double push
              if (r === startRow) {
                const twoSq = rcToSq(r + dir * 2, c);
                if (!this.board[twoSq]) {
                  moves.push({ from: sq, to: twoSq, doublePush: true });
                }
              }
            }
          }

          // Diagonal captures & en passant
          for (const dc of [-1, 1]) {
            const nc = c + dc;
            if (!inBounds(oneRow, nc)) continue;
            const targetSq = rcToSq(oneRow, nc);
            const targetPiece = this.board[targetSq];
            if (targetPiece && targetPiece[0] === enemy) {
              if (oneRow === promoRow) {
                for (const promo of ['q', 'r', 'b', 'n']) {
                  moves.push({ from: sq, to: targetSq, promotion: promo, capture: true });
                }
              } else {
                moves.push({ from: sq, to: targetSq, capture: true });
              }
            } else if (this.enPassant !== null && targetSq === this.enPassant) {
              moves.push({ from: sq, to: targetSq, enPassant: true, capture: true });
            }
          }
        }
      } else if (type === 'n') {
        for (const [dr, dc] of KNIGHT_DELTAS) {
          const nr = r + dr;
          const nc = c + dc;
          if (!inBounds(nr, nc)) continue;
          const targetSq = rcToSq(nr, nc);
          const target = this.board[targetSq];
          if (!target) {
            moves.push({ from: sq, to: targetSq });
          } else if (target[0] === enemy) {
            moves.push({ from: sq, to: targetSq, capture: true });
          }
        }
      } else if (type === 'b' || type === 'r' || type === 'q') {
        const dirs = type === 'b' ? BISHOP_DIRS : type === 'r' ? ROOK_DIRS : QUEEN_DIRS;
        for (const [dr, dc] of dirs) {
          let nr = r + dr;
          let nc = c + dc;
          while (inBounds(nr, nc)) {
            const targetSq = rcToSq(nr, nc);
            const target = this.board[targetSq];
            if (!target) {
              moves.push({ from: sq, to: targetSq });
            } else {
              if (target[0] === enemy) {
                moves.push({ from: sq, to: targetSq, capture: true });
              }
              break;
            }
            nr += dr;
            nc += dc;
          }
        }
      } else if (type === 'k') {
        for (const [dr, dc] of KING_DELTAS) {
          const nr = r + dr;
          const nc = c + dc;
          if (!inBounds(nr, nc)) continue;
          const targetSq = rcToSq(nr, nc);
          const target = this.board[targetSq];
          if (!target) {
            moves.push({ from: sq, to: targetSq });
          } else if (target[0] === enemy) {
            moves.push({ from: sq, to: targetSq, capture: true });
          }
        }

        // Castling
        const homeRow = color === 'w' ? 7 : 0;
        const kingHome = rcToSq(homeRow, 4);
        if (sq === kingHome && !this.isSquareAttacked(kingHome, enemy)) {
          const canK = color === 'w' ? this.castling.wK : this.castling.bK;
          const canQ = color === 'w' ? this.castling.wQ : this.castling.bQ;

          if (
            canK &&
            this.board[rcToSq(homeRow, 7)] === color + 'r' &&
            !this.board[rcToSq(homeRow, 5)] &&
            !this.board[rcToSq(homeRow, 6)] &&
            !this.isSquareAttacked(rcToSq(homeRow, 5), enemy) &&
            !this.isSquareAttacked(rcToSq(homeRow, 6), enemy)
          ) {
            moves.push({ from: sq, to: rcToSq(homeRow, 6), castle: 'K' });
          }

          if (
            canQ &&
            this.board[rcToSq(homeRow, 0)] === color + 'r' &&
            !this.board[rcToSq(homeRow, 1)] &&
            !this.board[rcToSq(homeRow, 2)] &&
            !this.board[rcToSq(homeRow, 3)] &&
            !this.isSquareAttacked(rcToSq(homeRow, 3), enemy) &&
            !this.isSquareAttacked(rcToSq(homeRow, 2), enemy)
          ) {
            moves.push({ from: sq, to: rcToSq(homeRow, 2), castle: 'Q' });
          }
        }
      }
    }

    return moves;
  }

  getLegalMoves(fromSquare = null) {
    const pseudo = this._generatePseudoLegalMoves(fromSquare);
    const legal = [];
    const moverColor = this.turn;

    for (const m of pseudo) {
      this._applyMoveRaw(m);
      const illegal = this.isInCheck(moverColor);
      this._unapplyMoveRaw();
      if (!illegal) legal.push(m);
    }

    return legal;
  }

  // Fast internal make/unmake used for legality checks and AI search
  _applyMoveRaw(move) {
    const piece = this.board[move.from];
    const color = piece[0];
    const type = piece[1];
    let captured = this.board[move.to];
    let epCapturedSq = null;

    const record = {
      from: move.from,
      to: move.to,
      piece,
      captured,
      promotion: move.promotion || null,
      castle: move.castle || null,
      enPassant: !!move.enPassant,
      epCapturedSq: null,
      prevCastling: { ...this.castling },
      prevEnPassant: this.enPassant,
      prevHalfMoveClock: this.halfMoveClock,
      prevFullMoveNumber: this.fullMoveNumber,
    };

    // Move piece
    this.board[move.from] = null;
    this.board[move.to] = move.promotion ? color + move.promotion : piece;

    // En passant capture
    if (move.enPassant) {
      const [toR, toC] = sqToRC(move.to);
      epCapturedSq = rcToSq(color === 'w' ? toR + 1 : toR - 1, toC);
      record.captured = this.board[epCapturedSq];
      record.epCapturedSq = epCapturedSq;
      this.board[epCapturedSq] = null;
    }

    // Castling rook move
    if (move.castle) {
      const homeRow = color === 'w' ? 7 : 0;
      if (move.castle === 'K') {
        this.board[rcToSq(homeRow, 5)] = this.board[rcToSq(homeRow, 7)];
        this.board[rcToSq(homeRow, 7)] = null;
      } else {
        this.board[rcToSq(homeRow, 3)] = this.board[rcToSq(homeRow, 0)];
        this.board[rcToSq(homeRow, 0)] = null;
      }
    }

    // Update castling rights
    if (type === 'k') {
      if (color === 'w') {
        this.castling.wK = false;
        this.castling.wQ = false;
      } else {
        this.castling.bK = false;
        this.castling.bQ = false;
      }
    }
    if (move.from === 63 || move.to === 63) this.castling.wK = false;
    if (move.from === 56 || move.to === 56) this.castling.wQ = false;
    if (move.from === 7 || move.to === 7) this.castling.bK = false;
    if (move.from === 0 || move.to === 0) this.castling.bQ = false;

    // Update en passant square
    if (type === 'p' && Math.abs((move.to >> 3) - (move.from >> 3)) === 2) {
      this.enPassant = (move.from + move.to) >> 1;
    } else {
      this.enPassant = null;
    }

    // Update clocks
    if (type === 'p' || record.captured) {
      this.halfMoveClock = 0;
    } else {
      this.halfMoveClock++;
    }
    if (color === 'b') {
      this.fullMoveNumber++;
    }

    this.turn = opposite(color);
    this.history.push(record);
    return record;
  }

  _unapplyMoveRaw() {
    const record = this.history.pop();
    if (!record) return null;

    const color = record.piece[0];
    this.turn = color;
    this.castling = record.prevCastling;
    this.enPassant = record.prevEnPassant;
    this.halfMoveClock = record.prevHalfMoveClock;
    this.fullMoveNumber = record.prevFullMoveNumber;

    this.board[record.from] = record.piece;
    if (record.enPassant) {
      this.board[record.to] = null;
      this.board[record.epCapturedSq] = record.captured;
    } else {
      this.board[record.to] = record.captured;
    }

    if (record.castle) {
      const homeRow = color === 'w' ? 7 : 0;
      if (record.castle === 'K') {
        this.board[rcToSq(homeRow, 7)] = this.board[rcToSq(homeRow, 5)];
        this.board[rcToSq(homeRow, 5)] = null;
      } else {
        this.board[rcToSq(homeRow, 0)] = this.board[rcToSq(homeRow, 3)];
        this.board[rcToSq(homeRow, 3)] = null;
      }
    }

    return record;
  }

  // Public move method: validates legality and updates repetition counts
  makeMove(from, to, promotion = null) {
    const legalMoves = this.getLegalMoves(from);
    const matching = legalMoves.filter((m) => m.to === to);
    if (matching.length === 0) return null;

    let chosen = matching[0];
    if (matching.length > 1) {
      // Pawn promotion
      const promo = promotion || 'q';
      chosen = matching.find((m) => m.promotion === promo) || matching[0];
    }

    const record = this._applyMoveRaw(chosen);
    this._recordPosition();
    return record;
  }

  undo() {
    if (this.history.length === 0) return null;
    this._unrecordPosition();
    return this._unapplyMoveRaw();
  }

  isInsufficientMaterial() {
    const pieces = [];
    for (let sq = 0; sq < 64; sq++) {
      const p = this.board[sq];
      if (!p || p[1] === 'k') continue;
      pieces.push({ p, sq });
    }
    // K vs K
    if (pieces.length === 0) return true;
    // K+B vs K or K+N vs K
    if (pieces.length === 1) {
      const t = pieces[0].p[1];
      return t === 'b' || t === 'n';
    }
    // Any number of bishops (either or both sides) all on the same square color
    if (pieces.every((x) => x.p[1] === 'b')) {
      const firstColor = ((pieces[0].sq >> 3) + (pieces[0].sq & 7)) & 1;
      if (pieces.every((x) => (((x.sq >> 3) + (x.sq & 7)) & 1) === firstColor)) {
        return true;
      }
    }
    return false;
  }

  getStatus() {
    const inCheck = this.isInCheck(this.turn);
    const legalMoves = this.getLegalMoves();

    if (legalMoves.length === 0) {
      if (inCheck) {
        return {
          over: true,
          inCheck: true,
          winner: opposite(this.turn),
          result: this.turn === 'w' ? '0-1' : '1-0',
          reason: 'checkmate',
        };
      }
      return {
        over: true,
        inCheck: false,
        winner: null,
        result: '1/2-1/2',
        reason: 'stalemate',
      };
    }

    if (this.halfMoveClock >= 100) {
      return {
        over: true,
        inCheck,
        winner: null,
        result: '1/2-1/2',
        reason: 'fifty-move',
      };
    }

    if ((this.positionCounts.get(this._positionKey()) || 0) >= 3) {
      return {
        over: true,
        inCheck,
        winner: null,
        result: '1/2-1/2',
        reason: 'repetition',
      };
    }

    if (this.isInsufficientMaterial()) {
      return {
        over: true,
        inCheck,
        winner: null,
        result: '1/2-1/2',
        reason: 'insufficient-material',
      };
    }

    return {
      over: false,
      inCheck,
      winner: null,
      result: null,
      reason: null,
    };
  }

  getLastMove() {
    return this.history.length > 0 ? this.history[this.history.length - 1] : null;
  }

  // Returns pieces captured by White (black pieces) and by Black (white pieces)
  getCapturedPieces() {
    const order = { q: 0, r: 1, b: 2, n: 3, p: 4 };
    const capturedByWhite = [];
    const capturedByBlack = [];

    for (const rec of this.history) {
      if (!rec.captured) continue;
      if (rec.piece[0] === 'w') {
        capturedByWhite.push(rec.captured);
      } else {
        capturedByBlack.push(rec.captured);
      }
    }

    const sortFn = (a, b) => (order[a[1]] ?? 9) - (order[b[1]] ?? 9);
    capturedByWhite.sort(sortFn);
    capturedByBlack.sort(sortFn);

    let materialW = 0;
    let materialB = 0;
    for (const p of this.board) {
      if (!p || p[1] === 'k') continue;
      if (p[0] === 'w') materialW += PIECE_VALUES[p[1]];
      else materialB += PIECE_VALUES[p[1]];
    }

    return {
      byWhite: capturedByWhite,
      byBlack: capturedByBlack,
      advantage: materialW - materialB,
    };
  }

  // Export compact move list for session persistence (so undo & repetition survive reload)
  exportMoves() {
    return this.history.map((h) => ({
      from: h.from,
      to: h.to,
      promotion: h.promotion || undefined,
    }));
  }

  loadFromMoves(moves) {
    this.reset();
    if (!Array.isArray(moves)) return false;
    for (const m of moves) {
      if (
        !m ||
        typeof m.from !== 'number' ||
        typeof m.to !== 'number' ||
        !Number.isInteger(m.from) ||
        !Number.isInteger(m.to)
      ) {
        return false;
      }
      const promo = m.promotion ?? null;
      if (promo !== null && !['q', 'r', 'b', 'n'].includes(promo)) return false;
      const ok = this.makeMove(m.from, m.to, promo);
      if (!ok) return false;
    }
    return true;
  }
}
