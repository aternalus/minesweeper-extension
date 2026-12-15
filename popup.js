"use strict";

const LEVELS = {
  easy:   { rows: 9,  cols: 9,  mines: 10, cell: 30 },
  medium: { rows: 16, cols: 16, mines: 40, cell: 24 },
  hard:   { rows: 16, cols: 30, mines: 99, cell: 20 },
};

// How long to wait for a second click before treating a click as a single (flag) click.
const DOUBLE_CLICK_MS = 260;
const STORAGE_KEY = "minesweeperState";
const BEST_KEY = "minesweeperBest";

const FLAG_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true">' +
  '<path d="M6 21V4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>' +
  '<path d="M7 4h11l-3 4.5 3 4.5H7z" fill="var(--flag)"/></svg>';

const els = {
  board: document.getElementById("board"),
  minesLeft: document.getElementById("mines-left"),
  timer: document.getElementById("timer"),
  reset: document.getElementById("reset"),
  status: document.getElementById("status"),
  levels: document.querySelectorAll(".level"),
  wrap: document.getElementById("board-wrap"),
  cracks: document.getElementById("cracks"),
  update: document.getElementById("update"),
  updateText: document.getElementById("update-text"),
  updateReload: document.getElementById("update-reload"),
};

let state = null;   // the persisted game
let best = {};      // best times per level (seconds)
let tickHandle = null;
let resumedAt = 0;  // performance.now() when the timer last (re)started in this popup session
let pending = null; // { idx, timeout } for click / double-click disambiguation

/* ---------- state ---------- */

function newGame(level) {
  const cfg = LEVELS[level];
  const total = cfg.rows * cfg.cols;
  return {
    level,
    rows: cfg.rows,
    cols: cfg.cols,
    mines: cfg.mines,
    mine: new Array(total).fill(0),     // 1 = mine
    adj: new Array(total).fill(0),      // neighbouring mine count
    open: new Array(total).fill(0),     // 1 = revealed
    flag: new Array(total).fill(0),     // 1 = flagged
    seeded: false,                      // mines are placed on the first reveal
    status: "ready",                    // ready | playing | won | lost
    elapsed: 0,                         // ms
    boom: -1,
  };
}

function save() {
  if (!state) return;
  const snapshot = { ...state, elapsed: currentElapsed() };
  chrome.storage.local.set({ [STORAGE_KEY]: snapshot, [BEST_KEY]: best });
}

function currentElapsed() {
  if (state.status === "playing" && resumedAt) {
    return state.elapsed + (performance.now() - resumedAt);
  }
  return state.elapsed;
}

/* ---------- geometry ---------- */

function neighbors(idx) {
  const { rows, cols } = state;
  const r = Math.floor(idx / cols), c = idx % cols;
  const out = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) out.push(nr * cols + nc);
    }
  }
  return out;
}

function seedMines(safeIdx) {
  const total = state.rows * state.cols;
  // Keep the first clicked cell and its neighbours clear so the opening is never a guess-death.
  const safe = new Set([safeIdx, ...neighbors(safeIdx)]);
  if (total - safe.size < state.mines) safe.clear(), safe.add(safeIdx);

  const candidates = [];
  for (let i = 0; i < total; i++) if (!safe.has(i)) candidates.push(i);
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  for (let k = 0; k < state.mines; k++) state.mine[candidates[k]] = 1;
  for (let i = 0; i < total; i++) {
    state.adj[i] = neighbors(i).reduce((n, j) => n + state.mine[j], 0);
  }
  state.seeded = true;
}

/* ---------- actions ---------- */

function isOver() {
  return state.status === "won" || state.status === "lost";
}

function toggleFlag(idx) {
  if (isOver() || state.open[idx]) return;
  state.flag[idx] = state.flag[idx] ? 0 : 1;
  render();
  save();
}

function reveal(idx) {
  if (isOver() || state.flag[idx]) return;

  if (state.open[idx]) {
    chord(idx);
    return;
  }
  const prev = state.status;

  if (!state.seeded) {
    seedMines(idx);
    startClock();
  }

  if (state.mine[idx]) {
    lose(idx);
  } else {
    flood(idx);
    checkWin();
  }
  render();
  save();
  celebrateOrExplode(prev);
}

// Double-clicking an opened number whose flags are all placed clears the remaining neighbours.
function chord(idx) {
  const n = state.adj[idx];
  if (!n) return;
  const around = neighbors(idx);
  const flags = around.reduce((s, j) => s + state.flag[j], 0);
  if (flags !== n) return;
  const prev = state.status;

  let hit = -1;
  for (const j of around) {
    if (state.open[j] || state.flag[j]) continue;
    if (state.mine[j]) { if (hit < 0) hit = j; }
    else flood(j);
  }
  if (hit >= 0) lose(hit);
  else checkWin();
  render();
  save();
  celebrateOrExplode(prev);
}

