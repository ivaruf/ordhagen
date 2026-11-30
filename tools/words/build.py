#!/usr/bin/env python3
"""Build Ordhagen's two dictionaries, words/nb.txt and words/en.txt.

The game draws its boards from these files by *rank*: line 0 is the most
common word, and difficulty is a slice of line numbers (DESIGN.md §1, §4).
So this script does two jobs, and the second is the one that matters:

1. Decide what is a word. A dictionary with part of speech says which strings
   are nouns, verbs and adjectives in their base form, and nothing else gets
   in: Norsk ordbank bokmål for Norwegian, 2of12id (12dicts/AGID) for
   English, with WordNet only to tell an English adjective from an adverb,
   because 2of12id files both under "A".
2. Rank them. Subtitle word counts (OpenSubtitles 2018, via hermitdave's
   FrequencyWords) say how often each *form* is said. Subtitles rather than
   newspapers on purpose: the top of the list should be the words people say
   at the kitchen table, which is where a child and a grandmother overlap.

A word's score is the sum of the counts of all its forms (hus, huset,
husene ...), because "sola" and "solen" are as much evidence for "sol" as
"sol" is. Lemmas spelled alike are scored as one word, since the list holds
strings. The hard part is a form that belongs to more than one word:

- If any owner is a function word (pronoun, determiner, preposition,
  conjunction, numeral, modal; closed-en.txt for the English ones 2of12id
  files as nouns), the function word takes the whole count. "vår" is said a
  hundred thousand times as "our", and crediting that to the noun "spring"
  would put a season at the top of the list for the wrong reason. Such a
  base form is then dropped outright, because a board showing VÅR or WILL
  reads as the function word; keep-*.txt lists the few worth having anyway
  (vår, tre, mot / can, like, mine), which then rank on their other forms.
- Otherwise the count is split between the owners in proportion to what each
  earns from forms nobody else claims as strongly. "spill" is both the noun
  and the imperative of "spille"; the noun's "spillet" and the verb's
  "spilte" decide how it is shared. One round of this is enough to stop "var"
  (was) from making the noun "var" (pus) the most common word in Norwegian.

Then judgement, which no source supplies: exclude-*.txt holds every word a
person removed after reading the list (crude words, names, English that
Norwegian subtitles quote, function-word leftovers, things a child should not
meet), and LDNOOBW's crude-word lists are applied as well. Words containing a
crude stem are dropped too (CRUDE), with keep-*.txt for innocent compounds.
The hand-written words/*-skip.txt files are checked here, not built.

Output is deterministic: same sources, same files, byte for byte. Sources are
downloaded once into tools/words/src/ (git-ignored) and never again while
they are there; delete a file to fetch it afresh. Standard library only.

    python3 -I tools/words/build.py

See SOURCES.md for the licences and the credit the README must carry.
"""

import re
import sys
import tarfile
import urllib.request
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
SRC = HERE / "src"
OUT = HERE.parent.parent / "words"

# (directory under src/, file name, url). Pinned to a release or a commit, so a
# rebuild reads the same bytes; each source gets a directory of its own.
FREQ_COMMIT = "525f9b560de45753a5ea01069454e72e9aa541c6"
WL_COMMIT = "b22230cc5250887737fdefe9ca4c9d9d01230eaa"
LDNOOBW_COMMIT = "5faf2ba42d7b1c0977169ec3611df25a3c08eb13"
DOWNLOADS = [
    ("ordbank", "20220201_norsk_ordbank_nob_2005.tar.gz",
     "https://www.nb.no/sbfil/leksikalske_databaser/ordbank/20220201_norsk_ordbank_nob_2005.tar.gz"),
    ("subs-no", "no_full.txt",
     f"https://raw.githubusercontent.com/hermitdave/FrequencyWords/{FREQ_COMMIT}/content/2018/no/no_full.txt"),
    ("subs-en", "en_full.txt",
     f"https://raw.githubusercontent.com/hermitdave/FrequencyWords/{FREQ_COMMIT}/content/2018/en/en_full.txt"),
    ("12dicts", "2of12id.txt",
     f"https://raw.githubusercontent.com/en-wl/wordlist/{WL_COMMIT}/alt12dicts/2of12id.txt"),
    ("wordnet", "WNdb-3.0.tar.gz", "https://wordnetcode.princeton.edu/3.0/WNdb-3.0.tar.gz"),
    ("ldnoobw", "en",
     f"https://raw.githubusercontent.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words/{LDNOOBW_COMMIT}/en"),
    ("ldnoobw", "no",
     f"https://raw.githubusercontent.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words/{LDNOOBW_COMMIT}/no"),
]

