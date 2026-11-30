/*
 * ui.js — the cards, the word list, the corner's menu and sound plates, and
 * the way back to the arcade. Decides what is showing and what the words
 * say; main.js decides when.
 *
 *   start  the wordmark, the size and difficulty rows, Continue (when a board
 *          is saved) and New board / Play, the update button, and the way
 *          back to the arcade last
 *   menu   the one panel behind the three-bar plate (hub §2). On a board it
 *          is the Menu face (Resume, Main menu); anywhere else the Settings
 *          face (Back). Both carry MUSIC and EFFECTS, the language row and
 *          the way back to the arcade, last. Nothing is timed, so the menu
 *          stops nothing; it only says the board is kept.
 *   done   the garden in bloom: New board / Main menu
 *
 * THE WORD LIST is real buttons: a word not yet found gives its first letter
 * as a hint when tapped (main.js), a found one is struck through in the
 * colour of its band on the board, with a flower for a bullet. Its type size
 * is fitted to the room the layout left it, largest first, so a tablet gets
 * big words and a sideways phone still gets every word without scrolling.
 *
 * Menu words are the hub's shared glossary (§2). The way back to the arcade
 * is wired by wireExit(), which main.js retries because exit.js is a
 * deferred classic script from another repo that may be late or missing.
 */

import { audio } from './audio.js';
import { t, setLang, paintStatic, getLang } from './i18n.js';
import { FLOWER } from './garden.js';

const $ = (id) => document.getElementById(id);

