/*
 * intro.js — the three-second sting that plays when Ordhagen opens.
 *
 * The garden's promise, told once and without a word. A wooden planter box
 * of soil stands on the lawn in daylight, a picket fence and a hedge behind
 * it. A seed drops in from the sky and lands in the soil with a puff of
 * crumbs and a warm little glow; a sprout shoots up and unfurls two leaves; a
 * bud swells, shivers, and blooms into a big flower - lilac petals behind,
 * rose in front, a sun-gold heart. Then it keeps opening: the petals spread
 * past the edges of the screen and the heart becomes a window, and what is
 * behind the window is the start screen. Nothing in it is text, so it has
 * nothing to translate.
 *
 * THE START SCREEN IS UNDER IT. index.html loads this first in <body>, and
 * the page goes on building the start screen underneath while the sting
 * plays; the curtain's last move cuts a hole through itself from the
 * flower's heart, so the bloom opens onto a start screen that is already
 * there. The canvas positions itself (fixed, full screen, z-index 1000), so
 * it needs nothing from the stylesheet; a crash bar wants a z-index above
 * that to be read through the curtain.
 *
 * WHAT IT MAY NOT DO (hub CLAUDE.md §2, the sting's contract)
 *   - Cost anyone a board. It only ever plays at page load, over the start
 *     screen, and any tap or key skips straight to the hand-off.
 *   - Let the skipping press through. A key is swallowed in the capture
 *     phase on window - this script runs async from the top of <body>, long
 *     before the module graph, so its listener is registered first - because
 *     the press that skips must not also be the start screen's Escape (the
 *     way out to the arcade) or Enter. A tap lands on the curtain itself,
 *     which covers every button.
 *   - Delay the game. It is a curtain, not a gate: the module graph and the
 *     start screen boot underneath while it plays.
 *   - Play for someone who has asked for less motion: prefers-reduced-motion
 *     means the script does nothing at all.
 *
 * A classic script, self-contained, importing nothing: if anything in the
 * module graph fails, the curtain must still lift. Every frame runs inside a
 * try, a hard timeout removes the curtain whatever happens, and a failure
 * here leaves the game exactly as it was without it. The shape is
 * sugarflip's and starswing's js/intro.js.
 *
 * Canvas 2D, devicePixelRatio capped at 2. Rich at bake time, cheap at run
 * time (hub §2): the garden, the box and every painted part (petal, leaf,
 * bud, the flower's heart, a sparkle) are painted once per screen size into
 * offscreen canvases, lit from the upper left like the game. A frame only
 * places those, and everything in it is a pure function of the clock, so
 * nothing is allocated in the frame loop.
 */