LETTERS = {"nb": re.compile(r"[a-zæøå]{3,12}"), "en": re.compile(r"[a-z]{3,12}")}

# A word must be said at least this often, in any of its forms, to be listed.
# Below it the subtitle counts are noise (one film, one typo), and the tail
# should be rare words, not accidents.
MIN_SCORE = {"nb": 3, "en": 5}

# Crude stems: a compound built on one of these is as crude as the stem
# ("drittsekk", "bullshit"). Matched anywhere in a word, so a lookaround keeps
# the common innocent neighbours ("spiss" is not "piss", "korrumpere" has no
# "rumpe"), and keep-<lang>.txt holds the rest ("pikkolo", "peacock").
CRUDE = {
    "nb": re.compile("|".join((
        "faen", "fanden", "fitte", "kuk", "(?<!s)pikk", "knull", "(?<![iaor])pule",
        "puling", "jævl", "jævel", "helvete", "drit", "hore", "ræv", "(?<![tg])runk",
        "neger", "føkk", "fuck", "sex", "seksu", "porno", "orgasm", "erotisk",
        "genital", "vagin", "testikkel", "penis", "onani", "onanere", "onanist",
        "prostitu", "lesbi", "lesbe", "pedofil", "incest", "blodskam", "fetisj",
        "sadis", "masochis", "liderlig", "kåt", "naken", "nakne", "pupp(?!e$)",
        "(?<![rkt])rumpe(?!troll)", "tiss", "bæsj", "(?<!s)piss", "promp",
        "kondom", "sæd", "sperm(?!hval)", "menstru", "tampong", "bordell",
        "hallik", "svarting", "sigøyn", "mongol", "(?<!so)narko(?!se|lep)", "hasj",
        "kokain", "heroin", "amfetamin", "cannabis", "marihuana", "opium",
        "satan", "utukt", "voldt", "forfør", "stripp", "striptease",
        "(?<!s)kjønns", "idiot", "tulling", "(?<![sk])jøde", "homse", "rasshøl",
        "rasshull"))),
    "en": re.compile("|".join((
        "fuck", "shit", "cunt", "dick", "cock", "pussy", "slut", "(?<!sa)whor",
        "bitch", "nigg", "fag", "porn", "jizz", "piss", "dildo", "boob", "nazi",
        "bastard", "damn", "sex", "orgasm", "(?<!scl)erotic", "(?<!con)genital",
        "vagin", "testic", "scrot", "penis", "masturb", "fornic", "prostitut",
        "adulter(?!at|an)", "lesbian", "pederast", "sodom", "incest", "molest",
        "fetish", "masoch", "sadis", "lecher", "lewd", "bawd", "(?<![is])smut",
        "obscen", "raunch", "harlot", "strumpet", "hussy", "floozy",
        "pimp(?!le|ly|ern)", "brothel", "condom(?!in)", "(?<!angio)sperm",
        "menstru", "tampon", "seduc", "cuckold", "striptease", "erectile",
        "idiot"))),
}


def fetch():
    """Download every source that is not already in src/."""
    for folder, name, url in DOWNLOADS:
        dest = SRC / folder / name
        if dest.exists():
            continue
        dest.parent.mkdir(parents=True, exist_ok=True)
        part = dest.with_name(name + ".part")
        print(f"fetching {url}", file=sys.stderr)
        with urllib.request.urlopen(url, timeout=120) as r, open(part, "wb") as f:
            while chunk := r.read(1 << 20):
                f.write(chunk)
        part.rename(dest)  # only a complete download gets the real name


def read_list(path):
    """One word per line; '#' starts a comment. Missing file = empty list."""
    out = set()
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            word = line.split("#", 1)[0].strip().lower()
            if word:
                out.add(word)
    return out


