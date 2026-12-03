#!/usr/bin/env python3
"""
Build Endigo category word lists from Wiktionary + WordNet + real word frequencies.

For each category it:
  1. Starts from your hand-picked words in scripts/curated/<id>.json (always kept).
  2. Downloads candidate words from Wiktionary topic categories (e.g. en:Mammals).
  3. Keeps a candidate only if it is a single word of 3+ letters, common enough
     to be fair (wordfreq), AND WordNet agrees it can mean that kind of thing
     (e.g. "an animal"). This filters out brands, abbreviations and words like
     ASK or BLUE that Wiktionary files under animals for rare meanings.
  4. Drops new words that end in a letter no word can follow (e.g. ROLEX).
  5. Writes data/categories/<id>.json for the game, plus a review list in
     scripts/review/<id>.txt showing what was added and what was rejected.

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
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "categories"
CURATED = ROOT / "scripts" / "curated"
CACHE = ROOT / "scripts" / ".cache"
REVIEW = ROOT / "scripts" / "review"

API = "https://en.wiktionary.org/w/api.php"
USER_AGENT = "EndigoWordListBuilder/1.1 (daily word game; github.com/AliouneNCisse/Endigo)"

# ---------------------------------------------------------------------------
# Settings for each Endigo category.
#   wiktionary: topic categories to pull candidates from
#   depth:      how many levels of Wiktionary subcategories to follow
#   wordnet:    a candidate must have a WordNet meaning that is a kind of one of these
# ---------------------------------------------------------------------------
CONFIG: dict[str, dict] = {
    "animals": {
        "name": "Animals",
        "singular": "animal",
        "wiktionary": [
            "en:Mammals", "en:Birds", "en:Fish", "en:Reptiles", "en:Amphibians",
            "en:Insects", "en:Arachnids", "en:Crustaceans", "en:Molluscs",
        ],
        "depth": 1,
        "proper_nouns": False,
        "wordnet": {"animal"},
    },
    "foods": {
        "name": "Foods",
        "singular": "food",
        "wiktionary": [
            "en:Foods", "en:Fruits", "en:Vegetables", "en:Dishes", "en:Breads", "en:Cheeses",
            "en:Desserts", "en:Nuts", "en:Herbs", "en:Spices", "en:Cakes", "en:Pastries",
            "en:Soups", "en:Sauces", "en:Meats", "en:Seafood", "en:Pasta", "en:Snacks",
            "en:Sandwiches", "en:Confectionery",
        ],
        "depth": 0,
        "proper_nouns": False,
        "wordnet": {"food", "foodstuff", "nutriment", "dish", "edible_fruit", "vegetable", "baked_goods", "dessert"},
    },
    "countries": {
        "name": "Countries",
        "singular": "country",
        "wiktionary": ["en:Countries"],
        "depth": 0,
        "proper_nouns": True,
        "wordnet": {"country", "nation"},
    },
    # Not playable yet: a starter list for a future "Mythical creatures" category.
    # It isn't registered in features/categories, so the game ignores it until it's big enough.
    "mythical": {
        "name": "Mythical creatures",
        "singular": "mythical creature",
        "wiktionary": ["en:Mythological creatures", "en:Legendary creatures"],
        "depth": 0,
        "proper_nouns": False,
        "wordnet": {"mythical_monster", "mythical_being", "imaginary_being", "monster"},
    },
    "jobs": {
        "name": "Jobs",
        "singular": "job",
        "wiktionary": ["en:Occupations"],
        "depth": 0,
        "proper_nouns": False,
        "wordnet": {
            "worker", "professional", "employee", "skilled_worker", "performer", "creator", "expert",
            "official", "athlete", "scientist", "clergyman", "practitioner", "serviceman",
            "craftsman", "artist", "entertainer", "musician", "specialist", "agent", "leader",
        },
    },
}

# New words less common than this (wordfreq Zipf scale, 0-8) are dropped as too obscure.
MIN_FREQUENCY = 2.0
# Seconds to wait between Wiktionary requests (they rate-limit fast scripts).
REQUEST_DELAY = 1.0
# How many times to retry when Wiktionary says "too many requests" or is busy.
MAX_RETRIES = 8
# Words to never include, even if every check passes (add to this as you review).
EXCLUDE: dict[str, set[str]] = {cat_id: set() for cat_id in CONFIG}
EXCLUDE["animals"] |= {
    # Only an animal in an obscure sense
    "BLUE", "CHAT", "DUN", "HOMER", "JACK", "JENNY", "KIT", "LAYER", "LUCY", "POLL", "ROLLER", "GRUBBY", "BLOWER",
    # Not real animals (kept in the "mythical" list instead)
    "DRAGON", "CYCLOPS",
    # Group names, not animals
    # (Group names like BIRD or RODENT live in scripts/curated/animals.json under "general":
    #  they're never playable, and typing one shows "Be more specific".)
}
EXCLUDE["foods"] |= {
    "BLANC", "COS", "CUT", "DAINTY", "DOG", "GOODY", "GRINDER", "HERO", "JUMBLE", "MAST", "MESS", "MOLE", "DISH", "PRODUCE",
}
EXCLUDE["jobs"] |= {"CONDITIONER", "FLOATER", "GARBO", "GOPHER", "GROOM"}

WORD_RE = re.compile(r"^[A-Z]{3,}$")


# ---------------------------------------------------------------------------
# Wiktionary
# ---------------------------------------------------------------------------
def api_get(params: dict) -> dict:
    query = urllib.parse.urlencode({**params, "format": "json", "formatversion": "2", "maxlag": "5"})
    req = urllib.request.Request(f"{API}?{query}", headers={"User-Agent": USER_AGENT})
    for attempt in range(MAX_RETRIES):
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                data = json.load(resp)
        except urllib.error.HTTPError as err:
            if err.code not in (429, 503):
                raise
            # "Too many requests" / temporarily unavailable: wait as long as they ask, then retry.
            retry_after = err.headers.get("Retry-After")
            wait = int(retry_after) if retry_after and retry_after.isdigit() else 15 * (attempt + 1)
            print(f"    Wiktionary asked us to slow down; waiting {wait}s …")
            time.sleep(wait)
            continue
        if data.get("error", {}).get("code") == "maxlag":
            time.sleep(5 * (attempt + 1))  # Wiktionary is busy; wait and retry.
            continue
        time.sleep(REQUEST_DELAY)
        return data
    raise RuntimeError("Wiktionary kept rate-limiting us. Wait a few minutes and run again; finished parts are cached.")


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
    return pages, subcats


def fetch_titles(categories: list[str], depth: int, refresh: bool) -> tuple[set[str], list[str]]:
    """Titles from the categories (and subcategories up to `depth`), cached on disk."""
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
        if not pages and not subcats and level == 0:
            missing.append(cat)
        titles.update(pages)
        if level < depth:
            queue.extend((s, level + 1) for s in subcats)
    return titles, missing


# ---------------------------------------------------------------------------
# WordNet check: "can this word mean a kind of <animal/food/...>?"
# ---------------------------------------------------------------------------
def make_wordnet_check(targets: set[str]):
    from nltk.corpus import wordnet as wn

    def ancestors(synset) -> set[str]:
        names: set[str] = set()
        stack, seen = [synset], set()
        while stack:
            s = stack.pop()
            if s in seen:
                continue
            seen.add(s)
            names.update(lemma.lower() for lemma in s.lemma_names())
            stack.extend(s.hypernyms() + s.instance_hypernyms())
        return names

    def check(word: str) -> bool:
        return any(ancestors(s) & targets for s in wn.synsets(word.lower(), pos=wn.NOUN))

    return check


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


def build(cat_id: str, titles: set[str], frequency, in_category, curated: dict, min_frequency: float = MIN_FREQUENCY):
    """
    Return (category JSON, report). Pure function so it can be tested offline.
      frequency(word_lowercase) -> Zipf frequency (0-8)
      in_category(word) -> True if WordNet agrees the word fits the category
    """
    cfg = CONFIG[cat_id]
    core = set(curated.get("words", []))
    aliases: dict[str, str] = dict(curated.get("aliases", {}))
    general = set(curated.get("general", []))
    excluded = EXCLUDE.get(cat_id, set()) | general

    words: dict[str, float] = {}
    for w in sorted(core):
        f = round(frequency(w.lower()), 2)
        words[w] = f if f > 0 else 1.0  # Hand-picked words wordfreq doesn't know count as very rare.

    rejected: dict[str, list[str]] = {"too_rare": [], "not_confirmed": [], "dead_end": []}
    candidates = sorted({w for t in titles if (w := to_game_word(t, cfg["proper_nouns"]))} - core)
    for w in candidates:
        if w in excluded or w in aliases:
            continue  # Nicknames stay nicknames (e.g. RHINO -> RHINOCEROS).
        f = round(frequency(w.lower()), 2)
        if f < min_frequency:
            rejected["too_rare"].append(w)
        elif not in_category(w):
            rejected["not_confirmed"].append(w)
        else:
            words[w] = f

    # New words that end in a letter nothing starts with would leave players stuck.
    starts = {w[0] for w in list(words) + list(aliases)}
    for w in [w for w in words if w not in core and w[-1] not in starts]:
        del words[w]
        rejected["dead_end"].append(w)

    aliases = {a: m for a, m in aliases.items() if m in words and a not in words}

    # Rarity baseline: the most common hand-picked word, so stray very common words can't skew it.
    core_freqs = [words[w] for w in core if w in words] or list(words.values())
    top = math.ceil(max(core_freqs) * 10) / 10
    out = {
        "name": cfg["name"],
        "singular": cfg["singular"],
        "top": top,
        "words": dict(sorted(words.items())),
        "aliases": dict(sorted(aliases.items())),
        "general": sorted(general),
    }
    report = {"count": len(words), "added": sorted(set(words) - core), "rejected": rejected}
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
        "  },",
        f'  "general": {json.dumps(data.get("general", []))}',
        "}",
    ]
    (DATA / f"{cat_id}.json").write_text("\n".join(lines) + "\n")


def write_review(cat_id: str, data: dict, report: dict) -> Path:
    REVIEW.mkdir(parents=True, exist_ok=True)
    path = REVIEW / f"{cat_id}.txt"
    article = "an" if data["singular"][0] in "aeiou" else "a"
    rej = report["rejected"]

    def block(title: str, items: list[str]) -> list[str]:
        return [f"{title} ({len(items)}):", "  " + (", ".join(items) if items else "(none)"), ""]

    lines = [f"{data['name']}: {report['count']} words (rarity baseline {data['top']})", ""]
    lines += block(f"ADDED from Wiktionary. Skim for anything that isn't really {article} {data['singular']}", report["added"])
    lines += block("NOT ADDED: WordNet didn't confirm it (add real ones to scripts/curated)", rej["not_confirmed"])
    lines += block("NOT ADDED: too obscure", rej["too_rare"])
    lines += block("NOT ADDED: ends in a letter nothing can follow", rej["dead_end"])
    rarest = sorted(data["words"].items(), key=lambda kv: kv[1])[:40]
    lines += block("RAREST 40 (most points; check they're real and fair)", [f"{w} {f}" for w, f in rarest])
    lines.append("Remove a word: add it to EXCLUDE in scripts/build_category.py. Keep a word: add it to scripts/curated/.")
    path.write_text("\n".join(lines) + "\n")
    return path


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("categories", nargs="*", help=f"any of: {', '.join(CONFIG)} (default: all)")
    parser.add_argument("--refresh", action="store_true", help="re-download from Wiktionary instead of using the cache")
    args = parser.parse_args()

    try:
        import nltk
        from wordfreq import zipf_frequency
    except ImportError:
        print("Missing packages. Run: pip install -r scripts/requirements.txt", file=sys.stderr)
        return 1
    nltk.download("wordnet", quiet=True)

    targets = args.categories or list(CONFIG)
    unknown = [c for c in targets if c not in CONFIG]
    if unknown:
        print(f"Unknown category: {', '.join(unknown)}. Choose from: {', '.join(CONFIG)}", file=sys.stderr)
        return 1

    for cat_id in targets:
        cfg = CONFIG[cat_id]
        print(f"\n== {cfg['name']} ==")
        titles, missing = fetch_titles(cfg["wiktionary"], cfg["depth"], args.refresh)
        if missing:
            print(f"  ⚠ Wiktionary categories not found (check the names): {', '.join(missing)}")
        curated = json.loads((CURATED / f"{cat_id}.json").read_text())
        data, report = build(
            cat_id,
            titles,
            lambda w: zipf_frequency(w, "en"),
            make_wordnet_check(cfg["wordnet"]),
            curated,
        )
        write_category(cat_id, data)
        review = write_review(cat_id, data, report)
        rej = report["rejected"]
        print(
            f"  {report['count']} words (+{len(report['added'])} from Wiktionary; "
            f"skipped {len(rej['not_confirmed'])} unconfirmed, {len(rej['too_rare'])} too obscure, "
            f"{len(rej['dead_end'])} dead ends)"
        )
        print(f"  Review list: {review.relative_to(ROOT)}")

    print("\nDone. Now run: npm test")
    return 0


if __name__ == "__main__":
    sys.exit(main())
