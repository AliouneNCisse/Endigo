/**
 * How many people play, and what breaks. Only totals are kept ("41 dailies finished today"), in the
 * game's own database: no names, no ids, nothing that could be linked to a player or a device.
 * To count who's playing now, each open tab has a random number that's forgotten when it closes.
 *
 * Nothing is sent from test sites, or from browsers that ask not to be tracked.
 */
import type { ModeKey } from "./results";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
/** Remembers, in this browser only, the last day it was counted. */
const COUNTED = "endigo-counted";
/** One broken page can't send reports forever. */
const MOST_REPORTS = 5;

/** This tab's random number, kept until it's closed. */
const VISIT = "endigo-visit";
/** How often an open game says it's still there. */
const STILL_HERE_MS = 60_000;

const counted = new Set<string>();
const reported = new Set<string>();

/**
 * Behavior: Says whether anything may be sent from here.
 * Exceptions: None.
 * Returns: True only on the live site, in a browser that doesn't ask for privacy.
 * Parameters: None.
 */
function allowed(): boolean {
  if (!URL_ || !KEY || process.env.NEXT_PUBLIC_VERCEL_ENV !== "production") return false;
  const { globalPrivacyControl, doNotTrack } = navigator as Navigator & { globalPrivacyControl?: boolean };
  return !globalPrivacyControl && doNotTrack !== "1";
}

/**
 * Behavior: Calls one of the database's functions without waiting for an answer, even if the page
 *   is closing. No login is sent along.
 * Exceptions: None. If it doesn't arrive, it's lost.
 * Returns: Nothing.
 * Parameters:
 *   name - the function
 *   values - what to give it
 */
function send(name: string, values: Record<string, string>): void {
  fetch(`${URL_}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: KEY!, "Content-Type": "application/json" },
    body: JSON.stringify(values),
    keepalive: true,
  }).catch(() => {});
}

/**
 * Behavior: Adds a finished game to today's totals, and the player too the first time that day.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   mode - which mode it was
 *   gameKey - which game, so the same one isn't counted twice
 */
export function countGame(mode: ModeKey, gameKey: string): void {
  if (!allowed() || counted.has(gameKey)) return;
  counted.add(gameKey);
  send("count_event", { event: `${mode}_finished` });
  const today = new Date().toISOString().slice(0, 10);
  try {
    const last = window.localStorage.getItem(COUNTED);
    if (last === today) return;
    window.localStorage.setItem(COUNTED, today);
    send("count_event", { event: "player" });
    if (!last) send("count_event", { event: "new_player" });
  } catch {
    // Storage blocked: the game counts, the player can't.
  }
}

/** What the player is doing: in a round, or just looking around. */
type Doing = ModeKey | "looking";
let doing: Doing = "looking";
let tellNow: (() => void) | null = null;

/**
 * Behavior: Notes what the player is doing, for the count of who's playing now.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   mode - the mode of the round they're in, or null if they aren't in one
 */
export function nowPlaying(mode: ModeKey | null): void {
  const next = mode ?? "looking";
  if (next === doing) return;
  doing = next;
  tellNow?.();
}

/**
 * Behavior: Gets this tab's random number, which survives a refresh but not closing the tab.
 * Exceptions: None.
 * Returns: The number, or null if the browser can't keep one.
 * Parameters: None.
 */
function visitNumber(): string | null {
  try {
    let visit = window.sessionStorage.getItem(VISIT);
    if (!visit) window.sessionStorage.setItem(VISIT, (visit = crypto.randomUUID()));
    return visit;
  } catch {
    return null; // Storage blocked: counting each refresh as someone new would be worse than not counting.
  }
}

/**
 * Behavior: Says that the game is open, now and once a minute, while the page can be seen.
 * Exceptions: None.
 * Returns: A function that stops it.
 * Parameters: None.
 */
export function startStillHere(): () => void {
  const visit = allowed() ? visitNumber() : null;
  if (!visit) return () => {};
  let last = 0;
  const tell = () => {
    if (document.hidden) return;
    last = Date.now();
    send("still_here", { visit, doing });
  };
  // Coming back to the tab counts right away, but flicking between tabs doesn't send a flood.
  const onVisible = () => {
    if (Date.now() - last > STILL_HERE_MS / 2) tell();
  };
  tell();
  tellNow = tell;
  const id = setInterval(tell, STILL_HERE_MS);
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    tellNow = null;
    clearInterval(id);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

/**
 * Behavior: Takes anything that could be personal out of an error's text, and keeps it short.
 * Exceptions: None.
 * Returns: The text that's safe to keep.
 * Parameters:
 *   text - the error's message, or where it happened
 */
export function cleaned(text: string): string {
  return text
    .replace(/[^\s@"'<>(]+@[^\s@"'<>)]+/g, "[email]")
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]*/g, "[login]")
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, "[id]")
    .replace(/[?#][^\s:)]*/g, "")
    .slice(0, 300);
}

/**
 * Behavior: Finds the line of the game's own code where an error happened.
 * Exceptions: None.
 * Returns: The file and line, or an empty text if it isn't in the game's code.
 * Parameters:
 *   stack - the error's stack, if the browser gave one
 *   origin - this site's address
 */
export function placeIn(stack: string | undefined, origin: string): string {
  const line = (stack ?? "").split("\n").find((l) => l.includes(origin));
  return line?.slice(line.indexOf(origin) + origin.length).replace(/\)$/, "") ?? "";
}

/**
 * Behavior: Reports something that broke: what, where, and in which version. Each problem is sent
 *   once per visit. Errors from browser extensions are left out.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   error - whatever was thrown
 */
export function reportError(error: unknown): void {
  if (!allowed() || reported.size >= MOST_REPORTS) return;
  const { name, message, stack } = error instanceof Error ? error : new Error(String(error));
  const place = placeIn(stack, window.location.origin);
  const text = cleaned(`${name}: ${message}`);
  if (!place || reported.has(text + place)) return;
  reported.add(text + place);
  const version = process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "unknown";
  send("report_error", { message: text, place: cleaned(`${window.location.pathname} ${place}`), version });
}
