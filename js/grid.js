/*
 * grid.js — makes a board: a square of letters with the list's words hidden
 * in it. Pure: no DOM, no storage, no fetch, so node can test it
 * (tools/test-grid.mjs) and main.js can call it again whenever it likes.
 *
 *   makeBoard({ words, size, level, rand, letters, skip })
 *     words    the language's list, most common first (js/words.js)
 *     size     8 | 11 | 14 | 18
 *     level    'easy' | 'medium' | 'hard'
 *     rand     () => [0, 1); Math.random is fine, a board need not replay
 *     letters  [letter, weight][] for the filler, from the same list
 *     skip     words the filler must never spell (words/<lang>-skip.txt)
 *   -> { size, grid: string[size*size], words: [{ w, r, c, dr, dc }] }
 *
 * DIFFICULTY (DESIGN.md §1) is a slice of the frequency-ordered list and a
 * set of directions; nothing else. A word goes in at a random start and may
 * cross another where the letters agree. DIRECTIONS ARE DEALT IN TURN from a
 * shuffled deck, not rolled per word: with 7 to 11 words a roll can leave a
 * board nearly all one way (the first player, 2026-11-30: "nesten alt
 * loddrett"), and since long words fit a diagonal less often, rolling also
 * starved the diagonals to a fifth of a Medium board. A word that will not
 * fit the direction it was dealt goes back, and after a few misses in a row
 * the turn moves on, so a crowded board cannot stall;
 * hard boards try a few crossings first, because overlaps are what make a
 * newspaper puzzle hard to read. A word that is part of another word on the
 * same board is refused (ROSE beside ROSER), since finding one inside the
 * other would be a trick, not a find.
 *
 * THE FILLER is drawn from the letters of the list itself, weighted by how
 * often they occur, so a Norwegian board has Norwegian-looking gaps (plenty
 * of E, some Ø) and an English one English. Then every row, column and
 * diagonal is read both ways for the skip words, and any filler letter
 * inside one is re-rolled, until none is left. Placed words are never
 * touched, and they are clean by construction (the lists are).
 */

const DIRS = {
  easy: [[0, 1], [1, 0]],
  medium: [[0, 1], [1, 0], [1, 1], [-1, 1]],
  hard: [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1]],
};

// Which part of the list, and how long: [from rank, to rank, min, max].
const TIERS = {
  easy: [0, 2500, 3, 7],
  medium: [0, 12000, 3, 9],
  // Not the whole tail: past ~20,000 the words are real but obscure (dysprosium, extirpation).
  hard: [2500, 20000, 4, 12],
};

const COUNT = { 8: 7, 11: 11, 14: 15, 18: 22 };

export const SIZES = [8, 11, 14, 18];
export const LEVELS = ['easy', 'medium', 'hard'];

/* Letter weights from the list: [[letter, count], ...]. Done once per language. */
export function letterWeights(words) {
  const n = new Map();
  for (const w of words) for (const ch of w) n.set(ch, (n.get(ch) || 0) + 1);
  return [...n.entries()];
}

function weighted(table, total, rand) {
  let x = rand() * total;
  for (const [ch, w] of table) {
    x -= w;
    if (x < 0) return ch;
  }
  return table[table.length - 1][0];
}

/* Every line of the grid that a word could lie on, as lists of cell indices. */
function lines(size) {
  const out = [];
  for (let i = 0; i < size; i++) {
    const row = [], col = [];
    for (let j = 0; j < size; j++) {
      row.push(i * size + j);
      col.push(j * size + i);
    }
    out.push(row, col);
  }
  // Both diagonal directions, from every edge start.
  for (let k = -(size - 1); k < size; k++) {
    const down = [], up = [];
    for (let r = 0; r < size; r++) {
      const c = r + k;
      if (c >= 0 && c < size) down.push(r * size + c);
      const c2 = size - 1 - r + k;
      if (c2 >= 0 && c2 < size) up.push(r * size + c2);
    }
    if (down.length > 2) out.push(down);
    if (up.length > 2) out.push(up);
  }
  return out;
}

