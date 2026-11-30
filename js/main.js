/*
 * main.js — the glue: which screen is up, the layout, the saved board, and
 * the frame loop that lets the garden and the board draw.
 *
 *   start  the start card over the garden; size, difficulty, the doors.
 *   play   a board and its word list. Nothing is timed, so there is nothing
 *          to pause: the menu opens over the board and the board waits.
 *   done   every word found: the finale, then its card.
 *
 * THE LAYOUT is computed, not left to CSS, because the board must be a
 * square plus its headroom (js/board.js RATIO) and the list takes whatever
 * that leaves: beside it when the screen is wide, under it when tall. A
 * size is offered only where its cells come out at least MIN_CELL px in the
 * better of the two orientations (DESIGN.md §1).
 *
 * STORAGE (hub §6), every access in try/catch, everything read checked as
 * if a stranger wrote it (the origin is shared by every game):
 *   ordhagen.setup.v1   { size, level }, the start screen's two choices
 *   ordhagen.board.v1   the board in progress: { lang, size, level, grid,
 *                       words: [{ w, r, c, dr, dc }], found: [index] },
 *                       rewritten on every find, removed when it is done
 *
 * ESCAPE, in one place (hub §2), auto-repeat ignored:
 *   a tapped first letter waiting    drop it
 *   play                             open the menu
 *   Menu face open                   close it, back to the board
 *   Settings face open               its Back
 *   done                             the card's secondary: Main menu
 *   start screen, nothing open       the Back to arcade button, when shown
 */

import { makeBoard, match, SIZES, LEVELS } from './grid.js';
import { createBoard, RATIO } from './board.js';
import { createGarden, FLOWER } from './garden.js';
import { loadWords } from './words.js';
import { createUI } from './ui.js';
import { audio } from './audio.js';
import { getLang } from './i18n.js';

const SETUP_KEY = 'ordhagen.setup.v1';
const BOARD_KEY = 'ordhagen.board.v1';
const MIN_CELL = 22;
const $ = (id) => document.getElementById(id);

