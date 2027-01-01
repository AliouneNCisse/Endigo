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

export default {
  /**
   * Behavior: Sends each request to the room named in its address.
   * Exceptions: Rejects if the room can't be reached.
   * Returns: The room's answer, or 404 if the address isn't a room's.
   * Parameters:
   *   request - what was asked for
   *   env - the rooms, from Cloudflare
   */
  async fetch(request: Request, env: Env): Promise<Response> {
    return (await routePartykitRequest(request, env)) ?? new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
