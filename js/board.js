/*
 * board.js — the planter box of letter tiles: drawing it, and reading what
 * the player's finger means on it.
 *
 *   createBoard(canvas, { onPick, onSelect })
 *     set(board, found, lang)   a new or restored board; found = word indices
 *                               in the order they were found (their colour)
 *     resize(S)                 S = the box's width in CSS px; the canvas is
 *                               S wide and S * RATIO tall (the extra is the
 *                               headroom the rim's flowers grow into)
 *     found(i)                  word i was just found: its band grows, a
 *                               flower blooms on the rim
 *     miss(cells)               a selection that spelled nothing: a brief flush
 *     hint(i)                   word i's first letter pulses for a few seconds
 *     cellPoint(idx)            a cell's centre in client px (for petals)
 *     cancel()                  drop any selection or tap anchor
 *     frame(now)                draws, but only when something changed
 *
 * DRAWING. The wood, the soil and the tiles are baked into one offscreen
 * layer and the letters into another, on resize or a new board (hub §10).
 * A frame is then: the base, the found bands, the live selection, the
 * letters on top (so a band never hides a letter), the hint ring and the
 * rim's flowers. Frames are drawn only while something moves or after the
 * board changed, so a board left alone costs nothing.
 *
 * INPUT, two ways to say the same thing (DESIGN.md §1):
 *   drag   press the first letter and slide to the last. The line snaps to
 *          the nearest of the eight directions and stops at the grid's edge.
 *   tap    a press that never leaves its letter marks it (a ring); the next
 *          tap on another letter in line with it completes the selection,
 *          a tap on the marked letter drops it, a tap out of line moves it.
 * onSelect(cells) gets every completed selection of two or more letters; the
 * caller decides whether it spelled a word and answers with found() or miss().
 *
 * THE FINGER COVERS WHAT IT SELECTS, so while a drag is on, onTrace(text,
 * x, y) reports the letters selected so far and where the finger is (client
 * px), and onTrace(null) when it ends; main.js shows them in a bubble above
 * the finger, like a phone keyboard's key preview. A tap never needs one:
 * the finger lifts off before the second tap.
 */

import { FLOWER, drawFlower, shade } from './garden.js';
import { cellsOnLine } from './grid.js';