const load = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
};
const store = (key, v) => {
  try {
    if (v == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* not kept: this visit still plays */
  }
};

/* A saved board, only if every part of it is what we wrote. */
function checkBoard(g) {
  if (!g || typeof g !== 'object') return null;
  const { lang, size, level, grid, words, found } = g;
  if (!['nb', 'en'].includes(lang) || !SIZES.includes(size) || !LEVELS.includes(level)) return null;
  const cells = typeof grid === 'string' ? [...grid] : null;
  if (!cells || cells.length !== size * size) return null;
  if (!Array.isArray(words) || !words.length || !Array.isArray(found)) return null;
  for (const p of words) {
    if (!p || typeof p.w !== 'string' || ![p.r, p.c, p.dr, p.dc].every(Number.isInteger)) return null;
    for (let i = 0; i < p.w.length; i++) {
      const r = p.r + p.dr * i, c = p.c + p.dc * i;
      if (r < 0 || c < 0 || r >= size || c >= size || cells[r * size + c] !== [...p.w][i]) return null;
    }
  }
  if (!found.every((i) => Number.isInteger(i) && i >= 0 && i < words.length) || new Set(found).size !== found.length) return null;
  if (found.length === words.length) return null;
  return { lang, size, level, grid: cells, words, found: found.slice() };
}

const saveBoard = (g) => store(BOARD_KEY, g && { ...g, grid: g.grid.join('') });

// ---- state ----

let setup = (() => {
  const s = load(SETUP_KEY);
  return {
    size: s && SIZES.includes(s.size) ? s.size : 11,
    level: s && LEVELS.includes(s.level) ? s.level : 'medium',
  };
})();
let game = checkBoard(load(BOARD_KEY));
let state = 'start';

const garden = createGarden($('garden'), $('life'), $('fx'));
const boardView = createBoard($('view'), {
  onPick() {
    audio.unlock();
    audio.cue('pick');
  },
  onTrace(text, x, y) {
    const el = $('trace');
    el.hidden = !text;
    if (!text) return;
    el.textContent = text;
    // Above the finger (the hand comes from below), kept on screen.
    const w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = `${Math.min(innerWidth - w - 8, Math.max(8, x - w / 2))}px`;
    el.style.top = `${Math.max(8, y - h - 64)}px`;
  },
  onSelect(cells) {
    if (state !== 'play' || !game) return;
    const i = match(game, cells, game.found);
    if (i < 0) {
      boardView.miss(cells);
      audio.cue('miss');
      return;
    }
    found(i, cells);
  },
});

function found(i, cells) {
  game.found.push(i);
  const j = game.found.length - 1;
  boardView.found(i);
  ui.markFound(i);
  audio.cue('found', { n: game.found.length }); // this find included: the first plays at written pitch
  // Petals along the word as its band grows.
  const colour = FLOWER[j % FLOWER.length];
  cells.forEach((idx, k) => setTimeout(() => garden.burst(...boardView.cellPoint(idx), colour, 5), k * 35));
  if (game.found.length === game.words.length) finish();
  else saveBoard(game);
}

let doneTimer = 0;
function finish() {
  state = 'done';
  saveBoard(null);
  ui.setSaved(null);
  boardView.cancel();
  setTimeout(() => {
    garden.finale();
    audio.cue('done');
  }, 500);
  doneTimer = setTimeout(() => {
    if (state === 'done') ui.showDone();
  }, 2600);
}

// ---- layout ----

/* The board's width for a W × H window, and where the list goes. */
function fit(W, H) {
  const pad = Math.min(W, H) < 500 ? 10 : 20;
  const top = 68; // the corner plates' row
  if (W >= H * 1.1) {
    const S = Math.min((H - 2 * pad) / RATIO, W - Math.min(240, W * 0.3) - 3 * pad);
    return { S, wide: true, pad, listW: Math.min(440, W - S - 3 * pad) };
  }
  // Enough list under the board that 22 words still read at a size older eyes manage.
  const listMin = Math.max(150, Math.min(340, H * 0.26));
  const S = Math.min(W - 2 * pad, (H - top - listMin - 2 * pad) / RATIO);
  return { S, wide: false, pad, top };
}

/*
 * The safe-area insets (a sideways phone's camera cutout, a gesture bar), as
 * numbers. #play pads by them in CSS; the board must be sized inside them
 * too, or the list runs under the cutout's opposite edge. A hidden probe is
 * the one dependable way to read env() from script.
 */
const probe = document.createElement('div');
probe.style.cssText =
  'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
document.body.appendChild(probe);
function room() {
  const cs = getComputedStyle(probe);
  const [t, r, b, l] = [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].map((v) => parseFloat(v) || 0);
  return { W: innerWidth - l - r, H: innerHeight - t - b };
}

function allowedSizes() {
  const { W, H } = room();
  const a = fit(W, H).S, b = fit(H, W).S;
  const S = Math.max(a, b);
  const ok = SIZES.filter((n) => (S * 0.91) / n >= MIN_CELL);
  return ok.length ? ok : [SIZES[0]];
}

function layout() {
  const play = $('play');
  const { W, H } = room();
  const { S, wide, pad, top, listW } = fit(W, H);
  play.classList.toggle('wide', wide);
  play.style.setProperty('--pad', `${pad}px`);
  play.style.setProperty('--S', `${Math.floor(S)}px`);
  play.style.setProperty('--H', `${Math.floor(S * RATIO)}px`);
  // Each shape clears the other's values: a phone turned from portrait kept
  // portrait's 68 px top and pushed the board off the bottom (2026-11-30).
  if (wide) {
    play.style.removeProperty('--top');
    play.style.setProperty('--listW', `${Math.floor(listW)}px`);
    // The list starts under the corner plates' row (10 + 48 px and a gap).
    play.style.setProperty('--listTop', `${Math.max(0, 66 - (H - S * RATIO) / 2)}px`);
  } else {
    play.style.removeProperty('--listW');
    play.style.removeProperty('--listTop');
    play.style.setProperty('--top', `${top}px`);
  }
  boardView.resize(S);
  ui.fitList();
  const allowed = allowedSizes();
  if (!allowed.includes(setup.size)) setup = { ...setup, size: allowed[allowed.length - 1] };
  ui.setSetup(setup, allowed);
}

// ---- screens ----

function enterPlay() {
  state = 'play';
  clearTimeout(doneTimer);
  $('play').hidden = false;
  boardView.set(game, game.found, game.lang);
  ui.setList(game);
  ui.hideCards();
  layout();
  audio.unlock();
  audio.music(true);
}

async function newBoard() {
  audio.unlock();
  ui.setLoading(true);
  $('load-fail').hidden = true;
  const lang = getLang();
  try {
    const { words, skip, letters } = await loadWords(lang);
    const b = makeBoard({ words, size: setup.size, level: setup.level, letters, skip });
    game = { lang, size: setup.size, level: setup.level, grid: b.grid, words: b.words, found: [] };
    saveBoard(game);
    ui.setSaved(game);
    enterPlay();
    audio.cue('start');
  } catch (err) {
    console.warn('Ordhagen: no word list', err);
    $('load-fail').hidden = false;
  } finally {
    ui.setLoading(false);
  }
}

function mainMenu() {
  state = 'start';
  clearTimeout(doneTimer);
  boardView.cancel();
  $('play').hidden = true;
  audio.music(false);
  ui.setSaved(game && game.found.length < game.words.length ? game : null);
  ui.showStart();
}

const ui = createUI({
  onContinue() {
    if (game) enterPlay();
  },
  onNew: newBoard,
  onResume: () => ui.hideCards(),
  onMainMenu: mainMenu,
  onSetup(next) {
    setup = next;
    store(SETUP_KEY, setup);
    ui.setSetup(setup, allowedSizes());
  },
  onHint(i) {
    if (state !== 'play' || !game || game.found.includes(i)) return;
    boardView.hint(i);
    audio.unlock();
    audio.cue('hint');
  },
  onMenu() {
    if (ui.inMenu()) ui.hideCards();
    else if (ui.inSettings()) ui.settingsBack();
    else if (state === 'play') {
      boardView.cancel();
      ui.showMenu();
    } else ui.showSettings();
  },
});

// exit.js is deferred and from another repo: ask until it answers, briefly.
if (!ui.wireExit()) {
  let tries = 0;
  const timer = setInterval(() => {
    if (ui.wireExit() || ++tries > 40) clearInterval(timer);
  }, 150);
}

addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.repeat) return;
  e.preventDefault();
  if (ui.inSettings()) ui.settingsBack();
  else if (ui.inMenu()) ui.hideCards();
  else if (state === 'play') {
    boardView.cancel();
    ui.showMenu();
  } else if (state === 'done' && ui.current() === 'done') mainMenu();
  else if (ui.current() === 'start' && ui.exitShown()) ui.quit();
});

// The music rests while the tab is put away, and picks up again on a board.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') audio.music(false);
  else if (state === 'play') audio.music(true);
});

let resizeQueued = false;
addEventListener('resize', () => {
  if (resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(() => {
    resizeQueued = false;
    garden.resize();
    layout();
  });
});

function frame(now) {
  garden.frame(now);
  if (state !== 'start') boardView.frame(now);
  requestAnimationFrame(frame);
}

garden.resize();
ui.setSaved(game);
layout();
ui.showStart();
requestAnimationFrame(frame);
