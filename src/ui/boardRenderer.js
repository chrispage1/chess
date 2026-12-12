// High-DPI HTML5 Canvas Chess Board Renderer (Black & White Theme)

const FILES = 'abcdefgh';
const RANKS = '87654321';

export const THEME = {
  lightSquare: '#F4F4F4',
  darkSquare: '#383838',
  boardBorder: '#111111',
  coordOnLight: '#555555',
  coordOnDark: '#CCCCCC',
  lastMoveLight: 'rgba(0, 0, 0, 0.16)',
  lastMoveDark: 'rgba(255, 255, 255, 0.28)',
  selectedLight: 'rgba(0, 0, 0, 0.22)',
  selectedDark: 'rgba(255, 255, 255, 0.30)',
  selectedBorder: '#111111',
  selectedBorderOnDark: '#FFFFFF',
  legalDotLight: 'rgba(17, 17, 17, 0.30)',
  legalDotDark: 'rgba(255, 255, 255, 0.45)',
  captureRingLight: 'rgba(17, 17, 17, 0.42)',
  captureRingDark: 'rgba(255, 255, 255, 0.62)',
  checkGlow: 'rgba(239, 68, 68, 0.85)',
  hintColor: '#F59E0B',
  hintStroke: '#111111',
};

export class BoardRenderer {
  constructor(canvas, pieceImages) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.pieceImages = pieceImages;