def read_freq(path):
    """hermitdave format: 'word count' per line, already lower case."""
    freq = defaultdict(int)
    with open(path, encoding="utf-8") as f:
        for line in f:
            parts = line.split()
            if len(parts) == 2:
                freq[parts[0].lower()] += int(parts[1])
    return freq


def rank(units, closed, freq):
    """Score each unit by the counts of its forms (see the purpose block).

    units: {base form: {form: strong}}, every open-class word that competes for
    a form, listed or not. A weak claim (a Norwegian imperative) does not stop
    a form counting as another unit's own: "hus" is the noun far more often
    than the imperative of "huse". It still shares in the split, so "vent!"
    goes to "vente", whose other forms are common, and not to "venne".
    closed: the forms owned by a function word, which take the whole count.
    """
    owners = defaultdict(list)
    for unit in sorted(units):
        for form in units[unit]:
            owners[form].append(unit)
    rivals = {f: [o for o in us if units[o][f]] or us for f, us in owners.items()}
    # What a unit earns from forms nobody else has a claim on as strong as its
    # own: "bil" keeps "bil" (the verb "bile" only has it as an imperative),
    # so the axe "bile" cannot take "bilen" off the car.
    own = defaultdict(int)
    for form, us in sorted(rivals.items()):
        if len(us) == 1 and form not in closed:
            own[us[0]] += freq.get(form, 0)
    score = {}
    for unit, forms in units.items():
        total = 0.0
        for form in sorted(forms):
            count = freq.get(form, 0)
            if not count or form in closed:
                continue
            # +1 so a tie of zeros splits evenly
            total += count * (own[unit] + 1) / sum(own[o] + 1 for o in owners[form])
        score[unit] = total
    return score


def finish(lang, eligible, score, closed, freq):
    """Turn scored units into the ranked, filtered word list.

    eligible: the base forms that may be listed (nouns, verbs, adjectives).
    """
    keep = read_list(HERE / f"keep-{lang}.txt")
    exclude = read_list(HERE / f"exclude-{lang}.txt")
    crude = read_list(SRC / "ldnoobw" / ("no" if lang == "nb" else "en"))
    ranked = []
    for word in eligible:
        s = score.get(word, 0)
        if not LETTERS[lang].fullmatch(word) or word not in freq or s < MIN_SCORE[lang]:
            continue
        if word in exclude or word in crude:
            continue
        if word not in keep and (word in closed or CRUDE[lang].search(word)):
            continue
        ranked.append((-s, word))
    ranked.sort()  # by score, ties alphabetical: deterministic
    return [w for _, w in ranked]


# -- Norwegian ---------------------------------------------------------------

# Ordbank's first tag word for the classes that take a shared form's count.
# Interjections are not among them: "takk" and "hjelp" are nouns as well.
# Adverbs are, but only of an inflected form ("bare" is "only", not the plural
# of "bar"): ordbank also files "vann", "stein" and "fly" as adverbs, for
# "vasstrukken"-style uses nobody means, so an adverb spelled like a listed
# base form leaves it alone.
NB_CLOSED = {"det", "prep", "konj", "sbu", "pron", "inf-merke"}


def build_nb():
    freq = read_freq(SRC / "subs-no" / "no_full.txt")
    with tarfile.open(SRC / "ordbank" / "20220201_norsk_ordbank_nob_2005.tar.gz") as tar:
        def rows(name):
            raw = tar.extractfile(name).read().decode("latin-1")
            return [l.split("\t") for l in raw.splitlines()[1:] if l]
        grunnform = {int(r[1]): r[2] for r in rows("lemma.txt")}
        units = defaultdict(dict)  # base form -> {form: strong claim}
        eligible = set()
        closed, adverbs = set(), set()
        for r in rows("fullformsliste.txt"):
            lid, form, tag = int(r[1]), r[2], r[3].split()
            cls, base = tag[0], grunnform.get(lid, form)
            if cls in NB_CLOSED or "<ordenstall>" in tag:
                closed.add(form)  # ordinals too: "første" is a numeral here
                continue
            if cls == "adv":
                adverbs.add(form)
                continue
            if cls == "subst" and "appell" not in tag:
                continue  # proper nouns neither list nor compete
            if cls not in ("subst", "verb", "adj", "interj"):
                continue  # abbreviations, symbols, prefixes, multiword
            weak = tag[:2] == ["verb", "imp"]
            units[base][form] = units[base].get(form, False) or not weak
            if form != base:
                continue
            if (cls == "subst" and (("ent" in tag and "ub" in tag) or "ubøy" in tag)) \
                    or (cls == "verb" and tag[1] == "inf") \
                    or (cls == "adj" and "pos" in tag and "<perf-part>" not in tag
                        and "<pres-part>" not in tag):
                eligible.add(base)
    closed |= adverbs - eligible
    score = rank(units, closed, freq)
    return finish("nb", eligible, score, closed, freq)


