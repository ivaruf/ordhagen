/*
 * garden.js — the painted cottage garden behind everything, and the life in
 * front of it.
 *
 *   createGarden(bg, life, fx) -> { resize(), burst(x, y, colour, n), finale(), frame(now) }
 *   drawFlower(ctx, x, y, r, colour, open)   also used by js/board.js for
 *                                            the blooms on the planter's rim
 *
 * THE BACKDROP (#garden) is baked once per resize (hub §10: detail is a resize
 * cost, never a per-frame one) and never redrawn in between. Back to front:
 * sky with the sun in the upper left (the one light, DESIGN.md §2, so every
 * highlight here sits top-left and every shadow falls bottom-right), clouds,
 * two ranges of hazy hills with round trees, a clipped hedge, a white picket
 * fence, a border of hollyhocks, tulips, daisies and lavender along it, the
 * a garden gnome with his spade back among the hollyhocks, the mown lawn
 * with its stripes and blades, a stepping-stone path, a watering can and a
 * terracotta pot standing behind the foreground beds that frame the bottom
 * corners, and a soft vignette. A seeded RNG keyed on the size, so a resize repaints the
 * same garden rather than a new one.
 *
 * THE LIFE, on two canvases at 1× (small, soft things moving; sharpness buys
 * nothing there). #life lies BEHIND the board and the list: two butterflies
 * and a bee on slow looping paths, which must never cross a letter someone
 * is trying to read. It is drawn every other frame, because a word search
 * sits on a tablet for an hour and the battery is part of the deal. #fx lies
 * in front of everything but the cards: petals bursting from a found word,
 * and the finale's petal rain and light sweep. It is drawn only while one
 * of those is alive and wiped once when the last is gone. Petals live in a
 * fixed pool, so a frame allocates nothing. prefers-reduced-motion: no
 * creatures, no rain; a found word still gives a small, short burst.
 */

const TAU = Math.PI * 2;
export const FLOWER = ['#e8577a', '#f5c542', '#a782d8', '#5aa9e6', '#f08a4b', '#4fbf94'];
const reduced = (() => {
  try {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
})();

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

/* Mix a hex colour toward white (k > 0) or black (k < 0). */
export function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = k > 0 ? 255 : 0, f = Math.abs(k);
  r = Math.round(r + (t - r) * f);
  g = Math.round(g + (t - g) * f);
  b = Math.round(b + (t - b) * f);
  return `rgb(${r},${g},${b})`;
}

/*
 * A flower seen from the front: petals with a lit upper-left and a shaded
 * lower-right, a domed centre, a soft shadow under it. open 0..1 grows it
 * from a bud (used for the blooms on the rim as each word is found).
 */
export function drawFlower(ctx, x, y, r, colour, open = 1, petals = 6) {
  if (open <= 0) return;
  const R = r * (0.35 + 0.65 * open);
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(30,50,20,0.22)';
  ctx.beginPath();
  ctx.ellipse(R * 0.12, R * 0.18, R * 1.02, R * 0.98, 0, 0, TAU);
  ctx.fill();
  const spread = 0.3 + 0.7 * open;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * TAU - Math.PI / 2;
    const px = Math.cos(a) * R * 0.52 * spread, py = Math.sin(a) * R * 0.52 * spread;
    const g = ctx.createRadialGradient(px - R * 0.15, py - R * 0.18, R * 0.05, px, py, R * 0.55);
    g.addColorStop(0, shade(colour, 0.45));
    g.addColorStop(0.6, colour);
    g.addColorStop(1, shade(colour, -0.25));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(px, py, R * 0.5, R * 0.32, a, 0, TAU);
    ctx.fill();
  }
  const c = ctx.createRadialGradient(-R * 0.1, -R * 0.12, R * 0.02, 0, 0, R * 0.32);
  c.addColorStop(0, '#fff1a8');
  c.addColorStop(0.5, '#f2b632');
  c.addColorStop(1, '#a8661c');
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.arc(0, 0, R * 0.3 * (0.6 + 0.4 * open), 0, TAU);
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- the backdrop

