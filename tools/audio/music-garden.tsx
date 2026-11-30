// music-garden.tsx — Ordhagen's loop, "An afternoon in the garden", in raea.
//
//   raea render music-garden.tsx -o out/music-garden.wav     (build.sh does; encode.mjs keeps the second pass)
//
// 72 bpm, twenty-four bars of 4/4 (80 s), played twice. encode.mjs keeps exactly the second pass: it starts with the
// first pass's harp strings and reverb still ringing, so when the game loops it back to its own start the tails are
// there and the seam does not gap (hub §9). raea's time 0 is the first sample, so no marker is needed to find it.
//
// It is heard for an hour at a time, so it is slow, soft and in three parts that each sound different, rather than
// one phrase going round: a loop that changes its colour every 27 seconds nags far less than one that repeats every
// eight. F major, every chord diatonic and none with a note that fights F's pentatonic scale, because the found-word
// chime climbs that scale over it (js/audio.js). No drums at all: the harp's eighths are the pulse.
//
//   bars 1-8    A   the recorder sings the tune, low and breathy, over the harp's arpeggios and the vibraphone's
//                   held chords. A hand chime marks the top.
//   bars 9-16   B   the recorder rests. The harp lifts an octave and thins out, and the marimba and vibraphone
//                   answer with a second, sparser tune.
//   bars 17-24  A'  the recorder comes back with the tune changed after its first bar, the harp back down, and the
//                   harp runs up into the top of the loop.
//
// Every pitch here is the pitch you hear (kit.ts's `voice` handles the octave VCSL's names are off by).
import { AbsoluteFill, Composition, Mix, registerRoot } from "raea";
import * as Tone from "raea/tone";
import { kit } from "./kit.ts";

const BEAT = 60 / 72;
const BAR = 4 * BEAT;
const LOOP = 24 * BAR;
// Below 40 Hz is rumble no tablet can play; the harp's lowest note here is G1, 49 Hz.
const k = kit(new Tone.Filter({ type: "highpass", frequency: 40 }).connect(Tone.buses.music));

// [harp bass, vibraphone chord, the harp's eight eighths]
type Bar = readonly [string, readonly string[], readonly string[]];
const F: Bar = ["F2", ["A3", "C4", "E4"], ["F3", "C4", "E4", "A4", "G4", "E4", "C4", "A3"]]; // Fmaj7
const Dm: Bar = ["D2", ["F3", "A3", "C4"], ["D3", "A3", "C4", "F4", "E4", "C4", "A3", "F3"]]; // Dm7
const Bb: Bar = ["A#1", ["A3", "D4", "F4"], ["A#2", "F3", "A3", "D4", "F4", "D4", "A3", "F3"]]; // Bbmaj7
const C: Bar = ["C2", ["G3", "C4", "E4"], ["C3", "G3", "C4", "E4", "G4", "E4", "C4", "G3"]]; // C
const Cs: Bar = ["C2", ["G3", "C4", "F4"], ["C3", "G3", "C4", "F4", "G4", "F4", "C4", "G3"]]; // Csus4, home to F
const Am: Bar = ["A1", ["G3", "C4", "E4"], ["A2", "E3", "C4", "E4", "G4", "E4", "C4", "E3"]]; // Am7
const Gm: Bar = ["G1", ["F3", "A#3", "D4"], ["G2", "D3", "A#3", "D4", "F4", "D4", "A#3", "D3"]]; // Gm7
const BARS = [
  F, Dm, Bb, C, F, Am, Bb, Cs, // A
  Bb, Am, Gm, F, Bb, Am, Gm, Cs, // B
  F, Dm, Bb, C, Am, Dm, Gm, Cs, // A'
];