/* ---------- end-of-game effects ---------- */

function celebrateOrExplode(prev) {
  if (prev === state.status) return;
  if (state.status === "lost") playLoss();
  else if (state.status === "won") playWin();
}

function cellCenter(idx) {
  const cell = els.board.children[idx];
  return {
    // Relative to the board wrapper (for the crack overlay)…
    x: cell.offsetLeft + cell.offsetWidth / 2,
    y: cell.offsetTop + cell.offsetHeight / 2,
    // …and to the viewport (for the particle canvas).
    px: cell.getBoundingClientRect().left + cell.offsetWidth / 2,
    py: cell.getBoundingClientRect().top + cell.offsetHeight / 2,
  };
}

function drawCracks(animate) {
  if (state.boom < 0) return;
  const c = cellCenter(state.boom);
  FX.cracks(els.cracks, els.wrap.offsetWidth, els.wrap.offsetHeight, c.x, c.y, state.boom, animate);
}

function playLoss() {
  const c = cellCenter(state.boom);
  FX.explode(c.px, c.py);
  els.wrap.classList.remove("shake");
  void els.wrap.offsetWidth; // restart the animation
  els.wrap.classList.add("shake");
  drawCracks(true);

  // The other mines pop in, rippling outward from the one that went off.
  const br = Math.floor(state.boom / state.cols), bc = state.boom % state.cols;
  for (let i = 0; i < state.mine.length; i++) {
    if (!state.mine[i] || i === state.boom || state.flag[i]) continue;
    const d = Math.hypot(Math.floor(i / state.cols) - br, (i % state.cols) - bc);
    const cell = els.board.children[i];
    cell.style.animationDelay = (250 + d * 45) + "ms";
    cell.classList.add("pop");
  }
}

function playWin() {
  FX.confetti();
  els.board.classList.add("won");
  for (let i = 0; i < els.board.children.length; i++) {
    const r = Math.floor(i / state.cols), c = i % state.cols;
    const cell = els.board.children[i];
    cell.style.animationDelay = (r + c) * 22 + "ms";
    cell.classList.add("wave");
  }
}

function flood(start) {
  const stack = [start];
  while (stack.length) {
    const i = stack.pop();
    if (state.open[i] || state.flag[i] || state.mine[i]) continue;
    state.open[i] = 1;
    if (state.adj[i] === 0) {
      for (const j of neighbors(i)) if (!state.open[j]) stack.push(j);
    }
  }
}

function checkWin() {
  const total = state.rows * state.cols;
  const opened = state.open.reduce((a, b) => a + b, 0);
  if (opened !== total - state.mines) return;
  stopClock();
  state.status = "won";
  for (let i = 0; i < total; i++) if (state.mine[i]) state.flag[i] = 1;
  const secs = Math.floor(state.elapsed / 1000);
  if (best[state.level] == null || secs < best[state.level]) {
    best[state.level] = secs;
    state.newBest = true;
  }
}

function lose(idx) {
  stopClock();
  state.status = "lost";
  state.boom = idx;
}

/* ---------- clock ---------- */

function startClock() {
  state.status = "playing";
  resumeClock();
}

function resumeClock() {
  resumedAt = performance.now();
  clearInterval(tickHandle);
  let lastSaved = 0;
  tickHandle = setInterval(() => {
    renderTimer();
    // Persist roughly every second so the time survives the popup closing.
    const now = performance.now();
    if (now - lastSaved > 1000) { lastSaved = now; save(); }
  }, 200);
}

function stopClock() {
  if (state.status === "playing") state.elapsed = currentElapsed();
  resumedAt = 0;
  clearInterval(tickHandle);
  tickHandle = null;
}

/* ---------- rendering ---------- */

function buildBoard() {
  const { rows, cols } = state;
  const cfg = LEVELS[state.level];
  els.board.style.setProperty("--cell", cfg.cell + "px");
  els.board.style.gridTemplateColumns = `repeat(${cols}, var(--cell))`;
  const frag = document.createDocumentFragment();
  for (let i = 0; i < rows * cols; i++) {
    const d = document.createElement("div");
    d.className = "cell";
    d.dataset.idx = i;
    frag.appendChild(d);
  }
  els.board.replaceChildren(frag);
  els.board.classList.remove("won");
  els.wrap.classList.remove("shake");
  els.cracks.replaceChildren();
  els.levels.forEach(b => b.classList.toggle("active", b.dataset.level === state.level));
}

