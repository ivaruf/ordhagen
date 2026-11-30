#!/bin/sh
# Build Ordhagen's sound with raea: the six cues and the garden loop, from cues.tsx and music-garden.tsx, into
# audio/*.m4a (hub CLAUDE.md §9: the scores are the source of truth, the .m4a files are outputs). All of it is raea,
# the cues as well as the music: the owner's call for this game, so there is no Sonic Pi here.
#
#   sh tools/audio/build.sh        (any working directory; about a minute once the samples are here)
#
# 1. fetches the instruments with `raea sounds get` into media/sounds/ (ignored by git; only once), and evens each
#    pitched one (below);
# 2. renders the cues and the loop with raea into out/ (48 kHz float; raea renders offline, so no sound device);
# 3. hands both to encode.mjs, which cuts the cues apart at their levels, keeps the loop's second pass, and writes
#    audio/*.m4a.
#
# EVENING. The Versilian library recorded each note at whatever level it came out at (its vibraphone roots span
# 31 dB, its recorder's 25, and its vibraphone C5 is almost all in the left channel). A Sampler plays a note from its
# nearest root, so an uneven library makes an uneven instrument and a chord leans left. So each root of a pitched
# instrument is folded to mono and set to one loudness (its loudest 400 ms at EVEN LUFS); the music's own dynamics
# are then the velocities written in the scores. The one take (the slit drum's knock) keeps its stereo and its level.
#
# Every instrument is VCSL (github.com/sgossner/VCSL), CC0: no credit is owed, so there is no CREDITS.txt.
#
# Needs raea (curl -fsSL https://raea.io/install | sh), node 22 and ffmpeg. raea renders on the GPU, so run it
# outside a sandbox that hides Metal. Adapted from sugarflip/tools/audio/build.sh.
set -e
cd "$(dirname "$0")"
export PATH="$HOME/.local/bin:$PATH"
command -v raea > /dev/null || { echo "raea is not on PATH: curl -fsSL https://raea.io/install | sh"; exit 1; }
EVEN=-20
PITCHED="vcsl/concert-harp vcsl/vibraphone vcsl/marimba vcsl/hand-chimes vcsl/baroque-alto-recorder"
TAKES="vcsl/slit-drum"

mmax() { # the loudest 400 ms of a file's first 1.5 s, in LUFS
  ffmpeg -hide_banner -nostdin -t 1.5 -i "$1" -af "apad=pad_dur=0.5,ebur128" -f null - 2>&1 |
    awk '/ M: *-?[0-9]/ { for (i = 1; i <= NF; i++) if ($i == "M:") { v = $(i + 1) + 0; if (m == "" || v > m) m = v } } END { print m }'
}

for s in $PITCHED $TAKES; do
  dir="media/sounds/$(echo "$s" | tr / -)"
  [ -d "$dir" ] || raea sounds get "$s" -o "$dir" | head -1
done
for s in $PITCHED; do
  dir="media/sounds/$(echo "$s" | tr / -)"
  [ -f "$dir/.even" ] && continue
  for f in "$dir"/*.wav; do
    # mono first, then measure: a root recorded almost all in one channel is levelled as it will be heard
    ffmpeg -hide_banner -nostdin -loglevel error -y -i "$f" -ac 1 -c:a pcm_f32le "$f.mono.wav"
    gain=$(awk "BEGIN { print $EVEN - ($(mmax "$f.mono.wav")) }")
    ffmpeg -hide_banner -nostdin -loglevel error -y -i "$f.mono.wav" -af "volume=${gain}dB" -c:a pcm_f32le "$f"
    rm -f "$f.mono.wav"
  done
  touch "$dir/.even"
  echo "evened $dir"
done

mkdir -p out
raea render cues.tsx -o out/cues.wav | grep -E "raea render:|out/"
raea render music-garden.tsx -o out/music-garden.wav | grep -E "raea render:|out/"
node encode.mjs out
