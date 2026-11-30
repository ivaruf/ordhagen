/*
 * words.js — the dictionary for a language, fetched once and kept.
 *
 *   loadWords(lang) -> Promise<{ words, skip, letters }>
 *
 * words/<lang>.txt is one word per line, most common first (DESIGN.md §4,
 * built by tools/words/build.py); <lang>-skip.txt is what the filler must
 * never spell. Both are precached by sw.js, so a new board works offline.
 * The filler's letter weights come from the 8,000 most common words, which
 * is what everyday text looks like. Only the language a board asks for is
 * fetched. A failed fetch is forgotten, so the next tap tries again.
 */

import { letterWeights } from './grid.js';

const cache = {};
const BASE = new URL('../words/', import.meta.url);

const text = (name) =>
  fetch(new URL(name, BASE)).then((r) => {
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    return r.text();
  });
const lines = (s) => s.split('\n').map((w) => w.trim()).filter(Boolean);

export function loadWords(lang) {
  if (!cache[lang]) {
    cache[lang] = Promise.all([text(`${lang}.txt`), text(`${lang}-skip.txt`).catch(() => '')])
      .then(([w, s]) => {
        const words = lines(w);
        return { words, skip: lines(s), letters: letterWeights(words.slice(0, 8000)) };
      })
      .catch((err) => {
        delete cache[lang];
        throw err;
      });
  }
  return cache[lang];
}