# -- English -----------------------------------------------------------------

# 2of12id's own function-word classes: conjunction/preposition, pronoun,
# spoken contraction. Interjections ("I") stay open: "boy", "help" and "please"
# are interjections too, and they should keep their counts.
EN_CLOSED_POS = {"C", "P", "S"}
# Modal and auxiliary senses, which 2of12id files as ordinary verbs.
EN_MODALS = {("can", "{be able}"), ("will", "{future}"), ("must", "{have to}"),
             ("may", ""), ("shall", ""), ("ought", "")}


def build_en():
    freq = read_freq(SRC / "subs-en" / "en_full.txt")
    with tarfile.open(SRC / "wordnet" / "WNdb-3.0.tar.gz") as tar:
        index = tar.extractfile("dict/index.adj").read().decode("latin-1")
        adjectives = {l.split(" ", 1)[0] for l in index.splitlines() if l[:1] != " "}
    closed = read_list(HERE / "closed-en.txt")  # determiners, numerals, adverbs
    units = defaultdict(dict)
    eligible = set()
    for line in (SRC / "12dicts" / "2of12id.txt").read_text(encoding="latin-1").splitlines():
        # "word POS {sense}: form  form (variant) | form ..." with markers
        head, _, rest = line.partition(":")
        head = head.split()
        word, pos, sense = head[0].lstrip("+-"), head[1].rstrip("?"), " ".join(head[2:])
        rest = re.sub(r"\{[^}]*\}", " ", rest)
        # Archaic forms (@art, @wast) are left out, or "art" would count as "be".
        infl = {t.strip("-+~!()") for t in re.split(r"[\s/|]+", rest) if "@" not in t}
        infl = {t for t in infl if t.isalpha()} | {word}
        if pos in EN_CLOSED_POS or (word, sense) in EN_MODALS:
            closed |= infl
            continue
        if pos not in ("N", "V", "A", "I"):
            continue
        for form in infl:
            units[word][form] = True
        # 2of12id's "A" is adjective *or adverb*; WordNet tells them apart.
        if pos in ("N", "V") or (pos == "A" and word in adjectives):
            eligible.add(word)
    score = rank(units, closed, freq)
    return finish("en", eligible, score, closed, freq)


def write(lang, words):
    OUT.mkdir(exist_ok=True)
    text = "".join(w + "\n" for w in words)
    (OUT / f"{lang}.txt").write_text(text, encoding="utf-8")
    print(f"words/{lang}.txt: {len(words)} words, {len(text.encode())} bytes", file=sys.stderr)


def check(lang, words):
    """The contract in DESIGN.md §4, asserted over every line of both files."""
    assert len(words) == len(set(words)), "duplicates"
    for w in words:
        assert LETTERS[lang].fullmatch(w), w
    skip = (OUT / f"{lang}-skip.txt").read_text(encoding="utf-8").splitlines()
    assert len(skip) == len(set(skip)), "duplicates in skip list"
    for w in skip:
        assert LETTERS[lang].fullmatch(w) and len(w) <= 6, w


def selftest():
    """rank() on a toy case: the car keeps its forms from the axe."""
    units = {"bil": {"bil": True, "bilen": True},
             "bile": {"bil": False, "bilen": True, "bile": True},
             "vår": {"vår": True, "våren": True}}
    s = rank(units, {"vår"}, {"bil": 100, "bilen": 50, "bile": 1, "vår": 900, "våren": 5})
    assert s["bil"] > 140 and s["bile"] < 10 and s["vår"] == 5, s


def main():
    selftest()
    fetch()
    for lang, build in (("nb", build_nb), ("en", build_en)):
        words = build()
        check(lang, words)
        write(lang, words)


if __name__ == "__main__":
    main()
