#!/usr/bin/env python3
"""
Write a short definition for every word in the game to data/definitions/<category>.json, so the
results screen can show it straight away: nothing is looked up while people play.

For each word, the first of these that has it:
  1. scripts/curated/definitions/<category>.txt - our own, one "WORD: definition" per line
  2. data/starters/<category>.json - the starting words' definitions
  3. WordNet 3.0 (Princeton University, free to reuse; see docs/CREDITS.md), using a meaning
     that belongs to the category, so BASS under Instruments isn't a fish

It stops if any word is left without one: add it to the .txt file.

Usage, from the project folder (needs: pip install nltk; python -m nltk.downloader wordnet):
  python scripts/build_definitions.py
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from nltk.corpus import wordnet as wn

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
LONGEST = 150

# A word's meaning has to be a kind of one of these.
MEANINGS = {
    "animals": ["animal.n.01"],
    "foods": ["food.n.01", "food.n.02", "edible_fruit.n.01", "beverage.n.01", "vegetable.n.01", "herb.n.02", "flavorer.n.01", "plant_part.n.01"],
    "countries": ["country.n.02"],
    "jobs": ["person.n.01"],
    "mythical": ["imaginary_being.n.01", "spiritual_being.n.01"],
    "sports": ["sport.n.01"],
    "instruments": ["musical_instrument.n.01"],
    "clothing": ["clothing.n.01", "covering.n.02", "footwear.n.01", "fabric.n.01", "adornment.n.01", "fastener.n.02"],
    "body": ["body_part.n.01", "body_covering.n.01", "body_substance.n.01", "anatomical_structure.n.01", "tissue.n.01"],
    "vehicles": ["vehicle.n.01", "conveyance.n.03"],
    "plants": ["plant.n.02", "plant_part.n.01", "fungus.n.01"],
    "household": ["artifact.n.01"],
}


def tidy(text: str) -> str:
    """WordNet's notes, as a sentence: "(botany) a tall tree; used for..." -> "A tall tree." """
    text = text.replace("`", "'")
    text = re.sub(r"^\([^)]*\)\s*", "", text)
    text = re.sub(r"\s*\([^)]*\)", "", text)
    parts = [p.strip(" :,") for p in text.split(";")]
    out = parts[0]
    if len(out) < 25 and len(parts) > 1:
        out = f"{out}; {parts[1]}"
    if len(out) > LONGEST:  # cut at a natural break
        cut = max(out.rfind(", ", 0, LONGEST), out.rfind(" and ", 0, LONGEST), out.rfind(" that ", 0, LONGEST), out.rfind(" having ", 0, LONGEST))
        out = out[:cut] if cut > 40 else out[:LONGEST].rsplit(" ", 1)[0]
    return out[0].upper() + out[1:].rstrip(" ,.:") + "."


def from_wordnet(word: str, category: str) -> str | None:
    roots = {wn.synset(name) for name in MEANINGS[category]}
    for sense in wn.synsets(word.lower(), pos="n"):
        if sense.instance_hypernyms():
            continue  # a particular person or place: STOKER is a job, not the author of Dracula
        if ({sense} | set(sense.closure(lambda s: s.hypernyms()))) & roots:
            return tidy(sense.definition())
    return None


def curated(category: str) -> dict[str, str]:
    path = ROOT / "scripts" / "curated" / "definitions" / f"{category}.txt"
    if not path.exists():
        return {}
    lines = [line.strip() for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]
    return {word.strip(): text.strip() for word, text in (line.split(":", 1) for line in lines)}


def main() -> None:
    missing: list[str] = []
    for category in MEANINGS:
        words = json.loads((DATA / "categories" / f"{category}.json").read_text(encoding="utf-8"))["words"]
        ours = curated(category)
        unknown = sorted(set(ours) - set(words))
        if unknown:
            print(f"{category}: not in the game, so ignored: {', '.join(unknown)}")
        starters_path = DATA / "starters" / f"{category}.json"
        starters = json.loads(starters_path.read_text(encoding="utf-8")) if starters_path.exists() else {}
        out: dict[str, str] = {}
        for word in sorted(words):
            text = ours.get(word) or starters.get(word, {}).get("definition") or from_wordnet(word, category)
            if text:
                out[word] = text
            else:
                missing.append(f"{category}: {word}")
        # The reveal screen shows the same meaning as the results screen.
        for word, starter in starters.items():
            starter["definition"] = out.get(word, starter["definition"])
        if starters:
            starters_path.write_text(json.dumps(starters, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        folder = DATA / "definitions"
        folder.mkdir(exist_ok=True)
        (folder / f"{category}.json").write_text(json.dumps(out, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
        print(f"{category}: {len(out)} definitions")
    if missing:
        sys.exit("No definition for:\n  " + "\n  ".join(missing))


if __name__ == "__main__":
    main()
