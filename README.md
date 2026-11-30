# Ordhagen

*Find the words hiding in the garden bed.*

A word search in a painted cottage garden, in **bokmål** and **English**,
Norwegian first. Made for a grown-up who plays to stay sharp, on a tablet
mostly, and just as much for a child: the grid's size and the difficulty are
two separate choices on the start screen, and new boards come from a full
dictionary, so they never run out, offline too.

Part of the games hub (`../CLAUDE.md`): free, no ads, nothing watching you.

| Choice | What it does |
| --- | --- |
| **Størrelse / Size** | 8×8, 11×11, 14×14 or 18×18 (7, 11, 15 or 22 words). A phone is offered only the sizes whose letters stay big enough to read and touch. |
| **Lett / Easy** | Words across and down. Short, everyday words. |
| **Middels / Medium** | Diagonals too. More and longer words. |
| **Vanskelig / Hard** | All eight ways, backwards too. Rarer words. |

Drag from a word's first letter to its last, or tap the first and then the
last. While you drag, the letters under your finger are shown in a bubble
above it. Tap a word in the list for a hint: its first letter pulses. Every
word you find blooms as a flower on the planter's rim; find them all and the
garden is in bloom. No timer, no score, nothing to lose, and the board in
progress is saved as you go.

## Run it

Serve the hub root and open `/ordhagen/`:

```sh
cd ~/projects/games && python3 -m http.server 7777
# http://localhost:7777/ordhagen/
```

ES modules, nothing to build. `node tools/test-grid.mjs` checks the board
generator over a few hundred boards in each language.

## Files

| | |
| --- | --- |
| `js/grid.js` | makes a board: places the words, fills and cleans the rest |
| `js/board.js` | draws the planter and its tiles, reads drags and taps |
| `js/garden.js` | the painted garden, the butterflies, the petals |
| `js/ui.js`, `js/main.js`, `js/i18n.js` | screens, layout, saving, words |
| `js/audio.js` | the two buses and the cues |
| `words/` | the dictionaries, built by `tools/words/build.py` |
| `audio/` | the sound, built by `tools/audio/build.sh` (raea) |
| `tools/make-icons.py` | the icons |

`DESIGN.md` is the design and the contract the parts were built to.

## Credits

Sound: recorded instruments from the Versilian Community Sample Library
(VCSL), CC0, played and rendered with raea.

Word lists: Norsk ordbank bokmål 2005 (Språkbanken, Nasjonalbiblioteket,
CC BY 4.0); word frequencies from FrequencyWords by Hermit Dave (CC BY-SA
4.0), counted from the OpenSubtitles2018 corpus (opensubtitles.org, via
OPUS); 2of12id from 12dicts/AGID (© Kevin Atkinson and Alan Beale); WordNet
3.0 (© 2006 Princeton University); LDNOOBW (CC BY 4.0). `words/nb.txt` and
`words/en.txt` are CC BY-SA 4.0. Details and notices:
`tools/words/SOURCES.md`.
