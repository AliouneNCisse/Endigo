import type { Connection } from "partyserver";
import type { ServerMessage } from "../features/match/rules";
import type { Matchmaker } from "./matchmaker";
import type { MatchRoom } from "./matchRoom";

/** What Cloudflare gives the server: the two kinds of room and its settings, from wrangler.jsonc. */
export type Env = {
  Matchmaker: DurableObjectNamespace<Matchmaker>;
  MatchRoom: DurableObjectNamespace<MatchRoom>;
  /** The sites that may connect, with commas between them. */
  ALLOWED_ORIGINS: string;
};

/**
 * Behavior: Sends one message to one player.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   connection - the player's connection
 *   message - what to tell them
 */
export function send(connection: Connection, message: ServerMessage): void {
  connection.send(JSON.stringify(message));
}