export function makeBoard({ words, size, level, rand = Math.random, letters, skip = [] }) {
  const dirs = DIRS[level] || DIRS.medium;
  const [from, to, minLen, maxLenTier] = TIERS[level] || TIERS.medium;
  const maxLen = Math.min(maxLenTier, size);
  const want = COUNT[size] || Math.round(size * 1.2);
  const fitsLen = (w) => w.length >= minLen && w.length <= maxLen;
  let pool = words.slice(from, Math.min(to, words.length)).filter(fitsLen);
  // A tier too thin to choose from (a short list) falls back to the whole list rather than an empty board.
  if (pool.length < want * 3) pool = words.filter(fitsLen);

  const grid = new Array(size * size).fill('');
  const placed = [];
  const chosen = [];
  const deck = dirs.slice();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  let tries = 0, turn = 0, misses = 0;

  while (placed.length < want && tries < want * 40 && pool.length) {
    tries++;
    const w = pool[Math.floor(rand() * pool.length)];
    if (chosen.some((o) => o.includes(w) || w.includes(o))) continue;
    const spot = place(grid, size, w, deck[turn % deck.length], rand, level === 'hard');
    if (!spot) {
      if (++misses >= 8) {
        turn++;
        misses = 0;
      }
      continue;
    }
    turn++;
    misses = 0;
    chosen.push(w);
    placed.push({ w, ...spot });
  }

  // The filler, then clean it.
  const total = letters.reduce((s, [, n]) => s + n, 0);
  const fixed = new Uint8Array(size * size);
  for (const p of placed) for (let i = 0; i < p.w.length; i++) fixed[(p.r + p.dr * i) * size + p.c + p.dc * i] = 1;
  for (let i = 0; i < grid.length; i++) if (!fixed[i]) grid[i] = weighted(letters, total, rand);
  scrub(grid, size, fixed, skip, () => weighted(letters, total, rand));

  return { size, grid, words: placed };
}

function fits(grid, size, w, r, c, dr, dc) {
  let cross = 0;
  for (let i = 0; i < w.length; i++) {
    const rr = r + dr * i, cc = c + dc * i;
    if (rr < 0 || cc < 0 || rr >= size || cc >= size) return -1;
    const g = grid[rr * size + cc];
    if (g && g !== w[i]) return -1;
    if (g) cross++;
  }
  return cross === w.length ? -1 : cross; // lying wholly on another word is no word at all
}

function place(grid, size, w, [dr, dc], rand, preferCross) {
  let best = null;
  for (let t = 0; t < 60; t++) {
    const r = Math.floor(rand() * size), c = Math.floor(rand() * size);
    const cross = fits(grid, size, w, r, c, dr, dc);
    if (cross < 0) continue;
    if (!best || cross > best.cross) best = { r, c, cross };
    if (!preferCross || cross > 0 || t > 30) break;
  }
  if (!best) return null;
  const { r, c } = best;
  for (let i = 0; i < w.length; i++) grid[(r + dr * i) * size + c + dc * i] = w[i];
  return { r, c, dr, dc };
}

/* Re-roll filler letters until no skip word reads along any line, either way. */
function scrub(grid, size, fixed, skip, roll) {
  if (!skip.length) return;
  const all = lines(size);
  for (let pass = 0; pass < 50; pass++) {
    let dirty = false;
    for (const line of all) {
      const s = line.map((i) => grid[i]).join('');
      for (const bad of skip) {
        for (const text of [s, [...s].reverse().join('')]) {
          let at = text.indexOf(bad);
          while (at >= 0) {
            const reversed = text !== s;
            for (let k = 0; k < bad.length; k++) {
              const idx = line[reversed ? line.length - 1 - (at + k) : at + k];
              if (!fixed[idx]) {
                grid[idx] = roll();
                dirty = true;
              }
            }
            at = text.indexOf(bad, at + 1);
          }
        }
      }
    }
    if (!dirty) return;
  }
}

/*
 * The cells from (r0,c0) to (r1,c1) if they lie on one of the eight lines,
 * else null. What the player's finger drew, as cell indices.
 */
export function cellsOnLine(size, r0, c0, r1, c1) {
  const dr = Math.sign(r1 - r0), dc = Math.sign(c1 - c0);
  const n = Math.max(Math.abs(r1 - r0), Math.abs(c1 - c0));
  if (dr && dc && Math.abs(r1 - r0) !== Math.abs(c1 - c0)) return null;
  const out = [];
  for (let i = 0; i <= n; i++) out.push((r0 + dr * i) * size + c0 + dc * i);
  return out;
}

/*
 * Which word on the list (not yet found) the cells spell, read either way:
 * its index, or -1. A word hidden twice by chance can be found at either.
 */
export function match(board, cells, found) {
  if (cells.length < 2) return -1;
  const s = cells.map((i) => board.grid[i]).join('');
  const back = [...s].reverse().join('');
  return board.words.findIndex((p, i) => !found.includes(i) && (p.w === s || p.w === back));
}
