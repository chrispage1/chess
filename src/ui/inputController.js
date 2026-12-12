// Unified Pointer Events Controller for Touch Drag-and-Drop + Tap-to-Move

export class InputController {
  constructor(canvas, renderer, callbacks) {
    this.canvas = canvas;
    this.renderer = renderer;
    this.callbacks = callbacks;
    // callbacks: {
    //   canInteract(),
    //   getPieceAt(sq),
    //   isOwnPiece(piece),
    //   getLegalMovesFrom(sq),
    //   onSelectChange(selectedSq, legalTargets),
    //   onDragUpdate(dragState, hoverSq),
    //   onAttemptMove(fromSq, toSq, viaDrag),
    // }

    this.selectedSq = null;
    this.legalTargets = new Set();
    this.captureTargets = new Set();

    this._activePointerId = null;
    this._pointerDownSq = null;
    this._startX = 0;
    this._startY = 0;
    this._isDragging = false;
    this._dragPiece = null;
    this._pointerType = 'mouse';
    this._wasAlreadySelected = false;

    this._bind();
  }

  _bind() {
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    this.canvas.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerCancel);
    // Prevent iOS Safari / Android long-press context menu on canvas
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  clearSelection() {
    this.selectedSq = null;
    this.legalTargets = new Set();
    this.captureTargets = new Set();
    this._resetDrag();
    this.callbacks.onSelectChange(null, this.legalTargets, this.captureTargets);
    this.callbacks.onDragUpdate(null, null);
  }

  _resetDrag() {
    this._activePointerId = null;
    this._pointerDownSq = null;
    this._isDragging = false;
    this._dragPiece = null;
    this._wasAlreadySelected = false;
  }

  _getCanvasCoords(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  _selectSquare(sq) {
    const moves = this.callbacks.getLegalMovesFrom(sq);
    this.selectedSq = sq;
    this.legalTargets = new Set(moves.map((m) => m.to));
    this.captureTargets = new Set(moves.filter((m) => m.capture || m.enPassant).map((m) => m.to));
    this.callbacks.onSelectChange(this.selectedSq, this.legalTargets, this.captureTargets);
  }

  _onPointerDown = (e) => {
    if (!this.callbacks.canInteract()) return;
    // Only primary mouse button or touch/pen
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // Ignore secondary touches while dragging a piece
    if (this._activePointerId !== null) return;

    e.preventDefault();
    const { x, y } = this._getCanvasCoords(e);
    const sq = this.renderer.pointToSquare(x, y);
    if (sq === null) return;

    const piece = this.callbacks.getPieceAt(sq);

    // If a piece is already selected and user taps a legal destination square -> move immediately!
    if (this.selectedSq !== null && this.legalTargets.has(sq)) {
      const from = this.selectedSq;
      this.clearSelection();
      this.callbacks.onAttemptMove(from, sq, false);
      return;
    }

    // If user touches one of their own pieces -> select it and arm drag
    if (piece && this.callbacks.isOwnPiece(piece)) {
      this._wasAlreadySelected = this.selectedSq === sq;
      this._activePointerId = e.pointerId;
      this._pointerDownSq = sq;
      this._startX = x;
      this._startY = y;
      this._isDragging = false;
      this._dragPiece = piece;
      this._pointerType = e.pointerType || 'touch';

      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is not supported
      }

      this._selectSquare(sq);
    } else {
      // Tapped empty or opponent non-target square -> clear selection
      this.clearSelection();
    }
  };

  _onPointerMove = (e) => {
    if (e.pointerId !== this._activePointerId) return;
    e.preventDefault();

    const { x, y } = this._getCanvasCoords(e);
    const dist = Math.hypot(x - this._startX, y - this._startY);
    const dragThreshold = this._pointerType === 'touch' ? 15 : 6;

    if (!this._isDragging && dist > dragThreshold) {
      this._isDragging = true;
    }

    if (this._isDragging) {
      const liftY = this.renderer.getDragLiftY(this._dragPiece, this._pointerType);
      const hoverSq = this.renderer.pointToSquare(x, y + liftY);
      this.callbacks.onDragUpdate(
        {
          piece: this._dragPiece,
          fromSq: this._pointerDownSq,
          x,
          y,
          pointerType: this._pointerType,
        },
        hoverSq
      );
    }
  };

  _onPointerUp = (e) => {
    if (e.pointerId !== this._activePointerId) return;
    e.preventDefault();

    const { x, y } = this._getCanvasCoords(e);
    const wasDragging = this._isDragging;
    const fromSq = this._pointerDownSq;
    const dragPiece = this._dragPiece;
    const pointerType = this._pointerType;
    const wasAlreadySelected = this._wasAlreadySelected;

    try {
      this.canvas.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    this._resetDrag();
    this.callbacks.onDragUpdate(null, null);

    if (wasDragging && fromSq !== null) {
      const liftY = this.renderer.getDragLiftY(dragPiece, pointerType);
      const dropSq = this.renderer.pointToSquare(x, y + liftY);

      if (dropSq !== null && dropSq !== fromSq && this.legalTargets.has(dropSq)) {
        this.clearSelection();
        this.callbacks.onAttemptMove(fromSq, dropSq, true);
        return;
      }

      // Dropped on invalid square: keep piece selected so legal-move dots stay visible
    } else if (!wasDragging && wasAlreadySelected) {
      // Tapping an already-selected piece toggles selection off
      this.clearSelection();
    }
  };

  _onPointerCancel = (e) => {
    if (e.pointerId !== this._activePointerId) return;
    this._resetDrag();
    this.callbacks.onDragUpdate(null, null);
  };
}
