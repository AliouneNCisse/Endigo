/**
 * The game server for Round Table, running on Cloudflare (Durable Objects, via PartyServer):
 *
 * - Matchmaker (one, "global"): the lobby, with its parties and queue.
 * - MatchRoom (one per game): runs the game and keeps the official time, so every player sees the
 *   same turns, timers and scores.
 *
 * Run it locally with `npm run party:dev`, and put it online with `npm run party:deploy`
 * (see party/README.md).
 */
import { routePartykitRequest } from "partyserver";
import type { Env } from "./env";

export { Matchmaker } from "./matchmaker";
export { MatchRoom } from "./matchRoom";

/**
 * Behavior: Says whether a browser may connect: only from the game's own pages (ALLOWED_ORIGINS in
 *   wrangler.jsonc), and only to play. Rooms are set up by the matchmaker, never from outside.
 * Exceptions: None.
 * Returns: True if it may.
 * Parameters:
 *   request - what was asked for
 *   env - the settings, from Cloudflare
 */
export function mayConnect(request: Request, env: Pick<Env, "ALLOWED_ORIGINS">): boolean {
  const origin = request.headers.get("Origin") ?? "";
  return request.headers.get("Upgrade")?.toLowerCase() === "websocket" && env.ALLOWED_ORIGINS.split(",").includes(origin);
}

export default {
  /**
   * Behavior: Sends each request to the room named in its address.
   * Exceptions: Rejects if the room can't be reached.
   * Returns: The room's answer, 403 if it isn't from the game, or 404 if the address isn't a room's.
   * Parameters:
   *   request - what was asked for
   *   env - the rooms, from Cloudflare
   */
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!mayConnect(request, env)) return new Response("Not allowed", { status: 403 });
    return (await routePartykitRequest(request, env)) ?? new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
