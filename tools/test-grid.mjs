/*
 * test-grid.mjs — the generator's promises, checked over many boards:
 *   every word is really there, along an allowed direction for its level;
 *   no word is part of another; no skip word reads along any line;
 *   cellsOnLine and match agree with what was placed, either way round.
 *
 *   node tools/test-grid.mjs        (uses words/*.txt when they exist)
 */
import { readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { makeBoard, letterWeights, cellsOnLine, match, SIZES, LEVELS } from '../js/grid.js';

const here = new URL('..', import.meta.url);
const read = (p) => (existsSync(new URL(p, here)) ? readFileSync(new URL(p, here), 'utf8').split('\n').filter(Boolean) : null);

const FAKE = 'rose tulipan bie sol jord frø vann blomst eple pære hage gress tre blad stein sommerfugl kanin snegle rake spade vannkanne'.split(' ');
const ALLOWED = {
  easy: ['0,1', '1,0'],
  medium: ['0,1', '1,0', '1,1', '-1,1'],
};

const kind = (p) => (p.dr === 0 ? 'across' : p.dc === 0 ? 'down' : 'diag');

for (const lang of ['nb', 'en']) {
  const words = read(`words/${lang}.txt`) || FAKE;
  const skip = read(`words/${lang}-skip.txt`) || ['dum'];
  const letters = letterWeights(words.slice(0, 5000));
  for (const level of LEVELS) {
    for (const size of SIZES) {
      for (let n = 0; n < 20; n++) {
        const b = makeBoard({ words, size, level, letters, skip });
        assert.equal(b.grid.length, size * size);
        // Every board a mix: across and down within two of each other on Easy,
        // and on Medium the diagonals (two of the four directions) never left out.
        const ways = { across: 0, down: 0, diag: 0 };
        for (const p of b.words) ways[kind(p)]++;
        if (level === 'easy') assert.ok(Math.abs(ways.across - ways.down) <= 2, `${lang} easy ${size}: ${JSON.stringify(ways)}`);
        if (level === 'medium' && b.words.length >= 7) assert.ok(ways.diag >= 2 && ways.across >= 1 && ways.down >= 1, `${lang} medium ${size}: ${JSON.stringify(ways)}`);
        assert.ok(b.grid.every((ch) => ch.length === 1), 'every cell has a letter');
        assert.ok(b.words.length >= 1, `${lang} ${level} ${size}: some words placed`);
        b.words.forEach((p, i) => {
          if (ALLOWED[level]) assert.ok(ALLOWED[level].includes(`${p.dr},${p.dc}`), `${p.w} goes an allowed way`);
          const end = [p.r + p.dr * (p.w.length - 1), p.c + p.dc * (p.w.length - 1)];
          const cells = cellsOnLine(size, p.r, p.c, end[0], end[1]);
          assert.equal(cells.map((k) => b.grid[k]).join(''), p.w, `${p.w} is in the grid`);
          // Found from either end.
          assert.equal(match(b, cells, []), b.words.findIndex((q) => q.w === p.w));
          assert.equal(match(b, [...cells].reverse(), []), b.words.findIndex((q) => q.w === p.w));
          assert.equal(match(b, cells, [i]) === i, false, 'a found word is not found twice');
          for (const q of b.words) if (q !== p) assert.ok(!q.w.includes(p.w), `${p.w} is not part of ${q.w}`);
        });
        // No skip word along any row, column or diagonal, either way.
        const fixed = new Set();
        for (const p of b.words) for (let k = 0; k < p.w.length; k++) fixed.add((p.r + p.dr * k) * size + p.c + p.dc * k);
        for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [-1, 1]]) {
          for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
            let s = '';
            const idx = [];
            for (let rr = r, cc = c; rr >= 0 && cc >= 0 && rr < size && cc < size; rr += dr, cc += dc) {
              s += b.grid[rr * size + cc];
              idx.push(rr * size + cc);
            }
            for (const bad of skip) {
              for (const t of [s, [...s].reverse().join('')]) {
                const at = t.indexOf(bad);
                if (at < 0) continue;
                // Allowed only where every letter of it belongs to a placed word.
                const cells = t === s ? idx.slice(at, at + bad.length) : [...idx].reverse().slice(at, at + bad.length);
                assert.ok(cells.every((k) => fixed.has(k)), `filler spells "${bad}"`);
              }
            }
          }
        }
      }
    }
  }
  console.log(`${lang}: ${words === FAKE ? 'fake list' : `${words.length} words`}, ${LEVELS.length * SIZES.length * 20} boards ok`);
}

assert.equal(cellsOnLine(8, 0, 0, 2, 1), null, 'a knight move is no line');
assert.deepEqual(cellsOnLine(8, 2, 2, 0, 0), [18, 9, 0]);
console.log('grid ok');
