// Kid-Friendly Training Hub Modal Renderer (Pieces, Puzzles, Coach, Badges)

import { DRILLS, DRILL_PIECE_ORDER } from '../training/drillsData.js';
import { PUZZLES, PUZZLE_PACKS } from '../training/puzzlesData.js';
import { ENDGAMES } from '../training/endgamesData.js';
import { BADGE_DEFS } from '../storage/trainingStore.js';
import { getPieceDataUrl } from './pieces.js';

function renderStarsHtml(earned, max = 3) {
  let html = '<span class="stars-row" aria-label="' + earned + ' of ' + max + ' stars">';
  for (let i = 1; i <= max; i++) {
    html += `<span class="star ${i <= earned ? 'lit' : ''}">&#9733;</span>`;
  }
  html += '</span>';
  return html;
}

export class TrainingHubUI {
  constructor(container, callbacks) {
    this.container = container;
    this.callbacks = callbacks;
    // callbacks: {
    //   getProgress(),
    //   getCoachSettings(),
    //   onStartDrill(drillId),
    //   onStartPuzzle(puzzleId),
    //   onUpdateCoach(partialCoach),
    //   onResetProgress(),
    // }
    this.activeTab = 'drills'; // 'drills' | 'puzzles' | 'coach' | 'badges'
    this._confirmingReset = false;
  }

  setTab(tab) {
    this.activeTab = tab;
    this._confirmingReset = false;
    this.render();
  }

  render() {
    const progress = this.callbacks.getProgress();
    const coach = this.callbacks.getCoachSettings();

    const maxStars = (DRILLS.length + ENDGAMES.length) * 3;
    const totalStars = progress.stats.totalStars || 0;
    const puzzlesSolved = progress.stats.puzzlesSolved || 0;

    this.container.innerHTML = `
      <div class="train-summary-bar">
        <div class="train-stat"><span class="star lit">&#9733;</span> <strong>${totalStars}</strong> / ${maxStars} Stars</div>
        <div class="train-stat"><strong>${puzzlesSolved}</strong> / ${PUZZLES.length} Puzzles</div>
        <div class="train-stat"><strong>${progress.badges.length}</strong> / ${BADGE_DEFS.length} Badges</div>
      </div>

      <div class="segmented train-tabs" role="tablist">
        <button class="seg-btn ${this.activeTab === 'drills' ? 'active' : ''}" data-tab="drills" type="button" role="tab" aria-selected="${this.activeTab === 'drills'}">Pieces</button>
        <button class="seg-btn ${this.activeTab === 'puzzles' ? 'active' : ''}" data-tab="puzzles" type="button" role="tab" aria-selected="${this.activeTab === 'puzzles'}">Puzzles</button>
        <button class="seg-btn ${this.activeTab === 'endgames' ? 'active' : ''}" data-tab="endgames" type="button" role="tab" aria-selected="${this.activeTab === 'endgames'}">Endgames</button>
        <button class="seg-btn ${this.activeTab === 'coach' ? 'active' : ''}" data-tab="coach" type="button" role="tab" aria-selected="${this.activeTab === 'coach'}">Coach</button>
        <button class="seg-btn ${this.activeTab === 'badges' ? 'active' : ''}" data-tab="badges" type="button" role="tab" aria-selected="${this.activeTab === 'badges'}">Badges</button>
      </div>

      <div class="train-tab-body">
        ${this._renderActiveTab(progress, coach)}
      </div>
    `;

    this._bindEvents();

    // Smoothly keep the active tab visible in horizontally scrollable tab bar
    const activeTabEl = this.container.querySelector('.train-tabs .seg-btn.active');
    if (activeTabEl && typeof activeTabEl.scrollIntoView === 'function') {
      activeTabEl.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    }
  }

  _renderActiveTab(progress, coach) {
    if (this.activeTab === 'drills') return this._renderDrillsTab(progress);
    if (this.activeTab === 'puzzles') return this._renderPuzzlesTab(progress);
    if (this.activeTab === 'endgames') return this._renderEndgamesTab(progress);
    if (this.activeTab === 'coach') return this._renderCoachTab(coach);
    return this._renderBadgesTab(progress);
  }

