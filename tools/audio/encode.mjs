// Turns raea's two takes into Ordhagen's shipped audio/*.m4a. cues.tsx and music-garden.tsx beside this file are the
// source of truth; the .m4a files are outputs, so re-render rather than edit them. build.sh runs the whole thing:
//
//   sh tools/audio/build.sh
//
// which renders out/cues.wav and out/music-garden.wav with raea and then runs `node encode.mjs out`.
//
// WHY TWO PATHS
//   Cues layer (a pick, a found word and the last word's fanfare can land in one second), so their relative loudness
//   is a design decision, made here in LEVEL. They go through the hub's tools/audio/encode-oneshots.mjs, which trims,
//   applies ONE gain to the whole set and encodes mono. Music is the opposite: it is levelled on its own and kept
//   stereo, and its level against the cues is set at runtime (MUSIC_TRIM in js/audio.js), not baked in here.
//
// THE CUES
//   raea masters a render to one loudness, so the six cues are one render (cues.tsx), cue i starting at i × SLOT
//   seconds in the order of CUES. Each is cut out here at its LEVEL, the dB that lands its loudest 400 ms where it
//   belongs against `found` (measured on the render, 2026-11-30): `done` a shade over it, `start`, `hint` and `miss`
//   under it, and `pick`, which fires on nearly every touch, far under. Every cue gets 0.1 s of silence in front,
//   because the hub tool finds a take's start as the end of the silence it opens with, and a cue that starts on its
//   first sample would be cut at its first gap. A cue in MAX is also cut to that many seconds with a short fade.
//
// THE LOOP
//   music-garden.tsx plays its LOOP-second loop twice from time 0. We keep exactly the second pass: it already
//   carries the first pass's strings and reverb, so when it wraps back to its own start the tails are there and the
//   seam does not gap. It is levelled to its LUFS, unless that would put a peak over peakDb. No fade at the seam
//   (sugarflip has a 6 ms one): the second pass's last sample runs straight on into its first, so a fade would only
//   put a dip in the music every 80 s. Checked 2026-11-30 on the decoded .m4a: the step across the seam (9e-3) is an
//   ordinary one (the loop's 99th-percentile step is 2e-2), and the render's pass 2 ends within 8e-4 of how pass 1
//   ends, which is what makes wrapping it onto itself the same as playing on.
//
// Adapted from sugarflip/tools/audio/encode.mjs.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, statSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const GAME = path.resolve(here, "../..");
const HUB_ONESHOTS = path.resolve(GAME, "../tools/audio/encode-oneshots.mjs");

// The same order and slot as cues.tsx's ORDER and SLOT.
const CUES = ["pick", "found", "miss", "hint", "done", "start"];
const SLOT = 7;
// dB per cue, against `found` (see THE CUES above).
const LEVEL = { pick: 14.5, found: 0, miss: -2.4, hint: -0.8, done: -3.9, start: -1.2 };
const MAX = { pick: 0.15 };
const MUSIC = { "music-garden": { loop: 80, bitrate: "128k", lufs: -18, peakDb: -1 } };

const [wavDir, outDir = path.join(GAME, "audio")] = process.argv.slice(2);
if (!wavDir) {
  console.error("Usage: node tools/audio/encode.mjs WAV_DIR [OUT_DIR]");
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });

function ffmpeg(args) {
  const run = spawnSync("ffmpeg", ["-hide_banner", "-nostdin", "-y", ...args], { encoding: "utf8" });
  if (run.status !== 0) throw new Error(`ffmpeg failed: ${run.stderr}`);
  return run.stderr;
}

// --- cues: cut each out of the one take at its level, then hand the set to the hub tool ---
const cueTake = path.resolve(wavDir, "cues.wav");
statSync(cueTake); // fail loudly on a missing take rather than ship a short set
const cueDir = mkdtempSync(path.join(tmpdir(), "ordhagen-cues-"));
CUES.forEach((name, i) => {
  const len = MAX[name] ?? SLOT;
  // a capped cue gets silence after its fade, or the hub tool finds no end, trims nothing, and keeps the lead-in
  const fade = MAX[name] ? [`afade=t=out:st=${(len - 0.04).toFixed(3)}:d=0.04`, "apad=pad_dur=0.2"] : [];
  ffmpeg([
    "-ss", String(i * SLOT), "-t", String(len), "-i", cueTake,
    "-af", [...fade, "adelay=100:all=1", `volume=${LEVEL[name]}dB`].join(","), "-c:a", "pcm_f32le", path.join(cueDir, `${name}.wav`),
  ]);
});
const cues = spawnSync("node", [HUB_ONESHOTS, cueDir, outDir], { encoding: "utf8", stdio: "inherit" });
rmSync(cueDir, { recursive: true, force: true });
if (cues.status !== 0) process.exit(cues.status ?? 1);

// --- music: cut the second pass and level it on its own ---
for (const [name, spec] of Object.entries(MUSIC)) {
  const input = path.join(wavDir, `${name}.wav`);
  const cut = `atrim=start=${spec.loop}:end=${2 * spec.loop},asetpts=PTS-STARTPTS`;
  const log = ffmpeg(["-i", input, "-af", `${cut},astats=measure_overall=Peak_level:measure_perchannel=none,ebur128`, "-f", "null", "-"]);
  const peak = +(log.match(/Peak level dB:\s*(-?[\d.]+)/)?.[1] ?? 0);
  const lufs = +(log.match(/I:\s+(-?[\d.]+) LUFS/g)?.pop()?.match(/-?[\d.]+/)?.[0] ?? NaN);
  if (!Number.isFinite(lufs)) throw new Error(`${name}: no loudness measured (take too short for two loops?)`);
  const gain = Math.min(spec.lufs - lufs, spec.peakDb - peak).toFixed(2);
  const output = path.join(outDir, `${name}.m4a`);
  ffmpeg([
    "-i", input, "-af", `${cut},volume=${gain}dB`,
    "-ac", "2", "-ar", "48000", "-c:a", "aac", "-b:a", spec.bitrate, "-movflags", "+faststart",
    output,
  ]);
  console.log(`${name.padEnd(14)} loop ${spec.loop}s, ${lufs} LUFS, peak ${peak} dB, ${gain} dB gain`);
}

let total = 0;
for (const f of readdirSync(outDir)) if (f.endsWith(".m4a")) total += statSync(path.join(outDir, f)).size;
console.log(`\nshipped audio: ${(total / 1024).toFixed(0)} KB in ${outDir}`);
