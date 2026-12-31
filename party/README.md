# Multiplayer server (Round Table)

Real-time games run on Cloudflare Durable Objects through PartyServer.

- `Matchmaker` (one room, `global`) holds the queue. When 4 players are waiting it makes a game room and tells them where to go.
- `MatchRoom` (one per game) runs the game: 5 turn-based rounds, then the 90-second chain race, then the podium. It checks every word with the same rules as the Daily Challenge (`features/match/rules.ts`).

## Setup (once)

```bash
npm install -D partyserver wrangler @cloudflare/workers-types
```

## Run it locally

Two terminals:

```bash
npm run party:dev   # the game server on localhost:8787
npm run dev         # the site on localhost:3000
```

Open http://localhost:3000/multiplayer in 4 windows (private windows or other browsers, so each gets its own player).

## Deploy

```bash
npx wrangler login
npm run party:deploy
```

Wrangler prints the address, like `endigo-match.<your-account>.workers.dev`. In Vercel, add the environment variable
`NEXT_PUBLIC_PARTY_HOST` = that host (no `https://`) and `NEXT_PUBLIC_ROUND_TABLE_LIVE` = `1`, then redeploy the site.
Without the second one, Round Table stays in practice mode against bots.