// The tunes, as they sound. [note or null for a rest, beats]; each is eight bars.
type Line = [string | null, number][];
const TUNE_A: Line = [
  ["A4", 1.5], ["G4", 0.5], ["F4", 1], ["C5", 1],
  ["D5", 2], ["C5", 1], ["A4", 1],
  ["A#4", 1.5], ["A4", 0.5], ["G4", 1], ["F4", 1],
  ["G4", 3], [null, 1],
  ["A4", 1.5], ["G4", 0.5], ["F4", 1], ["C5", 1],
  ["E5", 2], ["D5", 1], ["C5", 1],
  ["D5", 1.5], ["C5", 0.5], ["A#4", 1], ["A4", 1],
  ["G4", 2], [null, 2],
];
// B, on marimba and vibraphone: each phrase starts after a breath, and the line sits higher and moves less.
const TUNE_B: Line = [
  [null, 1], ["D5", 1], ["F5", 1], ["A5", 1],
  ["G5", 2], ["E5", 1], ["C5", 1],
  ["D5", 1.5], ["F5", 0.5], ["D5", 1], ["A#4", 1],
  ["C5", 3], [null, 1],
  [null, 1], ["D5", 1], ["F5", 1], ["A5", 1],
  ["C6", 2], ["A5", 1], ["G5", 1],
  ["F5", 1.5], ["D5", 0.5], ["A#4", 1], ["D5", 1],
  ["C5", 2], [null, 2],
];
const TUNE_A2: Line = [
  ["A4", 1.5], ["G4", 0.5], ["F4", 1], ["C5", 1],
  ["D5", 1.5], ["E5", 0.5], ["D5", 1], ["C5", 1],
  ["A#4", 1], ["D5", 1], ["C5", 1], ["A4", 1],
  ["G4", 3], [null, 1],
  ["E5", 1.5], ["D5", 0.5], ["C5", 1], ["A4", 1],
  ["D5", 2], ["A4", 1], ["F4", 1],
  ["G4", 1.5], ["A4", 0.5], ["A#4", 1], ["D5", 1],
  ["C5", 2], [null, 2],
];
// A tune that is not exactly eight bars would drift against the bars and the loop cut.
for (const tune of [TUNE_A, TUNE_B, TUNE_A2]) {
  const beats = tune.reduce((s, [, d]) => s + d, 0);
  if (beats !== 32) throw new Error(`a tune is ${beats} beats, not 32`);
}

// a played part sits a few ms off the grid, the same few every pass
const late = (i: number) => (((i * 7) % 5) - 2) * 0.005;
const up = (n: string) => Tone.Frequency(n).transpose(12).toNote();
// the arpeggio's shape: leaning on one and three, lighter between
const LEAN = [0.5, 0.28, 0.36, 0.3, 0.44, 0.28, 0.34, 0.26];
// B thins the arpeggio to six of its eight eighths, so the lifted harp breathes
const B_PLAYS = [true, true, false, true, true, true, false, true];

// play a tune from time t: on `lead`, with `legato` of each note held
function sing(tune: Line, t: number, lead: (n: string, dur: number, t: number, vel: number) => void, legato: number) {
  let x = t;
  tune.forEach(([n, d], i) => {
    if (n) {
      const strong = Math.abs((x - t) / BAR - Math.round((x - t) / BAR)) < 1e-6;
      lead(n, d * BEAT * legato, x + late(i), strong ? 0.56 : 0.46);
    }
    x += d * BEAT;
  });
}

function pass(o: number) {
  BARS.forEach(([bass, chord, arp], b) => {
    const t = o + b * BAR;
    const B = b >= 8 && b < 16;
    k.harp(bass, 2.6, t + late(b), 0.5);
    arp.forEach((n, i) => {
      if (B && !B_PLAYS[i]) return;
      k.harp(B ? up(n) : n, 0.9, t + (i * BEAT) / 2 + late(b * 8 + i), LEAN[i] * (B ? 0.8 : 1));
    });
    // the vibraphone holds the chord softly through the bar, a little more present while the recorder rests
    k.vibes([...chord], BAR * 0.9, t + 0.02, B ? 0.2 : 0.15);
    if (b % 8 === 0) k.chimes("F5", 3, t, 0.2);
  });

  sing(TUNE_A, o, k.recorder, 0.94);
  sing(TUNE_B, o + 8 * BAR, (n, d, x, v) => {
    k.marimba(n, Math.min(d, 0.5), x, v * 0.9);
    k.vibes(n, Math.min(d + 0.3, 1.6), x + 0.012, v * 0.55);
  }, 1);
  sing(TUNE_A2, o + 16 * BAR, k.recorder, 0.94);

  // the turnaround: the harp runs up F pentatonic into the top of the loop, and a chime marks the way home
  ["C4", "D4", "F4", "G4", "A4", "C5", "D5", "F5"].forEach((n, i) => k.harp(n, 0.8, o + 23 * BAR + 3 * BEAT + i * 0.085, 0.22 + i * 0.025));
  k.chimes("C5", 2.5, o + 23 * BAR + 2 * BEAT, 0.16);
}
pass(0);
pass(LOOP);

function Silent() {
  return <AbsoluteFill style={{ background: "#000" }}><Mix lufs={-18} ceiling={-1} /></AbsoluteFill>;
}

registerRoot(() => <Composition id="music-garden" component={Silent} width={64} height={64} fps={30} durationInFrames={Math.round(2 * LOOP * 30)} />);