export const RATIO = 1.065; // height / width: the planter plus the headroom above it
const TAU = Math.PI * 2;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const INK = '#2f3b1f';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createBoard(canvas, { onPick, onSelect, onTrace = () => {} }) {
  const ctx = canvas.getContext('2d');
  const base = document.createElement('canvas');
  const ink = document.createElement('canvas');
  let S = 0, hr = 0, f = 0, cell = 0, dpr = 1;
  let board = null, lang = 'nb';
  let foundList = [];
  const grow = new Map(); // word index -> time its band started growing
  let sel = null; // { from, to } cell indices while dragging
  let anchor = -1; // a tapped first letter
  let flush = null; // { cells, at } a miss, fading
  let hinted = null; // { cell, at }
  let dirty = true;
  let busyUntil = 0;
  let dragging = -1; // pointerId

  const rc = (idx) => [Math.floor(idx / board.size), idx % board.size];
  const cx = (c) => f + (c + 0.5) * cell;
  const cy = (r) => hr + f + (r + 0.5) * cell;

  // ---- baking ----

  function bakeBase() {
    const W = S, H = S + hr;
    base.width = Math.round(W * dpr);
    base.height = Math.round(H * dpr);
    const b = base.getContext('2d');
    b.setTransform(dpr, 0, 0, dpr, 0, 0);
    const rand = rng(board.size * 131 + 7);
    // The box's shadow on the lawn, down and right of the light.
    b.save();
    b.shadowColor = 'rgba(20,35,10,0.45)';
    b.shadowBlur = S * 0.035;
    b.shadowOffsetX = S * 0.012;
    b.shadowOffsetY = S * 0.02;
    b.fillStyle = '#6e4524';
    roundRect(b, 2, hr, S - 4, S - 2, f * 0.6);
    b.fill();
    b.restore();
    // Four planks, mitred at the corners, grain running along each.
    const o = 2, top = hr, x1 = S - o, y1 = hr + S - 2;
    const planks = [
      [[o, top], [x1, top], [x1 - f, top + f], [o + f, top + f], 'h', 0.12],
      [[o, y1], [x1, y1], [x1 - f, y1 - f], [o + f, y1 - f], 'h', -0.12],
      [[o, top], [o + f, top + f], [o + f, y1 - f], [o, y1], 'v', 0.06],
      [[x1, top], [x1 - f, top + f], [x1 - f, y1 - f], [x1, y1], 'v', -0.18],
    ];
    for (const [a, bb, c, d, dir, light] of planks) {
      b.save();
      b.beginPath();
      b.moveTo(...a);
      b.lineTo(...bb);
      b.lineTo(...c);
      b.lineTo(...d);
      b.closePath();
      b.clip();
      const g = dir === 'h' ? b.createLinearGradient(0, a[1], 0, d[1]) : b.createLinearGradient(a[0], 0, bb[0], 0);
      g.addColorStop(0, shade('#a86f3d', light + 0.16));
      g.addColorStop(0.5, shade('#a86f3d', light));
      g.addColorStop(1, shade('#a86f3d', light - 0.22));
      b.fillStyle = g;
      b.fillRect(0, 0, W, H);
      b.lineWidth = 1;
      for (let i = 0; i < 20; i++) {
        b.strokeStyle = i % 3 ? 'rgba(92,54,24,0.42)' : 'rgba(255,225,180,0.28)';
        b.lineWidth = i % 4 ? 1 : 1.6;
        const k = (i + rand()) / 20;
        b.beginPath();
        for (let s = 0; s <= 1.0001; s += 0.05) {
          const wob = Math.sin(s * 9 + i * 1.7) * f * 0.03 + Math.sin(s * 23 + i) * f * 0.015;
          if (dir === 'h') b.lineTo(s * W, Math.min(a[1], d[1]) + k * f + wob);
          else b.lineTo(Math.min(a[0], bb[0]) + k * f + wob, top + s * S);
        }
        b.stroke();
      }
      // A knot or two.
      if (rand() < 0.8) {
        const kx = dir === 'h' ? f * 2 + rand() * (S - f * 4) : (a[0] + bb[0]) / 2;
        const ky = dir === 'h' ? (a[1] + d[1]) / 2 : top + f * 2 + rand() * (S - f * 4);
        b.strokeStyle = 'rgba(90,55,28,0.5)';
        b.beginPath();
        b.ellipse(kx, ky, f * 0.22, f * 0.12, dir === 'h' ? 0 : Math.PI / 2, 0, TAU);
        b.stroke();
      }
      b.restore();
    }
    // The planks' inner lip against the soil, then the mitre lines and the
    // outer highlight on the lit edges.
    b.strokeStyle = 'rgba(50,28,10,0.7)';
    b.lineWidth = 2;
    b.strokeRect(o + f, top + f, x1 - o - 2 * f, y1 - top - 2 * f);
    b.strokeStyle = 'rgba(255,230,190,0.35)';
    b.lineWidth = 1;
    b.beginPath();
    b.moveTo(x1 - f + 1, top + f); b.lineTo(x1 - f + 1, y1 - f + 1); b.lineTo(o + f, y1 - f + 1);
    b.stroke();
    b.strokeStyle = 'rgba(70,40,18,0.55)';
    b.lineWidth = 1;
    b.beginPath();
    b.moveTo(o, top); b.lineTo(o + f, top + f);
    b.moveTo(x1, top); b.lineTo(x1 - f, top + f);
    b.moveTo(o, y1); b.lineTo(o + f, y1 - f);
    b.moveTo(x1, y1); b.lineTo(x1 - f, y1 - f);
    b.stroke();
    b.strokeStyle = 'rgba(255,235,200,0.55)';
    b.lineWidth = 1.5;
    b.beginPath();
    b.moveTo(o + 1, y1); b.lineTo(o + 1, top + 1); b.lineTo(x1, top + 1);
    b.stroke();
    // Brass nails, one at each corner of each plank.
    for (const [nx, ny] of [[o + f * 0.5, top + f * 0.5], [x1 - f * 0.5, top + f * 0.5], [o + f * 0.5, y1 - f * 0.5], [x1 - f * 0.5, y1 - f * 0.5]]) {
      const g = b.createRadialGradient(nx - f * 0.05, ny - f * 0.05, 0, nx, ny, f * 0.13);
      g.addColorStop(0, '#fff3c4');
      g.addColorStop(0.5, '#c9a24a');
      g.addColorStop(1, '#6b5220');
      b.fillStyle = g;
      b.beginPath();
      b.arc(nx, ny, f * 0.12, 0, TAU);
      b.fill();
    }
    // The soil.
    const ix = o + f, iy = top + f, iw = x1 - f - ix, ih = y1 - f - iy;
    b.fillStyle = '#4a3222';
    b.fillRect(ix, iy, iw, ih);
    for (let i = 0; i < (iw * ih) / 18; i++) {
      b.fillStyle = rand() < 0.5 ? 'rgba(120,85,55,0.5)' : 'rgba(25,15,8,0.5)';
      b.fillRect(ix + rand() * iw, iy + rand() * ih, 1.2, 1.2);
    }
    // The frame's shadow falls on the soil's top and left edges.
    const sh = b.createLinearGradient(0, iy, 0, iy + f * 0.6);
    sh.addColorStop(0, 'rgba(0,0,0,0.45)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    b.fillStyle = sh;
    b.fillRect(ix, iy, iw, f * 0.6);
    const sl = b.createLinearGradient(ix, 0, ix + f * 0.5, 0);
    sl.addColorStop(0, 'rgba(0,0,0,0.35)');
    sl.addColorStop(1, 'rgba(0,0,0,0)');
    b.fillStyle = sl;
    b.fillRect(ix, iy, f * 0.5, ih);
    // The tiles: cream, bevelled, lit from the upper left, each on its shadow.
    const gap = Math.max(1.5, cell * 0.07), r = cell * 0.17, t = cell - gap * 2;
    for (let row = 0; row < board.size; row++) {
      for (let col = 0; col < board.size; col++) {
        const x = f + col * cell + gap, y = hr + f + row * cell + gap;
        b.fillStyle = 'rgba(20,10,4,0.45)';
        roundRect(b, x + cell * 0.04, y + cell * 0.06, t, t, r);
        b.fill();
        const g = b.createLinearGradient(x, y, x + t, y + t);
        g.addColorStop(0, '#fffcf0');
        g.addColorStop(0.55, '#f8eed2');
        g.addColorStop(1, '#e8d6a8');
        b.fillStyle = g;
        roundRect(b, x, y, t, t, r);
        b.fill();
        b.strokeStyle = 'rgba(150,115,60,0.55)';
        b.lineWidth = 1;
        b.stroke();
        b.strokeStyle = 'rgba(255,255,255,0.9)';
        b.lineWidth = Math.max(1, cell * 0.035);
        b.beginPath();
        b.moveTo(x + r * 0.6, y + b.lineWidth);
        b.lineTo(x + t - r, y + b.lineWidth);
        b.moveTo(x + b.lineWidth, y + r * 0.6);
        b.lineTo(x + b.lineWidth, y + t - r);
        b.stroke();
      }
    }
  }

  function bakeInk() {
    ink.width = Math.round(S * dpr);
    ink.height = Math.round((S + hr) * dpr);
    const k = ink.getContext('2d');
    k.setTransform(dpr, 0, 0, dpr, 0, 0);
    k.font = `700 ${Math.round(cell * 0.56)}px ${FONT}`;
    k.textAlign = 'center';
    k.textBaseline = 'middle';
    for (let i = 0; i < board.grid.length; i++) {
      const [r, c] = rc(i);
      const ch = board.grid[i].toLocaleUpperCase(lang);
      const x = cx(c) - cell * 0.02, y = cy(r) + cell * 0.02;
      // Pressed into the tile: a light lip under each stroke.
      k.fillStyle = 'rgba(255,255,255,0.85)';
      k.fillText(ch, x + 0.6, y + 1.2);
      k.fillStyle = INK;
      k.fillText(ch, x, y);
    }
  }

  function bake() {
    if (!board || !S) return;
    cell = (S - 2 * f) / board.size;
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(S * dpr);
    canvas.height = Math.round((S + hr) * dpr);
    bakeBase();
    bakeInk();
    dirty = true;
  }

  // ---- drawing ----

  function band(a, b, colour, alpha, p = 1) {
    const [r0, c0] = rc(a), [r1, c1] = rc(b);
    const x0 = cx(c0), y0 = cy(r0);
    const x1 = x0 + (cx(c1) - x0) * p, y1 = y0 + (cy(r1) - y0) * p;
    ctx.lineCap = 'round';
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = shade(colour, -0.3);
    ctx.lineWidth = cell * 0.76;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.strokeStyle = colour;
    ctx.lineWidth = cell * 0.68;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function ring(idx, colour, scale, alpha) {
    const [r, c] = rc(idx);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(2.5, cell * 0.1);
    ctx.beginPath();
    ctx.arc(cx(c), cy(r), cell * 0.46 * scale, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function draw(now) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = board.words.length;
    foundList.forEach((wi, j) => {
      const w = board.words[wi];
      const a = w.r * board.size + w.c;
      const b = (w.r + w.dr * (w.w.length - 1)) * board.size + w.c + w.dc * (w.w.length - 1);
      const t0 = grow.get(wi);
      const p = t0 === undefined ? 1 : Math.min(1, (now - t0) / 280);
      band(a, b, FLOWER[j % FLOWER.length], 0.55, 1 - Math.pow(1 - p, 3));
    });
    if (flush) {
      const k = 1 - (now - flush.at) / 450;
      if (k > 0) band(flush.cells[0], flush.cells[flush.cells.length - 1], '#b9b2a0', 0.5 * k);
      else flush = null;
    }
    if (sel && sel.cells) band(sel.cells[0], sel.cells[sel.cells.length - 1], '#5f9e3a', 0.42);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(ink, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (anchor >= 0) ring(anchor, '#3f7a2a', 1 + 0.06 * Math.sin(now / 160), 0.9);
    if (hinted) {
      const age = (now - hinted.at) / 1000;
      if (age < 3.2) ring(hinted.cell, '#e0a21a', 1 + 0.12 * Math.sin(age * 9), 0.95 * Math.min(1, 3.2 - age));
      else hinted = null;
    }
    // The rim: a flower for every word found, in the word's own colour.
    const slot = (S - 2 * f) / Math.max(1, n);
    const fr = Math.min(slot * 0.62, hr * 0.95, S * 0.04);
    foundList.forEach((wi, j) => {
      const t0 = grow.get(wi);
      const p = t0 === undefined ? 1 : Math.min(1, (now - t0 - 150) / 500);
      if (p <= 0) return;
      const open = p < 1 ? 1 + Math.sin(p * Math.PI) * 0.25 - (1 - p) * 0.6 : 1;
      const x = f + (j + 0.5) * slot, y = hr - fr * 0.05 + (j % 2 ? fr * 0.25 : 0);
      ctx.strokeStyle = '#3f7a2a';
      ctx.lineWidth = Math.max(1.5, fr * 0.14);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, hr + f * 0.4);
      ctx.stroke();
      drawFlower(ctx, x, y, fr, FLOWER[j % FLOWER.length], open, j % 3 ? 6 : 5);
    });
  }

  function frame(now) {
    if (!board || !S) return;
    if (!dirty && now > busyUntil && !hinted && !flush && anchor < 0) return;
    dirty = false;
    draw(now);
  }

  // ---- input ----

  function local(e) {
    const box = canvas.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  }

  function cellAt(x, y) {
    const col = Math.floor((x - f) / cell), row = Math.floor((y - hr - f) / cell);
    if (x < f - cell * 0.5 || y < hr + f - cell * 0.5 || x > S - f + cell * 0.5 || y > hr + S - f + cell * 0.5) return -1;
    const n = board.size;
    return Math.min(n - 1, Math.max(0, row)) * n + Math.min(n - 1, Math.max(0, col));
  }

  /* From the start cell toward the pointer, snapped to one of eight lines. */
  function snap(from, x, y) {
    const [r0, c0] = rc(from);
    const dx = x - cx(c0), dy = y - cy(r0);
    const oct = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
    const dc = Math.round(Math.cos((oct * Math.PI) / 4)), dr = Math.round(Math.sin((oct * Math.PI) / 4));
    const along = (dx * dc + dy * dr) / (dc && dr ? 2 * cell : cell);
    let k = Math.max(0, Math.round(along));
    const n = board.size;
    while (k > 0 && (r0 + dr * k < 0 || r0 + dr * k >= n || c0 + dc * k < 0 || c0 + dc * k >= n)) k--;
    return (r0 + dr * k) * n + c0 + dc * k;
  }

  function line(a, b) {
    const [r0, c0] = rc(a), [r1, c1] = rc(b);
    return cellsOnLine(board.size, r0, c0, r1, c1);
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!board || dragging >= 0) return;
    e.preventDefault();
    const [x, y] = local(e);
    const idx = cellAt(x, y);
    if (idx < 0) return;
    if (anchor >= 0) {
      if (idx === anchor) {
        anchor = -1;
        dirty = true;
        return;
      }
      const cells = line(anchor, idx);
      if (cells) {
        anchor = -1;
        dirty = true;
        onSelect(cells);
        return;
      }
    }
    anchor = -1;
    dragging = e.pointerId;
    sel = { from: idx, cells: [idx] };
    onPick();
    trace(e);
    dirty = true;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* the pointerup comes anyway */
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== dragging || !sel) return;
    const [x, y] = local(e);
    const to = snap(sel.from, x, y);
    const cells = line(sel.from, to);
    if (cells && cells[cells.length - 1] !== sel.cells[sel.cells.length - 1]) {
      sel.cells = cells;
      dirty = true;
    }
    trace(e);
  });

  function trace(e) {
    if (e.pointerType === 'mouse') return; // a mouse pointer hides nothing
    onTrace(sel.cells.map((i) => board.grid[i].toLocaleUpperCase(lang)).join(''), e.clientX, e.clientY);
  }

  function end(e, cancelled) {
    if (e.pointerId !== dragging) return;
    dragging = -1;
    const s = sel;
    sel = null;
    dirty = true;
    onTrace(null);
    if (!s || cancelled) return;
    if (s.cells.length < 2) anchor = s.from; // a tap: mark it and wait for the last letter
    else onSelect(s.cells);
  }
  canvas.addEventListener('pointerup', (e) => end(e, false));
  canvas.addEventListener('pointercancel', (e) => end(e, true));

  return {
    set(next, found, l) {
      board = next;
      foundList = found.slice();
      lang = l;
      grow.clear();
      sel = null;
      anchor = -1;
      flush = hinted = null;
      bake();
    },
    resize(width) {
      S = Math.max(120, Math.floor(width));
      hr = Math.round(S * (RATIO - 1));
      f = Math.max(8, Math.round(S * 0.045));
      canvas.style.width = `${S}px`;
      canvas.style.height = `${S + hr}px`;
      bake();
    },
    found(i) {
      foundList.push(i);
      const now = performance.now();
      grow.set(i, now);
      busyUntil = now + 900;
      dirty = true;
    },
    miss(cells) {
      flush = { cells, at: performance.now() };
      dirty = true;
    },
    hint(i) {
      const w = board.words[i];
      hinted = { cell: w.r * board.size + w.c, at: performance.now() };
      dirty = true;
    },
    cellPoint(idx) {
      const box = canvas.getBoundingClientRect();
      const [r, c] = rc(idx);
      return [box.left + cx(c), box.top + cy(r)];
    },
    cancel() {
      anchor = -1;
      sel = null;
      dragging = -1;
      dirty = true;
      onTrace(null);
    },
    frame,
  };
}