    this.size = 0; // CSS pixel width/height of the square canvas
    this.squareSize = 0;
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);

    this.flipped = false; // true = Black at bottom
    this.tabletopFlipTopPieces = false; // 2P tabletop: rotate top player's pieces 180deg

    // Active animation state: { piece, fromSq, toSq, startTime, duration }
    this.animation = null;
    this._rafId = null;
  }

  resize(cssSize) {
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    // Snap to a multiple of 8 so every square has an exact integer CSS width
    const snapped = Math.max(200, Math.floor(cssSize / 8) * 8);
    this.size = snapped;
    this.squareSize = snapped / 8;

    this.canvas.style.width = `${snapped}px`;
    this.canvas.style.height = `${snapped}px`;
    this.canvas.width = Math.round(snapped * this.dpr);
    this.canvas.height = Math.round(snapped * this.dpr);
  }

  isPieceRotated(pieceKey) {
    if (!this.tabletopFlipTopPieces || !pieceKey) return false;
    const topColor = this.flipped ? 'w' : 'b';
    return pieceKey[0] === topColor;
  }

  // Shared touch-lift offset used by both renderer & input controller so drop matches visual
  getDragLiftY(pieceKey, pointerType) {
    if (pointerType !== 'touch') return 0;
    const offset = this.squareSize * 0.42;
    // In 2P Tabletop mode, invert lift for the top player sitting across the table
    return this.isPieceRotated(pieceKey) ? offset : -offset;
  }

  cancelAnimation() {
    this.animation = null;
  }

  // Convert board square index (0..63) to canvas visual row/col (0..7)
  squareToVisualRC(sq) {
    const r = sq >> 3;
    const c = sq & 7;
    return this.flipped ? [7 - r, 7 - c] : [r, c];
  }

  // Convert canvas CSS pixel coords to board square index (0..63) or null
  pointToSquare(x, y) {
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return null;
    const vc = Math.floor(x / this.squareSize);
    const vr = Math.floor(y / this.squareSize);
    if (vr < 0 || vr > 7 || vc < 0 || vc > 7) return null;
    const r = this.flipped ? 7 - vr : vr;
    const c = this.flipped ? 7 - vc : vc;
    return (r << 3) | c;
  }

  squareCenter(sq) {
    const [vr, vc] = this.squareToVisualRC(sq);
    return {
      x: (vc + 0.5) * this.squareSize,
      y: (vr + 0.5) * this.squareSize,
    };
  }

  animateMove(piece, fromSq, toSq, duration = 180, onDone = null) {
    this.animation = {
      piece,
      fromSq,
      toSq,
      startTime: performance.now(),
      duration,
      onDone,
    };
  }

  render(state) {
    const {
      board,
      selectedSq,
      legalTargets,
      captureTargets,
      lastMove,
      checkKingSq,
      hint,
      drag, // { piece, fromSq, x, y, pointerType }
      hoverSq,
      trainingOverlay, // optional: { stars, goalSq, dangerSquares, threatenedSquares, unsafeTargets, blunderArrow, sourceOnlySq, starBursts }
    } = state;

    const ctx = this.ctx;
    const sqSize = this.squareSize;
    if (sqSize <= 0) return;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 1. Draw 8x8 squares
    for (let vr = 0; vr < 8; vr++) {
      for (let vc = 0; vc < 8; vc++) {
        const r = this.flipped ? 7 - vr : vr;
        const c = this.flipped ? 7 - vc : vc;
        const sq = (r << 3) | c;
        const isLight = ((r + c) & 1) === 0;
        const x = vc * sqSize;
        const y = vr * sqSize;

        ctx.fillStyle = isLight ? THEME.lightSquare : THEME.darkSquare;
        ctx.fillRect(x, y, sqSize, sqSize);

        // Last move highlight
        if (lastMove && (sq === lastMove.from || sq === lastMove.to)) {
          ctx.fillStyle = isLight ? THEME.lastMoveLight : THEME.lastMoveDark;
          ctx.fillRect(x, y, sqSize, sqSize);
        }

        // Selected square highlight
        if (sq === selectedSq) {
          ctx.fillStyle = isLight ? THEME.selectedLight : THEME.selectedDark;
          ctx.fillRect(x, y, sqSize, sqSize);
          ctx.strokeStyle = isLight ? THEME.selectedBorder : THEME.selectedBorderOnDark;
          ctx.lineWidth = Math.max(2, sqSize * 0.045);
          const inset = ctx.lineWidth / 2;
          ctx.strokeRect(x + inset, y + inset, sqSize - ctx.lineWidth, sqSize - ctx.lineWidth);
        }

        // Hover square ring while dragging over a legal target
        if (drag && hoverSq === sq && legalTargets && legalTargets.has(sq)) {
          ctx.strokeStyle = isLight ? '#111111' : '#FFFFFF';
          ctx.lineWidth = Math.max(2.5, sqSize * 0.055);
          const inset = ctx.lineWidth / 2;
          ctx.strokeRect(x + inset, y + inset, sqSize - ctx.lineWidth, sqSize - ctx.lineWidth);
        }

        // King in check radial glow
        if (sq === checkKingSq) {
          const cx = x + sqSize / 2;
          const cy = y + sqSize / 2;
          const grad = ctx.createRadialGradient(cx, cy, sqSize * 0.1, cx, cy, sqSize * 0.62);
          grad.addColorStop(0, THEME.checkGlow);
          grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(x, y, sqSize, sqSize);
        }

        // Rank & file coordinates along left & bottom edges
        const fontSize = Math.max(10, Math.round(sqSize * 0.17));
        ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.fillStyle = isLight ? THEME.coordOnLight : THEME.coordOnDark;

        if (vc === 0) {
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillText(RANKS[r], x + sqSize * 0.07, y + sqSize * 0.06);
        }
        if (vr === 7) {
          ctx.textAlign = 'right';
          ctx.textBaseline = 'bottom';
          ctx.fillText(FILES[c], x + sqSize * 0.93, y + sqSize * 0.95);
        }
      }
    }

    // 2. Training danger squares & Coach threatened pieces (under pieces)
    if (trainingOverlay) {
      if (trainingOverlay.dangerSquares) {
        for (const sq of trainingOverlay.dangerSquares) {
          const [vr, vc] = this.squareToVisualRC(sq);
          ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
          ctx.fillRect(vc * sqSize, vr * sqSize, sqSize, sqSize);
        }
      }
      if (trainingOverlay.threatenedSquares) {
        for (const sq of trainingOverlay.threatenedSquares) {
          const [vr, vc] = this.squareToVisualRC(sq);
          ctx.save();
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.82)';
          ctx.lineWidth = Math.max(2.5, sqSize * 0.055);
          ctx.setLineDash([sqSize * 0.14, sqSize * 0.08]);
          const inset = ctx.lineWidth + 2;
          ctx.strokeRect(vc * sqSize + inset, vr * sqSize + inset, sqSize - inset * 2, sqSize - inset * 2);
          ctx.restore();
        }
      }
      if (trainingOverlay.goalSq !== null && trainingOverlay.goalSq !== undefined) {
        this._drawGoalBadge(ctx, trainingOverlay.goalSq);
      }
      if (trainingOverlay.stars) {
        for (const sq of trainingOverlay.stars) {
          this._drawStar(ctx, sq);
        }
      }
      if (trainingOverlay.sourceOnlySq !== null && trainingOverlay.sourceOnlySq !== undefined) {
        this._drawHintSquareRing(ctx, trainingOverlay.sourceOnlySq);
      }
    }

    // 2b. Hint square highlights (under pieces)
    if (hint && hint.move) {
      this._drawHintSquareRing(ctx, hint.move.from);
      this._drawHintSquareRing(ctx, hint.move.to);
    }

    // 3. Legal move indicators
    if (legalTargets && legalTargets.size > 0) {
      const unsafeSet = trainingOverlay?.unsafeTargets;
      for (const targetSq of legalTargets) {
        const [vr, vc] = this.squareToVisualRC(targetSq);
        const r = targetSq >> 3;
        const c = targetSq & 7;
        const isLight = ((r + c) & 1) === 0;
        const cx = (vc + 0.5) * sqSize;
        const cy = (vr + 0.5) * sqSize;
        const isCapture = Boolean(board[targetSq]) || Boolean(captureTargets && captureTargets.has(targetSq));
        const isStarOrGoal = Boolean(
          (trainingOverlay?.stars && trainingOverlay.stars.has(targetSq)) ||
          (trainingOverlay?.goalSq !== null && trainingOverlay?.goalSq === targetSq)
        );
        const isUnsafe = Boolean(unsafeSet && unsafeSet.has(targetSq));

        if (isCapture || isStarOrGoal) {
          ctx.beginPath();
          ctx.arc(cx, cy, sqSize * 0.43, 0, Math.PI * 2);
          ctx.strokeStyle = isUnsafe
            ? 'rgba(239, 68, 68, 0.85)'
            : isStarOrGoal
              ? 'rgba(245, 158, 11, 0.78)'
              : isLight
                ? THEME.captureRingLight
                : THEME.captureRingDark;
          ctx.lineWidth = Math.max(3, sqSize * 0.09);
          ctx.stroke();
        } else if (isUnsafe) {
          ctx.beginPath();
          ctx.arc(cx, cy, sqSize * 0.21, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(239, 68, 68, 0.72)';
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(cx, cy, sqSize * 0.16, 0, Math.PI * 2);
          ctx.fillStyle = isLight ? THEME.legalDotLight : THEME.legalDotDark;
          ctx.fill();
        }
      }
    }

    // 4. Static pieces on board
    let animProgress = null;
    if (this.animation) {
      const elapsed = performance.now() - this.animation.startTime;
      animProgress = Math.min(1, elapsed / this.animation.duration);
    }

    for (let sq = 0; sq < 64; sq++) {
      const piece = board[sq];
      if (!piece) continue;
      if (drag && sq === drag.fromSq) continue;
      if (this.animation && sq === this.animation.toSq && animProgress < 1) continue;

      const { x, y } = this.squareCenter(sq);
      this._drawPiece(ctx, piece, x, y, sqSize * 0.86);
    }

    // 5. Animated gliding piece
    if (this.animation) {
      const from = this.squareCenter(this.animation.fromSq);
      const to = this.squareCenter(this.animation.toSq);
      // Ease-out cubic
      const t = 1 - Math.pow(1 - animProgress, 3);
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t;
      this._drawPiece(ctx, this.animation.piece, x, y, sqSize * 0.88);

      if (animProgress >= 1) {
        const done = this.animation.onDone;
        this.animation = null;
        if (done) done();
      }
    }

    // 6. Hint & Blunder arrows + Star burst particles (above pieces)
    if (hint && hint.move) {
      this._drawArrow(ctx, hint.move.from, hint.move.to, THEME.hintColor, THEME.hintStroke);
    }
    if (trainingOverlay?.blunderArrow) {
      this._drawArrow(ctx, trainingOverlay.blunderArrow.from, trainingOverlay.blunderArrow.to, '#EF4444', '#111111');
    }
    if (trainingOverlay?.starBursts && trainingOverlay.starBursts.length > 0) {
      this._drawStarBursts(ctx, trainingOverlay.starBursts);
    }

    // 7. Actively dragged piece (slightly enlarged & lifted away from finger on touch)
    if (drag && drag.piece) {
      const liftY = this.getDragLiftY(drag.piece, drag.pointerType);
      const drawX = drag.x;
      const drawY = drag.y + liftY;

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = sqSize * 0.22;
      ctx.shadowOffsetY = sqSize * 0.1;
      this._drawPiece(ctx, drag.piece, drawX, drawY, sqSize * 1.06);
      ctx.restore();
    }

    ctx.restore();
  }

  _drawPiece(ctx, pieceKey, cx, cy, drawSize) {
    const img = this.pieceImages[pieceKey];
    if (!img) return;

    const shouldRotate = this.isPieceRotated(pieceKey);

    ctx.save();
    ctx.translate(cx, cy);
    if (shouldRotate) {
      ctx.rotate(Math.PI);
    }
    ctx.drawImage(img, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
    ctx.restore();
  }

  _drawHintSquareRing(ctx, sq) {
    const [vr, vc] = this.squareToVisualRC(sq);
    const sqSize = this.squareSize;
    const x = vc * sqSize;
    const y = vr * sqSize;

    ctx.save();
    ctx.strokeStyle = THEME.hintColor;
    ctx.lineWidth = Math.max(3, sqSize * 0.075);
    const inset = ctx.lineWidth / 2 + 1;
    ctx.strokeRect(x + inset, y + inset, sqSize - inset * 2, sqSize - inset * 2);
    ctx.restore();
  }

  _drawStar(ctx, sq) {
    const { x, y } = this.squareCenter(sq);
    const outerR = this.squareSize * 0.30;
    const innerR = outerR * 0.46;

    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (Math.PI / 5) * i - Math.PI / 2;
      const px = x + Math.cos(angle) * r;
      const py = y + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#F59E0B';
    ctx.fill();
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = Math.max(1.8, this.squareSize * 0.04);
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  _drawGoalBadge(ctx, sq) {
    const { x, y } = this.squareCenter(sq);
    const sqSize = this.squareSize;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, sqSize * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
    ctx.fill();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = Math.max(2.5, sqSize * 0.06);
    ctx.stroke();

    // Small crown silhouette in center
    ctx.fillStyle = '#F59E0B';
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 1.5;
    const w = sqSize * 0.32;
    const h = sqSize * 0.22;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y + h / 2);
    ctx.lineTo(x - w / 2, y - h / 4);
    ctx.lineTo(x - w / 5, y + h / 10);
    ctx.lineTo(x, y - h / 2);
    ctx.lineTo(x + w / 5, y + h / 10);
    ctx.lineTo(x + w / 2, y - h / 4);
    ctx.lineTo(x + w / 2, y + h / 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _drawStarBursts(ctx, bursts) {
    const now = performance.now();
    const sqSize = this.squareSize;
    for (const b of bursts) {
      const progress = Math.min(1, (now - b.startTime) / 450);
      if (progress >= 1) continue;
      const { x, y } = this.squareCenter(b.sq);
      const radius = sqSize * (0.18 + progress * 0.55);
      const alpha = 1 - progress;

      ctx.save();
      ctx.globalAlpha = alpha;
      for (let i = 0; i < 8; i++) {
        const angle = (Math.PI * 2 * i) / 8;
        const px = x + Math.cos(angle) * radius;
        const py = y + Math.sin(angle) * radius;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(2, sqSize * 0.065 * (1 - progress * 0.5)), 0, Math.PI * 2);
        ctx.fillStyle = i % 2 === 0 ? '#F59E0B' : '#FFFFFF';
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _drawArrow(ctx, fromSq, toSq, fillColor, strokeColor) {
    const from = this.squareCenter(fromSq);
    const to = this.squareCenter(toSq);
    const sqSize = this.squareSize;

    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;

    const angle = Math.atan2(dy, dx);
    const headLen = sqSize * 0.34;
    const shaftWidth = sqSize * 0.14;
    const startOffset = sqSize * 0.12;
    const endOffset = sqSize * 0.16;

    const sx = from.x + Math.cos(angle) * startOffset;
    const sy = from.y + Math.sin(angle) * startOffset;
    const ex = to.x - Math.cos(angle) * endOffset;
    const ey = to.y - Math.sin(angle) * endOffset;
    const shaftEndX = ex - Math.cos(angle) * (headLen * 0.72);
    const shaftEndY = ey - Math.sin(angle) * (headLen * 0.72);

    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(shaftEndX, shaftEndY);
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = shaftWidth + 4;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(shaftEndX, shaftEndY);
    ctx.strokeStyle = fillColor;
    ctx.lineWidth = shaftWidth;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(
      ex - headLen * Math.cos(angle - Math.PI / 6),
      ey - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.lineTo(
      ex - headLen * Math.cos(angle + Math.PI / 6),
      ey - headLen * Math.sin(angle + Math.PI / 6)
    );
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.fill();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }
}
