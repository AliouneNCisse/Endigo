/**
 * What the website's server needs to check daily rounds: reading what was sent, and signing things
 * only it could have signed. It keeps nothing itself, so a guest's round travels as signed notes:
 *
 * - A ticket, when a guest presses Play: which puzzle, and when.
 * - A receipt, when they finish: the score the server worked out. It goes on the leaderboard once
 *   they log in, on one account only.
 *
 * Only for the server: these use SCORE_SECRET.
 */
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { puzzleNumberFor } from "@/lib/daily";
import { isMoves } from "@/lib/savedRun";
import { replay, type Replay } from "@/features/game/replay";
import { puzzleFor } from "@/features/game/schedule";

/** Far more than any real round, so that nobody can keep the server busy with a huge one. */
const MOST_MOVES = 300;
const MOST_BYTES = 30_000;
/** How far a round's length may be from the time since Play was pressed. The database allows logged-in players the same. */
const EARLY_MS = 5_000;
const LATE_MS = 90_000;

type Ticket = { puzzle: number; at: number; round: string };
type Receipt = Replay & { puzzle: number; round: string };

/**
 * Behavior: Gives an answer with nothing but an explanation.
 * Exceptions: None.
 * Returns: The response.
 * Parameters:
 *   status - the HTTP status
 *   error - what was wrong
 */
export const refuse = (status: number, error: string) => NextResponse.json({ error }, { status });

/**
 * Behavior: Gets the key that signs scores.
 * Exceptions: None.
 * Returns: The key, or null if the leaderboard isn't set up.
 * Parameters: None.
 */
export const scoreSecret = (): string | null => process.env.SCORE_SECRET?.trim() || null;

/**
 * Behavior: Reads what the browser sent.
 * Exceptions: None.
 * Returns: Its fields, or null if it's too long or isn't a JSON object.
 * Parameters:
 *   request - the request
 */
export async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  const text = await request.text();
  if (text.length > MOST_BYTES) return null;
  try {
    const body = JSON.parse(text) as unknown;
    return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Behavior: Reads whose login came with a request. It isn't checked here: the database checks it, and
 *   a signature only works for the player it names.
 * Exceptions: None.
 * Returns: The login and the player's id, or null if there isn't one.
 * Parameters:
 *   request - the request
 */
export function loginIn(request: Request): { token: string; player: string } | null {
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  try {
    const { sub } = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()) as { sub?: unknown };
    return typeof sub === "string" && /^[0-9a-f-]{36}$/.test(sub) ? { token, player: sub } : null;
  } catch {
    return null;
  }
}

/**
 * Behavior: Says whether a day's scores are still being taken. A round that began just before the
 *   daily reset can finish after it, and a guest may take a while to log in.
 * Exceptions: None.
 * Returns: True for today's puzzle and yesterday's.
 * Parameters:
 *   puzzle - the day's puzzle number, or anything else the browser sent
 */
export function isOpenDay(puzzle: unknown): puzzle is number {
  const today = puzzleNumberFor(new Date());
  return puzzle === today || puzzle === today - 1;
}

/**
 * Behavior: Plays a daily round again to work out its score.
 * Exceptions: None.
 * Returns: How it went, "unreadable" if it isn't a round, or "impossible" if it couldn't have happened.
 * Parameters:
 *   puzzle - the day's puzzle number
 *   moves - what the browser says the player did
 */
export function checkRound(puzzle: number, moves: unknown): Replay | "unreadable" | "impossible" {
  if (!isMoves(moves) || moves.length > MOST_MOVES) return "unreadable";
  return replay(puzzleFor(puzzle), moves) ?? "impossible";
}

/**
 * Behavior: Signs some values for the database, which works the same signature out for itself.
 * Exceptions: None.
 * Returns: The signature.
 * Parameters:
 *   secret - the key
 *   values - what's being signed, in the database's order
 */
export const sign = (secret: string, values: (string | number)[]) => createHmac("sha256", secret).update(values.join("|")).digest("hex");

