# Sources of Ordhagen's word lists

`build.py` downloads these into `tools/words/src/` (git-ignored) and builds
`words/nb.txt` and `words/en.txt` from them. Each is pinned to a release or
a commit, so a rebuild reads the same bytes. All of them allow redistribution
of derived work in a free, public repository; the conditions are below.

## The licence of the word lists themselves

The *order* of `words/nb.txt` and `words/en.txt` comes from FrequencyWords,
whose word counts are CC BY-SA 4.0, so the two lists are shared under the
same licence, **CC BY-SA 4.0**
(<https://creativecommons.org/licenses/by-sa/4.0/>), with the attributions
below. This covers the word files only, not the game's code.

`words/nb-skip.txt` and `words/en-skip.txt` were written by hand, with
LDNOOBW's lists (below) as a reminder of the usual suspects.

## Credit line for the README

> Word lists: Norsk ordbank bokmål 2005 (Språkbanken, Nasjonalbiblioteket,
> CC BY 4.0); word frequencies from FrequencyWords by Hermit Dave (CC BY-SA
> 4.0), counted from the OpenSubtitles2018 corpus (opensubtitles.org, via
> OPUS); 2of12id from 12dicts/AGID (© Kevin Atkinson and Alan Beale);
> WordNet 3.0 (© 2006 Princeton University); LDNOOBW (CC BY 4.0).
> `words/nb.txt` and `words/en.txt` are CC BY-SA 4.0. Details and notices:
> `tools/words/SOURCES.md`.

## The sources

### Norsk ordbank bokmål 2005 — which Norwegian strings are words

- What it gives: every bokmål lemma with its part of speech and all its
  inflected forms (`lemma.txt`, `fullformsliste.txt`). Decides what is a
  noun, verb or adjective in its base form, and which forms count towards it.
- Release: 2022-02-01, 154,824 lemmas.
- URL: <https://www.nb.no/sbfil/leksikalske_databaser/ordbank/20220201_norsk_ordbank_nob_2005.tar.gz>
  (catalogue page: <https://www.nb.no/sprakbanken/ressurskatalog/oai-nb-no-sbr-5/>)
- Rights holder: Nasjonalbiblioteket (Språkbanken).
- Licence: **CC BY 4.0** (<https://creativecommons.org/licenses/by/4.0/>),
  as stated on the catalogue page. Redistribution and adaptation allowed with
  attribution.

### FrequencyWords (2018 lists) — how often each form is said

- What it gives: word counts from film and TV subtitles, one list per
  language. Ranks the words.
- Files: `content/2018/no/no_full.txt`, `content/2018/en/en_full.txt` at
  commit `525f9b560de45753a5ea01069454e72e9aa541c6` of
  <https://github.com/hermitdave/FrequencyWords>.
- Author: Hermit Dave. Counted from the OpenSubtitles2018 corpus,
  <http://opus.nlpl.eu/OpenSubtitles2018.php> (P. Lison and J. Tiedemann,
  2016, "OpenSubtitles2016: Extracting Large Parallel Corpora from Movie and
  TV Subtitles", LREC 2016; subtitles from <https://www.opensubtitles.org/>).
- Licence: the README says "MIT License for code. CC-by-sa-4.0 for content."
  The repository's LICENSE file holds only the MIT text; we follow the
  README and treat the lists as **CC BY-SA 4.0**, which is why the word lists
  above are CC BY-SA 4.0 too. Redistribution allowed with attribution and
  share-alike.

### 2of12id (Alt12Dicts) — which English strings are words

- What it gives: about 47,000 English lemmas with part of speech (N, V, A,
  and function-word classes) and their inflections, no proper nouns, no
  abbreviations.
- File: `alt12dicts/2of12id.txt` at commit
  `b22230cc5250887737fdefe9ca4c9d9d01230eaa` of
  <https://github.com/en-wl/wordlist> (the Alternate 12Dicts package,
  <http://wordlist.aspell.net/12dicts/>).
- Authors: Alan Beale (12dicts), Kevin Atkinson (AGID, packaging).
- Licence: README-infl: "2of12id.txt is under the same copyright of AGID".
  AGID's notice, which must accompany copies:

  > Copyright 2000 by Kevin Atkinson
  >
  > Permission to use, copy, modify, distribute and sell this database, the
  > associated scripts, the output created form the scripts and its
  > documentation for any purpose is hereby granted without fee, provided
  > that the above copyright notice appears in all copies and that both that
  > copyright notice and this permission notice appear in supporting
  > documentation. Kevin Atkinson makes no representations about the
  > suitability of this array for any purpose. It is provided "as is"
  > without express or implied warranty.

  AGID in turn draws on the Moby part-of-speech list and Moby Words (public
  domain), ENABLE2K (public domain) and WordNet 1.6, whose notice is the same
  as WordNet 3.0's below with "WordNet 1.6 Copyright 1997". Alan Beale's own
  12dicts lists are public domain ("I explicitly release them to the public
  domain, but request acknowledgment of their use").

### WordNet 3.0 — telling an English adjective from an adverb

- What it gives: only `dict/index.adj`, used to keep 2of12id "A" entries
  that are adjectives and drop the adverbs.
- URL: <https://wordnetcode.princeton.edu/3.0/WNdb-3.0.tar.gz>
- Licence: the WordNet 3.0 licence, a permissive notice licence. Its notice:

  > WordNet Release 3.0. This software and database is being provided to
  > you, the LICENSEE, by Princeton University under the following license.
  > By obtaining, using and/or copying this software and database, you agree
  > that you have read, understood, and will comply with these terms and
  > conditions.:
  >
  > Permission to use, copy, modify and distribute this software and database
  > and its documentation for any purpose and without fee or royalty is
  > hereby granted, provided that you agree to comply with the following
  > copyright notice and statements, including the disclaimer, and that the
  > same appear on ALL copies of the software, database and documentation,
  > including modifications that you make for internal use or for
  > distribution.
  >
  > WordNet 3.0 Copyright 2006 by Princeton University. All rights reserved.
  >
  > THIS SOFTWARE AND DATABASE IS PROVIDED "AS IS" AND PRINCETON UNIVERSITY
  > MAKES NO REPRESENTATIONS OR WARRANTIES, EXPRESS OR IMPLIED. BY WAY OF
  > EXAMPLE, BUT NOT LIMITATION, PRINCETON UNIVERSITY MAKES NO
  > REPRESENTATIONS OR WARRANTIES OF MERCHANT- ABILITY OR FITNESS FOR ANY
  > PARTICULAR PURPOSE OR THAT THE USE OF THE LICENSED SOFTWARE, DATABASE OR
  > DOCUMENTATION WILL NOT INFRINGE ANY THIRD PARTY PATENTS, COPYRIGHTS,
  > TRADEMARKS OR OTHER RIGHTS.
  >
  > The name of Princeton University or Princeton may not be used in
  > advertising or publicity pertaining to distribution of the software
  > and/or database. Title to copyright in this software, database and any
  > associated documentation shall at all times remain with Princeton
  > University and LICENSEE agrees to preserve same.

### LDNOOBW — crude words to leave out

- What it gives: the English and Norwegian "List of Dirty, Naughty, Obscene,
  and Otherwise Bad Words", used only as a filter (no word from it is
  shipped in the lists).
- Files: `en`, `no` at commit `5faf2ba42d7b1c0977169ec3611df25a3c08eb13` of
  <https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words>.
- Licence: **CC BY 4.0** (the repository's LICENSE).

## The hand-made parts

`exclude-nb.txt`, `exclude-en.txt`, `keep-nb.txt`, `keep-en.txt`,
`closed-en.txt` and the `CRUDE` patterns in `build.py` are judgement, written
for this game; each file says what it is for.
