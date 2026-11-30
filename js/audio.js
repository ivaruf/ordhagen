/*
 * audio.js — the two buses, the mute, the garden's six cues and its loop.
 *
 * Every sound is recorded instruments played by raea: tools/audio/cues.tsx
 * and music-garden.tsx, rendered and cut into audio/*.m4a by
 * tools/audio/build.sh (whose header says how). All of it is raea, cues
 * included: the owner's call for this game. The band is a cottage garden's,
 * harp, vibraphone, marimba, hand chimes and a low alto recorder, all VCSL
 * (CC0), and nothing bright (tools/audio/kit.ts says why). This file only
 * loads and plays them, one file per cue and a playbackRate where a cue
 * varies, never a file per pitch:
 *
 *   pick    the first letter touched: one soft knock of wood. It fires on
 *           nearly every touch, so it is the quietest thing here, and two
 *           touches closer than PICK_GAP make one tick.
 *   found   a word found: the harp rolls up to F and a vibraphone and a hand
 *           chime ring it out. Each find of a board lifts it a step up F's
 *           pentatonic scale (F G A C D F), so the finds climb like a tune
 *           over the loop and start the climb again after the octave.
 *   miss    a selection that spells nothing: two soft wooden notes stepping
 *           down, A to F. Kind, never a buzzer.
 *   hint    a word's first letter pulses: the vibraphone glints up and a
 *           hand chime hangs on top.
 *   done    the whole board found: a garden fanfare on harp, marimba,
 *           vibraphone and chimes, landing on a big F. The music ducks
 *           under it.
 *   start   a new board appears: a harp scattering seeds up F pentatonic.
 *   music-garden   an 80 s loop on the MUSIC bus, in three parts (recorder,
 *           then marimba and vibraphone, then the recorder again), slow and
 *           soft enough to sit under an hour of play.
 *
 * The cues' balance against each other is baked in (tools/audio/encode.mjs
 * LEVEL, measured: done 2 dB over found, start 3 under, hint 5, miss 6, pick
 * about 20), so the per-cue trims below stay at 1.
 *
 * The graph is   source → per-cue gain → sfxBus ┐
 *                source → track gain → duck → musicBus ┴→ master → out
 * Everything but the BufferSource is built once, so a cue allocates only the
 * one node WebAudio insists on per playback (a source cannot be restarted).
 *
 * Levels and mute persist under the hub's names (§2 "Two volumes", §6):
 * `ordhagen.vol.music.v1`, `ordhagen.vol.sfx.v1`, `ordhagen.mute.v1`, every
 * access in try/catch, anything but a finite number in 0–1 ignored. The slider
 * sets the bus gain itself; mute is master gain, so unmuting gives the mix
 * back. Moving a slider lifts the mute and is heard (hub §2): SFX climbs the
 * found chime, MUSIC brings the loop in for a moment.
 *
 * The AudioContext is created lazily on the first gesture and resumed then
 * (iOS will not start one otherwise): audio.unlock() does it, and so does any
 * touch, click or key, in case a caller forgets. Files load at that moment; a
 * cue asked for before its file has decoded, or whose file failed, is simply
 * silent — failures are a console.warn, never a rejection the crash bar would
 * see.
 *
 * The engine is sugarflip/js/audio.js (itself starswing's and geometry_pong's);
 * the cues, the scale and the API (DESIGN.md §5) are Ordhagen's own.
 */

const SLUG = 'ordhagen'; // these keys can never be renamed once shipped (hub §6)
const KEYS = { music: `${SLUG}.vol.music.v1`, sfx: `${SLUG}.vol.sfx.v1` };
const MUTE_KEY = `${SLUG}.mute.v1`;
// Resolved against this module, so the files are found wherever the page is.
const BASE = new URL('../audio/', import.meta.url);

const semis = (n) => Math.pow(2, n / 12);
// The found chime's climb: F pentatonic up an octave, then round again.
const STEPS = [0, 2, 4, 7, 9, 12].map(semis);

