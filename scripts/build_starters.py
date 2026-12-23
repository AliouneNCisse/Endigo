#!/usr/bin/env python3
"""
Pick each category's possible daily starting words and write their definition
and pronunciation, so the game can choose any of them at random.

A word can be a starting word if it:
  - is well known (wordfreq >= STARTER_MIN_FREQUENCY), 4-10 letters,
  - isn't a nickname or a "too general" word,
  - ends in a letter with plenty of words to continue from,
  - has a WordNet meaning in the category (used as the definition), and
  - is in the CMU Pronouncing Dictionary (used for [tahy-ger] /ˈtaɪ ɡər/).

The categories in scripts/curated/starters.json have hand-written definitions there
instead of WordNet's, and only those words are used.

Hand-written entries in data/puzzles.json always win over generated ones.

Usage (after build_category.py, from the project folder):
  python scripts/build_starters.py            # all playable categories
  python scripts/build_starters.py animals    # just one

Definitions come from WordNet 3.0 (Princeton University), which allows reuse
with its license notice; see docs/CREDITS.md.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from build_category import CONFIG, ROOT  # same folder

DATA = ROOT / "data" / "categories"
STARTERS = ROOT / "data" / "starters"
REVIEW = ROOT / "scripts" / "review"

# Categories that exist in the builder but aren't playable yet.
NOT_PLAYABLE = {"mythical"}
STARTER_MIN_FREQUENCY = 3.0
MIN_LENGTH, MAX_LENGTH = 4, 10
# The starting word's last letter must have at least this many words to continue with.
MIN_FOLLOW_UPS = 12
# ...or this many when the starting words were chosen by hand.
MIN_FOLLOW_UPS_CURATED = 5
CURATED_STARTERS = ROOT / "scripts" / "curated" / "starters.json"
# Words the CMU dictionary lists with another meaning's sound first: which of its entries to use.
CMU_ENTRY = {"BASS": 1}
# Words it's missing, or has wrong for this meaning (MOPED the vehicle, not "moped around"), split into syllables.
SOUNDS = {
    "BERET": "B ER0 - EY1",
    "CASTANETS": "K AE2 S - T AH0 - N EH1 T S",
    "FOREARM": "F AO1 R - AA2 R M",
    "FORKLIFT": "F AO1 R K - L IH2 F T",
    "MARACAS": "M ER0 - AA1 - K AH0 Z",
    "MONORAIL": "M AA1 - N AH0 - R EY2 L",
    "MOPED": "M OW1 - P EH2 D",
    "VIOLA": "V IY0 - OW1 - L AH0",
}

# ---------------------------------------------------------------------------
# Pronunciation: CMU dictionary phones (e.g. T AY1 G ER0) -> [tahy-ger] and /ˈtaɪ ɡər/
# ---------------------------------------------------------------------------
RESPELL = {
    "AA": "ah", "AE": "a", "AH": "uh", "AO": "aw", "AW": "ou", "AY": "ahy", "EH": "e", "ER": "er",
    "EY": "ey", "IH": "i", "IY": "ee", "OW": "oh", "OY": "oi", "UH": "oo", "UW": "oo",
    "B": "b", "CH": "ch", "D": "d", "DH": "th", "F": "f", "G": "g", "HH": "h", "JH": "j", "K": "k",
    "L": "l", "M": "m", "N": "n", "NG": "ng", "P": "p", "R": "r", "S": "s", "SH": "sh", "T": "t",
    "TH": "th", "V": "v", "W": "w", "Y": "y", "Z": "z", "ZH": "zh",
}
IPA = {
    "AA": "ɑ", "AE": "æ", "AO": "ɔ", "AW": "aʊ", "AY": "aɪ", "EH": "ɛ", "EY": "eɪ", "IH": "ɪ",
    "IY": "i", "OW": "oʊ", "OY": "ɔɪ", "UH": "ʊ", "UW": "u",
    "B": "b", "CH": "tʃ", "D": "d", "DH": "ð", "F": "f", "G": "ɡ", "HH": "h", "JH": "dʒ", "K": "k",
    "L": "l", "M": "m", "N": "n", "NG": "ŋ", "P": "p", "R": "r", "S": "s", "SH": "ʃ", "T": "t",
    "TH": "θ", "V": "v", "W": "w", "Y": "j", "Z": "z", "ZH": "ʒ",
}


BLENDS = {(a, "R") for a in ("P", "B", "T", "D", "K", "G", "F", "TH")} | {(a, "L") for a in ("P", "B", "K", "G", "F")} | {("K", "W")}


def syllabify(phones: list[str]) -> list[list[str]]:
    """Split phones into syllables: one vowel each; a lone consonant between vowels starts the next syllable."""
    vowels = [i for i, p in enumerate(phones) if p[-1].isdigit()]
    if not vowels:
        return []
    cuts = []
    for here, nxt in zip(vowels, vowels[1:]):
        # The next syllable takes the last consonant, plus the one before if they blend (TR, FL, KW).
        cut = max(here + 1, nxt - 1)
        if cut - 1 > here and (phones[cut - 1], phones[cut]) in BLENDS:
            cut -= 1
            # HAM-STRING, CORK-SCREW
            if cut - 2 > here and phones[cut - 1] == "S" and phones[cut] in ("P", "T", "K"):
                cut -= 1
        cuts.append(cut)
    bounds = [0, *cuts, len(phones)]
    return [phones[a:b] for a, b in zip(bounds, bounds[1:])]


def pronunciation(phones: list[str], syllables: list[list[str]] | None = None) -> dict | None:
    syllables = syllables or syllabify(phones)
    if not syllables:
        return None
    stresses = ["".join(ch for ch in "".join(s) if ch.isdigit()) for s in syllables]
    stress = next((i for i, s in enumerate(stresses) if "1" in s), next((i for i, s in enumerate(stresses) if "2" in s), 0))

    respelled, ipa = [], []
    for i, syl in enumerate(syllables):
        r, p = "", ""
        for ph in syl:
            base, level = (ph[:-1], ph[-1]) if ph[-1].isdigit() else (ph, "")
            if base == "ER":
                r += "ur" if level == "1" else "er"
                p += "ɜr" if level == "1" else "ər"
            elif base == "AH":
                r += "uh"
                p += "ʌ" if level == "1" else "ə"
            else:
                r += RESPELL[base]
                p += IPA[base]
        respelled.append(r)
        ipa.append(("ˈ" if i == stress else "") + p)
    return {"syllables": respelled, "stress": stress, "ipa": " ".join(ipa)}


# ---------------------------------------------------------------------------
# Definition: the WordNet meaning that belongs to the category
# ---------------------------------------------------------------------------
def make_definer(targets: set[str]):
    from nltk.corpus import wordnet as wn

    def ancestors(synset) -> set[str]:
        names, stack, seen = set(), [synset], set()
        while stack:
            s = stack.pop()
            if s in seen:
                continue
            seen.add(s)
            names.update(lemma.lower() for lemma in s.lemma_names())
            stack.extend(s.hypernyms() + s.instance_hypernyms())
        return names

    def define(word: str) -> str | None:
        for s in wn.synsets(word.lower(), pos=wn.NOUN):  # most common meaning first
            if ancestors(s) & targets:
                text = s.definition().split(";")[0].strip()
                return text[:1].upper() + text[1:] + ("" if text.endswith(".") else ".")
        return None

    return define


def pick_starters(category: dict, define, pronounce) -> tuple[dict, list[str]]:
    words: dict[str, float] = category["words"]
    playable = list(words) + list(category.get("aliases", {}))
    follow_ups: dict[str, int] = {}
    for w in playable:
        follow_ups[w[0]] = follow_ups.get(w[0], 0) + 1
    general = set(category.get("general", []))

    starters, skipped = {}, []
    for w, freq in sorted(words.items()):
        if freq < STARTER_MIN_FREQUENCY or not MIN_LENGTH <= len(w) <= MAX_LENGTH or w in general:
            continue
        if follow_ups.get(w[-1], 0) < MIN_FOLLOW_UPS:
            continue
        definition, sound = define(w), pronounce(w)
        if not definition or not sound:
            skipped.append(w)
            continue
        starters[w] = {"partOfSpeech": "noun", "definition": definition, "pronunciation": sound}
    return starters, skipped


def curated_starters(category: dict, definitions: dict[str, str], pronounce) -> tuple[dict, list[str]]:
    """Starting words with hand-written definitions, if they're in the category and lead somewhere."""
    follow_ups: dict[str, int] = {}
    for w in [*category["words"], *category.get("aliases", {})]:
        follow_ups[w[0]] = follow_ups.get(w[0], 0) + 1
    starters, skipped = {}, []
    for w, definition in sorted(definitions.items()):
        sound = pronounce(w)
        if w not in category["words"] or follow_ups.get(w[-1], 0) < MIN_FOLLOW_UPS_CURATED or not sound:
            skipped.append(w)
            continue
        starters[w] = {"partOfSpeech": "noun", "definition": definition, "pronunciation": sound}
    return starters, skipped


