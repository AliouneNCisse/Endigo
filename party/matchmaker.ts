import { getServerByName, Server, type Connection, type ConnectionContext } from "partyserver";
import { PLAYERS, isBotLikeName, makeBots, type LobbyMessage, type Party, type Player } from "../features/match/rules";
import { isNameAllowed } from "../lib/nameFilter";
import { normalizePartyCode } from "../lib/partyCode";
import { send, type Env } from "./env";
import type { MatchSetup } from "./matchRoom";
import { PartyRegistry } from "./partyRegistry";
import { TableQueue } from "./tableQueue";

/** Someone in the lobby, and how to reach them. */
type Member = Player & { connection: Connection };

/**
 * Behavior: Makes a player's name safe to show to others: only letters, numbers, spaces and _ . -
 *   and at most 16 characters. Rude names, and names kept for bots, are replaced.
 * Exceptions: None.
 * Returns: The name, or "Player" if it can't be used.
 * Parameters:
 *   name - what the browser sent, or null if it sent nothing
 */
function cleanName(name: string | null): string {
  const clean = (name ?? "").replace(/[^\p{L}\p{N} _.-]/gu, "").trim().slice(0, 16);
  return clean && !isBotLikeName(clean) && isNameAllowed(clean) ? clean : "Player";
}

/**
 * The lobby's front desk. There is one, called "global". It keeps track of who is connected,
 * passes what they ask for to the parties (PartyRegistry) and the queue (TableQueue), and tells
 * everyone what came of it. When a table is ready it opens a game room and sends them there.
 */
export class Matchmaker extends Server<Env> {
  private players = new Map<string, Member>(); // by connection id
  private parties = new PartyRegistry({
    get: (key) => this.ctx.storage.get(key),
    put: (key, value) => this.ctx.storage.put(key, value),
  });
  private queue = new TableQueue<Member>();
  private botTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * Behavior: Lets a player into the lobby. If they were already in it (say, they refreshed the
   *   page), the old connection is closed, and leaves its party and the queue.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   connection - their new connection
   *   ctx - the request they connected with, which has their id and name
   */
  onConnect(connection: Connection, ctx: ConnectionContext): void {
    const url = new URL(ctx.request.url);
    const id = (url.searchParams.get("id") ?? connection.id).slice(0, 64);
    for (const [connectionId, member] of [...this.players]) {
      if (member.id !== id) continue;
      this.drop(connectionId);
      member.connection.close(4000, "Opened somewhere else");
    }
    this.players.set(connection.id, { id, name: cleanName(url.searchParams.get("name")), connection });
  }

  /**
   * Behavior: Handles a player closing the page or losing their connection: they leave the queue
   *   and their party.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   connection - the one that closed
   */
  onClose(connection: Connection): void {
    this.drop(connection.id);
  }

  /**
   * Behavior: Does what a player asks for. Messages it doesn't understand are ignored.
   * Exceptions: Rejects if Cloudflare's storage or the new game room can't be reached.
   * Returns: A promise that's done when the request has been dealt with.
   * Parameters:
   *   connection - who is asking
   *   raw - the message, as JSON text
   */
  async onMessage(connection: Connection, raw: string | ArrayBuffer | ArrayBufferView): Promise<void> {
    const me = this.players.get(connection.id);
    if (!me || typeof raw !== "string") return;
    let msg: LobbyMessage | null;
    try {
      msg = JSON.parse(raw) as LobbyMessage | null;
    } catch {
      return;
    }
    switch (msg?.type) {
      case "createParty":
        return this.createParty(me);
      case "joinParty":
        return this.joinParty(me, String(msg.code ?? ""));
      case "leaveParty":
        this.leaveParty(me.id);
        return send(connection, { type: "party", party: null });
      case "queue":
        return this.startQueueing(me);
      case "unqueue":
        return this.stopQueueing(this.parties.partyOf(me.id)?.code ?? me.id);
    }
  }

  /* --- parties --- */

  /**
   * Behavior: Makes a new party for a player, who leaves the queue and any party they were in.
   * Exceptions: Rejects if Cloudflare's storage can't be reached.
   * Returns: A promise that's done when they have been told the code.
   * Parameters:
   *   me - who is making it
   */
  private async createParty(me: Member): Promise<void> {
    this.stopQueueing(me.id); // or they could end up at a table twice
    this.leaveParty(me.id);
    this.tellParty(await this.parties.create({ id: me.id, name: me.name }));
  }

  /**
   * Behavior: Puts a player in a friend's party, and takes them out of the queue and any party
   *   they were in. If they can't join, they're told why and stay where they were.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   me - who is joining
   *   typed - the code as they typed it
   */
  private joinParty(me: Member, typed: string): void {
    const code = normalizePartyCode(typed);
    if (this.parties.partyOf(me.id)?.code === code) return;
    const problem = this.parties.problemJoining(code) ?? (this.queue.has(code) ? "That party is already looking for a game." : null);
    if (problem) return send(me.connection, { type: "partyError", message: problem });
    this.stopQueueing(me.id);
    this.leaveParty(me.id);
    const party = this.parties.join(code, { id: me.id, name: me.name });
    if (party) this.tellParty(party);
  }

