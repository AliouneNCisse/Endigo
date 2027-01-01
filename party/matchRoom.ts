import { Server, type Connection, type ConnectionContext } from "partyserver";
import { MatchEngine } from "../features/match/engine";
import type { ClientMessage, Player, ServerMessage } from "../features/match/rules";
import { send, type Env } from "./env";

/** Who plays, and which ticket belongs to which player's id. Bots don't need one. */
export type MatchSetup = { players: Player[]; seats: [ticket: string, playerId: string][] };

/** How long a game waits for players who never turn up. */
const LATE_MS = 15_000;

/**
 * One online game. It only carries messages between the players' connections and the engine, which
 * runs the game and checks every word. Practice games use the same engine.
 */
export class MatchRoom extends Server<Env> {
  private engine: MatchEngine | null = null;
  private seats = new Map<string, string>();
  /** Which player each connection belongs to. */
  private sockets = new Map<string, string>();

  /**
   * Behavior: Sets up the game. The matchmaker does this before it sends the players here. Asking
   *   again changes nothing.
   * Exceptions: Rejects if the setup isn't valid JSON.
   * Returns: 200 when the game is set up, or 404 for any other request.
   * Parameters:
   *   request - a POST to /setup with a MatchSetup as JSON
   */
  async onRequest(request: Request): Promise<Response> {
    if (request.method !== "POST" || !new URL(request.url).pathname.endsWith("/setup")) return new Response("Not found", { status: 404 });
    if (!this.engine) {
      const { players, seats } = (await request.json()) as MatchSetup;
      this.seats = new Map(seats);
      this.engine = new MatchEngine(players, {
        state: (view) => this.broadcast(JSON.stringify({ type: "state", view } satisfies ServerMessage)),
        reject: (playerId, message) => this.reject(playerId, message),
      });
      setTimeout(() => this.engine?.startNow(), LATE_MS);
    }
    return new Response("ok");
  }

  /**
   * Behavior: Lets a player into the game and shows them where it is. Anyone who isn't playing is
   *   told so and disconnected.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   connection - their connection
   *   ctx - the request they connected with, which has their ticket. An id wouldn't do: everyone at
   *     the table can see it.
   */
  onConnect(connection: Connection, ctx: ConnectionContext): void {
    const ticket = new URL(ctx.request.url).searchParams.get("ticket") ?? "";
    const id = this.seats.get(ticket);
    if (!id || !this.engine?.join(id)) {
      send(connection, { type: "error", message: "This game is for other players." });
      connection.close();
      return;
    }
    this.sockets.set(connection.id, id);
    send(connection, { type: "state", view: this.engine.view() });
  }

  /**
   * Behavior: Handles a closed connection. The player has left the game, unless they still have it
   *   open in another tab.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   connection - the one that closed
   */
  onClose(connection: Connection): void {
    const id = this.sockets.get(connection.id);
    this.sockets.delete(connection.id);
    if (id && ![...this.sockets.values()].includes(id)) this.engine?.leave(id);
  }

  /**
   * Behavior: Passes what a player does to the game, always as that connection's own player.
   *   Messages it doesn't understand are ignored.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   connection - who sent it
   *   raw - the message, as JSON text
   */
  onMessage(connection: Connection, raw: string | ArrayBuffer | ArrayBufferView): void {
    const id = this.sockets.get(connection.id);
    if (!id || typeof raw !== "string") return;
    try {
      const msg = JSON.parse(raw) as ClientMessage;
      if (msg.type === "submit" && typeof msg.word === "string") this.engine?.submit(id, msg.word);
      if (msg.type === "skip") this.engine?.skip(id);
      if (msg.type === "back") this.engine?.back(id);
      if (msg.type === "abandon") this.engine?.abandon(id);
    } catch {
      // Not a message we understand.
    }
  }

  /**
   * Behavior: Tells a player, in every tab they have open, that their word didn't count.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   playerId - who to tell
   *   message - why it didn't count
   */
  private reject(playerId: string, message: string): void {
    for (const c of this.getConnections()) if (this.sockets.get(c.id) === playerId) send(c, { type: "rejected", message });
  }
}
