# Endigo

A daily word game: chain words that fit today's category, each starting with the last letter of the one before. You get 15 seconds for each word, and the round lasts until they run out. Words in a row build a combo with a doubling bonus; each round has 3 skips, and using one ends the combo. Rarer words score more.

## Run it locally
npm install
npm run dev      # open http://localhost:3000
npm test         # run tests

## Daily puzzles stay secret

The server works out each day's puzzle (`features/game/schedule.ts`) and `/api/daily` only gives out ones that are already live. This code is public, so from puzzle #30 the pick also depends on `DAILY_SECRET`, a long random text kept in Vercel (Production only). Never change it: that would change the current day's puzzle too. Without it the game still works, but future puzzles could be worked out.

## How we work
Every change: new branch -> pull request -> CI passes -> merge.

## Scoring
Each word's points are fixed in advance: length points + rarity points (see lib/scoring.ts).
