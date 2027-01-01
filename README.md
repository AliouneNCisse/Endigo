# Endigo

[![CI](https://github.com/AliouneNCisse/Endigo/actions/workflows/ci.yml/badge.svg)](https://github.com/AliouneNCisse/Endigo/actions/workflows/ci.yml)

A daily word-chain game. You get a category and a starting word. Every word you play has to fit the category and begin with the last letter of the one before it, and you have 15 seconds to find each one.

**[Play it at endigo.vercel.app](https://endigo.vercel.app)**. No account needed.

```
Category: Animals

TIGER → RHINO → OCELOT → TOUCAN → NARWHAL → LEMUR → RACCOON → N…
```

![A round in progress: a chain of six animals, a six-word combo on fire, and the clock running to find an animal starting with N](docs/images/play.webp)

It ships with 3,701 words across 12 categories, a definition for every one of them, a daily puzzle that can't be read ahead of time from this public repository, and a four-player mode whose rules run unchanged in a browser tab or on a game server.

**Contents:** [Game modes](#game-modes) · [Scoring](#scoring) · [Running it](#running-it) · [Architecture](#architecture) · [Design decisions](#design-decisions) · [Security and privacy](#security-and-privacy) · [Words and data](#words-and-data) · [Testing](#testing) · [Deployment](#deployment) · [Known limitations](#known-limitations)

## Game modes

| Mode | What it is | Route |
| --- | --- | --- |
| **Daily Challenge** | One puzzle a day, the same for everyone, one try. It changes at 22:00 UTC worldwide. | `/` |
| **Infinite** | The same game with a random category and word each round, as often as you like. | `/infinite` |
| **Round Table** | Four players: five turn-based rounds on a shared word, then a 90-second chain race. Runs against bots by default; online play needs the [game server](#round-table-server). | `/multiplayer` |

Around the game itself:

- **Forgiving input.** Misspellings get a "Did you mean…?" suggestion, and nicknames count (RHINO is accepted, and is the same animal as RHINOCEROS).
- **Refresh-proof rounds.** Reloading returns you to the same round with the clock where it would have been.
- **Accounts, if you want them.** Usernames, saved games, and stats for each mode. Games played before signing up can join the new account.
- **Daily leaderboard.** The server replays every round before it counts, nobody is listed until they choose to be, and a round played before logging in still counts.
- **Friends.** Look at other players' profiles, add friends, and compare the day's scores. Names can be reported, and players blocked. There's no chat, by design.
- **Atmosphere.** Five illustrated animated backgrounds, six original music tracks, a combo meter that catches fire, and Wendy, a small guide who shares facts between rounds.
- **Settings.** Autocorrect, longer reading time, on-screen keyboard, music and volume, and motion. The system's reduced-motion preference is respected.

<table>
  <tr>
    <td><img src="docs/images/results.webp" alt="Results screen with a score of 1,735 and the meaning of NARWHAL unfolded beneath the word"></td>
    <td><img src="docs/images/round-table.webp" alt="Round Table: a player's turn to answer while three bots wait"></td>
  </tr>
  <tr>
    <td align="center">Tap any word to see what it means</td>
    <td align="center">Round Table, practicing against bots</td>
  </tr>
</table>

## Scoring

A word's value is fixed in advance. It never depends on what other players do, so the same word is worth the same today and next year.

| Part | Rule |
| --- | --- |
| **Length** | 10 points a letter for the first 8 letters, then 5 a letter |
| **Rarity** | 0 to 250 points, from how much rarer the word is than the category's most common one |
| **Combo** | +10 for the first word in a row, doubling each time: 20, 40, 80… up to +1,280 |
| **Trap letters** | +40 for a word that starts with X, Q, Z or J |

Rarity also sets the tier: Common, Uncommon (50+), Rare (100+), Epic (150+) or Legendary (180+). Each round has three skips. A skip gives you a random new letter and a full clock, and ends the combo.

The round in the screenshots, scored:

| Word | Length | Rarity | Combo | Total |
| --- | ---: | ---: | ---: | ---: |
| RHINO | 50 | 112 | 10 | 172 |
| OCELOT | 60 | 138 | 20 | 218 |
| TOUCAN | 60 | 137 | 40 | 237 |
| NARWHAL | 70 | 141 | 80 | 291 |
| LEMUR | 50 | 126 | 160 | 336 |
| RACCOON | 70 | 91 | 320 | 481 |
| **Total** | | | | **1,735** |

Round Table uses the same length and rarity points, without combos. Its three skips cost 100, 150 and 250 points instead.

The rules live in [`lib/scoring.ts`](lib/scoring.ts) and [`features/game/reducer.ts`](features/game/reducer.ts).

## Running it

You need Node 22, the version CI uses.

```bash
git clone https://github.com/AliouneNCisse/Endigo.git
cd Endigo
npm install
npm run dev        # http://localhost:3000
```

That's enough to play every mode. The game runs without any of these settings:

| Variable | Where | Without it |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `.env.local`, Vercel | Accounts are off and the account button is hidden |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `.env.local`, Vercel | Same as above. Use the publishable key, never the secret one |
| `DAILY_SECRET` | Vercel, Production only | The game works, but upcoming daily puzzles can be worked out |
| `SCORE_SECRET` | Vercel, Production only | No scores are added to the daily leaderboard. [How to get it](supabase/README.md#daily-leaderboard) |
| `NEXT_PUBLIC_ROUND_TABLE_LIVE` | Vercel | Round Table is practice against bots. Set to `1` for online play |
| `NEXT_PUBLIC_PARTY_HOST` | Vercel | Online play looks for a game server on `localhost:8787` |

> [!WARNING]
> Never change `DAILY_SECRET` on the live site. It decides every puzzle from #30 on, so a new value would replace the current day's puzzle while people are playing it.

In development and on Vercel preview deployments, a test panel lets you jump to other days' puzzles, replay the daily and preview the seasons (Christmas, New Year). It never appears on the live site.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm test` | Unit tests |
| `npm run test:e2e` | Browser tests, on the last build |
| `npm run lint` | ESLint |
| `npm run build` | Production build, including type checking |
| `npm run words` | Rebuilds seven of the word lists from Datamuse |
| `npm run party:dev` / `party:check` / `party:deploy` | Runs, type-checks or deploys the Round Table server |

## Architecture

```mermaid
flowchart LR
  subgraph browser["Browser"]
    ui["React screens"]
    rules["Game rules<br/>pure reducer"]
    engine["Round Table engine<br/>practice games"]
    store[("localStorage<br/>round, settings, unsent games")]
    ui <--> rules
    ui <--> engine
    ui <--> store
  end

  subgraph vercel["Vercel · Next.js"]
    pages["Prerendered pages"]
    daily["GET /api/daily"]
    schedule["Puzzle schedule<br/>server only"]
    daily --> schedule
    check["POST /api/daily/score<br/>replays and signs"]
    check --> schedule
  end

  subgraph supabase["Supabase"]
    auth["Auth"]
    db[("Postgres<br/>row level security")]
  end

  subgraph cloudflare["Cloudflare · optional"]
    lobby["Matchmaker<br/>queue and parties"]
    room["MatchRoom<br/>same engine and rules"]
    lobby --> room
  end

  pages --> ui
  ui -->|"today's puzzle"| daily
  ui -->|"finished daily"| check
  check -->|"signed score"| db
  ui -->|"log in, save games, stats"| auth
  auth --- db
  ui <-.->|WebSocket| lobby
  ui <-.->|WebSocket| room
```

| Layer | Built with |
| --- | --- |
| App | Next.js 16 (App Router, Cache Components), React 19, TypeScript |
| Styling and motion | Tailwind CSS 4, SVG, CSS animation, Canvas |
| Audio | Web Audio API |
| Accounts and stats | Supabase (Auth and Postgres) |
| Multiplayer server | Cloudflare Durable Objects through PartyServer |
| Quality | Vitest, Playwright, ESLint, GitHub Actions |

The app has four runtime dependencies: Next.js, React, React DOM and the Supabase client. Sound effects are synthesized in the browser, and there is no animation, state-management or component library.

### Project layout

```
app/                    Routes, the daily API, privacy page, global styles
features/
  game/                 Daily and Infinite: rules, screens, puzzle schedule, combo effects
  match/                Round Table: rules, engine, practice and online connections
  account/              Sign-up, login, username recovery, profile, deletion
  stats/                The owner's private page: who's playing, totals, reported names
  players/              Other players' profiles, friends, blocking, reporting
  categories/           Loads the word lists and nicknames
lib/                    Logic with no UI: scoring, validation, spelling, sound, music, saved rounds
shared/                 Pieces used by every mode: settings, keyboard, Wendy
  scenery/              The moving backgrounds: sky, forest, owls, bats, night animals
data/                   Generated word lists, definitions and starting words
scripts/                Builds everything in data/
scripts/curated/        Hand-written words and definitions, the source to edit
party/                  Round Table server
supabase/               Database schema and setup guide
tests/                  Unit tests
e2e/                    Browser tests
docs/                   Credits, ideas, images
```

## Design decisions

**The rules are pure functions.** [`reducer.ts`](features/game/reducer.ts) takes a state and an action and returns the next state. It never reads the clock: the time arrives with each action. That makes a whole round testable in milliseconds, including what happens when a word lands just as the time runs out.

**The clock is a deadline, not a countdown.** A round stores the moment its time ends. Refreshing, sleeping the computer or switching tabs can't buy extra thinking time, and restoring a round is a comparison with the current time.

**Tomorrow's puzzle stays on the server.** This repository is public, so a schedule shipped to the browser, or computed from a seed anyone can read, would leak every future puzzle. [`schedule.ts`](features/game/schedule.ts) runs only on the server and mixes in `DAILY_SECRET`, and [`/api/daily`](app/api/daily/route.ts) decides what's live by the server's clock. Ask for a future day and you get today's. A test fails if anything other than the API route uses the schedule.

**The leaderboard never takes the browser's word for a score.** The browser sends what the player did and when, not a number. The server [replays the round](features/game/replay.ts) through the same reducer, works out the score, and signs it. The [database](supabase/schema.sql) accepts only signed scores, once per player per day, and only if the time since they pressed Play fits how long the round took. Because of the signature, the server doesn't need the database's all-powerful key. Guests are timed and checked the same way: the server hands the browser a signed receipt, which becomes a score when they log in.

**Published days never change.** The seven newer categories join the daily from puzzle #33, and the no-repeat rules apply from #30. Both cut-offs are written into the schedule, so adding content can't rewrite a puzzle people have already played.

**One multiplayer engine, two homes.** [`MatchEngine`](features/match/engine.ts) runs the course of a game and knows nothing about networking. Seats and scores, words played, timers and bots each have a class of their own. Practice games run it in the browser. Online games run the same class in a Durable Object, which keeps the official time and checks every word itself.

**Definitions are built, not fetched.** Every word's meaning is generated ahead of time and loaded one category at a time, so tapping a word involves no third-party request, key or daily limit. The build script stops if any word is left without one.

**Scenery gets a frame budget.** The backgrounds are large SVGs, and repainting one 60 times a second made phones stutter. On phones and tablets the scenery advances 20 times a second, leaving the rest of the time for typing and the combo effects. With motion off, the scene holds still instead of disappearing.

**Losing the connection doesn't lose a game.** Finished games wait in the browser until the account has them, and a unique key per game means a retry can't count twice.

## Security and privacy

The browser holds only a publishable key, so the database assumes any request could be hostile. The rules are in [`supabase/schema.sql`](supabase/schema.sql).

- **Row level security** on every table: players can read and add only their own rows. No rule allows updating or deleting a finished game.
- **Usernames are decided by the database.** Uniqueness (ignoring capitals), length, reserved names and the profanity filter are all enforced there. The browser's checks only make the form friendlier.
- **Account emails give nothing away.** Password and username recovery answer the same whether or not an address has an account.
- **Accounts are for players 13 and over.** The birthday is checked in the browser and never sent or saved. Younger players can play everything without an account.
- **Usage numbers are anonymous.** The live site keeps daily totals and error messages in its own database, with no ids or third-party scripts, and sends nothing from browsers with Do Not Track or Global Privacy Control on.
- **Players can delete their account themselves**, which removes their profile and games with it.
- **Online players can't play for each other.** Each one gets a private ticket for their game, and the game server only answers the game's own site.
- **Response headers** stop other sites framing the game, and turn off browser features it doesn't use, such as the camera, microphone and location.

What the game stores, and why, is on the [privacy page](https://endigo.vercel.app/privacy).

## Words and data

| Category | Words | | Category | Words |
| --- | ---: | --- | --- | ---: |
| Plants | 515 | | Body parts | 302 |
| Animals | 466 | | Vehicles | 256 |
| Jobs | 420 | | Instruments | 202 |
| Foods | 393 | | Sports | 180 |
| Household items | 341 | | Countries | 166 |
| Clothing | 324 | | Mythical creatures | 136 |

Another 124 nicknames and alternate names map to these words. About 600 are used as starting words, each with a definition and pronunciation. Mythical creatures appears in Round Table only.

Apart from the 11 hand-written puzzles in `data/puzzles.json`, everything in `data/` is generated. Edit the sources in `scripts/curated/` and rebuild:

| Script | Produces | Source |
| --- | --- | --- |
| `build_category.py` | Animals, Foods, Countries, Jobs, Mythical creatures | Wiktionary, checked against WordNet, ranked with wordfreq |
| `datamuse.mjs` | The other seven categories | Datamuse. New words need a person's approval |
| `build_starters.py` | Starting words and pronunciations | WordNet, CMU Pronouncing Dictionary, hand-written entries |
| `build_definitions.py` | A meaning for every word, 150 characters at most | Hand-written first, then WordNet |

The Python scripts need their own environment:

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r scripts/requirements.txt
python -m nltk.downloader wordnet
python scripts/build_definitions.py
```

`npm run words` needs only Node, but Datamuse requires a key from February 1, 2027: put it in `.env.local` as `DATAMUSE_KEY`. Rebuilding a list can change what its words are worth, so review the diff before merging.

## Testing

```bash
npm test            # unit tests, a few seconds

npx playwright install chromium   # once
npm run build && npm run test:e2e # plays the built site in a real browser
```

The unit tests aim at what would be expensive to get wrong:

- **Rules under abuse.** Random keys, submissions, skips and clock jumps are thrown at the reducer to check that no sequence breaks the rules.
- **Fake scores.** Rounds that are too fast, too slow, out of order or made up are refused, by the replay and by the database rules, which run in a real Postgres.
- **Damaged saves.** Old, edited or corrupted browser data has to be repaired or ignored, never crash the game.
- **The puzzle schedule.** Past puzzles stay the same, future ones stay hidden, and words and categories don't return too soon.
- **Content.** Every playable word has a definition, and every nickname leads to a real word.
- **Round Table.** Full games run on a simulated clock, covering turns, bots, skips and players who leave.
- **The lobby.** Parties, codes and the queue, including which groups share a table and when bots step in.
- **Filters in step.** The username filter exists in TypeScript and SQL, and a test checks that their word lists match.

The browser tests play the daily from start to results, refresh in the middle of a round, use every skip, and start a Round Table game, on a computer and a phone-sized screen. They also check that no page throws an error or scrolls sideways.

Every push and pull request runs lint, unit tests, a production build and the browser tests in [GitHub Actions](.github/workflows/ci.yml).

## Deployment

**Website.** Import the repository into Vercel and add the variables [above](#running-it). Merging to `main` deploys to production, and every pull request gets a preview link.

**Accounts.** Follow [`supabase/README.md`](supabase/README.md): run `schema.sql`, set the site's URLs, and connect an email service. The schema is safe to run again after an update.

<a id="round-table-server"></a>
**Round Table server.** Follow [`party/README.md`](party/README.md) to deploy it to Cloudflare. Then set `NEXT_PUBLIC_PARTY_HOST` to its address and `NEXT_PUBLIC_ROUND_TABLE_LIVE` to `1`, and redeploy the site.

## Known limitations

- **Personal stats are reported by the browser.** A determined player could fake their own. The daily leaderboard doesn't use them.
- **The leaderboard proves a round was possible, not that a person played it.** The word lists are public, so a script could still find good words in time.
- **"One try a day" is kept in the browser.** A private window gets another go.
- **The word lists are public**, both here and in the browser, because words are checked on the device for instant feedback.
- **Browser tests run in Chromium only,** and don't cover accounts or online Round Table, which need live services.
- **English only.**

## Contributing

Every change follows the same path: new branch, pull request, green CI, merge. Before opening one:

- Put game rules in plain functions rather than components, with a test for each change.
- Comment every class, method and function in a `.ts` file with its Behavior, Exceptions, Returns and Parameters. A test checks that they match the code.
- Keep word values fixed. Never score from live player data.
- Edit `scripts/curated/`, not the generated files in `data/`.
- Never commit keys or `.env` files.

Ideas under consideration, including a chase mode, are in [`docs/IDEAS.md`](docs/IDEAS.md).

## Credits and license

Copyright © 2026 [Alioune N. Cisse](https://github.com/AliouneNCisse). All rights reserved.

You're welcome to read this code. Please ask before copying, modifying or redistributing any part of it, including the artwork and the original music.

Word data comes from Wiktionary, wordfreq, Datamuse, WordNet and the CMU Pronouncing Dictionary, and stays under its own licenses. Sources and required notices are in [`docs/CREDITS.md`](docs/CREDITS.md).