function render() {
  const over = isOver();
  const cells = els.board.children;
  for (let i = 0; i < cells.length; i++) {
    const d = cells[i];
    let cls = "cell";
    let html = "";
    if (state.open[i]) {
      cls += " open";
      const n = state.adj[i];
      if (n) { cls += ` has-num n${n}`; html = String(n); }
    } else if (state.flag[i]) {
      html = FLAG_SVG;
      if (state.status === "lost" && !state.mine[i]) cls += " wrong";
    } else if (state.status === "lost" && state.mine[i]) {
      cls += " open mine";
      if (i === state.boom) cls += " boom";
    }
    if (d.className !== cls) d.className = cls;
    if (d.innerHTML !== html) d.innerHTML = html;
  }
  els.board.classList.toggle("over", over);

  const flags = state.flag.reduce((a, b) => a + b, 0);
  els.minesLeft.textContent = state.mines - flags;
  renderTimer();

  els.status.className = "status";
  if (state.status === "won") {
    const secs = Math.floor(state.elapsed / 1000);
    els.status.classList.add("win");
    els.status.textContent = state.newBest
      ? `Cleared in ${secs}s — new best!`
      : `Cleared in ${secs}s · best ${best[state.level]}s`;
  } else if (state.status === "lost") {
    els.status.classList.add("lose");
    els.status.textContent = "Boom. Hit ↻ to try again.";
  } else {
    const b = best[state.level];
    els.status.textContent = "Click to flag · Double-click to clear" + (b != null ? ` · Best ${b}s` : "");
  }
}

function renderTimer() {
  els.timer.textContent = Math.min(999, Math.floor(currentElapsed() / 1000));
}

/* ---------- input ---------- */

els.board.addEventListener("click", e => {
  const cell = e.target.closest(".cell");
  if (!cell) return;
  const idx = Number(cell.dataset.idx);

  if (pending && pending.idx === idx) {
    // Second click on the same cell → clear it.
    clearTimeout(pending.timeout);
    pending = null;
    reveal(idx);
    return;
  }

  // A click on a different cell settles any earlier pending single click first.
  flushPending();
  pending = {
    idx,
    timeout: setTimeout(() => { pending = null; toggleFlag(idx); }, DOUBLE_CLICK_MS),
  };
});

function flushPending() {
  if (!pending) return;
  clearTimeout(pending.timeout);
  const { idx } = pending;
  pending = null;
  toggleFlag(idx);
}

els.board.addEventListener("contextmenu", e => e.preventDefault());

els.reset.addEventListener("click", () => startNew(state.level));

els.levels.forEach(btn =>
  btn.addEventListener("click", () => startNew(btn.dataset.level))
);

function startNew(level) {
  if (pending) { clearTimeout(pending.timeout); pending = null; }
  FX.clear();
  stopClock();
  state = newGame(level);
  buildBoard();
  render();
  save();
}

// Save on close as a final checkpoint (the interval save is the backstop).
window.addEventListener("pagehide", () => { flushPending(); save(); });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") save();
});

/* ---------- boot ---------- */

chrome.storage.local.get([STORAGE_KEY, BEST_KEY], data => {
  best = data[BEST_KEY] || {};
  const saved = data[STORAGE_KEY];
  if (saved && LEVELS[saved.level] && Array.isArray(saved.open)) {
    state = saved;
  } else {
    state = newGame("easy");
  }
  buildBoard();
  render();
  if (state.status === "playing") resumeClock();
  // Reopening a lost game shows the cracked board as it was left (no replay).
  if (state.status === "lost") drawCracks(false);
  checkForUpdate();
});

/* ---------- update check ---------- */

const UPDATE_URL = "https://raw.githubusercontent.com/aternalus/minesweeper-extension/main/manifest.json";
const UPDATE_KEY = "minesweeperUpdate";
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

function newerVersion(a, b) {
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0, y = pb[i] || 0;
    if (x !== y) return x > y;
  }
  return false;
}

function showUpdate(latest) {
  const current = chrome.runtime.getManifest().version;
  if (!latest || !newerVersion(latest, current)) { els.update.hidden = true; return; }
  els.updateText.textContent = `Update ${latest} available`;
  els.update.hidden = false;
}

els.updateReload.addEventListener("click", () => {
  save();
  chrome.runtime.reload(); // re-reads the extension's files from disk
});

function checkForUpdate() {
  chrome.storage.local.get(UPDATE_KEY, data => {
    const info = data[UPDATE_KEY] || {};
    showUpdate(info.latest);
    if (Date.now() - (info.checkedAt || 0) < CHECK_EVERY_MS) return;
    fetch(UPDATE_URL, { cache: "no-store" })
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(m => {
        chrome.storage.local.set({ [UPDATE_KEY]: { latest: m.version, checkedAt: Date.now() } });
        showUpdate(m.version);
      })
      .catch(() => {}); // offline or GitHub unreachable: try again next time
  });
}
