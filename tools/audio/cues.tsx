// cues.tsx — Ordhagen's six cues in raea, one take holding all of them.
//
//   raea render cues.tsx -o out/cues.wav     (build.sh does; encode.mjs then cuts it every SLOT seconds)
//
// They are rendered together on purpose. raea masters a render to one loudness, so six renders would come out
// equally loud and lose the balance; one render has one master gain, encode.mjs sets each cue's level as it cuts it
// out (LEVEL), and the hub's encode-oneshots.mjs keeps that balance (one gain for the whole set). Cue i starts at
// i × SLOT seconds, in the order of ORDER; encode.mjs cuts at the same.
//
// Every pitch here is the pitch you hear (kit.ts's `voice` does the octave VCSL's names are off by), and everything
// is in F major, the garden loop's key. `found` ends on F because js/audio.js lifts it along F's pentatonic scale
// (F G A C D F) as the words are found, so a board's finds climb like a tune over the loop.
//
// The brief for all six: someone plays this for an hour, so no cue may be sharp, and nothing says "wrong" unkindly.
import { AbsoluteFill, Composition, Mix, registerRoot } from "raea";
import * as Tone from "raea/tone";
import { kit } from "./kit.ts";

const ORDER = ["pick", "found", "miss", "hint", "done", "start"] as const;
const SLOT = 7;
const at = (name: (typeof ORDER)[number]) => ORDER.indexOf(name) * SLOT;

const k = kit(Tone.buses.sfx);

// pick — the first letter touched: one soft knock of wood, a tick. It fires on nearly every touch, so it is the
// quietest and shortest thing here (encode.mjs also cuts it to MAX seconds).
k.tick(at("pick"));

// found — a word found: the harp rolls up A, C, F and the vibraphone and a hand chime ring the F out. Warm, round,
// a little proud.
{
  const t = at("found");
  k.harp("A4", 0.9, t, 0.4);
  k.harp("C5", 0.9, t + 0.06, 0.48);
  k.harp("F5", 1.2, t + 0.12, 0.58);
  k.vibes("F5", 1.2, t + 0.12, 0.3);
  k.chimes("F5", 1.4, t + 0.13, 0.28);
}

// miss — a selection that spells nothing: two soft wooden notes stepping down a major third, A to F, the marimba
// with the harp under it. An "oh, not that one", never a buzzer.
{
  const t = at("miss");
  k.marimba("A3", 0.3, t, 0.38);
  k.harp("A3", 0.4, t, 0.2);
  k.marimba("F3", 0.45, t + 0.17, 0.32);
  k.harp("F3", 0.6, t + 0.17, 0.18);
}

// hint — a word's first letter pulses: the vibraphone glints up C, F, A, C like light on glass, and a hand chime
// hangs on the top.
{
  const t = at("hint");
  ["C5", "F5", "A5", "C6"].forEach((n, i) => k.vibes(n, 0.9, t + i * 0.045, 0.16 + i * 0.03));
  k.chimes("C6", 1.6, t + 0.15, 0.22);
}

// The fanfare's eighth, in seconds.
const E = 0.2;

// done — the whole board found and the garden in bloom: the harp sweeps up two octaves of F pentatonic under a soft
// vibraphone chord, the marimba and vibraphone call up to a high C, and it all lands on a big, warm F with the harp
// rolling up from the bass and the chimes ringing.
{
  const t = at("done");
  k.vibes(["F4", "A4", "C5"], 1, t, 0.18);
  ["F3", "G3", "A3", "C4", "D4", "F4", "G4", "A4", "C5", "D5", "F5"].forEach((n, i) => k.harp(n, 0.8, t + i * 0.045, 0.28 + i * 0.025));
  let x = t + 0.6;
  for (const [n, d] of [["C5", 1], ["F5", 1], ["A5", 2], ["G5", 1], ["A5", 1]] as const) {
    k.marimba(n, d * E * 0.9, x, 0.6);
    k.vibes(n, d * E + 0.25, x, 0.24);
    x += d * E;
  }
  k.marimba(["F5", "C6"], 0.8, x, 0.62);
  k.vibes(["F4", "A4", "C5", "F5"], 2.4, x, 0.32);
  ["F2", "C3", "F3", "A3", "C4", "F4"].forEach((n, i) => k.harp(n, 2.4, x + i * 0.05, 0.42));
  k.chimes(["C5", "F5"], 2.4, x + 0.02, 0.34);
  k.chimes("A5", 2, x + 0.5, 0.22);
}

// start — a new board appears: a handful of seeds scattered over the soil, a soft harp running up F pentatonic at
// uneven steps, and the vibraphone settling on F and A.
{
  const t = at("start");
  const SEEDS: [string, number, number][] = [
    ["C4", 0, 0.24], ["F4", 0.07, 0.3], ["D4", 0.12, 0.22], ["A4", 0.21, 0.32], ["G4", 0.27, 0.26],
    ["C5", 0.36, 0.34], ["D5", 0.41, 0.28], ["F5", 0.49, 0.36], ["A5", 0.59, 0.3],
  ];
  for (const [n, dt, v] of SEEDS) k.harp(n, 0.9, t + dt, v);
  k.vibes(["F5", "A5"], 1.2, t + 0.6, 0.18);
}

function Silent() {
  // no picture: the render is only its sound. Quiet enough that the master's ceiling never has to limit a cue.
  return <AbsoluteFill style={{ background: "#000" }}><Mix lufs={-20} ceiling={-1} /></AbsoluteFill>;
}

registerRoot(() => <Composition id="cues" component={Silent} width={64} height={64} fps={30} durationInFrames={ORDER.length * SLOT * 30} />);