function sky(ctx, w, h, hy) {
  const g = ctx.createLinearGradient(0, 0, 0, hy + h * 0.05);
  g.addColorStop(0, '#8fd0ef');
  g.addColorStop(0.55, '#bfe6f5');
  g.addColorStop(1, '#eef8e8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, hy + h * 0.06);
  // The sun, upper left: the scene's one light.
  const sx = w * 0.13, sy = Math.min(h * 0.1, hy * 0.35), sr = Math.min(w, h) * 0.055;
  const glow = ctx.createRadialGradient(sx, sy, sr * 0.6, sx, sy, sr * 7);
  glow.addColorStop(0, 'rgba(255,248,205,0.9)');
  glow.addColorStop(0.25, 'rgba(255,244,190,0.35)');
  glow.addColorStop(1, 'rgba(255,244,190,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, hy + h * 0.06);
  const disc = ctx.createRadialGradient(sx - sr * 0.3, sy - sr * 0.3, sr * 0.1, sx, sy, sr);
  disc.addColorStop(0, '#fffdf0');
  disc.addColorStop(1, '#ffe58a');
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(sx, sy, sr, 0, TAU);
  ctx.fill();
}

function cloud(ctx, x, y, s, rand) {
  const puffs = [];
  const n = 5 + Math.floor(rand() * 4);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    puffs.push([x + (t - 0.5) * s * 2.2, y - Math.sin(t * Math.PI) * s * (0.35 + rand() * 0.3), s * (0.38 + Math.sin(t * Math.PI) * 0.4 + rand() * 0.12)]);
  }
  // Shaded underside first, then the lit body, then the sunlit rims.
  ctx.fillStyle = 'rgba(150,180,205,0.55)';
  for (const [px, py, r] of puffs) {
    ctx.beginPath();
    ctx.arc(px + r * 0.12, py + r * 0.16, r, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#fbfdff';
  for (const [px, py, r] of puffs) {
    ctx.beginPath();
    ctx.arc(px, py, r, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (const [px, py, r] of puffs) {
    ctx.beginPath();
    ctx.arc(px - r * 0.22, py - r * 0.25, r * 0.55, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#fbfdff';
  ctx.fillRect(puffs[0][0], y - s * 0.05, puffs[n - 1][0] - puffs[0][0], s * 0.4);
}

function hills(ctx, w, h, base, amp, rand, top, bottom) {
  const p1 = rand() * TAU, p2 = rand() * TAU, f1 = 1.5 + rand(), f2 = 3 + rand() * 2;
  const y = (x) => base - amp * (0.6 * Math.sin((x / w) * f1 * TAU * 0.5 + p1) + 0.4 * Math.sin((x / w) * f2 * TAU * 0.5 + p2));
  const g = ctx.createLinearGradient(0, base - amp, 0, base + amp * 2);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 8) ctx.lineTo(x, y(x));
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  return y;
}

function tree(ctx, x, y, s, rand, dark, light) {
  ctx.fillStyle = '#6b4a2e';
  ctx.fillRect(x - s * 0.07, y - s * 0.55, s * 0.14, s * 0.55);
  const blobs = [];
  for (let i = 0; i < 6; i++) blobs.push([x + (rand() - 0.5) * s * 0.9, y - s * (0.75 + rand() * 0.6), s * (0.28 + rand() * 0.18)]);
  ctx.fillStyle = dark;
  for (const [bx, by, r] of blobs) {
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = light;
  for (const [bx, by, r] of blobs) {
    ctx.beginPath();
    ctx.arc(bx - r * 0.25, by - r * 0.3, r * 0.55, 0, TAU);
    ctx.fill();
  }
}

function hedge(ctx, w, top, bottom, rand) {
  const body = ctx.createLinearGradient(0, top, 0, bottom);
  body.addColorStop(0, '#4f8f36');
  body.addColorStop(1, '#2c5a1f');
  ctx.fillStyle = body;
  ctx.fillRect(0, top + (bottom - top) * 0.2, w, bottom - top);
  const r = (bottom - top) * 0.32;
  for (let x = -r; x < w + r; x += r * 1.1) {
    ctx.beginPath();
    ctx.arc(x, top + r * 0.9 + (rand() - 0.5) * r * 0.3, r, 0, TAU);
    ctx.fill();
  }
  // Leaves: lighter toward the top and the sun's side.
  const n = Math.floor((w * (bottom - top)) / 40);
  const tones = ['#2f6322', '#3b7a2a', '#4a8a33', '#5f9e3a', '#79b552'];
  for (let i = 0; i < n; i++) {
    const x = rand() * w, y = top + rand() * (bottom - top);
    const up = 1 - (y - top) / (bottom - top);
    const k = Math.min(4, Math.floor(rand() * 2.2 + up * 2.6 + (1 - x / w) * 0.6));
    ctx.fillStyle = tones[k];
    ctx.beginPath();
    ctx.ellipse(x, y, 2.4 + rand() * 2.2, 1.4 + rand() * 1.2, rand() * TAU, 0, TAU);
    ctx.fill();
  }
}

function fence(ctx, w, base, hgt) {
  const p = Math.max(16, Math.min(34, w * 0.028));
  const pw = p * 0.62;
  // Rails behind the pickets, and the pickets' shadows on the hedge.
  ctx.fillStyle = 'rgba(20,40,15,0.28)';
  for (let x = p * 0.3; x < w + p; x += p) ctx.fillRect(x + pw, base - hgt * 0.92, pw * 0.4, hgt * 0.92);
  for (const ry of [0.72, 0.3]) {
    ctx.fillStyle = '#ddd5c2';
    ctx.fillRect(0, base - hgt * ry, w, hgt * 0.09);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(0, base - hgt * ry, w, hgt * 0.025);
  }
  for (let x = p * 0.3; x < w + p; x += p) {
    const g = ctx.createLinearGradient(x, 0, x + pw, 0);
    g.addColorStop(0, '#fffdf6');
    g.addColorStop(0.6, '#f1ebdc');
    g.addColorStop(1, '#cfc6b0');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x, base);
    ctx.lineTo(x, base - hgt + pw * 0.5);
    ctx.lineTo(x + pw / 2, base - hgt);
    ctx.lineTo(x + pw, base - hgt + pw * 0.5);
    ctx.lineTo(x + pw, base);
    ctx.closePath();
    ctx.fill();
  }
}

function lawn(ctx, w, h, top, rand) {
  const g = ctx.createLinearGradient(0, top, 0, h);
  g.addColorStop(0, '#86c15a');
  g.addColorStop(0.5, '#6aa845');
  g.addColorStop(1, '#4b8a31');
  ctx.fillStyle = g;
  ctx.fillRect(0, top, w, h - top);
  // Mowing stripes, widening toward the viewer.
  const n = 9;
  for (let i = 0; i < n; i += 2) {
    const x0 = (i / n) * w, x1 = ((i + 1) / n) * w;
    ctx.fillStyle = 'rgba(255,255,230,0.07)';
    ctx.beginPath();
    ctx.moveTo(w / 2 + (x0 - w / 2) * 0.55, top);
    ctx.lineTo(w / 2 + (x1 - w / 2) * 0.55, top);
    ctx.lineTo(w / 2 + (x1 - w / 2) * 1.6, h);
    ctx.lineTo(w / 2 + (x0 - w / 2) * 1.6, h);
    ctx.closePath();
    ctx.fill();
  }
  // Blades: short strokes, longer nearer the viewer.
  const count = Math.floor((w * (h - top)) / 90);
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const x = rand() * w, y = top + rand() * (h - top);
    const near = (y - top) / (h - top);
    const len = 2 + near * 7 + rand() * 3;
    ctx.strokeStyle = rand() < 0.5 ? 'rgba(40,85,25,0.35)' : 'rgba(200,235,150,0.3)';
    ctx.lineWidth = 0.8 + near * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.4) * len * 0.5, y - len);
    ctx.stroke();
  }
}

function stone(ctx, x, y, rx, ry) {
  ctx.fillStyle = 'rgba(30,55,20,0.3)';
  ctx.beginPath();
  ctx.ellipse(x + rx * 0.08, y + ry * 0.25, rx, ry, 0, 0, TAU);
  ctx.fill();
  const g = ctx.createLinearGradient(x - rx, y - ry, x + rx, y + ry);
  g.addColorStop(0, '#e4e0d6');
  g.addColorStop(0.5, '#bdb7aa');
  g.addColorStop(1, '#8f897c');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}

function foliage(ctx, x, y, s, rand) {
  for (let i = 0; i < 7; i++) {
    const bx = x + (rand() - 0.5) * s * 1.6, by = y - rand() * s * 0.5, r = s * (0.3 + rand() * 0.25);
    ctx.fillStyle = '#2f6322';
    ctx.beginPath();
    ctx.arc(bx + r * 0.1, by + r * 0.1, r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#4a8a33';
    ctx.beginPath();
    ctx.arc(bx, by, r * 0.9, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#6aa845';
    ctx.beginPath();
    ctx.arc(bx - r * 0.3, by - r * 0.3, r * 0.45, 0, TAU);
    ctx.fill();
  }
}

function stem(ctx, x0, y0, x1, y1, wdt) {
  ctx.strokeStyle = '#3f7a2a';
  ctx.lineWidth = wdt;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(x0 + (x1 - x0) * 0.2, (y0 + y1) / 2, x1, y1);
  ctx.stroke();
}

function tulip(ctx, x, y, s, colour) {
  stem(ctx, x, y, x + s * 0.05, y - s, Math.max(1.5, s * 0.07));
  ctx.fillStyle = '#4f9a3a';
  ctx.beginPath();
  ctx.ellipse(x - s * 0.12, y - s * 0.3, s * 0.08, s * 0.3, -0.35, 0, TAU);
  ctx.fill();
  const cx = x + s * 0.05, cy = y - s;
  const g = ctx.createLinearGradient(cx - s * 0.2, cy - s * 0.3, cx + s * 0.2, cy + s * 0.1);
  g.addColorStop(0, shade(colour, 0.35));
  g.addColorStop(1, shade(colour, -0.3));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.17, cy - s * 0.22);
  ctx.lineTo(cx - s * 0.06, cy - s * 0.1);
  ctx.lineTo(cx, cy - s * 0.26);
  ctx.lineTo(cx + s * 0.06, cy - s * 0.1);
  ctx.lineTo(cx + s * 0.17, cy - s * 0.22);
  ctx.quadraticCurveTo(cx + s * 0.2, cy + s * 0.12, cx, cy + s * 0.12);
  ctx.quadraticCurveTo(cx - s * 0.2, cy + s * 0.12, cx - s * 0.17, cy - s * 0.22);
  ctx.fill();
}

function lavender(ctx, x, y, s, rand) {
  for (let k = 0; k < 4; k++) {
    const tx = x + (k - 1.5) * s * 0.12 + (rand() - 0.5) * s * 0.06, ty = y - s * (0.8 + rand() * 0.3);
    stem(ctx, x, y, tx, ty + s * 0.3, Math.max(1, s * 0.035));
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#8a6bc7' : '#a98ae0';
      ctx.beginPath();
      ctx.ellipse(tx + (rand() - 0.5) * s * 0.04, ty + i * s * 0.055, s * 0.035, s * 0.05, 0, 0, TAU);
      ctx.fill();
    }
  }
}

function hollyhock(ctx, x, y, s, colour, rand) {
  stem(ctx, x, y, x, y - s, Math.max(2, s * 0.04));
  for (let i = 0; i < 6; i++) {
    const fy = y - s * (0.35 + i * 0.12);
    const side = i % 2 ? 1 : -1;
    drawFlower(ctx, x + side * s * 0.05, fy, s * (0.11 - i * 0.008), colour, 1, 5);
    if (rand() < 0.5) {
      ctx.fillStyle = '#4f9a3a';
      ctx.beginPath();
      ctx.ellipse(x - side * s * 0.08, fy + s * 0.04, s * 0.07, s * 0.04, side * 0.5, 0, TAU);
      ctx.fill();
    }
  }
}

function daisy(ctx, x, y, s) {
  stem(ctx, x, y, x, y - s, Math.max(1, s * 0.05));
  ctx.save();
  ctx.translate(x, y - s);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    ctx.fillStyle = i < 5 ? '#ffffff' : '#ece8dc';
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * s * 0.13, Math.sin(a) * s * 0.13, s * 0.11, s * 0.04, a, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#f2b632';
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.07, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function sunflower(ctx, x, y, s) {
  stem(ctx, x, y, x + s * 0.04, y - s, Math.max(2, s * 0.05));
  ctx.fillStyle = '#4f9a3a';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + side * s * 0.12, y - s * 0.45, s * 0.13, s * 0.06, side * 0.4, 0, TAU);
    ctx.fill();
  }
  ctx.save();
  ctx.translate(x + s * 0.04, y - s);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    ctx.fillStyle = i % 2 ? '#f5c542' : '#f0b52a';
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * s * 0.17, Math.sin(a) * s * 0.17, s * 0.12, s * 0.045, a, 0, TAU);
    ctx.fill();
  }
  const c = ctx.createRadialGradient(-s * 0.03, -s * 0.03, 0, 0, 0, s * 0.12);
  c.addColorStop(0, '#8a5a2a');
  c.addColorStop(1, '#4a2e14');
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.11, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function border(ctx, x0, x1, y, s, rand) {
  for (let x = x0; x < x1; x += s * 0.9) foliage(ctx, x + rand() * s * 0.3, y, s * 0.55, rand);
  for (let x = x0; x < x1; x += s * 0.32) {
    const k = rand();
    const px = x + (rand() - 0.5) * s * 0.2, py = y + (rand() - 0.3) * s * 0.25;
    if (k < 0.35) tulip(ctx, px, py, s * (0.55 + rand() * 0.25), FLOWER[Math.floor(rand() * 2) * 4]);
    else if (k < 0.55) lavender(ctx, px, py, s * 0.7, rand);
    else if (k < 0.85) daisy(ctx, px, py, s * (0.45 + rand() * 0.2));
    else drawFlower(ctx, px, py - s * 0.3, s * 0.14, FLOWER[Math.floor(rand() * FLOWER.length)], 1, 5);
  }
}

function wateringCan(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(25,50,15,0.35)';
  ctx.beginPath();
  ctx.ellipse(s * 0.1, s * 0.02, s * 0.62, s * 0.12, 0, 0, TAU);
  ctx.fill();
  const body = ctx.createLinearGradient(-s * 0.4, 0, s * 0.4, 0);
  body.addColorStop(0, '#d9e2e6');
  body.addColorStop(0.25, '#ffffff');
  body.addColorStop(0.45, '#a9b6bd');
  body.addColorStop(1, '#6d7b83');
  // Spout, then body, then handle.
  ctx.strokeStyle = '#8796a0';
  ctx.lineWidth = s * 0.07;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(s * 0.3, -s * 0.2);
  ctx.lineTo(s * 0.72, -s * 0.62);
  ctx.stroke();
  ctx.fillStyle = '#6d7b83';
  ctx.beginPath();
  ctx.ellipse(s * 0.74, -s * 0.65, s * 0.08, s * 0.05, -0.8, 0, TAU);
  ctx.fill();
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-s * 0.4, 0);
  ctx.lineTo(-s * 0.36, -s * 0.55);
  ctx.quadraticCurveTo(0, -s * 0.62, s * 0.36, -s * 0.55);
  ctx.lineTo(s * 0.4, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#7d8b93';
  ctx.lineWidth = s * 0.02;
  ctx.beginPath();
  ctx.moveTo(-s * 0.39, -s * 0.15);
  ctx.lineTo(s * 0.39, -s * 0.15);
  ctx.stroke();
  ctx.strokeStyle = '#9aa7ae';
  ctx.lineWidth = s * 0.06;
  ctx.beginPath();
  ctx.arc(-s * 0.05, -s * 0.62, s * 0.24, Math.PI, 0);
  ctx.stroke();
  ctx.restore();
}

function pot(ctx, x, y, s, rand) {
  foliage(ctx, x, y - s * 0.75, s * 0.5, rand);
  for (let i = 0; i < 3; i++) drawFlower(ctx, x + (i - 1) * s * 0.25, y - s * (0.95 + (i % 2) * 0.15), s * 0.13, FLOWER[(i * 2) % 6], 1, 6);
  ctx.fillStyle = 'rgba(25,50,15,0.35)';
  ctx.beginPath();
  ctx.ellipse(x + s * 0.06, y + s * 0.02, s * 0.42, s * 0.09, 0, 0, TAU);
  ctx.fill();
  const g = ctx.createLinearGradient(x - s * 0.35, 0, x + s * 0.35, 0);
  g.addColorStop(0, '#e0875a');
  g.addColorStop(0.3, '#f0a070');
  g.addColorStop(1, '#9c4f2c');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - s * 0.32, y - s * 0.62);
  ctx.lineTo(x + s * 0.32, y - s * 0.62);
  ctx.lineTo(x + s * 0.24, y);
  ctx.lineTo(x - s * 0.24, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c56a3e';
  ctx.fillRect(x - s * 0.36, y - s * 0.7, s * 0.72, s * 0.12);
  ctx.fillStyle = 'rgba(255,220,190,0.45)';
  ctx.fillRect(x - s * 0.36, y - s * 0.7, s * 0.72, s * 0.03);
}

/*
 * A garden gnome, standing at (x, y) on the lawn, s tall: boots, a blue
 * coat with a belt, a white beard over it, a round nose and rosy cheeks
 * under a tall red hat whose tip has flopped over. Glazed, as the real ones
 * are: a highlight down the lit (left) side of the hat and coat.
 */
function gnome(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  const u = s / 100; // drawn on a 100-unit-tall figure
  ctx.fillStyle = 'rgba(25,50,15,0.35)';
  ctx.beginPath();
  ctx.ellipse(6 * u, 0, 30 * u, 6 * u, 0, 0, TAU);
  ctx.fill();
  // Boots.
  ctx.fillStyle = '#4a2e1a';
  for (const bx of [-11, 10]) {
    ctx.beginPath();
    ctx.ellipse(bx * u, -3 * u, 10 * u, 5 * u, 0, 0, TAU);
    ctx.fill();
  }
  // The coat, a bell, lit from the left.
  const coat = ctx.createLinearGradient(-22 * u, 0, 22 * u, 0);
  coat.addColorStop(0, '#6f9ee0');
  coat.addColorStop(0.35, '#3a6fb5');
  coat.addColorStop(1, '#22457a');
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(-23 * u, -5 * u);
  ctx.quadraticCurveTo(-22 * u, -40 * u, -12 * u, -50 * u);
  ctx.lineTo(12 * u, -50 * u);
  ctx.quadraticCurveTo(22 * u, -40 * u, 23 * u, -5 * u);
  ctx.closePath();
  ctx.fill();
  // Belt and buckle.
  ctx.fillStyle = '#5a3a1c';
  ctx.fillRect(-21 * u, -24 * u, 42 * u, 6 * u);
  ctx.strokeStyle = '#f5c542';
  ctx.lineWidth = 2 * u;
  ctx.strokeRect(-4 * u, -25 * u, 8 * u, 8 * u);
  // Arms: sleeves down the sides, hands holding a little spade.
  ctx.fillStyle = '#2f5d9c';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 19 * u, -33 * u, 6 * u, 13 * u, side * -0.35, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = '#8a8f94';
  ctx.lineWidth = 2.2 * u;
  ctx.beginPath();
  ctx.moveTo(25 * u, -24 * u);
  ctx.lineTo(31 * u, -2 * u);
  ctx.stroke();
  ctx.fillStyle = '#b9c2c8';
  ctx.beginPath();
  ctx.ellipse(32 * u, -1 * u, 4 * u, 6 * u, -0.25, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#f0bf98';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * 23 * u, -23 * u, 4.5 * u, 0, TAU);
    ctx.fill();
  }
  // The beard, white with a grey shade on the far side.
  const beard = ctx.createLinearGradient(-14 * u, 0, 14 * u, 0);
  beard.addColorStop(0, '#ffffff');
  beard.addColorStop(0.6, '#f1efe8');
  beard.addColorStop(1, '#c9c4b8');
  ctx.fillStyle = beard;
  ctx.beginPath();
  ctx.moveTo(-15 * u, -58 * u);
  ctx.quadraticCurveTo(-17 * u, -36 * u, 0, -22 * u);
  ctx.quadraticCurveTo(17 * u, -36 * u, 15 * u, -58 * u);
  ctx.closePath();
  ctx.fill();
  // The face between beard and hat: cheeks, eyes, the round nose.
  ctx.fillStyle = '#f2c29b';
  ctx.beginPath();
  ctx.ellipse(0, -62 * u, 13 * u, 8 * u, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(232,87,122,0.45)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * 8 * u, -59 * u, 3.4 * u, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#2f3b1f';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * 5 * u, -64 * u, 1.6 * u, 0, TAU);
    ctx.fill();
  }
  const nose = ctx.createRadialGradient(-1.5 * u, -61.5 * u, 0.5 * u, 0, -60 * u, 5 * u);
  nose.addColorStop(0, '#ffd9c0');
  nose.addColorStop(1, '#e0896a');
  ctx.fillStyle = nose;
  ctx.beginPath();
  ctx.arc(0, -59.5 * u, 4.6 * u, 0, TAU);
  ctx.fill();
  // The hat: a tall cone, its tip flopped over to the right.
  const hat = ctx.createLinearGradient(-15 * u, 0, 15 * u, 0);
  hat.addColorStop(0, '#f2706a');
  hat.addColorStop(0.35, '#d23a3a');
  hat.addColorStop(1, '#8e1f22');
  ctx.fillStyle = hat;
  ctx.beginPath();
  ctx.moveTo(-16 * u, -66 * u);
  ctx.quadraticCurveTo(-12 * u, -88 * u, 2 * u, -100 * u);
  ctx.quadraticCurveTo(14 * u, -104 * u, 19 * u, -94 * u);
  ctx.quadraticCurveTo(10 * u, -92 * u, 9 * u, -84 * u);
  ctx.quadraticCurveTo(14 * u, -74 * u, 16 * u, -66 * u);
  ctx.quadraticCurveTo(0, -70 * u, -16 * u, -66 * u);
  ctx.closePath();
  ctx.fill();
  // The glaze: a highlight down the lit side of the hat and the coat.
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2 * u;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-10 * u, -70 * u);
  ctx.quadraticCurveTo(-7 * u, -86 * u, 0, -95 * u);
  ctx.moveTo(-17 * u, -10 * u);
  ctx.quadraticCurveTo(-17 * u, -34 * u, -11 * u, -45 * u);
  ctx.stroke();
  ctx.restore();
}

