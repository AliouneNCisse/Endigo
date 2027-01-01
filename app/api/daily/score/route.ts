import { createHmac } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { replay } from "@/features/game/replay";
import { puzzleFor } from "@/features/game/schedule";
import { puzzleNumberFor } from "@/lib/daily";
import { isMoves } from "@/lib/savedRun";

/** Far more than any real round, so that nobody can keep the server busy with a huge one. */
const MOST_MOVES = 300;
const MOST_BYTES = 30_000;

/**
 * Behavior: Gives an answer with nothing but an explanation.
 * Exceptions: None.
 * Returns: The response.
 * Parameters:
 *   status - the HTTP status
 *   error - what was wrong
 */
const refuse = (status: number, error: string) => NextResponse.json({ error }, { status });

/**
 * Behavior: Reads whose login a token is. It isn't checked here: the database checks it, and the
 *   signature only works for the player it names.
 * Exceptions: None.
 * Returns: The player's id, or null if it isn't a login.
 * Parameters:
 *   token - the login, as Supabase made it
 */
function playerIn(token: string): string | null {
  try {
    const { sub } = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()) as { sub?: unknown };
    return typeof sub === "string" && /^[0-9a-f-]{36}$/.test(sub) ? sub : null;
  } catch {
    return null;
  }
}

/**
 * Behavior: Answers POST /api/daily/score. It plays the round again from the player's moves, works
 *   out the score itself, signs it, and hands it to the database as that player. The database
 *   only takes scores with this signature.
 * Exceptions: None. Problems become the answer's status.
 * Returns: The checked score as JSON. 400 or 422 if the round can't be right, 401 without a login,
 *   409 if the database refuses it, 503 if the leaderboard isn't set up.
 * Parameters:
 *   request - the day's number and the moves as JSON, with the player's login
 */
export async function POST(request: NextRequest) {
  const secret = process.env.SCORE_SECRET?.trim();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!secret || !url || !key) return refuse(503, "The leaderboard isn't set up");

  const token = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  const player = playerIn(token);
  if (!player) return refuse(401, "Log in first");

  const text = await request.text();
  if (text.length > MOST_BYTES) return refuse(400, "That's too long");
  let body: { puzzle?: unknown; moves?: unknown };
  try {
    body = (JSON.parse(text) ?? {}) as typeof body;
  } catch {
    return refuse(400, "That isn't a round");
  }
  const { puzzle, moves } = body;
  // A round that began just before the daily reset can finish after it.
  const today = puzzleNumberFor(new Date());
  if (puzzle !== today && puzzle !== today - 1) return refuse(400, "That day is over");
  if (!isMoves(moves) || moves.length > MOST_MOVES) return refuse(400, "That isn't a round");

  const result = replay(puzzleFor(puzzle), moves);
  if (!result) return refuse(422, "That round couldn't have happened");

  const { score, words, tookMs } = result;
  const signature = createHmac("sha256", secret).update([player, puzzle, score, words, tookMs].join("|")).digest("hex");
  const answer = await fetch(`${url}/rest/v1/rpc/save_daily_score`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ puzzle, score, words, took_ms: tookMs, signature }),
    signal: AbortSignal.timeout(8_000),
  }).catch(() => null);
  if (!answer) return refuse(503, "The database didn't answer");
  return answer.ok ? NextResponse.json({ score, words }) : refuse(answer.status === 401 ? 401 : 409, "The score wasn't accepted");
}