// Per-cue trims over the authored balance (see the header): 1 on purpose.
const CUES = { pick: 1, found: 1, miss: 1, hint: 1, done: 1, start: 1 };
const MUSIC = { file: 'music-garden', loop: 80 };
// The loop is levelled on its own to -18 LUFS (tools/audio/encode.mjs); this
// sits it 10 dB under the found chime's loudest moment at equal sliders, so
// it stays a backdrop and every find is heard over it.
const MUSIC_TRIM = 0.32;
const DUCK = 0.45; // the music under the fanfare, as a fraction
const DONE_HOLD = 3.5; // seconds the music stays down under `done`
const FADE_IN = 2;
const FADE_OUT = 1.2;
// Audio-clock throttles (seconds): a shaky double touch is one tick, and a
// slider drag is a tune, not a smear.
const PICK_GAP = 0.06;
const AUDITION_GAP = 0.15;

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    const v = raw == null ? NaN : Number(raw);
    if (Number.isFinite(v) && v >= 0 && v <= 1) return v;
  } catch {
    /* the default stands */
  }
  return fallback;
}

function save(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    /* not kept; this visit still has it */
  }
}

const levels = { music: load(KEYS.music, 0.7), sfx: load(KEYS.sfx, 0.8) };
let muted = false;
try {
  muted = localStorage.getItem(MUTE_KEY) === 'true';
} catch {
  /* audible */
}

let ctx = null, master = null, sfxBus = null, musicBus = null, duck = null;
const cueGain = {}; // name → GainNode, built once
const buffers = {}; // name → AudioBuffer once decoded, null if it failed
const loading = {}; // name → Promise<AudioBuffer|null>, never rejects

let wanted = false; // the game asked for music
let previewing = false; // a MUSIC slider drag is auditioning it
let previewTimer = 0;
let track = null; // { source, gain } of the loop that is playing, if any
let lastPick = -1;
let lastAudition = -1;
let auditionStep = 0;

/* Callback and promise forms both, for older Safari's decodeAudioData. */
function decode(data) {
  return new Promise((resolve, reject) => {
    const p = ctx.decodeAudioData(data, resolve, reject);
    if (p && typeof p.then === 'function') p.then(resolve, reject);
  });
}

function fetchBuffer(name) {
  if (!loading[name]) {
    loading[name] = fetch(new URL(`${name}.m4a`, BASE))
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
      })
      .then(decode)
      .then((b) => (buffers[name] = b))
      .catch((err) => {
        // Missing sound is a quieter game, not a broken one.
        console.warn(`audio: "${name}" unavailable`, err);
        return (buffers[name] = null);
      });
  }
  return loading[name];
}

function ensure() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return true;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  try {
    ctx = new AC();
    master = ctx.createGain();
    sfxBus = ctx.createGain();
    musicBus = ctx.createGain();
    duck = ctx.createGain();
    duck.connect(musicBus);
    sfxBus.connect(master);
    musicBus.connect(master);
    master.connect(ctx.destination);
    for (const name in CUES) {
      cueGain[name] = ctx.createGain();
      cueGain[name].gain.value = CUES[name];
      cueGain[name].connect(sfxBus);
    }
    apply();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  } catch {
    ctx = null;
    return false;
  }
  for (const name in CUES) fetchBuffer(name);
  fetchBuffer(MUSIC.file);
  if (wanted) startMusic();
  return true;
}

function apply() {
  if (!ctx) return;
  master.gain.value = muted ? 0 : 1;
  sfxBus.gain.value = levels.sfx;
  musicBus.gain.value = levels.music;
}

/* Glide a param rather than jump it, so a drag or a mute never clicks. */
function glide(param, value) {
  const now = ctx.currentTime;
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.setTargetAtTime(value, now, 0.03);
}

// The first touch, click or key anywhere unlocks audio. touchend and click
// are there for older iOS, which only unlocks inside those.
for (const type of ['pointerdown', 'touchend', 'click', 'keydown']) {
  addEventListener(type, () => ensure(), { capture: true, passive: true });
}

function play(name, rate = 1) {
  if (!ctx || muted) return;
  const buffer = buffers[name];
  if (!buffer) return; // not decoded yet, failed, or no such cue: silence
  try {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    src.connect(cueGain[name]);
    src.start();
  } catch {
    /* a cue that cannot play is skipped */
  }
}