(function () {
  'use strict';

  try {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  } catch (e) {
    /* No matchMedia: play it. */
  }

  // The palette, by DESIGN.md §2's names.
  var SKY = '#bfe6f5'; // sky, at the top ...
  var SKY_LOW = '#eef8e8'; // ... down to the horizon
  var LEAF = '#5f9e3a';
  var LEAF_DARK = '#3f7a2a';
  var LEAF_DEEP = '#24461a';
  var WOOD = '#b07a45';
  var WOOD_DARK = '#6e4524';
  var CREAM = '#fbf3dc';
  var ROSE = '#e8577a';
  var SUN = '#f5c542';
  var LILAC = '#a782d8';
  // The border's flowers: rose, sun, lilac, sky-blue, coral, mint, cream.
  var BORDER = [ROSE, SUN, LILAC, '#5aa9e6', '#f08a4b', '#4fbf94', CREAM];
  var HEDGE = ['#6aa84a', '#5a9a3e', '#4a8834', '#3a7029', '#2f5f22'];
  // Cloud puffs: x, y, radius, in units of the cloud's size.
  var PUFFS = [-1.0, 0.25, 0.55, -0.5, -0.12, 0.78, 0.15, -0.35, 0.95, 0.8, -0.05, 0.72, 1.35, 0.3, 0.46, 0.3, 0.3, 0.7, -0.45, 0.32, 0.6];
  var LIGHT = -2.356; // the light comes from the upper left (a canvas angle)

  // THE TIMELINE, in ms.
  var SEED_AT = 120; // a seed drops in from the sky ...
  var SEED_IN = 560; // ... and lands in the soil
  var STEM_AT = 600; // the sprout shoots up
  var STEM_END = 1120;
  var LEAF_L = 840; // the leaves unfurl, left then right
  var LEAF_R = 960;
  var LEAF_MS = 420;
  var BUD_AT = 1020; // the bud swells, and shivers at the end
  var BUD_END = 1400;
  var BACK_AT = 1400; // the lilac petals open ...
  var FRONT_AT = 1520; // ... then the rose ones and the heart
  var PETAL_MS = 560;
  var LAND = 2300; // the hand-off: the flower opens onto the start screen
  var LAND_MS = 700;
  var SKIP_MS = 340;

  var canvas = document.createElement('canvas');
  canvas.id = 'intro';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText =
    'position:fixed;left:0;top:0;width:100%;height:100%;z-index:1000;display:block;touch-action:none;cursor:pointer';
  var ctx = canvas.getContext('2d');
  if (!ctx) return;

  var W = 0;
  var H = 0;
  var dpr = 1;

  // The scene's geometry in CSS px, set from the screen (S is its short side).
  var S, cx, sy, soilY, fy, bw, gY, rc, p1x, p1y, p2x, p2y, p3x, p3y;
  // The baked layers, and the sizes the sprites are drawn at.
  var bg, petalA, petalB, maskW, maskK, leaf, bud, disc, spark;
  var PW, PH, LW, LH, BW, BH, SK;

  // One soft disc of warm light, for the motes, the seed's trail and its glow.
  var glow = document.createElement('canvas');
  glow.width = glow.height = 64;
  (function () {
    var g = glow.getContext('2d');
    if (!g) return;
    var r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,253,235,1)');
    r.addColorStop(0.3, 'rgba(255,240,170,0.55)');
    r.addColorStop(1, 'rgba(255,236,150,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
  })();

  function clamp01(x) {
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }
  function easeOut(x) {
    return 1 - Math.pow(1 - x, 3);
  }
  function easeIn(x) {
    return x * x * x;
  }
  // Overshoots a little and settles: leaves, bud and petals spring open.
  function easeBack(x) {
    var c = 1.7;
    return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
  }

  // mulberry32, reseeded on every bake: the garden is the same garden each time.
  var seed = 7;
  function rnd() {
    seed = (seed + 0x6d2b79f5) | 0;
    var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // k > 1 paints a sprite finer than the screen, for the parts the hand-off
  // blows up to many times their size.
  function layer(w, h, k) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w * dpr * (k || 1)));
    c.height = Math.max(1, Math.ceil(h * dpr * (k || 1)));
    c.getContext('2d').scale(c.width / w, c.height / h);
    return c;
  }

  function disk(c, x, y, r) {
    c.beginPath();
    c.arc(x, y, r, 0, 6.2832);
    c.fill();
  }
  function oval(c, x, y, rx, ry, rot) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, rot || 0, 0, 6.2832);
    c.fill();
  }

  function layout() {
    S = Math.min(W * 1.12, H); // a little larger than the width on a tall phone
    cx = W / 2;
    // The picture is about 0.86 S tall, petal tips to the box's foot; on a
    // tall screen it sits a touch below the middle, under more sky.
    var top = Math.max(0.04 * S, (H - 0.86 * S) * 0.56);
    fy = top + 0.21 * S; // the flower's heart
    sy = fy + 0.4 * S; // the soil line, behind the box's front rim
    soilY = sy - 0.02 * S; // the crown of the soil, where the seed lands
    bw = Math.min(0.76 * S, W - 48);
    gY = sy - 0.05 * S; // where the lawn meets the fence
    rc = 0.056 * S; // the heart's radius
    // The stem: a gentle S from the soil to just under the heart.
    p1x = cx - 0.075 * S;
    p1y = soilY - 0.13 * S;
    p2x = cx + 0.07 * S;
    p2y = fy + 0.2 * S;
    p3x = cx + 0.012 * S;
    p3y = fy + 0.03 * S;
  }

  /* ---- the bake: everything that does not move, painted once per size ---- */

  function cloud(b, x, y, s) {
    var i;
    b.fillStyle = 'rgba(150,186,206,0.32)'; // the shaded underside, to the lower right
    for (i = 0; i < PUFFS.length; i += 3) disk(b, x + (PUFFS[i] + 0.07) * s, y + (PUFFS[i + 1] + 0.15) * s, PUFFS[i + 2] * s);
    b.fillStyle = 'rgba(255,255,255,0.96)';
    for (i = 0; i < PUFFS.length; i += 3) disk(b, x + PUFFS[i] * s, y + PUFFS[i + 1] * s, PUFFS[i + 2] * s);
  }

  function hillY(x, y0, amp, f, ph) {
    return y0 + Math.sin((x / S) * f + ph) * amp * S + Math.sin((x / S) * f * 2.7 + ph * 3) * amp * 0.35 * S;
  }
  function hill(b, y0, amp, f, ph, c0, c1) {
    var g = b.createLinearGradient(0, y0 - amp * S, 0, gY);
    g.addColorStop(0, c0);
    g.addColorStop(1, c1);
    b.fillStyle = g;
    b.beginPath();
    b.moveTo(0, gY);
    for (var x = 0; x <= W + 8; x += 8) b.lineTo(x, hillY(x, y0, amp, f, ph));
    b.lineTo(W + 8, gY);
    b.closePath();
    b.fill();
  }

  function tree(b, x, y, s) {
    b.fillStyle = WOOD_DARK;
    b.fillRect(x - s * 0.12, y - s * 0.9, s * 0.24, s * 0.9);
    b.fillStyle = '#4f8a3e';
    disk(b, x + s * 0.12, y - s * 1.25, s * 0.62);
    b.fillStyle = '#6aa553';
    disk(b, x - s * 0.04, y - s * 1.38, s * 0.55);
    b.fillStyle = 'rgba(200,235,160,0.55)';
    disk(b, x - s * 0.2, y - s * 1.58, s * 0.22);
  }

  function picketPath(b, x, top, pw) {
    b.beginPath();
    b.moveTo(x, gY + 0.004 * S);
    b.lineTo(x, top + 0.02 * S);
    b.lineTo(x + pw / 2, top);
    b.lineTo(x + pw, top + 0.02 * S);
    b.lineTo(x + pw, gY + 0.004 * S);
    b.closePath();
  }

  function tinyFlower(b, x, y, r, col) {
    b.fillStyle = col;
    for (var k = 0; k < 5; k++) disk(b, x + Math.cos(k * 1.2566) * r, y + Math.sin(k * 1.2566) * r * 0.8, r * 0.72);
    b.fillStyle = col === SUN ? '#c98a1c' : '#fff1a8';
    disk(b, x, y, r * 0.5);
    b.fillStyle = 'rgba(255,255,255,0.45)';
    disk(b, x - r * 0.55, y - r * 0.55, r * 0.32);
  }

  function tuft(b, x, y, s, light) {
    b.strokeStyle = light ? 'rgba(165,216,112,0.8)' : 'rgba(46,92,28,0.6)';
    b.lineWidth = Math.max(1, s * 0.16);
    b.lineCap = 'round';
    b.beginPath();
    b.moveTo(x - s * 0.3, y);
    b.quadraticCurveTo(x - s * 0.35, y - s * 0.5, x - s * 0.62, y - s);
    b.moveTo(x, y);
    b.quadraticCurveTo(x + s * 0.05, y - s * 0.6, x + s * 0.1, y - s * 1.25);
    b.moveTo(x + s * 0.3, y);
    b.quadraticCurveTo(x + s * 0.35, y - s * 0.5, x + s * 0.66, y - s * 0.9);
    b.stroke();
  }

  function daisy(b, x, y, r) {
    b.fillStyle = 'rgba(30,70,20,0.25)';
    oval(b, x + r * 0.3, y + r * 0.35, r * 1.2, r * 0.5);
    b.fillStyle = '#ffffff';
    for (var k = 0; k < 8; k++) oval(b, x + Math.cos(k * 0.785) * r * 0.7, y + Math.sin(k * 0.785) * r * 0.4, r * 0.42, r * 0.2, k * 0.785);
    b.fillStyle = SUN;
    oval(b, x, y, r * 0.3, r * 0.22);
  }

  // Wavy grain across a board, clipped to it.
  function grain(b, x, y, w, h, n) {
    b.save();
    b.beginPath();
    b.rect(x, y, w, h);
    b.clip();
    b.strokeStyle = WOOD_DARK;
    b.lineWidth = Math.max(1, 0.0028 * S);
    for (var j = 0; j < n; j++) {
      var yy = y + ((j + 0.5) / n) * h + (rnd() - 0.5) * h * 0.08;
      var ph = rnd() * 6.28;
      var a = (0.002 + rnd() * 0.004) * S;
      b.globalAlpha = 0.14 + rnd() * 0.2;
      b.beginPath();
      b.moveTo(x, yy);
      for (var xx = x; xx <= x + w + 6; xx += 6) {
        b.lineTo(xx, yy + Math.sin((xx / S) * 9 + ph) * a + Math.sin((xx / S) * 23 + ph * 2) * a * 0.4);
      }
      b.stroke();
    }
    b.restore();
  }
  function vgrain(b, x, y, w, h, n) {
    b.strokeStyle = WOOD_DARK;
    b.lineWidth = Math.max(1, 0.0025 * S);
    for (var j = 0; j < n; j++) {
      var xx = x + ((j + 0.5) / n) * w;
      b.globalAlpha = 0.16 + rnd() * 0.16;
      b.beginPath();
      b.moveTo(xx, y);
      b.quadraticCurveTo(xx + (rnd() - 0.5) * w * 0.3, y + h / 2, xx, y + h);
      b.stroke();
    }
    b.globalAlpha = 1;
  }
  function knot(b, x, y, r) {
    b.strokeStyle = WOOD_DARK;
    b.lineWidth = Math.max(1, 0.0025 * S);
    for (var k = 3; k > 0; k--) {
      b.globalAlpha = 0.16 + 0.12 * (3 - k);
      b.beginPath();
      b.ellipse(x, y, r * k * 0.9, r * k * 0.34, 0, 0, 6.2832);
      b.stroke();
    }
    b.globalAlpha = 0.55;
    b.fillStyle = WOOD_DARK;
    oval(b, x, y, r * 0.7, r * 0.28);
    b.globalAlpha = 1;
  }
  function nail(b, x, y) {
    var r = 0.0065 * S;
    b.fillStyle = 'rgba(40,20,5,0.4)';
    disk(b, x + r * 0.4, y + r * 0.45, r);
    b.fillStyle = '#6d6862';
    disk(b, x, y, r);
    b.fillStyle = '#aaa49b';
    disk(b, x - r * 0.15, y - r * 0.15, r * 0.7);
    b.fillStyle = '#f2ede3';
    disk(b, x - r * 0.38, y - r * 0.38, r * 0.28);
  }

  // The planter: soil inside a wooden box, front-on and a touch from above.
  function planter(b) {
    var x0 = cx - bw / 2;
    var x1 = cx + bw / 2;
    var post = 0.05 * S;
    var backT = sy - 0.054 * S; // the back board's top edge
    var rimT = sy + 0.008 * S; // the front rim's lit top face ...
    var rimF = sy + 0.022 * S; // ... and its front edge
    var faceT = sy + 0.046 * S; // the front planks ...
    var foot = sy + 0.23 * S; // ... down to the lawn
    var mid = (faceT + foot) / 2;
    var g, i, x, y;

    // Its shadow, thrown down and to the right.
    b.save();
    b.translate(cx + 0.08 * S, foot + 0.004 * S);
    b.scale(1, 0.16);
    g = b.createRadialGradient(0, 0, 0, 0, 0, bw * 0.68);
    g.addColorStop(0, 'rgba(24,52,14,0.5)');
    g.addColorStop(0.6, 'rgba(24,52,14,0.24)');
    g.addColorStop(1, 'rgba(24,52,14,0)');
    b.fillStyle = g;
    b.fillRect(-bw, -bw, 2 * bw, 2 * bw);
    b.restore();

    // The inside: the back and side walls in their own shade, the rim's top
    // edges lit all the way round.
    g = b.createLinearGradient(0, backT, 0, rimT);
    g.addColorStop(0, '#80522e');
    g.addColorStop(1, '#4a2d16');
    b.fillStyle = g;
    b.beginPath();
    b.moveTo(x0 + 0.03 * S, backT);
    b.lineTo(x1 - 0.03 * S, backT);
    b.lineTo(x1, rimT);
    b.lineTo(x0, rimT);
    b.closePath();
    b.fill();
    b.strokeStyle = '#d6a46d';
    b.lineWidth = 0.011 * S;
    b.lineJoin = 'round';
    b.beginPath();
    b.moveTo(x0 - 0.006 * S, rimT);
    b.lineTo(x0 + 0.03 * S, backT);
    b.lineTo(x1 - 0.03 * S, backT);
    b.lineTo(x1 + 0.006 * S, rimT);
    b.stroke();

    // The soil, mounded a little in the middle.
    b.save();
    b.beginPath();
    b.moveTo(x0 + 0.022 * S, sy - 0.006 * S);
    b.quadraticCurveTo(cx, sy - 0.036 * S, x1 - 0.022 * S, sy - 0.006 * S);
    b.lineTo(x1 - 0.004 * S, rimT + 0.006 * S);
    b.lineTo(x0 + 0.004 * S, rimT + 0.006 * S);
    b.closePath();
    g = b.createLinearGradient(0, soilY - 0.01 * S, 0, rimT);
    g.addColorStop(0, '#6f4a2c');
    g.addColorStop(1, '#3a2415');
    b.fillStyle = g;
    b.fill();
    b.clip();
    var n = Math.round((bw / S) * 240);
    for (i = 0; i < n; i++) {
      x = x0 + rnd() * bw;
      y = soilY - 0.012 * S + rnd() * 0.05 * S;
      b.fillStyle = rnd() < 0.55 ? 'rgba(150,104,66,0.55)' : 'rgba(28,16,8,0.5)';
      oval(b, x, y, (0.002 + rnd() * 0.004) * S, (0.0015 + rnd() * 0.0025) * S);
    }
    for (i = 0; i < 7; i++) {
      x = x0 + 0.06 * S + rnd() * (bw - 0.12 * S);
      if (Math.abs(x - cx) < 0.06 * S) x += 0.12 * S; // keep the seed's spot clear
      y = sy - 0.008 * S + rnd() * 0.016 * S;
      var pr = (0.006 + rnd() * 0.005) * S;
      b.fillStyle = 'rgba(20,10,4,0.45)';
      oval(b, x + pr * 0.3, y + pr * 0.35, pr, pr * 0.62);
      b.fillStyle = '#b9ab94';
      oval(b, x, y, pr, pr * 0.62);
      b.fillStyle = 'rgba(255,250,235,0.75)';
      oval(b, x - pr * 0.35, y - pr * 0.25, pr * 0.38, pr * 0.2);
    }
    b.restore();

    // The front rim: a lit top face over a front edge.
    b.fillStyle = '#dcaa72';
    b.fillRect(x0 - 0.014 * S, rimT, bw + 0.028 * S, rimF - rimT);
    b.fillStyle = 'rgba(255,238,205,0.8)';
    b.fillRect(x0 - 0.014 * S, rimT, bw + 0.028 * S, Math.max(1, 0.003 * S));
    g = b.createLinearGradient(0, rimF, 0, faceT);
    g.addColorStop(0, '#bb8452');
    g.addColorStop(1, '#93603a');
    b.fillStyle = g;
    b.fillRect(x0 - 0.014 * S, rimF, bw + 0.028 * S, faceT - rimF);
    grain(b, x0 - 0.014 * S, rimF, bw + 0.028 * S, faceT - rimF, 3);

    // The front: two planks between two corner posts.
    g = b.createLinearGradient(0, faceT, 0, foot);
    g.addColorStop(0, '#c48c56');
    g.addColorStop(0.5, WOOD);
    g.addColorStop(1, '#94613a');
    b.fillStyle = g;
    b.fillRect(x0, faceT, bw, foot - faceT);
    grain(b, x0 + post, faceT, bw - 2 * post, mid - faceT, 9);
    grain(b, x0 + post, mid, bw - 2 * post, foot - mid, 9);
    knot(b, x0 + bw * 0.3, faceT + (mid - faceT) * 0.55, 0.012 * S);
    knot(b, x0 + bw * 0.68, mid + (foot - mid) * 0.45, 0.01 * S);
    b.fillStyle = '#5a361a';
    b.fillRect(x0, mid - 0.003 * S, bw, 0.005 * S);
    b.fillStyle = 'rgba(255,225,180,0.4)';
    b.fillRect(x0, mid + 0.002 * S, bw, Math.max(1, 0.002 * S));
    for (i = 0; i < 2; i++) {
      x = i ? x1 - post : x0;
      g = b.createLinearGradient(x, 0, x + post, 0);
      g.addColorStop(0, i ? '#ab7541' : '#d29c64');
      g.addColorStop(1, i ? '#7c5030' : '#b07a45');
      b.fillStyle = g;
      b.fillRect(x, faceT, post, foot - faceT);
      vgrain(b, x, faceT, post, foot - faceT, 4);
      b.fillStyle = 'rgba(255,232,195,0.55)';
      b.fillRect(x, faceT, Math.max(1, 0.003 * S), foot - faceT);
      b.fillStyle = 'rgba(60,30,10,0.5)';
      b.fillRect(x + post - Math.max(1, 0.004 * S), faceT, Math.max(1, 0.004 * S), foot - faceT);
      nail(b, x + post / 2, faceT + 0.024 * S);
      nail(b, x + post / 2, mid - 0.022 * S);
      nail(b, x + post / 2, mid + 0.024 * S);
      nail(b, x + post / 2, foot - 0.024 * S);
    }
    // The rim's shadow on the planks, and the light falling from the left.
    b.fillStyle = 'rgba(60,30,10,0.4)';
    b.fillRect(x0, faceT, bw, 0.007 * S);
    g = b.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, 'rgba(255,236,200,0.16)');
    g.addColorStop(0.45, 'rgba(255,236,200,0)');
    g.addColorStop(1, 'rgba(50,25,5,0.2)');
    b.fillStyle = g;
    b.fillRect(x0 - 0.014 * S, rimT, bw + 0.028 * S, foot - rimT);
    b.fillStyle = 'rgba(40,22,8,0.6)';
    b.fillRect(x0, foot - 0.004 * S, bw, 0.004 * S);
    // Grass grown up against its foot.
    for (x = x0 - 0.03 * S; x < x1 + 0.03 * S; x += 0.022 * S) {
      tuft(b, x + rnd() * 0.012 * S, foot + 0.006 * S + rnd() * 0.006 * S, (0.016 + rnd() * 0.012) * S, rnd() < 0.5);
    }
  }

  function paintGarden(b) {
    var g, i, x, y, n;
    var hillTop = gY - 0.3 * S;
    var hedgeY = gY - 0.19 * S;
    var fenceY = gY - 0.115 * S;

    // The sky, warmest in the upper left where the sun is.
    g = b.createLinearGradient(0, 0, 0, gY);
    g.addColorStop(0, SKY);
    g.addColorStop(1, SKY_LOW);
    b.fillStyle = g;
    b.fillRect(0, 0, W, H);
    g = b.createRadialGradient(0.06 * W, 0, 0, 0.06 * W, 0, 0.95 * Math.max(W, H));
    g.addColorStop(0, 'rgba(255,251,226,0.8)');
    g.addColorStop(0.3, 'rgba(255,246,205,0.25)');
    g.addColorStop(1, 'rgba(255,246,205,0)');
    b.fillStyle = g;
    b.fillRect(0, 0, W, H);
    cloud(b, 0.2 * W, Math.min(hillTop - 0.12 * S, 0.14 * H), 0.075 * S);
    cloud(b, 0.82 * W, Math.min(hillTop - 0.2 * S, 0.24 * H), 0.06 * S);
    cloud(b, 0.6 * W, Math.min(hillTop - 0.28 * S, 0.06 * H), 0.04 * S);

    // Hills, the far ones paler, and a few trees on the near ones.
    hill(b, hillTop + 0.03 * S, 0.035, 3.1, 0.6, '#c3e2bd', '#a9d3a2');
    hill(b, hillTop + 0.1 * S, 0.03, 2.3, 2.1, '#9fcf8b', '#7fb86c');
    for (i = 0; i < 9; i++) {
      x = (i + 0.3 + rnd() * 0.4) * (W / 9);
      tree(b, x, hillY(x, hillTop + 0.1 * S, 0.03, 2.3, 2.1) + 0.012 * S, (0.022 + rnd() * 0.012) * S);
    }

    // The hedge: a bumpy top, leaf clusters lit above and shaded below.
    b.save();
    b.beginPath();
    b.moveTo(-10, gY);
    b.lineTo(-10, hedgeY + 0.02 * S);
    var step = 0.07 * S;
    for (x = -10; x < W + step; x += step) {
      b.quadraticCurveTo(x + step / 2, hedgeY - 0.02 * S - rnd() * 0.022 * S, x + step, hedgeY + rnd() * 0.012 * S);
    }
    b.lineTo(W + step, gY);
    b.closePath();
    b.fillStyle = LEAF_DARK;
    b.fill();
    b.clip();
    n = Math.round((W / S) * 420);
    for (i = 0; i < n; i++) {
      x = rnd() * W;
      y = hedgeY - 0.04 * S + rnd() * (gY - hedgeY + 0.04 * S);
      var d = (y - hedgeY) / (gY - hedgeY);
      b.fillStyle = HEDGE[Math.max(0, Math.min(4, Math.floor(d * 3 + rnd() * 2.2)))];
      var r = (0.007 + rnd() * 0.011) * S;
      oval(b, x, y, r, r * 0.72, rnd() * 3);
    }
    g = b.createLinearGradient(0, hedgeY - 0.05 * S, 0, gY);
    g.addColorStop(0, 'rgba(255,250,210,0.14)');
    g.addColorStop(1, 'rgba(20,45,12,0.4)');
    b.fillStyle = g;
    b.fillRect(0, hedgeY - 0.05 * S, W, gY - hedgeY + 0.05 * S);
    b.restore();

    // The white picket fence, each picket throwing its shadow on the hedge.
    var pw = 0.034 * S;
    var pitch = 0.056 * S;
    var px0 = cx - pw / 2 - Math.ceil(cx / pitch) * pitch;
    b.fillStyle = 'rgba(18,44,12,0.3)';
    for (x = px0; x < W; x += pitch) {
      b.save();
      b.translate(0.011 * S, 0.007 * S);
      picketPath(b, x, fenceY, pw);
      b.fill();
      b.restore();
    }
    b.fillStyle = '#e9dfc4';
    b.fillRect(0, gY - 0.09 * S, W, 0.016 * S);
    b.fillRect(0, gY - 0.042 * S, W, 0.016 * S);
    b.fillStyle = 'rgba(110,90,50,0.35)';
    b.fillRect(0, gY - 0.076 * S, W, Math.max(1, 0.003 * S));
    b.fillRect(0, gY - 0.028 * S, W, Math.max(1, 0.003 * S));
    for (x = px0; x < W; x += pitch) {
      picketPath(b, x, fenceY, pw);
      g = b.createLinearGradient(x, 0, x + pw, 0);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.5, CREAM);
      g.addColorStop(1, '#d4c6a2');
      b.fillStyle = g;
      b.fill();
      b.strokeStyle = 'rgba(120,100,60,0.35)';
      b.lineWidth = 1;
      b.stroke();
    }

    // The lawn, mown in stripes that run away towards the fence.
    g = b.createLinearGradient(0, gY, 0, H);
    g.addColorStop(0, '#8cc45f');
    g.addColorStop(Math.min(1, (0.3 * S) / Math.max(1, H - gY)), LEAF);
    g.addColorStop(1, '#4b8a2d');
    b.fillStyle = g;
    b.fillRect(0, gY, W, H - gY);
    b.save();
    b.beginPath();
    b.rect(0, gY, W, H - gY);
    b.clip();
    b.fillStyle = 'rgba(255,255,225,0.07)';
    var vy = gY - 0.7 * S;
    var sw = 0.17 * S;
    for (i = -14; i < 14; i += 2) {
      b.beginPath();
      b.moveTo(cx, vy);
      b.lineTo(cx + (i - 0.5) * sw * ((H - vy) / (sy + 0.23 * S - vy)), H);
      b.lineTo(cx + (i + 0.5) * sw * ((H - vy) / (sy + 0.23 * S - vy)), H);
      b.closePath();
      b.fill();
    }
    b.restore();
    n = Math.round(((W * (H - gY)) / (S * S)) * 110);
    for (i = 0; i < n; i++) {
      y = gY + 0.02 * S + rnd() * (H - gY);
      var dep = Math.min(1, (y - gY) / (0.5 * S));
      tuft(b, rnd() * W, y, (0.006 + 0.012 * dep) * S, rnd() < 0.5);
    }
    n = Math.round(((W * (H - gY)) / (S * S)) * 16);
    for (i = 0; i < n; i++) {
      y = gY + 0.04 * S + rnd() * (H - gY);
      daisy(b, rnd() * W, y, (0.006 + 0.01 * Math.min(1, (y - gY) / (0.5 * S))) * S);
    }

    // The flower border along the foot of the fence.
    for (x = -0.03 * S; x < W + 0.05 * S; x += 0.045 * S) {
      var mx = x + rnd() * 0.02 * S;
      var mr = (0.03 + rnd() * 0.014) * S;
      b.fillStyle = rnd() < 0.5 ? '#4b8a30' : '#5a993a';
      oval(b, mx, gY + 0.004 * S, mr, mr * 0.62);
      b.fillStyle = 'rgba(160,210,110,0.55)';
      oval(b, mx - mr * 0.3, gY - mr * 0.22, mr * 0.45, mr * 0.2);
    }
    n = Math.round((W / S) * 70);
    for (i = 0; i < n; i++) {
      tinyFlower(b, rnd() * W, gY - 0.016 * S + rnd() * 0.022 * S, (0.005 + rnd() * 0.004) * S, BORDER[i % BORDER.length]);
    }

    planter(b);

    // Sunbeams from the upper left over everything, and a soft edge to the picture.
    var sx = 0.06 * W;
    var sY = -0.04 * H;
    var L = 1.6 * Math.max(W, H);
    g = b.createRadialGradient(sx, sY, 0, sx, sY, L);
    g.addColorStop(0, 'rgba(255,250,220,0.15)');
    g.addColorStop(1, 'rgba(255,250,220,0)');
    b.fillStyle = g;
    for (i = 0; i < 5; i++) {
      var a = 0.45 + i * 0.2 + rnd() * 0.05;
      var spread = 0.035 + rnd() * 0.03;
      b.beginPath();
      b.moveTo(sx, sY);
      b.lineTo(sx + Math.cos(a - spread) * L, sY + Math.sin(a - spread) * L);
      b.lineTo(sx + Math.cos(a + spread) * L, sY + Math.sin(a + spread) * L);
      b.closePath();
      b.fill();
    }
    g = b.createRadialGradient(W * 0.45, H * 0.42, 0.35 * Math.hypot(W, H), W * 0.45, H * 0.42, 0.75 * Math.hypot(W, H));
    g.addColorStop(0, 'rgba(36,70,26,0)');
    g.addColorStop(1, 'rgba(36,70,26,0.28)');
    b.fillStyle = g;
    b.fillRect(0, 0, W, H);
  }

  // A petal, pointing up, its base at the bottom middle; the tip is scalloped.
  function petalPath(p, w, h) {
    p.beginPath();
    p.moveTo(w * 0.5, h);
    p.bezierCurveTo(w * 0.12, h * 0.78, -w * 0.02, h * 0.3, w * 0.16, h * 0.08);
    p.quadraticCurveTo(w * 0.24, -h * 0.005, w * 0.36, h * 0.045);
    p.quadraticCurveTo(w * 0.5, -h * 0.03, w * 0.64, h * 0.045);
    p.quadraticCurveTo(w * 0.76, -h * 0.005, w * 0.84, h * 0.08);
    p.bezierCurveTo(w * 1.02, h * 0.3, w * 0.88, h * 0.78, w * 0.5, h);
    p.closePath();
  }
  function paintPetal(base, mid, tip, vein) {
    var c = layer(PW, PH, 2);
    var p = c.getContext('2d');
    var g, i, f;
    petalPath(p, PW, PH);
    g = p.createLinearGradient(0, PH, 0, 0);
    g.addColorStop(0, base);
    g.addColorStop(0.45, mid);
    g.addColorStop(1, tip);
    p.fillStyle = g;
    p.fill();
    p.save();
    p.clip();
    g = p.createLinearGradient(0, 0, PW, 0);
    g.addColorStop(0, 'rgba(255,255,255,0.3)');
    g.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.14)');
    p.fillStyle = g;
    p.fillRect(0, 0, PW, PH);
    p.strokeStyle = vein;
    p.lineCap = 'round';
    p.lineWidth = PW * 0.022;
    for (i = 0; i < 7; i++) {
      f = (i - 3) / 3;
      p.globalAlpha = 0.3 - Math.abs(f) * 0.1;
      p.beginPath();
      p.moveTo(PW * 0.5, PH);
      p.quadraticCurveTo(PW * (0.5 + f * 0.16), PH * 0.55, PW * (0.5 + f * 0.3), PH * (0.1 + Math.abs(f) * 0.08));
      p.stroke();
    }
    p.globalAlpha = 0.35;
    p.strokeStyle = '#ffffff';
    p.lineWidth = PW * 0.05;
    p.beginPath();
    p.moveTo(PW * 0.46, PH * 0.92);
    p.quadraticCurveTo(PW * 0.42, PH * 0.5, PW * 0.46, PH * 0.12);
    p.stroke();
    p.restore();
    p.globalAlpha = 0.5;
    p.strokeStyle = vein;
    p.lineWidth = Math.max(1, PW * 0.02);
    petalPath(p, PW, PH);
    p.stroke();
    return c;
  }
  function paintMask(col) {
    var c = layer(PW, PH, 2);
    var p = c.getContext('2d');
    petalPath(p, PW, PH);
    p.fillStyle = col;
    p.fill();
    return c;
  }

  function leafPath(p, w, h) {
    p.beginPath();
    p.moveTo(w * 0.5, h);
    p.bezierCurveTo(w * 1.08, h * 0.72, w * 0.92, h * 0.22, w * 0.5, 0);
    p.bezierCurveTo(w * 0.08, h * 0.22, -w * 0.08, h * 0.72, w * 0.5, h);
    p.closePath();
  }
  function paintLeaf() {
    var c = layer(LW, LH);
    var p = c.getContext('2d');
    var g, i, y;
    leafPath(p, LW, LH);
    g = p.createLinearGradient(0, 0, LW, 0);
    g.addColorStop(0, '#94cf5e');
    g.addColorStop(0.5, LEAF);
    g.addColorStop(1, LEAF_DARK);
    p.fillStyle = g;
    p.fill();
    p.save();
    p.clip();
    // The half past the midrib is turned away from the light.
    p.fillStyle = 'rgba(30,60,15,0.2)';
    p.beginPath();
    p.moveTo(LW * 0.5, LH);
    p.quadraticCurveTo(LW * 0.46, LH * 0.5, LW * 0.5, 0);
    p.lineTo(LW, 0);
    p.lineTo(LW, LH);
    p.closePath();
    p.fill();
    p.strokeStyle = '#c4e796';
    p.lineCap = 'round';
    p.globalAlpha = 0.8;
    p.lineWidth = LW * 0.04;
    p.beginPath();
    p.moveTo(LW * 0.5, LH);
    p.quadraticCurveTo(LW * 0.46, LH * 0.5, LW * 0.5, LH * 0.04);
    p.stroke();
    p.globalAlpha = 0.45;
    p.lineWidth = LW * 0.022;
    for (i = 1; i <= 5; i++) {
      y = LH * (0.88 - i * 0.14);
      p.beginPath();
      p.moveTo(LW * 0.48, y);
      p.quadraticCurveTo(LW * 0.3, y - LH * 0.03, LW * 0.13, y - LH * 0.09);
      p.moveTo(LW * 0.48, y);
      p.quadraticCurveTo(LW * 0.66, y - LH * 0.03, LW * 0.86, y - LH * 0.09);
      p.stroke();
    }
    p.restore();
    p.globalAlpha = 0.6;
    p.strokeStyle = LEAF_DEEP;
    p.lineWidth = Math.max(1, LW * 0.025);
    leafPath(p, LW, LH);
    p.stroke();
    return c;
  }

  function paintBud() {
    var c = layer(BW, BH);
    var p = c.getContext('2d');
    var g;
    // The rose petals, wrapped tight, lit from the upper left.
    p.beginPath();
    p.moveTo(BW * 0.5, BH * 0.92);
    p.bezierCurveTo(BW * 1.02, BH * 0.7, BW * 0.86, BH * 0.1, BW * 0.5, BH * 0.02);
    p.bezierCurveTo(BW * 0.14, BH * 0.1, -BW * 0.02, BH * 0.7, BW * 0.5, BH * 0.92);
    p.closePath();
    g = p.createRadialGradient(BW * 0.34, BH * 0.3, 0, BW * 0.5, BH * 0.5, BH * 0.6);
    g.addColorStop(0, '#fcc6d2');
    g.addColorStop(0.45, ROSE);
    g.addColorStop(1, '#9a2441');
    p.fillStyle = g;
    p.fill();
    // The furl: petal edges spiralling round.
    p.strokeStyle = 'rgba(120,20,50,0.45)';
    p.lineWidth = BW * 0.045;
    p.lineCap = 'round';
    p.beginPath();
    p.moveTo(BW * 0.22, BH * 0.46);
    p.quadraticCurveTo(BW * 0.55, BH * 0.2, BW * 0.74, BH * 0.5);
    p.moveTo(BW * 0.5, BH * 0.06);
    p.quadraticCurveTo(BW * 0.64, BH * 0.3, BW * 0.44, BH * 0.56);
    p.stroke();
    // The sepals cupping it.
    g = p.createLinearGradient(0, 0, BW, 0);
    g.addColorStop(0, '#8cc95a');
    g.addColorStop(1, LEAF_DARK);
    p.fillStyle = g;
    p.strokeStyle = 'rgba(36,70,26,0.6)';
    p.lineWidth = Math.max(1, BW * 0.025);
    p.beginPath();
    p.moveTo(BW * 0.5, BH);
    p.quadraticCurveTo(0, BH * 0.78, BW * 0.1, BH * 0.36);
    p.quadraticCurveTo(BW * 0.34, BH * 0.64, BW * 0.5, BH);
    p.moveTo(BW * 0.5, BH);
    p.quadraticCurveTo(BW, BH * 0.78, BW * 0.9, BH * 0.36);
    p.quadraticCurveTo(BW * 0.66, BH * 0.64, BW * 0.5, BH);
    p.fill();
    p.stroke();
    p.beginPath();
    p.moveTo(BW * 0.5, BH);
    p.quadraticCurveTo(BW * 0.2, BH * 0.64, BW * 0.5, BH * 0.42);
    p.quadraticCurveTo(BW * 0.8, BH * 0.64, BW * 0.5, BH);
    p.fill();
    p.stroke();
    p.fillStyle = LEAF_DARK;
    oval(p, BW * 0.5, BH * 0.93, BW * 0.18, BH * 0.07);
    return c;
  }

  function paintDisc() {
    var d = 2 * rc;
    var c = layer(d, d, 3);
    var p = c.getContext('2d');
    var g, k, r, a, x, y, s;
    var n = 120;
    g = p.createRadialGradient(rc * 0.72, rc * 0.66, rc * 0.05, rc, rc, rc);
    g.addColorStop(0, '#ffe58a');
    g.addColorStop(0.6, SUN);
    g.addColorStop(1, '#c4861a');
    p.fillStyle = g;
    disk(p, rc, rc, rc * 0.97);
    // The seeds, in the sunflower's own spiral.
    for (k = 1; k < n; k++) {
      r = rc * 0.84 * Math.sqrt(k / n);
      a = k * 2.39996;
      x = rc + Math.cos(a) * r;
      y = rc + Math.sin(a) * r;
      s = rc * (0.03 + 0.035 * Math.sqrt(k / n));
      p.fillStyle = 'rgba(140,85,10,0.55)';
      disk(p, x + s * 0.25, y + s * 0.25, s);
      p.fillStyle = 'rgba(255,242,175,0.75)';
      disk(p, x - s * 0.3, y - s * 0.3, s * 0.45);
    }
    p.strokeStyle = 'rgba(150,95,15,0.8)';
    p.lineWidth = rc * 0.07;
    p.beginPath();
    p.arc(rc, rc, rc * 0.93, 0, 6.2832);
    p.stroke();
    p.fillStyle = 'rgba(255,255,255,0.32)';
    oval(p, rc * 0.62, rc * 0.55, rc * 0.32, rc * 0.18, -0.7);
    return c;
  }

  function paintSpark() {
    var c = layer(SK, SK);
    var p = c.getContext('2d');
    var h = SK / 2;
    var g = p.createRadialGradient(h, h, 0, h, h, h);
    g.addColorStop(0, 'rgba(255,248,200,0.9)');
    g.addColorStop(0.25, 'rgba(255,230,140,0.35)');
    g.addColorStop(1, 'rgba(255,230,140,0)');
    p.fillStyle = g;
    p.fillRect(0, 0, SK, SK);
    p.fillStyle = '#fffdf2';
    p.beginPath();
    p.moveTo(h, 0);
    p.quadraticCurveTo(h, h, SK, h);
    p.quadraticCurveTo(h, h, h, SK);
    p.quadraticCurveTo(h, h, 0, h);
    p.quadraticCurveTo(h, h, h, 0);
    p.fill();
    return c;
  }

  function bake() {
    seed = 7;
    bg = layer(W, H);
    paintGarden(bg.getContext('2d'));
    PW = 0.11 * S;
    PH = 0.2 * S;
    petalA = paintPetal('#6f4aa8', LILAC, '#dccaf4', '#55348a'); // lilac, behind
    petalB = paintPetal('#b02c4c', ROSE, '#fcb8c8', '#8a2240'); // rose, in front
    maskW = paintMask('#ffffff');
    maskK = paintMask('#000000');
    LW = 0.075 * S;
    LH = 0.16 * S;
    leaf = paintLeaf();
    BW = 0.064 * S;
    BH = 0.105 * S;
    bud = paintBud();
    disc = paintDisc();
    SK = 0.08 * S;
    spark = paintSpark();
  }

  function size() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, window.innerWidth);
    H = Math.max(1, window.innerHeight);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    layout();
    bake();
  }

  /* ---- the frame: places the baked parts, a pure function of the clock ---- */

  // A point on the stem at u (0 the soil, 1 the tip), with the sway: BX, BY.
  var BX = 0;
  var BY = 0;
  var sway = 0;
  function stemAt(u) {
    var v = 1 - u;
    var a = v * v * v;
    var b = 3 * v * v * u;
    var c = 3 * v * u * u;
    var d = u * u * u;
    BX = a * cx + b * p1x + c * p2x + d * p3x + sway * u * u;
    BY = a * soilY + b * p1y + c * p2y + d * p3y;
  }

  function motes(tt, alpha) {
    for (var i = 0; i < 16; i++) {
      var sp = 1 + (i % 4) * 0.35;
      var mx = (((i * 0.618034 + tt * 0.000018 * sp) % 1) * 1.1 - 0.05) * W;
      var my = ((((i * 0.381966 + 0.07 - tt * 0.00004 * sp) % 1) + 1) % 1) * H;
      mx += Math.sin(tt * 0.0017 * sp + i * 2.1) * 0.02 * S;
      var r = (0.007 + 0.004 * (i % 3)) * S;
      ctx.globalAlpha = alpha * (0.45 + 0.35 * Math.sin(tt * 0.005 + i * 1.7));
      ctx.drawImage(glow, mx - 2 * r, my - 2 * r, 4 * r, 4 * r);
    }
    ctx.globalAlpha = 1;
  }

  function seedShape(x, y, r, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = 'rgba(30,20,10,0.35)';
    oval(ctx, r * 0.12, r * 0.12, r * 0.64, r * 1.02);
    ctx.fillStyle = '#3b2a1c';
    oval(ctx, 0, 0, r * 0.6, r);
    ctx.fillStyle = '#eadfc4';
    for (var k = -1; k <= 1; k++) oval(ctx, k * r * 0.27, r * 0.06, r * 0.07, r * 0.78, k * 0.12);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    oval(ctx, -r * 0.24, -r * 0.42, r * 0.14, r * 0.26, 0.3);
    ctx.restore();
  }

  function seedFall(tt) {
    var i, x, y, p, q, r;
    if (tt < SEED_AT) return;
    var y0 = -0.06 * S;
    var R = 0.03 * S;
    if (tt < SEED_IN + 180) {
      p = clamp01((tt - SEED_AT) / (SEED_IN - SEED_AT));
      q = clamp01((tt - SEED_IN) / 180);
      // A short trail of light behind it ...
      for (i = 4; i > 0; i--) {
        var pp = p - i * 0.05;
        if (pp < 0) continue;
        ctx.globalAlpha = 0.55 * (1 - i / 5) * (1 - q);
        r = R * (1.3 - i * 0.15);
        x = cx + Math.sin(pp * 4) * 0.03 * S * (1 - pp);
        y = y0 + (soilY - y0) * pp * pp;
        ctx.drawImage(glow, x - r * 2, y - r * 2, r * 4, r * 4);
      }
      ctx.globalAlpha = 1;
      // ... and the seed, tumbling down, then sinking into the soil.
      x = cx + Math.sin(p * 4) * 0.03 * S * (1 - p);
      y = y0 + (soilY - y0) * p * p + q * 0.01 * S;
      if (q < 1) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1 - q, 1 - q);
        seedShape(0, 0, R, (1 - p) * 5 + 0.4);
        ctx.restore();
      }
    }
    if (tt < SEED_IN) return;
    // The little mound it leaves ...
    var m = easeOut(clamp01((tt - SEED_IN) / 160));
    ctx.fillStyle = '#4e321d';
    oval(ctx, cx, soilY + 0.003 * S, 0.034 * S * m, 0.011 * S * m);
    ctx.fillStyle = '#7d5636';
    oval(ctx, cx - 0.006 * S, soilY - 0.002 * S, 0.022 * S * m, 0.005 * S * m);
    q = clamp01((tt - SEED_IN) / 420);
    if (q >= 1) return;
    // ... a warm pulse of light, and crumbs thrown up and falling back.
    ctx.globalAlpha = 0.75 * (1 - q);
    r = (0.06 + 0.24 * easeOut(q)) * S;
    ctx.drawImage(glow, cx - r, soilY - r, 2 * r, 2 * r);
    for (i = 0; i < 10; i++) {
      var ang = -1.5708 + (i - 4.5) * 0.3;
      var v = (0.07 + 0.025 * (i % 3)) * S;
      x = cx + Math.cos(ang) * v * q * 1.4;
      y = soilY + Math.sin(ang) * v * q * 1.6 + 0.13 * S * q * q;
      ctx.globalAlpha = 1 - q;
      ctx.fillStyle = i % 2 ? '#7d5636' : '#4e321d';
      disk(ctx, x, y, 0.0075 * S * (1 - 0.4 * q));
    }
    ctx.globalAlpha = 1;
  }

  function stem(g) {
    var N = 22;
    var k, u0, u1, w, ax, ay, o;
    ctx.lineCap = 'round';
    for (var pass = 0; pass < 3; pass++) {
      ctx.strokeStyle = pass === 0 ? LEAF_DEEP : pass === 1 ? LEAF_DARK : '#a2d870';
      ctx.globalAlpha = pass === 2 ? 0.8 : 1;
      for (k = 0; k < N && k / N < g; k++) {
        u0 = k / N;
        u1 = Math.min((k + 1) / N, g);
        w = (0.024 - 0.01 * u0) * S;
        stemAt(u0);
        ax = BX;
        ay = BY;
        stemAt(u1);
        ctx.lineWidth = pass === 0 ? w + Math.max(1.5, 0.005 * S) : pass === 1 ? w : w * 0.28;
        o = pass === 2 ? -w * 0.22 : 0;
        ctx.beginPath();
        ctx.moveTo(ax + o, ay);
        ctx.lineTo(BX + o, BY);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function leafAt(u, side, at, g, tt) {
    if (tt <= at || g < u) return;
    var k = easeBack(clamp01((tt - at) / LEAF_MS));
    stemAt(u + 0.03);
    var qx = BX;
    var qy = BY;
    stemAt(u);
    var ang = Math.atan2(qy - BY, qx - BX) + 1.5708;
    ctx.save();
    ctx.translate(BX, BY);
    ctx.rotate(ang + side * (0.12 + 0.98 * k + Math.sin(tt * 0.003 + u * 9) * 0.03));
    // The left leaf is the right one mirrored, so both keep their lit edge up.
    ctx.scale((side < 0 ? -1 : 1) * (0.2 + 0.8 * k), 0.3 + 0.7 * k);
    ctx.drawImage(leaf, -LW / 2, -LH, LW, LH);
    ctx.restore();
  }

  // One ring of eight petals round (x, y). e is how far they have opened:
  // shut, they point up in a cup, like the bud they came from.
  function ring(spr, x, y, off, e, len, wid, z, spin, shadow) {
    var L = (0.4 + 0.6 * e) * len;
    var Wd = (0.45 + 0.55 * e) * wid;
    var r0 = rc * 0.3 * e;
    for (var i = 0; i < 8; i++) {
      var d = ((i + off) / 8) * 6.2832;
      if (d > 3.1416) d -= 6.2832;
      var ang = -1.5708 + d * (0.12 + 0.88 * e) + spin;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(z, z);
      if (shadow) ctx.translate(0.008 * S, 0.012 * S);
      ctx.rotate(ang + 1.5708);
      ctx.translate(0, -r0);
      if (shadow) {
        ctx.globalAlpha = 0.22 * clamp01(e);
        ctx.drawImage(maskK, -Wd / 2, -L, Wd, L);
      } else {
        ctx.drawImage(spr, -Wd / 2, -L, Wd, L);
        // Lit where it faces the upper left, shaded where it turns away.
        var lit = Math.cos(ang - LIGHT);
        ctx.globalAlpha = lit > 0 ? 0.3 * lit : -0.26 * lit;
        ctx.drawImage(lit > 0 ? maskW : maskK, -Wd / 2, -L, Wd, L);
      }
      ctx.restore();
    }
  }

  function sparkles(x, y, tt, alpha) {
    for (var i = 0; i < 9; i++) {
      var p = (tt - (FRONT_AT + 180 + i * 50)) / 460;
      if (p <= 0 || p >= 1) continue;
      var s = Math.sin(Math.PI * p) * SK * (0.6 + 0.4 * (i % 2));
      var a = i * 0.7 + 0.4;
      var r = (0.2 + 0.05 * (i % 3) + 0.04 * p) * S;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x + Math.cos(a) * r, y + Math.sin(a) * r);
      ctx.rotate(p * 1.2);
      ctx.drawImage(spark, -s / 2, -s / 2, s, s);
      ctx.restore();
    }
  }

  var t0 = 0;
  var landAt = LAND;
  var landMs = LAND_MS;
  var done = false;
  var raf = 0;

  function finish() {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', size);
    if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    bg = petalA = petalB = maskW = maskK = leaf = bud = disc = spark = null; // let the bake go
  }

  function skip() {
    var now = t0 ? performance.now() - t0 : 0;
    if (now >= landAt) return;
    landAt = now;
    landMs = SKIP_MS;
  }

  function onKey(e) {
    // Skip, and let the press go no further: see the header.
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) skip();
  }

  function frame(now) {
    if (done) return;
    try {
      if (!t0) t0 = now;
      var t = now - t0;
      var land = clamp01((t - landAt) / landMs);
      if (land >= 1) {
        finish();
        return;
      }
      var tt = Math.min(t, landAt); // the story stops where a skip cut it

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      if (t < 220) {
        // The garden fades up out of the cream of the page.
        ctx.fillStyle = CREAM;
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = t / 220;
      }
      ctx.drawImage(bg, 0, 0, W, H);
      ctx.globalAlpha = 1;
      motes(tt, 1 - land);
      seedFall(tt);

      // The sprout, its leaves, and where its head is.
      var g = easeOut(clamp01((tt - STEM_AT) / (STEM_END - STEM_AT)));
      sway = Math.sin(tt * 0.0024) * 0.012 * S * g;
      if (g > 0) {
        stem(g);
        leafAt(0.3, -1, LEAF_L, g, tt);
        leafAt(0.52, 1, LEAF_R, g, tt);
      }
      stemAt(Math.max(0, g - 0.03));
      var qx = BX;
      var qy = BY;
      stemAt(g);
      var tipX = BX;
      var tipY = BY;
      var hx = tipX;
      var hy = tipY - 0.03 * S;

      // The bud: a nub on the growing tip, then it swells, shivers, and opens.
      if (g > 0.08 && tt < BACK_AT + 220) {
        var bs = 0.3 + 0.7 * easeBack(clamp01((tt - BUD_AT) / (BUD_END - BUD_AT)));
        var tilt = g > 0.05 ? Math.atan2(tipY - qy, tipX - qx) + 1.5708 : 0;
        if (tt > BUD_END - 150) tilt += Math.sin(tt * 0.08) * 0.08;
        ctx.save();
        ctx.globalAlpha = 1 - clamp01((tt - BACK_AT) / 220);
        ctx.translate(tipX, tipY + 0.004 * S);
        ctx.rotate(tilt);
        ctx.scale(bs, bs);
        ctx.drawImage(bud, -BW / 2, -BH * 0.95, BW, BH);
        ctx.restore();
      }

      // The flower. In the hand-off it grows past the screen and its heart
      // becomes the window.
      var z = 1;
      var spin = 0;
      if (land > 0) {
        var far = Math.max(Math.hypot(hx, hy), Math.hypot(W - hx, hy), Math.hypot(hx, H - hy), Math.hypot(W - hx, H - hy));
        z = 1 + (far / (rc * 0.9) - 1) * easeIn(land);
        spin = easeIn(land) * 0.5;
      }
      var breathe = 1 + 0.015 * Math.sin(tt * 0.007) * clamp01((tt - FRONT_AT - PETAL_MS) / 200);
      var eB = easeBack(clamp01((tt - BACK_AT) / PETAL_MS));
      var eF = easeBack(clamp01((tt - FRONT_AT) / PETAL_MS));
      if (eB > 0) ring(petalA, hx, hy, 0.5, eB, 0.205 * S, 0.112 * S, z * breathe, spin, false);
      if (eF > 0) {
        ring(petalB, hx, hy, 0, eF, 0.17 * S, 0.098 * S, z * breathe, spin, true);
        ring(petalB, hx, hy, 0, eF, 0.17 * S, 0.098 * S, z * breathe, spin, false);
      }
      var cs = easeBack(clamp01((tt - FRONT_AT - 60) / 380)) * z;
      if (cs > 0) {
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = '#3a1020';
        disk(ctx, hx + 0.006 * S * cs, hy + 0.009 * S * cs, rc * cs * 1.02);
        ctx.globalAlpha = 1;
        ctx.drawImage(disc, hx - rc * cs, hy - rc * cs, 2 * rc * cs, 2 * rc * cs);
      }
      sparkles(hx, hy, tt, 1 - clamp01(land * 2.5));

      if (land > 0) {
        ctx.globalCompositeOperation = 'destination-out';
        // The heart melts into the window first, then the window grows.
        disk(ctx, hx, hy, rc * z * 0.9 * easeOut(clamp01(land * 4)));
        ctx.globalCompositeOperation = 'source-over';
      }
    } catch (err) {
      finish();
      return;
    }
    raf = requestAnimationFrame(frame);
  }

  function start() {
    size();
    window.addEventListener('resize', size);
    window.addEventListener('keydown', onKey, true);
    canvas.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      skip();
    });
    document.body.appendChild(canvas);
    raf = requestAnimationFrame(frame);
    // Whatever happens to the frame loop, the curtain does not outstay this.
    setTimeout(finish, 6000);
  }

  // Loaded from the top of <body>, so the body exists even though the rest
  // of the page may not have been parsed yet.
  try {
    start();
  } catch (e) {
    finish();
  }
})();
