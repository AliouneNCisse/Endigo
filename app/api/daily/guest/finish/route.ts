import { NextResponse, type NextRequest } from "next/server";
import { checkRound, isOpenDay, readBody, readTicket, refuse, scoreSecret, timeFits, writeReceipt } from "../../checkScore";

/**
 * Behavior: Answers POST /api/daily/guest/finish. It plays a guest's round again, right as it ends,
 *   and signs the score so it can go on the leaderboard once they log in.
 * Exceptions: None. Problems become the answer's status.
 * Returns: A signed receipt as JSON. 400 or 422 if the round can't be right, 503 if the leaderboard
 *   isn't set up.
 * Parameters:
 *   request - the ticket from the start, and the moves, as JSON
 */
export async function POST(request: NextRequest) {
  const secret = scoreSecret();
  if (!secret) return refuse(503, "The leaderboard isn't set up");
  const body = await readBody(request);
  const ticket = body && readTicket(secret, body.ticket);
  if (!ticket) return refuse(400, "That isn't a round");
  if (!isOpenDay(ticket.puzzle)) return refuse(400, "That day is over");
  const result = checkRound(ticket.puzzle, body.moves);
  if (result === "unreadable") return refuse(400, "That isn't a round");
  if (result === "impossible" || !timeFits(ticket, result.tookMs)) return refuse(422, "That round couldn't have happened");
  return NextResponse.json({ receipt: writeReceipt(secret, ticket, result) });
}
