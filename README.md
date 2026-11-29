# Endigo

A 60-second daily word game: chain words that fit today's category, each starting with the last letter of the one before. Rarer words score more.

## Run it locally
npm install
npm run dev      # open http://localhost:3000
npm test         # run tests

## How we work
Every change: new branch -> pull request -> CI passes -> merge.

## Scoring
Each word's points are fixed in advance: length points + rarity points (see lib/scoring.ts).