export function createUI(on) {
  const cards = { start: $('start'), menu: $('menu'), done: $('done') };
  let face = 'menu';
  let settingsFrom = 'start';

  function show(name) {
    for (const [k, el] of Object.entries(cards)) el.hidden = k !== name;
    const el = name && cards[name];
    const first = el && (el.querySelector('.go:not([hidden]):not([disabled])') || el.querySelector('button:not([hidden])'));
    if (first) first.focus({ preventScroll: true });
  }
  const current = () => Object.keys(cards).find((k) => !cards[k].hidden) || null;

  $('continue').addEventListener('click', on.onContinue);
  $('new').addEventListener('click', on.onNew);
  $('menu-resume').addEventListener('click', on.onResume);
  $('menu-main').addEventListener('click', on.onMainMenu);
  $('menu-back').addEventListener('click', () => show(settingsFrom));
  $('done-new').addEventListener('click', on.onNew);
  $('done-main').addEventListener('click', on.onMainMenu);
  $('menu-btn').addEventListener('click', on.onMenu);

  function setFace(next) {
    face = next;
    const onBoard = face === 'menu';
    const title = $('menu-title');
    title.dataset.i18n = onBoard ? 'menu' : 'settings';
    title.textContent = t(title.dataset.i18n);
    $('menu-tag').hidden = !onBoard;
    $('menu-resume').hidden = !onBoard;
    $('menu-main').hidden = !onBoard;
    $('menu-back').hidden = onBoard;
  }

  // ---- the start screen's two choices ----
  let setup = { size: 11, level: 'medium' };
  let sizesAllowed = [8, 11, 14, 18];
  const sizeBtns = [...document.querySelectorAll('[data-size]')];
  const levelBtns = [...document.querySelectorAll('[data-level]')];
  function paintSetup() {
    for (const b of sizeBtns) {
      const n = Number(b.dataset.size);
      b.hidden = !sizesAllowed.includes(n);
      b.setAttribute('aria-pressed', String(n === setup.size));
    }
    for (const b of levelBtns) b.setAttribute('aria-pressed', String(b.dataset.level === setup.level));
    $('level-hint').textContent = t(`level.${setup.level}.hint`);
  }
  for (const b of sizeBtns) b.addEventListener('click', () => on.onSetup({ ...setup, size: Number(b.dataset.size) }));
  for (const b of levelBtns) b.addEventListener('click', () => on.onSetup({ ...setup, level: b.dataset.level }));

  // ---- the doors: Continue + New board, or just Play ----
  let saved = null; // { lang } of a board in progress, or null
  let loading = false;
  function paintDoors() {
    const has = !!saved;
    $('continue').hidden = !has;
    const note = $('continue-note');
    note.hidden = !has || saved.lang === getLang();
    note.textContent = has ? t('saved.other') : '';
    const nb = $('new');
    nb.classList.toggle('alt', has);
    nb.textContent = loading ? t('loading') : t(has ? 'newBoard' : 'play');
    nb.disabled = loading;
    $('done-new').disabled = loading;
  }

  // ---- sound: the corner's live mute and the panel's two levels ----
  const soundBtn = $('sound-btn');
  function paintMute() {
    const m = audio.isMuted();
    const label = t(m ? 'unmute' : 'mute');
    soundBtn.setAttribute('aria-pressed', String(m));
    soundBtn.setAttribute('aria-label', label);
    soundBtn.title = label;
  }
  soundBtn.addEventListener('click', () => {
    audio.unlock();
    audio.setMuted(!audio.isMuted());
    paintMute();
  });
  for (const bus of ['music', 'sfx']) {
    const input = $(`vol-${bus}`);
    const out = $(`vol-${bus}-out`);
    const v = Math.round(audio.level(bus) * 100);
    input.value = String(v);
    out.value = String(v);
    input.addEventListener('input', () => {
      out.value = input.value;
      audio.unlock();
      audio.setLevel(bus, Number(input.value) / 100);
      paintMute();
    });
  }
  paintMute();

  // ---- the word list ----
  const listEl = $('words');
  const countEl = $('list-count');
  const sayEl = $('say');
  let game = null;
  let items = [];

  function paintCount() {
    if (game) countEl.textContent = t('list.count', game.found.length, game.words.length);
  }

  function paintWord(li, i) {
    const w = game.words[i].w.toLocaleUpperCase(game.lang);
    const j = game.found.indexOf(i);
    const b = li.firstChild;
    b.firstChild.textContent = w;
    b.lang = game.lang;
    b.classList.toggle('found', j >= 0);
    b.disabled = j >= 0;
    if (j >= 0) b.style.setProperty('--c', FLOWER[j % FLOWER.length]);
    b.setAttribute('aria-label', t('list.word', w, j >= 0));
  }

  function setList(g) {
    game = g;
    listEl.textContent = '';
    // Alphabetical, the way word-search lists are printed, in the board's language.
    const order = game.words.map((_, i) => i).sort((a, b) => game.words[a].w.localeCompare(game.words[b].w, game.lang));
    items = [];
    for (const i of order) {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'word';
      b.appendChild(document.createElement('span'));
      b.addEventListener('click', () => on.onHint(i));
      li.appendChild(b);
      listEl.appendChild(li);
      items[i] = li;
      paintWord(li, i);
    }
    const longest = Math.max(...game.words.map((p) => p.w.length));
    listEl.style.setProperty('--longest', String(longest));
    paintCount();
    fitList();
  }

  /* The biggest type at which every word fits without scrolling. */
  function fitList() {
    const box = $('list');
    if (!game || box.offsetParent === null) return;
    for (let px = 26; px >= 12; px -= 1) {
      listEl.style.fontSize = `${px}px`;
      if (box.scrollHeight <= box.clientHeight + 1) break;
    }
  }

  function markFound(i) {
    paintWord(items[i], i);
    paintCount();
    sayEl.textContent = t('list.found', game.words[i].w.toLocaleUpperCase(game.lang));
  }

  // ---- the end of a board ----
  function paintDone() {
    if (game) $('done-text').textContent = t('done.text', game.words.length);
  }

  // ---- language ----
  for (const b of document.querySelectorAll('[data-lang]')) b.addEventListener('click', () => setLang(b.dataset.lang));
  document.addEventListener('arcade:lang', () => {
    paintMute();
    paintExit();
    paintSetup();
    paintDoors();
    paintDone();
    const title = $('menu-title');
    title.textContent = t(title.dataset.i18n);
    if (game) {
      game.words.forEach((_, i) => items[i] && paintWord(items[i], i));
      paintCount();
      fitList();
    }
  });
  paintStatic();

  // ---- the way back to the arcade ----
  const exitBtns = [$('start-exit'), $('menu-exit')];
  let exitApi = null;
  let exitRefused = false;

  function paintExit() {
    if (!exitApi) return;
    let label;
    try {
      label = exitRefused ? t('exit.refused') : exitApi.verb({ arcade: t('exit.arcade'), app: t('exit.close') });
    } catch {
      label = t('exit.arcade');
    }
    for (const b of exitBtns) b.querySelector('.exit-label').textContent = label;
  }

  function quit() {
    if (!exitApi || exitRefused) return;
    Promise.resolve(exitApi.quit())
      .then((how) => {
        if (how !== 'refused') return;
        exitRefused = true;
        for (const b of exitBtns) b.disabled = true;
        paintExit();
      })
      .catch(() => {});
  }
  for (const b of exitBtns) b.addEventListener('click', quit);

  let exitWired = false;
  function wireExit() {
    if (exitWired) return true;
    const exit = window.ArcadeExit;
    if (!exit) return false;
    exitWired = true;
    let shown = false;
    try {
      shown = exit.framed() || exit.standalone();
    } catch {
      shown = false;
    }
    if (!shown) return true;
    exitApi = exit;
    for (const b of exitBtns) b.hidden = false;
    paintExit();
    return true;
  }

  return {
    wireExit,
    current,
    quit,
    exitShown: () => exitApi != null && !exitRefused,
    setSetup(next, allowed) {
      setup = next;
      sizesAllowed = allowed;
      paintSetup();
    },
    setSaved(s) {
      saved = s;
      paintDoors();
    },
    setLoading(b) {
      loading = b;
      paintDoors();
    },
    setList,
    fitList,
    markFound,
    showStart: () => show('start'),
    hideCards: () => show(null),
    showMenu() {
      setFace('menu');
      show('menu');
    },
    showSettings() {
      settingsFrom = current();
      setFace('settings');
      show('menu');
    },
    inSettings: () => !cards.menu.hidden && face === 'settings',
    inMenu: () => !cards.menu.hidden && face === 'menu',
    settingsBack: () => show(settingsFrom),
    showDone() {
      paintDone();
      if (!cards.menu.hidden && face === 'settings') settingsFrom = 'done';
      else show('done');
    },
  };
}
