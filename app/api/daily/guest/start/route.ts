import { NextResponse } from "next/server";
import { refuse, scoreSecret, writeTicket } from "../../checkScore";
import { puzzleNumberFor } from "@/lib/daily";

/**
 * Behavior: Answers POST /api/daily/guest/start, when someone who isn't logged in presses Play on
 *   today's daily.
 * Exceptions: None.
 * Returns: A signed ticket with the time as JSON, or 503 if the leaderboard isn't set up.
 * Parameters: None.
 */
export async function POST() {
  const secret = scoreSecret();
  if (!secret) return refuse(503, "The leaderboard isn't set up");
  const puzzle = puzzleNumberFor(new Date());
  return NextResponse.json({ puzzle, ticket: writeTicket(secret, puzzle) });
}
