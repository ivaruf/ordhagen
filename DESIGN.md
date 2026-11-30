# Ordhagen — design and lanes

A classic word search in a painted garden. Bokmål first, English one tap
away. Made for a grown-up who plays to stay sharp (on a tablet, mostly) and
just as much for a child: the grid's size and the difficulty are two separate
choices on the start screen.

This file is the contract the build lanes work to (hub CLAUDE.md §12). One
file, one owner; a disagreement between lanes is settled here, not in code.

## 1. The game

- A square grid of letters, **8, 11, 14 or 18** a side. A size is offered
  only where its cells stay at least ~24 px on this screen (a phone gets up to
  14, a tablet all four).
- **Difficulty** changes two things and nothing else:

  | | directions | words drawn from |
  | --- | --- | --- |
  | Lett / Easy | across →, down ↓ | the ~2,500 most common, 3–7 letters |
  | Middels / Medium | + diagonals ↘ ↗ | the ~12,000 most common, 3–9 letters |
  | Vanskelig / Hard | all eight, backwards too | from rank ~2,500 on, 4–12 letters |

- Words per board: 8 → 7, 11 → 11, 14 → 15, 18 → 22.
- **Selecting**: drag from the first letter to the last, *or* tap the first
  and then tap the last (kinder to an unsteady hand). The selection snaps to
  the nearest of the eight lines. It counts if it spells any word still on
  the list, read either way, so a word that happens to appear twice can be
  found at either copy.
- **A hint**: tap a word in the list and its first letter pulses.
- No timer, no score, nothing to lose. A board in progress is saved; the
  start screen offers Fortsett / Continue beside Nytt brett / New board.
- Finding a word: a coloured band over it, petals, a chime, and a flower
  blooms on the rim of the planter box. All found: the garden is in bloom
  (petal confetti, a light sweep, a fanfare, then the end card).
- A board is in the language it was made in. Switching language mid-board
  repaints the menus and leaves the board alone (hub §1: a language must not
  destroy a run); the next new board uses the new language.

## 2. Look

Daylight in a cottage garden. Painted, lit from the **upper left**: sky,
distant hills, a hedge, a white picket fence, a mown lawn, flower borders.
The grid sits in a **wooden planter box** (grain, nail heads, soft shadow)
filled with **cream letter tiles** (bevel, highlight top-left, shadow
bottom-right) with deep green-brown letters, large and bold for old eyes.

Palette (use these names in code comments so lanes match):

| name | hex | use |
| --- | --- | --- |
| sky | `#bfe6f5` → `#eef8e8` | sky gradient, top to horizon |
| leaf | `#5f9e3a` | lawn, primary buttons |
| leaf-dark | `#3f7a2a` | hedge, theme colour |
| leaf-deep | `#24461a` | manifest background, deep shade |
| wood | `#b07a45` | planter box, panel frames |
| wood-dark | `#6e4524` | grain, shadow side |
| cream | `#fbf3dc` | tiles, paper cards |
| ink | `#2f3b1f` | letters, text |
| rose | `#e8577a` | flower / found-word colours … |
| sun | `#f5c542` | … |
| lilac | `#a782d8` | … |
| sky-blue | `#5aa9e6` | … |
| coral | `#f08a4b` | … |
| mint | `#4fbf94` | … |

Type: system fonts only (hub §1, no web fonts). Wordmark and headings
`Georgia, "Times New Roman", serif`; tiles and UI
`system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`.

## 3. Lanes

| lane | owns | delivers |
| --- | --- | --- |
| **core** (lead) | `index.html`, `css/`, `js/main.js`, `js/ui.js`, `js/i18n.js`, `js/board.js`, `js/grid.js`, `js/garden.js`, `js/words.js`, `js/update.js`, `js/screen.js`, `js/touch-guard.js`, `sw.js`, `manifest.webmanifest`, `README.md`, this file | the game |
| **words** | `tools/words/`, `words/` | the dictionaries (§4) |
| **sound** | `tools/audio/`, `audio/`, `js/audio.js` | music, cues, the audio module (§5) |
| **sting** | `js/intro.js`, `tools/make-icons.py`, `icons/` | the opening sting and the icons (§6) |

## 4. Words contract

`words/nb.txt` and `words/en.txt`: UTF-8, one **lowercase** word per line,
**most common first** (the line number is the rank the difficulty table
uses), no duplicates, no blank lines.

- Only the language's letters: nb `a–z æ ø å`, en `a–z`. Nothing with a
  hyphen, apostrophe, accent or digit.
- Length 3–12.
- **Base forms only**: nouns indefinite singular, verbs infinitive (no "å"),
  adjectives in their base form. Nouns, verbs and adjectives only: no
  pronouns, prepositions, conjunctions, determiners, numerals, interjections,
  abbreviations or proper nouns. Bokmål only.
- Only words that actually occur in running text (present in the frequency
  source), so the tail is rare, not junk.
- No crude, sexual, slur or drug words anywhere in the list.
- The first ~2,500 lines are words a child and a grandparent both know.

`words/nb-skip.txt` and `words/en-skip.txt`: short (3–6 letter) words the
filler letters must never spell by accident, one per line, lowercase. The
generator scans every line of the finished grid for these and re-rolls the
filler cells.

The core reads these with `fetch` and precaches them; nothing else about the
build is visible to it.

## 5. Sound contract

`js/audio.js` exports `audio` with:

```
audio.unlock()            call on any user gesture; creates/resumes the context, starts loading
audio.cue(name, opts?)    name ∈ pick | found | miss | hint | done | start; opts.n = how many found so far (may lift the pitch)
audio.music(on)           the garden loop on the MUSIC bus, faded in/out
audio.isMuted() / audio.setMuted(bool)
audio.level(bus) / audio.setLevel(bus, 0..1)   bus ∈ music | sfx; setLevel auditions the bus and lifts the mute (hub §2)
```

Keys: `ordhagen.vol.music.v1`, `ordhagen.vol.sfx.v1`, `ordhagen.mute.v1`.
Files in `audio/*.m4a`; the core's `sw.js` precaches the list the sound lane
reports. Calm, warm, recorded instruments (raea, hub §9): nothing that would
irritate someone who plays for an hour.

## 6. Sting and icons contract

`js/intro.js`: a classic script loaded `async` first in `<body>`; it makes
its own `<canvas id="intro">` and removes it. Hub §2's sting contract in
full. A seed falls into the planter's soil, sprouts, and blooms into a big
flower whose petals open past the edges of the screen onto the start screen.
No words.

`tools/make-icons.py` → `icons/icon-192.png`, `icon-512.png`,
`icon-maskable-512.png`, `icon-180.png`.