def main() -> int:
    import nltk

    nltk.download("wordnet", quiet=True)
    nltk.download("cmudict", quiet=True)
    from nltk.corpus import cmudict

    cmu = cmudict.dict()
    curated = {k: v for k, v in json.loads(CURATED_STARTERS.read_text()).items() if k != "_note"}

    def pronounce(w: str) -> dict | None:
        if w in SOUNDS:
            return pronunciation([], [syl.split() for syl in SOUNDS[w].split(" - ")])
        return pronunciation(cmu[w.lower()][CMU_ENTRY.get(w, 0)]) if w.lower() in cmu else None

    targets = sys.argv[1:] or [*(c for c in CONFIG if c not in NOT_PLAYABLE), *curated]
    STARTERS.mkdir(parents=True, exist_ok=True)
    REVIEW.mkdir(parents=True, exist_ok=True)

    for cat_id in targets:
        category = json.loads((DATA / f"{cat_id}.json").read_text())
        if cat_id in curated:
            starters, skipped = curated_starters(category, curated[cat_id], pronounce)
        else:
            starters, skipped = pick_starters(category, make_definer(CONFIG[cat_id]["wordnet"]), pronounce)
        (STARTERS / f"{cat_id}.json").write_text(json.dumps(starters, indent=2, ensure_ascii=False) + "\n")
        lines = [f"{category['name']}: {len(starters)} possible starting words", ""]
        for w, s in starters.items():
            p = s["pronunciation"]
            spelled = "-".join(x.upper() if i == p["stress"] else x for i, x in enumerate(p["syllables"]))
            lines.append(f"{w:<12} [{spelled}] /{p['ipa']}/  {s['definition']}")
        lines += ["", f"Skipped (no definition or pronunciation found): {', '.join(skipped) or '(none)'}"]
        (REVIEW / f"{cat_id}-starters.txt").write_text("\n".join(lines) + "\n")
        print(f"{category['name']}: {len(starters)} starting words (review: scripts/review/{cat_id}-starters.txt)")

    print("\nDone. Now run: npm test")
    return 0


if __name__ == "__main__":
    sys.exit(main())