  _renderEndgamesTab(progress) {
    const wonCount = ENDGAMES.filter((e) => progress.endgames?.[e.id]?.completed).length;
    const cards = ENDGAMES.map((eg, idx) => {
      const rec = progress.endgames?.[eg.id];
      const stars = rec?.completed ? rec.stars || 2 : 0;
      return `
        <button class="train-card ${rec?.completed ? 'done' : ''}" data-endgame-id="${eg.id}" type="button">
          <div class="train-card-top">
            <span class="train-card-num">#${idx + 1}</span>
            ${renderStarsHtml(stars, 3)}
          </div>
          <div class="train-card-title">${eg.title}</div>
          <div class="train-group-sub">${eg.subtitle}</div>
        </button>
      `;
    }).join('');

    return `
      <div class="coach-intro">
        Practice finishing checkmates against a friendly Robot! (${wonCount}/${ENDGAMES.length} won)
      </div>
      <div class="train-card-grid">${cards}</div>
    `;
  }

  _renderDrillsTab(progress) {
    return DRILL_PIECE_ORDER.map((group) => {
      const drills = DRILLS.filter((d) => d.piece === group.piece);
      const cards = drills
        .map((d, idx) => {
          const rec = progress.drills[d.id];
          const stars = rec?.completed ? rec.stars || 1 : 0;
          return `
            <button class="train-card ${rec?.completed ? 'done' : ''}" data-drill-id="${d.id}" type="button">
              <div class="train-card-top">
                <span class="train-card-num">#${idx + 1}</span>
                ${renderStarsHtml(stars, 3)}
              </div>
              <div class="train-card-title">${d.title}</div>
            </button>
          `;
        })
        .join('');

      return `
        <section class="train-group">
          <div class="train-group-head">
            <img src="${getPieceDataUrl('w' + group.piece)}" alt="${group.name}" class="train-piece-img" />
            <div>
              <div class="train-group-title">${group.name}</div>
              <div class="train-group-sub">${group.tagline}</div>
            </div>
          </div>
          <div class="train-card-grid">${cards}</div>
        </section>
      `;
    }).join('');
  }

  _renderPuzzlesTab(progress) {
    return PUZZLE_PACKS.map((pack) => {
      const puzzles = PUZZLES.filter((p) => p.pack === pack.id);
      const solvedCount = puzzles.filter((p) => progress.puzzles[p.id]?.solved).length;
      const cards = puzzles
        .map((p, idx) => {
          const solved = Boolean(progress.puzzles[p.id]?.solved);
          return `
            <button class="train-card ${solved ? 'done' : ''}" data-puzzle-id="${p.id}" type="button">
              <div class="train-card-top">
                <span class="train-card-num">#${idx + 1}</span>
                <span class="puzzle-check ${solved ? 'lit' : ''}">${solved ? '&#10003;' : '&#9675;'}</span>
              </div>
              <div class="train-card-title">${p.title}</div>
            </button>
          `;
        })
        .join('');

      return `
        <section class="train-group">
          <div class="train-group-head">
            <div class="pack-icon">${pack.icon}</div>
            <div class="pack-meta">
              <div class="train-group-title">${pack.title}</div>
              <div class="train-group-sub">${pack.subtitle}</div>
            </div>
            <div class="pack-count">${solvedCount}/${puzzles.length}</div>
          </div>
          <div class="train-card-grid">${cards}</div>
        </section>
      `;
    }).join('');
  }

