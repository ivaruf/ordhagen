/*
 * kit.ts — Ordhagen's instruments, for raea (cues.tsx and music-garden.tsx).
 *
 * A cottage garden's band, all of it the Versilian Community Sample Library (CC0): a concert harp for the strings
 * of the garden (its arpeggios, its bass, every run of seeds), a vibraphone for the warm held chords, a marimba for
 * the wooden answers, hand chimes for the bells, a baroque alto recorder for the tune, and the high log drum's knock
 * for the tick of a letter touched. build.sh fetches them with `raea sounds get` into media/sounds/ (ignored by git).
 *
 * WHY THESE AND NOT THE BRIGHT ONES. Someone plays this for an hour at a time, so nothing in it may be sharp.
 * sugarflip found that out the hard way: its first score had glockenspiel, xylophone, a snare, cymbals and a
 * triangle, and the owner heard the set as harsh (measured, those takes put almost all their energy above 3 kHz).
 * Measured on the shipped files (2026-11-30), every cue puts under 1 % of its energy up there and the garden loop
 * 0.3 %, against sugarflip's harsh first loop's sixth. The recorder is kept to its low, breathy
 * octave (F4 to E5 as it sounds) where it is a voice and not a whistle. Keep it that way: a new part is played on
 * one of these, not on something brighter. And a lowpass over the lot (`lowpass` Hz, 12 dB an octave) takes the
 * last edge off every attack, the way a felt mallet does.
 *
 * PITCH. VCSL names its mallets, its chimes and its recorder an octave under where they sound (measured: the
 * marimba's C4, the recorder's C4 and the hand chimes' C5 all ring an octave over their names; the vibraphone
 * follows sugarflip's measurement), while the harp sounds where it is named. So every pitched part here is played by
 * SOUNDING pitch, through `voice`, which hands the sampler its own name for it. Everything is in F major: js/audio.js
 * lifts the found-word chime along F's pentatonic scale, and every note of that scale sits well over every chord
 * of the garden loop.
 *
 * Call kit() once, at the top level of a composition, where raea builds the audio graph (a graph allows 31
 * instruments and buses). Each family gets its own short room rather than one long wash over the bus (raea's music
 * guide: a long reverb on everything is how a score turns into a drone).
 */
import { staticFile } from "raea";
import * as Tone from "raea/tone";

// VCSL names a sharp with an s (Gs3.wav is G#3); build.sh evens every root in place.
const roots = (dir: string, names: string[]) =>
  Object.fromEntries(names.map((n) => [n.replace("s", "#"), staticFile(`sounds/${dir}/${n}.wav`)]));

type Notes = string | string[];
const shift = (n: Notes, by: number): Notes =>
  by === 0 ? n : Array.isArray(n) ? n.map((x) => Tone.Frequency(x).transpose(by).toNote()) : Tone.Frequency(n).transpose(by).toNote();
// play by sounding pitch: `up` is how far above its name the sampler actually sounds
const voice = (s: Tone.Sampler, up: number) => (n: Notes, dur: number, t: number, vel = 0.7) =>
  s.triggerAttackRelease(shift(n, -up), dur, t, vel);

export function kit(bus: Tone.ToneAudioNode, lowpass = 6500) {
  const felt = new Tone.Filter({ type: "lowpass", frequency: lowpass, rolloff: -12 }).connect(bus);
  const hall = new Tone.Reverb({ decay: 2.6, preDelay: 0.025, wet: 0.28 }).connect(felt);
  const room = new Tone.Reverb({ decay: 1.2, wet: 0.16 }).connect(felt);

  const harp = new Tone.Sampler({
    urls: roots("vcsl-concert-harp", ["E1", "G1", "B1", "D2", "F2", "A2", "C3", "E3", "G3", "B3", "D4", "F4", "A4", "C5", "E5", "G5", "B5", "D6", "F6", "A6"]),
    release: 1.2,
  }).connect(hall);
  const vibes = new Tone.Sampler({ urls: roots("vcsl-vibraphone", ["F2", "A2", "C3", "E3", "G3", "B3", "D4", "F4", "A4", "C5", "E5"]), release: 1.4 }).connect(hall);
  const marimba = new Tone.Sampler({ urls: roots("vcsl-marimba", ["F1", "C2", "G2", "B2", "F3", "C4", "G4", "B4", "F5", "C6"]), release: 0.5 }).connect(room);
  const chimes = new Tone.Sampler({ urls: roots("vcsl-hand-chimes", ["C3", "E3", "Gs3", "C4", "E4", "Gs4", "C5", "E5", "Gs5", "C6"]), release: 1.8 }).connect(hall);
  // The recorder's roots are long steady notes (8-17 s), so a held note is the player's breath, not a loop. It
  // carries the garden loop's tune, so `volume` sets it just under the harp and vibraphone together: measured by
  // rendering the loop without it, at -7 dB it sat 9 dB under them and the tune was lost in the arpeggios; at -1 it
  // sits 3 dB under, and its sections come out as loud as the B section without it. A soft attack takes the
  // tongue's chiff off the front.
  const recorder = new Tone.Sampler({
    urls: roots("vcsl-baroque-alto-recorder", ["F3", "Gs3", "C4", "E4", "Gs4", "C5", "E5"]),
    attack: 0.05,
    release: 0.35,
    volume: -1,
  }).connect(hall);
  // the high log drum's softest knock, with its thump taken off below 500 Hz so what is left is a tick of wood
  const tick = new Tone.Player(staticFile("sounds/vcsl-slit-drum/LogDrumHi_MedM_v1_rr1_Sum.wav")).connect(
    new Tone.Filter({ type: "highpass", frequency: 500 }).connect(room),
  );

  return {
    harp: voice(harp, 0),
    vibes: voice(vibes, 12),
    marimba: voice(marimba, 12),
    chimes: voice(chimes, 12),
    recorder: voice(recorder, 12),
    tick: (t: number) => tick.start(t),
  };
}