/* Dip the music under a moment that matters, then let it come back. */
function duckMusic(hold) {
  if (!track) return;
  const g = duck.gain, now = ctx.currentTime;
  g.cancelScheduledValues(now);
  g.setValueAtTime(g.value, now);
  g.linearRampToValueAtTime(DUCK, now + 0.08);
  g.setValueAtTime(DUCK, now + hold);
  g.linearRampToValueAtTime(1, now + hold + 1.2);
}

// Some decoders keep the AAC encoder's priming silence at the front of the
// buffer; loop from the first real sample so the seam does not gap (hub §9).
function firstSound(buffer) {
  const data = buffer.getChannelData(0);
  const limit = Math.min(data.length, buffer.sampleRate * 0.2);
  for (let i = 0; i < limit; i++) if (Math.abs(data[i]) > 1e-4) return i / buffer.sampleRate;
  return 0;
}

function startMusic() {
  if (!ctx || track) return;
  const buffer = buffers[MUSIC.file];
  if (buffer === undefined) {
    // Still loading: try again once it lands, if it is still wanted then.
    fetchBuffer(MUSIC.file).then(() => {
      if ((wanted || previewing) && buffers[MUSIC.file]) startMusic();
    });
    return;
  }
  if (!buffer) return;
  try {
    const start = firstSound(buffer);
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = start;
    source.loopEnd = Math.min(buffer.duration, start + MUSIC.loop);
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(MUSIC_TRIM, now + FADE_IN);
    source.connect(gain);
    gain.connect(duck);
    source.start(now, start);
    track = { source, gain };
  } catch {
    track = null;
  }
}

function stopMusic(seconds = FADE_OUT) {
  if (!track) return;
  const { source, gain } = track;
  track = null;
  try {
    const now = ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + seconds);
    source.stop(now + seconds + 0.05);
  } catch {
    /* already stopped */
  }
}

export const audio = {
  /* Call on any user gesture: creates or resumes the context and starts loading. */
  unlock() {
    ensure();
  },
  /*
   * A cue by name: pick | found | miss | hint | done | start. For `found`,
   * opts.n is how many words of this board are found, counting this one, and
   * lifts the chime that many steps up the scale (1 plays it as written).
   */
  cue(name, opts) {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    if (name === 'pick') {
      if (now - lastPick < PICK_GAP) return;
      lastPick = now;
    }
    const n = Math.max(1, (opts && opts.n) | 0);
    play(name, name === 'found' ? STEPS[(n - 1) % STEPS.length] : 1);
    if (name === 'done') duckMusic(DONE_HOLD);
  },
  /* The garden loop on the MUSIC bus, faded in and out. */
  music(on) {
    wanted = !!on;
    if (wanted) startMusic();
    else if (!previewing) stopMusic();
  },
  isMuted: () => muted,
  setMuted(m) {
    muted = !!m;
    save(MUTE_KEY, muted);
    if (ctx) glide(master.gain, muted ? 0 : 1);
  },
  level: (bus) => levels[bus],
  /* A slider moved: store it, lift the mute, and let it be heard. */
  setLevel(bus, v) {
    if (!(bus in levels) || !Number.isFinite(v)) return;
    levels[bus] = Math.min(1, Math.max(0, v));
    save(KEYS[bus], levels[bus]);
    if (muted) audio.setMuted(false);
    if (!ensure()) return;
    glide(bus === 'sfx' ? sfxBus.gain : musicBus.gain, levels[bus]);
    if (bus === 'sfx') {
      // Throttled on the audio clock, not a game clock (hub §2): a drag
      // climbs the found chime up its scale.
      if (ctx.currentTime - lastAudition > AUDITION_GAP) {
        lastAudition = ctx.currentTime;
        play('found', STEPS[auditionStep++ % STEPS.length]);
      }
    } else {
      // MUSIC: the loop may be off while the menu is open, so a drag brings
      // it in and lets it fade a moment after the drag ends.
      previewing = true;
      startMusic();
      clearTimeout(previewTimer);
      previewTimer = setTimeout(() => {
        previewing = false;
        if (!wanted) stopMusic();
      }, 1500);
    }
  },
};