function paint(ctx, w, h) {
  const rand = rng(Math.round(w) * 7919 + Math.round(h));
  const portrait = h > w;
  const m = Math.min(w, h);
  const hy = h * (portrait ? 0.26 : 0.34); // the horizon
  sky(ctx, w, h, hy);
  const clouds = portrait ? 3 : 5;
  for (let i = 0; i < clouds; i++) cloud(ctx, w * (0.3 + (i / clouds) * 0.75 + rand() * 0.08), hy * (0.25 + rand() * 0.45), m * (0.05 + rand() * 0.03), rand);
  hills(ctx, w, h, hy - h * 0.02, h * 0.035, rand, '#a7cfbe', '#bcdcc8');
  const near = hills(ctx, w, h, hy + h * 0.025, h * 0.03, rand, '#8fbf72', '#79ad5c');
  for (let i = 0; i < 6; i++) {
    const tx = rand() * w;
    tree(ctx, tx, near(tx) + 4, m * (0.05 + rand() * 0.04), rand, '#4d8a3c', '#6fae55');
  }
  const hedgeTop = hy + h * 0.045, fenceBase = hy + h * 0.15;
  hedge(ctx, w, hedgeTop, fenceBase, rand);
  lawn(ctx, w, h, fenceBase - 2, rand);
  fence(ctx, w, fenceBase, h * 0.085);
  // The border along the fence: hollyhocks against it, the rest in front.
  for (let x = w * 0.04; x < w; x += w * (0.09 + rand() * 0.08)) hollyhock(ctx, x, fenceBase + 4, h * (0.12 + rand() * 0.04), FLOWER[[0, 2, 0, 4][Math.floor(rand() * 4)]], rand);
  border(ctx, -10, w + 10, fenceBase + h * 0.03, m * 0.09, rand);
  // The gnome stands back by the fence (the owner moved him there), in
  // front of the border so the flowers never hide his face, his boots
  // tucked into a clump of leaves.
  gnome(ctx, w * 0.17, fenceBase + h * 0.05, h * 0.1);
  foliage(ctx, w * 0.17 + h * 0.01, fenceBase + h * 0.062, m * 0.045, rand);
  // A path of stepping stones from the viewer toward the fence.
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const sy = h - t * (h - fenceBase) * 0.85;
    stone(ctx, w * 0.5 + Math.sin(t * 3.2) * w * 0.08, sy, m * (0.075 - t * 0.04), m * (0.03 - t * 0.014));
  }
  // A can, a pot and a sunflower stand on the lawn first, a little back,
  // so the foreground beds framing the bottom corners grow in front of
  // them, as they would in a garden (the owner, 2026-11-30: the can sat on
  // top of the flowers).
  sunflower(ctx, w * 0.93, h - m * 0.06, m * 0.32);
  wateringCan(ctx, w * 0.12, h - m * 0.1, m * 0.14);
  pot(ctx, w * 0.82, h - m * 0.08, m * 0.13, rand);
  border(ctx, -m * 0.05, w * (portrait ? 0.3 : 0.22), h + m * 0.02, m * 0.16, rand);
  border(ctx, w * (portrait ? 0.72 : 0.8), w + m * 0.05, h + m * 0.02, m * 0.16, rand);
  // A vignette, to keep the eye in the middle.
  const v = ctx.createRadialGradient(w / 2, h * 0.55, m * 0.35, w / 2, h * 0.55, Math.hypot(w, h) * 0.62);
  v.addColorStop(0, 'rgba(20,40,10,0)');
  v.addColorStop(1, 'rgba(20,40,10,0.28)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
}

