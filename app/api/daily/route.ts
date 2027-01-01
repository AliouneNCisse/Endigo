import { NextResponse, type NextRequest } from "next/server";
import { puzzleFor } from "@/features/game/schedule";
import { puzzleNumberFor } from "@/lib/daily";
import { devToolsEnabled } from "@/lib/devDay";

/** Players' clocks can be a little fast: they can have the next puzzle this early. */
const EARLY_MS = 60_000;

/**
 * Behavior: Answers GET /api/daily?n=27 with that day's category and starting word, by the server's
 *   clock. A day that isn't live yet gets today's instead. In test mode (never the live site) any
 *   day works.
 * Exceptions: None. A bad number gets a 400 answer.
 * Returns: The day's number, category and starting word as JSON.
 * Parameters:
 *   request - the request, with the day's number as `n`
 */
export function GET(request: NextRequest) {
  const asked = Number(request.nextUrl.searchParams.get("n"));
  if (!Number.isInteger(asked) || asked < 1 || asked > 1_000_000) {
    return NextResponse.json({ error: "Which day?" }, { status: 400 });
  }
  const latest = puzzleNumberFor(new Date(Date.now() + EARLY_MS));
  const live = asked <= latest || devToolsEnabled();
  const number = live ? asked : puzzleNumberFor(new Date());
  const { category, start } = puzzleFor(number);
  return NextResponse.json(
    { number, category, start },
    // A day's puzzle never changes, but "not yet" does.
    { headers: { "Cache-Control": live && !devToolsEnabled() ? "public, max-age=300, s-maxage=86400" : "no-store" } }
  );
}