  _renderCoachTab(coach) {
    return `
      <div class="coach-intro">
        Turn on <strong>Coach Mode</strong> to get friendly real-time tips while playing normal 1-player or 2-player games!
      </div>

      <div class="setting-row">
        <div>
          <div class="setting-label">Coach Mode</div>
          <div class="setting-hint">Enable friendly live helpers during regular games</div>
        </div>
        <label class="switch">
          <input type="checkbox" id="hub-coach-enabled" ${coach.enabled ? 'checked' : ''} />
          <span class="slider"></span>
        </label>
      </div>

      <div class="coach-suboptions ${coach.enabled ? '' : 'disabled-block'}">
        <div class="setting-row">
          <div>
            <div class="setting-label">Danger Radar</div>
            <div class="setting-hint">Highlights your unprotected pieces in red and marks risky squares</div>
          </div>
          <label class="switch">
            <input type="checkbox" id="hub-coach-threats" ${coach.showThreats ? 'checked' : ''} ${coach.enabled ? '' : 'disabled'} />
            <span class="slider"></span>
          </label>
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-label">Blunder Check</div>
            <div class="setting-hint">Gently pauses and asks "Are you sure?" if a move hangs a piece</div>
          </div>
          <label class="switch">
            <input type="checkbox" id="hub-coach-blunder" ${coach.blunderCheck ? 'checked' : ''} ${coach.enabled ? '' : 'disabled'} />
            <span class="slider"></span>
          </label>
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-label">Friendly Praise</div>
            <div class="setting-hint">Celebrates castling, great captures, escapes, and good opening moves</div>
          </div>
          <label class="switch">
            <input type="checkbox" id="hub-coach-praise" ${coach.praise ? 'checked' : ''} ${coach.enabled ? '' : 'disabled'} />
            <span class="slider"></span>
          </label>
        </div>
      </div>
    `;
  }

  _renderBadgesTab(progress) {
    const cards = BADGE_DEFS.map((b) => {
      const unlocked = progress.badges.includes(b.id);
      return `
        <div class="badge-card ${unlocked ? 'unlocked' : ''}">
          <div class="badge-icon">${b.icon}</div>
          <div class="badge-info">
            <div class="badge-title">${b.title}</div>
            <div class="badge-desc">${b.desc}</div>
          </div>
        </div>
      `;
    }).join('');

    const resetSection = this._confirmingReset
      ? `<div class="reset-progress-confirm">
           <span>Clear all stars, solved puzzles, endgames, and badges?</span>
           <div class="reset-progress-btns">
             <button id="hub-reset-cancel" class="btn btn-secondary btn-sm" type="button">Cancel</button>
             <button id="hub-reset-yes" class="btn btn-primary btn-sm" type="button">Yes, Reset</button>
           </div>
         </div>`
      : `<button id="hub-reset-progress" class="btn-link-muted" type="button">Reset Training Progress</button>`;

    return `
      <div class="badges-grid">${cards}</div>
      <div class="coach-saves-note">Coach saves: <strong>${progress.stats.coachSaves || 0}</strong></div>
      <div class="train-reset-wrap">${resetSection}</div>
    `;
  }

  _bindEvents() {
    this.container.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => this.setTab(btn.dataset.tab));
    });

    this.container.querySelectorAll('[data-drill-id]').forEach((btn) => {
      btn.addEventListener('click', () => this.callbacks.onStartDrill(btn.dataset.drillId));
    });

    this.container.querySelectorAll('[data-puzzle-id]').forEach((btn) => {
      btn.addEventListener('click', () => this.callbacks.onStartPuzzle(btn.dataset.puzzleId));
    });

    this.container.querySelectorAll('[data-endgame-id]').forEach((btn) => {
      btn.addEventListener('click', () => this.callbacks.onStartEndgame(btn.dataset.endgameId));
    });

    const bindCoach = (id, key) => {
      const el = this.container.querySelector('#' + id);
      if (!el) return;
      el.addEventListener('change', (e) => {
        this.callbacks.onUpdateCoach({ [key]: e.target.checked });
        this.render();
      });
    };
    bindCoach('hub-coach-enabled', 'enabled');
    bindCoach('hub-coach-threats', 'showThreats');
    bindCoach('hub-coach-blunder', 'blunderCheck');
    bindCoach('hub-coach-praise', 'praise');

    const resetBtn = this.container.querySelector('#hub-reset-progress');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        this._confirmingReset = true;
        this.render();
      });
    }
    const cancelBtn = this.container.querySelector('#hub-reset-cancel');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        this._confirmingReset = false;
        this.render();
      });
    }
    const yesBtn = this.container.querySelector('#hub-reset-yes');
    if (yesBtn) {
      yesBtn.addEventListener('click', () => {
        this._confirmingReset = false;
        this.callbacks.onResetProgress();
        this.render();
      });
    }
  }
}