// ---------------------------------------------------------------- the life

const POOL = 220;

export function createGarden(bg, life, fx) {
  const bctx = bg.getContext('2d');
  const lctx = life.getContext('2d');
  const fctx = fx.getContext('2d');
  let W = 0, H = 0;
  const p = Array.from({ length: POOL }, () => ({ live: 0, x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, s: 0, c: '', life: 0 }));
  let next = 0;
  let sweep = -1; // the finale's light sweep, 0..1, or -1
  let frameN = 0;
  let drawn = false;

  function resize() {
    W = innerWidth;
    H = innerHeight;
    const dpr = Math.min(2, devicePixelRatio || 1);
    bg.width = Math.round(W * dpr);
    bg.height = Math.round(H * dpr);
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint(bctx, W, H);
    fx.width = life.width = W;
    fx.height = life.height = H;
  }

  function spawn(x, y, vx, vy, s, c, life) {
    const q = p[next];
    next = (next + 1) % POOL;
    q.live = 1;
    q.x = x;
    q.y = y;
    q.vx = vx;
    q.vy = vy;
    q.a = Math.random() * TAU;
    q.va = (Math.random() - 0.5) * 8;
    q.s = s;
    q.c = c;
    q.life = life;
    q.age = 0;
  }

  /* Petals from a point on screen, in the found word's colour. */
  function burst(x, y, c, n = 14) {
    if (reduced) n = Math.min(n, 5);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = 60 + Math.random() * 160;
      spawn(x, y, Math.cos(a) * v, Math.sin(a) * v - 80, 4 + Math.random() * 4, i % 3 ? c : '#fff4c8', 1 + Math.random() * 0.6);
    }
  }

  /* The garden in bloom: petals rain across the whole screen, a light sweeps over. */
  function finale() {
    if (reduced) return;
    for (let i = 0; i < 140; i++) {
      spawn(Math.random() * W, -20 - Math.random() * H * 0.6, (Math.random() - 0.5) * 60, 40 + Math.random() * 80, 5 + Math.random() * 5, FLOWER[i % FLOWER.length], 4 + Math.random() * 2);
    }
    sweep = 0;
  }

  function creature(t, i) {
    // Slow looping paths over the whole garden, one per creature.
    const sp = [0.07, 0.05, 0.11][i];
    const x = W * (0.5 + 0.45 * Math.sin(t * sp * 1.3 + i * 2.1));
    const y = H * (0.45 + 0.35 * Math.sin(t * sp * 2.1 + i * 1.3)) + Math.sin(t * 3 + i) * 6;
    const dx = Math.cos(t * sp * 1.3 + i * 2.1);
    return [x, y, dx];
  }

  /* Seen from above: the wings fold toward the body as they beat. */
  function butterfly(x, y, dir, t, colour) {
    const flap = Math.abs(Math.sin(t * 11));
    const s = Math.max(9, Math.min(W, H) * 0.018);
    lctx.save();
    lctx.translate(x, y);
    lctx.rotate(dir * 0.35);
    for (const side of [-1, 1]) {
      lctx.save();
      lctx.scale(side * (0.18 + 0.82 * flap), 1);
      lctx.fillStyle = colour;
      lctx.beginPath();
      lctx.ellipse(s * 0.5, -s * 0.22, s * 0.5, s * 0.36, -0.5, 0, TAU);
      lctx.fill();
      lctx.fillStyle = shade(colour, -0.25);
      lctx.beginPath();
      lctx.ellipse(s * 0.36, s * 0.3, s * 0.3, s * 0.25, 0.5, 0, TAU);
      lctx.fill();
      lctx.fillStyle = shade(colour, 0.55);
      lctx.beginPath();
      lctx.arc(s * 0.62, -s * 0.3, s * 0.12, 0, TAU);
      lctx.fill();
      lctx.restore();
    }
    lctx.fillStyle = '#3a2a1a';
    lctx.beginPath();
    lctx.ellipse(0, 0, s * 0.09, s * 0.45, 0, 0, TAU);
    lctx.fill();
    lctx.restore();
  }

  function bee(x, y, t) {
    const s = Math.max(7, Math.min(W, H) * 0.012);
    lctx.save();
    lctx.translate(x, y);
    lctx.fillStyle = `rgba(255,255,255,${0.55 + 0.3 * Math.sin(t * 40)})`;
    lctx.beginPath();
    lctx.ellipse(-s * 0.2, -s * 0.7, s * 0.45, s * 0.3, -0.4, 0, TAU);
    lctx.ellipse(s * 0.3, -s * 0.7, s * 0.45, s * 0.3, 0.4, 0, TAU);
    lctx.fill();
    lctx.fillStyle = '#f5c542';
    lctx.beginPath();
    lctx.ellipse(0, 0, s, s * 0.65, 0, 0, TAU);
    lctx.fill();
    lctx.fillStyle = '#3a2a1a';
    lctx.fillRect(-s * 0.3, -s * 0.6, s * 0.22, s * 1.2);
    lctx.fillRect(s * 0.2, -s * 0.6, s * 0.22, s * 1.2);
    lctx.restore();
  }

  let last = 0;
  function frame(now) {
    const t = now / 1000;
    const dt = Math.min(0.05, last ? t - last : 0);
    last = t;
    frameN++;
    // Behind: the creatures, every other frame.
    if (!reduced && frameN % 2 === 0) {
      lctx.clearRect(0, 0, W, H);
      const [x0, y0, d0] = creature(t, 0);
      butterfly(x0, y0, d0, t, '#f08a4b');
      const [x1, y1, d1] = creature(t, 1);
      butterfly(x1, y1, d1, t + 0.4, '#a782d8');
      const [x2, y2] = creature(t, 2);
      bee(x2, y2, t);
    }
    // In front: petals and the sweep, only while there are any.
    let busy = sweep >= 0;
    for (const q of p) if (q.live) busy = true;
    if (!busy) {
      if (drawn) fctx.clearRect(0, 0, W, H);
      drawn = false;
      return;
    }
    fctx.clearRect(0, 0, W, H);
    drawn = true;
    for (const q of p) {
      if (!q.live) continue;
      q.age += dt;
      if (q.age >= q.life) {
        q.live = 0;
        continue;
      }
      q.vy += 120 * dt;
      q.vx *= 0.985;
      q.vy = Math.min(q.vy, 90);
      q.x += (q.vx + Math.sin(t * 2 + q.a) * 20) * dt;
      q.y += q.vy * dt;
      q.a += q.va * dt;
      fctx.globalAlpha = Math.min(1, (q.life - q.age) * 2);
      fctx.fillStyle = q.c;
      fctx.beginPath();
      fctx.ellipse(q.x, q.y, q.s, q.s * 0.55 * Math.abs(Math.cos(q.a)) + 0.6, q.a, 0, TAU);
      fctx.fill();
    }
    fctx.globalAlpha = 1;
    if (sweep >= 0) {
      sweep += dt / 1.4;
      if (sweep >= 1) sweep = -1;
      else {
        const x = -W * 0.4 + sweep * W * 1.8;
        const g = fctx.createLinearGradient(x - W * 0.2, 0, x + W * 0.2, H * 0.3);
        g.addColorStop(0, 'rgba(255,250,220,0)');
        g.addColorStop(0.5, 'rgba(255,250,220,0.35)');
        g.addColorStop(1, 'rgba(255,250,220,0)');
        fctx.fillStyle = g;
        fctx.fillRect(0, 0, W, H);
      }
    }
  }

  return { resize, burst, finale, frame };
}
