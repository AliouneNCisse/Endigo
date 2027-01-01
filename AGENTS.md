<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Endigo project rules
- Game logic lives in lib/ and every change there needs a test in tests/.
- Give each class one job. Comment every class, method and function in a .ts file with Behavior, Exceptions, Returns and Parameters, as in lib/scoring.ts (tests/comments.test.ts checks this).
- Word scores are fixed per word (lib/scoring.ts); never score from live player data.
- Never commit secrets (.env files, tokens, keys).
- Don't hand-edit generated data (e.g. data/puzzles.json once it exists).