/**
 * Behavior: Writes a note that only this server could have signed. The browser keeps it and can read
 *   it, but can't change it.
 * Exceptions: None.
 * Returns: The note.
 * Parameters:
 *   secret - the key
 *   kind - what the note is for, so one kind can't be passed off as the other
 *   content - what it says
 */
function write(secret: string, kind: "ticket" | "receipt", content: Ticket | Receipt): string {
  const text = Buffer.from(JSON.stringify(content)).toString("base64url");
  return `${text}.${sign(secret, [kind, text])}`;
}

/**
 * Behavior: Reads a note back, if this server really signed it.
 * Exceptions: None.
 * Returns: What it says, or null if it's been changed or isn't a note of this kind.
 * Parameters:
 *   secret - the key
 *   kind - what the note should be for
 *   note - what the browser sent
 */
function read(secret: string, kind: "ticket" | "receipt", note: unknown): unknown {
  if (typeof note !== "string") return null;
  const [text, signature = ""] = note.split(".");
  const [given, expected] = [Buffer.from(signature), Buffer.from(sign(secret, [kind, text]))];
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return JSON.parse(Buffer.from(text, "base64url").toString());
}

/**
 * Behavior: Notes that a guest has just started today's puzzle.
 * Exceptions: None.
 * Returns: The ticket.
 * Parameters:
 *   secret - the key
 *   puzzle - the day's puzzle number
 */
export const writeTicket = (secret: string, puzzle: number) => write(secret, "ticket", { puzzle, at: Date.now(), round: randomUUID() });

/**
 * Behavior: Reads a guest's ticket.
 * Exceptions: None.
 * Returns: What it says, or null if this server didn't write it.
 * Parameters:
 *   secret - the key
 *   note - what the browser sent
 */
export const readTicket = (secret: string, note: unknown) => read(secret, "ticket", note) as Ticket | null;

/**
 * Behavior: Says whether a round's length fits the time since its ticket, so a round can't be worked
 *   out slowly and sent in afterwards.
 * Exceptions: None.
 * Returns: True if it fits.
 * Parameters:
 *   ticket - the guest's ticket
 *   tookMs - how long the round lasted
 */
export function timeFits(ticket: Ticket, tookMs: number): boolean {
  const since = Date.now() - ticket.at;
  return since >= tookMs - EARLY_MS && since <= tookMs + LATE_MS;
}

/**
 * Behavior: Notes the score of a guest's finished round.
 * Exceptions: None.
 * Returns: The receipt.
 * Parameters:
 *   secret - the key
 *   ticket - the round's ticket
 *   result - how the round went
 */
export const writeReceipt = (secret: string, { puzzle, round }: Ticket, result: Replay) => write(secret, "receipt", { ...result, puzzle, round });

/**
 * Behavior: Reads a guest's receipt.
 * Exceptions: None.
 * Returns: What it says, or null if this server didn't write it.
 * Parameters:
 *   secret - the key
 *   note - what the browser sent
 */
export const readReceipt = (secret: string, note: unknown) => read(secret, "receipt", note) as Receipt | null;

/**
 * Behavior: Calls one of the database's functions as the player.
 * Exceptions: None.
 * Returns: null if it worked, or the answer to give if it didn't: 401 for a login that has run out,
 *   409 if it was refused for good, 503 if it's worth trying again later.
 * Parameters:
 *   name - the function's name
 *   token - the player's login
 *   values - what to call it with
 */
export async function askDatabase(name: string, token: string, values: object): Promise<NextResponse | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return refuse(503, "The leaderboard isn't set up");
  const answer = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(values),
    signal: AbortSignal.timeout(8_000),
  }).catch(() => null);
  if (answer?.ok) return null;
  if (answer?.status === 401) return refuse(401, "Log in first");
  // 404: the database hasn't been updated with this function yet
  if (!answer || answer.status >= 500 || answer.status === 404 || answer.status === 429) return refuse(503, "The database didn't answer");
  return refuse(409, "The score wasn't accepted");
}
