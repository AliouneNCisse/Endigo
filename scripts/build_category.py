#!/usr/bin/env python3
"""
Build Endigo category word lists from Wiktionary + real word frequencies.

For each category it:
  1. Downloads the words in the matching Wiktionary topic categories
     (e.g. "en:Mammals", "en:Birds" for Animals), one level of subcategories deep.
  2. Keeps single words made of letters (3+), and drops proper nouns where they
     don't belong (e.g. dog breeds named after places).
  3. Scores every word with `wordfreq` (how common it is in English, 0-8) and
     drops words almost nobody would know.
  4. Merges with the existing file: keeps your hand-added words and nicknames.
  5. Writes data/categories/<id>.json in the format the game uses, plus a
     review list in scripts/review/<id>.txt for you to skim.

Usage (from the project folder):
  python3 -m venv .venv && source .venv/bin/activate
  pip install -r scripts/requirements.txt
  python scripts/build_category.py            # all categories
  python scripts/build_category.py animals    # just one
  python scripts/build_category.py --refresh  # re-download instead of using the cache

Wiktionary text is CC BY-SA. We only store plain lists of words (no definitions).
"""

from __future__ import annotations

import argparse
import json
import math
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "categories"
CACHE = ROOT / "scripts" / ".cache"
REVIEW = ROOT / "scripts" / "review"

API = "https://en.wiktionary.org/w/api.php"
USER_AGENT = "EndigoWordListBuilder/1.0 (daily word game; github.com/AliouneNCisse/Endigo)"

# ---------------------------------------------------------------------------
# Which Wiktionary categories feed each Endigo category.
# Missing or misspelled Wiktionary categories are reported, not fatal.
# ---------------------------------------------------------------------------
CONFIG: dict[str, dict] = {
    "animals": {
        "name": "Animals",
        "singular": "animal",
        "wiktionary": [
            "en:Mammals", "en:Birds", "en:Fish", "en:Reptiles", "en:Amphibians",
            "en:Insects", "en:Arachnids", "en:Crustaceans", "en:Molluscs",
        ],
        "proper_nouns": False,
    },
    "foods": {
        "name": "Foods",
        "singular": "food",
        "wiktionary": [
            "en:Foods", "en:Fruits", "en:Vegetables", "en:Dishes", "en:Breads",
            "en:Cheeses", "en:Desserts", "en:Nuts", "en:Herbs", "en:Spices",
        ],
        "proper_nouns": False,
    },
    "countries": {
        "name": "Countries",
        "singular": "country",
        "wiktionary": ["en:Countries"],
        "proper_nouns": True,
    },
    "jobs": {
        "name": "Jobs",
        "singular": "job",
        "wiktionary": ["en:Occupations"],
        "proper_nouns": False,
    },
}

# Words less common than this (wordfreq Zipf scale) are dropped as too obscure.
MIN_FREQUENCY = 1.5
# How many levels of Wiktionary subcategories to follow.
SUBCATEGORY_DEPTH = 1
# Words to never include, even if Wiktionary lists them (add to this as you review).
EXCLUDE: dict[str, set[str]] = {
    "animals": set(),
    "foods": set(),
    "countries": set(),
    "jobs": set(),
}

WORD_RE = re.compile(r"^[A-Z]{3,}$")


# ---------------------------------------------------------------------------
# Wiktionary
# ---------------------------------------------------------------------------
def api_get(params: dict) -> dict:
    query = urllib.parse.urlencode({**params, "format": "json", "formatversion": "2", "maxlag": "5"})
    req = urllib.request.Request(f"{API}?{query}", headers={"User-Agent": USER_AGENT})
    for attempt in range(4):
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = json.load(resp)
        if data.get("error", {}).get("code") == "maxlag":
            time.sleep(5 * (attempt + 1))  # Wiktionary is busy; wait and retry.
            continue
        return data
    raise RuntimeError("Wiktionary stayed busy; try again later.")


