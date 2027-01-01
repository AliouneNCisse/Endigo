import { NextResponse, type NextRequest } from "next/server";
import { askDatabase, checkRound, isOpenDay, loginIn, readBody, refuse, scoreSecret, sign } from "../checkScore";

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
  const secret = scoreSecret();
  if (!secret) return refuse(503, "The leaderboard isn't set up");
  const login = loginIn(request);
  if (!login) return refuse(401, "Log in first");

  const body = await readBody(request);
  if (!body) return refuse(400, "That isn't a round");
  const { puzzle, moves } = body;
  if (!isOpenDay(puzzle)) return refuse(400, "That day is over");
  const result = checkRound(puzzle, moves);
  if (result === "unreadable") return refuse(400, "That isn't a round");
  if (result === "impossible") return refuse(422, "That round couldn't have happened");

  const { score, words, tookMs } = result;
  const signature = sign(secret, [login.player, puzzle, score, words, tookMs]);
  const problem = await askDatabase("save_daily_score", login.token, { puzzle, score, words, took_ms: tookMs, signature });
  return problem ?? NextResponse.json({ score, words });
}
