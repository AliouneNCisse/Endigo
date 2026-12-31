# Credits and data sources

- **Word lists:** candidates from [Wiktionary](https://en.wiktionary.org) topic categories
  (CC BY-SA 4.0). Only plain lists of words are stored, no definitions.
- **Word frequencies (rarity):** [wordfreq](https://github.com/rspeer/wordfreq) by Robyn Speer (data CC BY-SA 4.0).
- **New category words and their rarity:** the [Datamuse API](https://www.datamuse.com/api/).
- **Generated definitions and category checks:** WordNet 3.0, Princeton University.

  > WordNet 3.0 Copyright 2006 by Princeton University. All rights reserved.
  > THIS SOFTWARE AND DATABASE IS PROVIDED "AS IS" AND PRINCETON UNIVERSITY MAKES NO
  > REPRESENTATIONS OR WARRANTIES, EXPRESS OR IMPLIED. The name of Princeton University
  > or Princeton may not be used in advertising or publicity pertaining to distribution
  > of the software and/or database.

- **Generated pronunciations:** the [CMU Pronouncing Dictionary](http://www.speech.cs.cmu.edu/cgi-bin/cmudict)
  (Carnegie Mellon University, BSD-style license).
- Hand-written definitions in `data/puzzles.json` and `scripts/curated/starters.json` are original.
- **Word meanings (`data/definitions`):** hand-written in `scripts/curated/definitions`, with WordNet 3.0 (above) for
  the rest. Built by `scripts/build_definitions.py`.
- **Accounts:** [Supabase](https://supabase.com); setup in `supabase/README.md`.
- **Music (`public/music`):** original, made with code for Endigo. No samples or recordings by anyone else.