def category_members(category: str) -> tuple[list[str], list[str]]:
    """All page titles and subcategory names in one Wiktionary category."""
    pages: list[str] = []
    subcats: list[str] = []
    params = {
        "action": "query",
        "list": "categorymembers",
        "cmtitle": f"Category:{category}",
        "cmlimit": "500",
        "cmtype": "page|subcat",
    }
    while True:
        data = api_get(params)
        for m in data.get("query", {}).get("categorymembers", []):
            if m["ns"] == 14:
                subcats.append(m["title"].removeprefix("Category:"))
            elif m["ns"] == 0:
                pages.append(m["title"])
        if "continue" not in data:
            break
        params.update(data["continue"])
        time.sleep(0.2)  # Be polite to Wiktionary's servers.
    return pages, subcats


def fetch_titles(categories: list[str], refresh: bool, depth: int = SUBCATEGORY_DEPTH) -> tuple[set[str], list[str]]:
    """Titles from the categories (and their subcategories), cached on disk."""
    CACHE.mkdir(parents=True, exist_ok=True)
    titles: set[str] = set()
    missing: list[str] = []
    queue = [(c, 0) for c in categories]
    seen: set[str] = set()
    while queue:
        cat, level = queue.pop(0)
        if cat in seen:
            continue
        seen.add(cat)
        cache_file = CACHE / (re.sub(r"[^A-Za-z0-9]+", "_", cat) + ".json")
        if cache_file.exists() and not refresh:
            pages, subcats = json.loads(cache_file.read_text())
        else:
            print(f"  downloading {cat} …")
            pages, subcats = category_members(cat)
            cache_file.write_text(json.dumps([pages, subcats]))
            time.sleep(0.2)
        if not pages and not subcats and level == 0:
            missing.append(cat)
        titles.update(pages)
        if level < depth:
            queue.extend((s, level + 1) for s in subcats)
    return titles, missing


# ---------------------------------------------------------------------------
# Cleaning and scoring
# ---------------------------------------------------------------------------
def to_game_word(title: str, proper_nouns: bool) -> str | None:
    """'crêpe' -> 'CREPE'; None for multi-word, too short, or unwanted proper nouns."""
    if not proper_nouns and title[:1].isupper():
        return None
    plain = unicodedata.normalize("NFKD", title)
    plain = "".join(ch for ch in plain if not unicodedata.combining(ch)).upper()
    return plain if WORD_RE.match(plain) else None


def build(
    cat_id: str,
    titles: set[str],
    frequency,  # callable: word (lowercase) -> Zipf frequency
    existing: dict | None,
    min_frequency: float = MIN_FREQUENCY,
) -> tuple[dict, dict]:
    """Return (category JSON, report). Pure function so it can be tested offline."""
    cfg = CONFIG[cat_id]
    aliases: dict[str, str] = dict((existing or {}).get("aliases", {}))
    hand_added = set((existing or {}).get("words", {}))
    excluded = EXCLUDE.get(cat_id, set())

    candidates = {w for t in titles if (w := to_game_word(t, cfg["proper_nouns"]))}
    words: dict[str, float] = {}
    too_rare: list[str] = []
    for w in sorted(candidates | hand_added):
        if w in excluded or w in aliases:
            continue  # Nicknames stay nicknames (e.g. RHINO -> RHINOCEROS).
        f = round(frequency(w.lower()), 2)
        if f < min_frequency and w not in hand_added:
            too_rare.append(w)
            continue
        words[w] = f if f > 0 else 1.0  # Hand-added words wordfreq doesn't know: treat as very rare.

    # Drop nicknames whose main word disappeared.
    aliases = {a: m for a, m in aliases.items() if m in words and a not in words}

    top = math.ceil(max(words.values()) * 10) / 10 if words else 5.0
    out = {
        "name": cfg["name"],
        "singular": cfg["singular"],
        "top": top,
        "words": dict(sorted(words.items())),
        "aliases": dict(sorted(aliases.items())),
    }

    playable = list(words) + list(aliases)
    starts = {w[0] for w in playable}
    dead_ends = sorted({w[-1] for w in playable} - starts)
    report = {
        "count": len(words),
        "added": sorted(set(words) - hand_added),
        "removed": sorted(hand_added - set(words)),
        "too_rare": too_rare,
        "dead_end_letters": dead_ends,
    }
    return out, report