  /**
   * Behavior: Takes a player out of their party, tells the others, and stops the party queueing.
   *   Does nothing if they aren't in one.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   playerId - who is leaving
   */
  private leaveParty(playerId: string): void {
    const party = this.parties.leave(playerId);
    if (!party) return;
    this.stopQueueing(party.code);
    this.tellParty(party);
  }

  /**
   * Behavior: Shows a party's members who is in it now.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   party - the party
   */
  private tellParty(party: Party): void {
    for (const member of this.connected(party.members)) send(member.connection, { type: "party", party });
  }

  /* --- the queue --- */

  /**
   * Behavior: Puts a player in the queue, or their whole party if they lead one, and starts any
   *   table that's ready. A member who isn't the leader is told they can't.
   * Exceptions: Rejects if the new game room can't be reached.
   * Returns: A promise that's done when every table that's ready has started.
   * Parameters:
   *   me - who pressed Play
   */
  private async startQueueing(me: Member): Promise<void> {
    const party = this.parties.partyOf(me.id);
    if (party && party.leaderId !== me.id) return send(me.connection, { type: "partyError", message: "Only the party leader can start." });
    const key = party?.code ?? me.id;
    if (this.queue.has(key)) return;
    this.queue.add(key, party ? this.connected(party.members) : [me], Date.now());
    await this.startTables();
  }

  /**
   * Behavior: Takes a player or party out of the queue and tells all of them, not just the one
   *   who cancelled. Does nothing if they weren't in it.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   key - the player's id, or the party's code
   */
  private stopQueueing(key: string): void {
    const members = this.queue.remove(key);
    if (members.length === 0) return;
    for (const m of members) if (this.players.has(m.connection.id)) send(m.connection, { type: "unqueued" });
    this.tellQueue();
  }

  /**
   * Behavior: Tells everyone in the queue how full their table is and when bots will fill it, and
   *   sets a timer for that moment.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters: None.
   */
  private tellQueue(): void {
    const at = this.queue.botsAt();
    const botsIn = at === null ? null : Math.max(0, at - Date.now());
    for (const group of this.queue.groups) {
      const waiting = this.queue.tableFor(group).reduce((n, g) => n + g.members.length, 0);
      for (const m of group.members) send(m.connection, { type: "queue", waiting, needed: PLAYERS, botsIn });
    }
    if (this.botTimer) clearTimeout(this.botTimer);
    this.botTimer = botsIn === null ? null : setTimeout(() => void this.startTables(), botsIn + 50);
  }

  /**
   * Behavior: Starts a game for every table that's ready, then updates those still waiting.
   * Exceptions: Rejects if a new game room can't be reached.
   * Returns: A promise that's done when the games have started.
   * Parameters: None.
   */
  private async startTables(): Promise<void> {
    for (let people = this.queue.takeTable(Date.now()); people; people = this.queue.takeTable(Date.now())) await this.startGame(people);
    this.tellQueue();
  }

  /**
   * Behavior: Opens a game room, tells it who is playing, with bots in any empty seats, and then
   *   sends each player there with a ticket of their own.
   * Exceptions: Rejects if the room can't be reached.
   * Returns: A promise that's done when everyone has been told.
   * Parameters:
   *   people - the real players at the table
   */
  private async startGame(people: Member[]): Promise<void> {
    if (people.length === 0) return;
    const room = crypto.randomUUID();
    const players: Player[] = [...people.map(({ id, name }) => ({ id, name })), ...makeBots(PLAYERS - people.length, room.slice(0, 8))];
    const tickets = people.map(() => crypto.randomUUID());
    const setup: MatchSetup = { players, seats: people.map((m, i) => [tickets[i], m.id]) };
    const stub = await getServerByName(this.env.MatchRoom, room);
    await stub.fetch(new Request("https://match/setup", { method: "POST", body: JSON.stringify(setup) }));
    people.forEach((m, i) => send(m.connection, { type: "matched", room, ticket: tickets[i] }));
  }

  /* --- who is connected --- */

  /**
   * Behavior: Finds the connections of some players.
   * Exceptions: None.
   * Returns: Those who are in the lobby now, in the order given.
   * Parameters:
   *   players - who to look for
   */
  private connected(players: Player[]): Member[] {
    const members = [...this.players.values()];
    return players.flatMap((p) => members.find((m) => m.id === p.id) ?? []);
  }

  /**
   * Behavior: Forgets a connection. Its player leaves the queue and their party.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   connectionId - which connection
   */
  private drop(connectionId: string): void {
    const me = this.players.get(connectionId);
    if (!me) return;
    this.players.delete(connectionId);
    this.stopQueueing(me.id);
    this.leaveParty(me.id);
  }
}
