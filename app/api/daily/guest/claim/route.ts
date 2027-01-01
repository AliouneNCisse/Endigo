import { NextResponse, type NextRequest } from "next/server";
import { askDatabase, isOpenDay, loginIn, readBody, readReceipt, refuse, scoreSecret, sign } from "../../checkScore";

/**
 * Behavior: Answers POST /api/daily/guest/claim, when a guest has logged in: their checked round
 *   becomes that account's score for the day. The database takes each round once, and only if the
 *   account hasn't played that day.
 * Exceptions: None. Problems become the answer's status.
 * Returns: The score as JSON. 400 if it isn't a receipt or the day is over, 401 without a login, 409
 *   if the database refuses it, 503 if it's worth trying again later.
 * Parameters:
 *   request - the receipt as JSON, with the player's login
 */
export async function POST(request: NextRequest) {
  const secret = scoreSecret();
  if (!secret) return refuse(503, "The leaderboard isn't set up");
  const login = loginIn(request);
  if (!login) return refuse(401, "Log in first");
  const receipt = readReceipt(secret, (await readBody(request))?.receipt);
  if (!receipt) return refuse(400, "That isn't a receipt");
  const { puzzle, score, words, tookMs, round } = receipt;
  if (!isOpenDay(puzzle)) return refuse(400, "That day is over");

  const signature = sign(secret, ["claim", login.player, puzzle, score, words, tookMs, round]);
  const problem = await askDatabase("claim_daily_score", login.token, { puzzle, score, words, took_ms: tookMs, round, signature });
  return problem ?? NextResponse.json({ score, words });
}