def write_category(cat_id: str, data: dict) -> None:
    """Same layout as the hand-written files: one word per line."""
    lines = [
        "{",
        f'  "name": {json.dumps(data["name"])},',
        f'  "singular": {json.dumps(data["singular"])},',
        f'  "top": {data["top"]},',
        '  "words": {',
        ",\n".join(f'    "{w}": {f}' for w, f in data["words"].items()),
        "  },",
        '  "aliases": {',
        ",\n".join(f'    "{a}": "{m}"' for a, m in data["aliases"].items()),
        "  }",
        "}",
    ]
    (DATA / f"{cat_id}.json").write_text("\n".join(lines) + "\n")


def write_review(cat_id: str, data: dict, report: dict) -> Path:
    REVIEW.mkdir(parents=True, exist_ok=True)
    path = REVIEW / f"{cat_id}.txt"
    by_freq = sorted(data["words"].items(), key=lambda kv: kv[1])
    lines = [
        f"{data['name']}: {report['count']} words",
        "",
        f"NEW from Wiktionary ({len(report['added'])}). Skim for anything that isn't really a {data['singular']}:",
        "  " + ", ".join(report["added"]) if report["added"] else "  (none)",
        "",
        f"REMOVED compared to the old list ({len(report['removed'])}):",
        "  " + ", ".join(report["removed"]) if report["removed"] else "  (none)",
        "",
        "RAREST 40 (most points, double-check these are real and fair):",
        "  " + ", ".join(f"{w} {f}" for w, f in by_freq[:40]),
        "",
        "Add bad words to EXCLUDE in scripts/build_category.py, then run the script again.",
    ]
    path.write_text("\n".join(lines) + "\n")
    return path


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("categories", nargs="*", help=f"any of: {', '.join(CONFIG)} (default: all)")
    parser.add_argument("--refresh", action="store_true", help="re-download from Wiktionary instead of using the cache")
    args = parser.parse_args()

    try:
        from wordfreq import zipf_frequency
    except ImportError:
        print("Missing wordfreq. Run: pip install -r scripts/requirements.txt", file=sys.stderr)
        return 1

    targets = args.categories or list(CONFIG)
    unknown = [c for c in targets if c not in CONFIG]
    if unknown:
        print(f"Unknown category: {', '.join(unknown)}. Choose from: {', '.join(CONFIG)}", file=sys.stderr)
        return 1

    for cat_id in targets:
        print(f"\n== {CONFIG[cat_id]['name']} ==")
        titles, missing = fetch_titles(CONFIG[cat_id]["wiktionary"], args.refresh)
        if missing:
            print(f"  ⚠ Wiktionary categories not found (check the names): {', '.join(missing)}")
        existing_path = DATA / f"{cat_id}.json"
        existing = json.loads(existing_path.read_text()) if existing_path.exists() else None
        data, report = build(cat_id, titles, lambda w: zipf_frequency(w, "en"), existing)
        write_category(cat_id, data)
        review = write_review(cat_id, data, report)
        print(f"  {report['count']} words (+{len(report['added'])} new, −{len(report['removed'])} removed)")
        if report["dead_end_letters"]:
            print(f"  ⚠ Letters with no words to continue from: {', '.join(report['dead_end_letters'])}")
        print(f"  Review list: {review.relative_to(ROOT)}")

    print("\nDone. Now run: npm test")
    return 0


if __name__ == "__main__":
    sys.exit(main())
