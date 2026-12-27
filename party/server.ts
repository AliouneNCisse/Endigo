/**
 * The game server for the multiplayer mode, running on Cloudflare (Durable Objects, via PartyServer).
 *
 * - Matchmaker (one shared instance, "global"): the lobby. It runs parties (with their codes)
 *   and the queue, and when a table of 4 is ready it opens a game room and sends them there.
 * - MatchRoom (one per game): runs the game with MatchEngine and keeps the official time, so
 *   every player sees the same turns, timers and scores. It checks every word itself.
 *
 * Run it locally with `npm run party:dev`, and put it online with `npm run party:deploy`
 * (see party/README.md).
 */
import { getServerByName, routePartykitRequest, Server, type Connection, type ConnectionContext } from "partyserver";
import { MatchEngine } from "../features/match/engine";
import {
  BOT_FILL_MS,
  MAX_PARTY,
  PLAYERS,
  isBotLikeName,
  makeBots,
  type ClientMessage,
  type LobbyMessage,
  type Party,
  type Player,
  type ServerMessage,
} from "../features/match/rules";
import { isPartyCode, newPartyCode, normalizePartyCode } from "../lib/partyCode";
import { isNameAllowed } from "../lib/nameFilter";

type Env = {
  Matchmaker: DurableObjectNamespace<Matchmaker>;
  MatchRoom: DurableObjectNamespace<MatchRoom>;
};

const send = (c: Connection, m: ServerMessage) => c.send(JSON.stringify(m));
const cleanName = (n: string | null) => {
  const name = (n ?? "").replace(/[^\p{L}\p{N} _.-]/gu, "").trim().slice(0, 16);
  // Bot1, Bot2… are reserved for bots, so players can always tell who's real; and no rude names.
  return name && !isBotLikeName(name) && isNameAllowed(name) ? name : "Player";
};

/* ------------------------------------------------------------------ lobby */

type Member = Player & { connection: Connection };
/** Players queueing together: one person, or a whole party. */
type Group = { key: string; members: Member[]; joinedAt: number };

/**
 * The lobby: parties and the queue. Parties of up to 4 get a 6-character code that no other
 * party has ever had. When the leader queues, the whole party queues together, and games are
 * made from groups that add up to 4 players (after a minute, bots fill the empty seats).
 */
export class Matchmaker extends Server<Env> {
  players = new Map<string, Member>(); // by connection id
  parties = new Map<string, Party>(); // by code
  partyOf = new Map<string, string>(); // player id -> party code
  queue: Group[] = [];
  botTimer: ReturnType<typeof setTimeout> | null = null;

  onConnect(connection: Connection, ctx: ConnectionContext) {
    const url = new URL(ctx.request.url);
    const id = (url.searchParams.get("id") ?? connection.id).slice(0, 64);
    // The same player connecting again (a refresh) replaces their old connection.
    for (const [cid, m] of [...this.players]) {
      if (m.id !== id) continue;
      this.drop(cid);
      m.connection.close(4000, "Opened somewhere else");
    }
    this.players.set(connection.id, { id, name: cleanName(url.searchParams.get("name")), connection });
  }

  onClose(connection: Connection) {
    this.drop(connection.id);
  }

  async onMessage(connection: Connection, raw: string | ArrayBuffer | ArrayBufferView) {
    const me = this.players.get(connection.id);
    if (!me || typeof raw !== "string") return;
    let msg: LobbyMessage;
    try {
      msg = JSON.parse(raw) as LobbyMessage;
    } catch {
      return;
    }
    const fail = (message: string) => send(connection, { type: "partyError", message });

    switch (msg.type) {
      case "createParty": {
        this.unqueue(me.id); // or they could end up at a table twice
        this.leaveParty(me.id);
        const code = await this.claimCode();
        this.parties.set(code, { code, leaderId: me.id, members: [{ id: me.id, name: me.name }] });
        this.partyOf.set(me.id, code);
        this.tellParty(code);
        return;
      }
      case "joinParty": {
        const code = normalizePartyCode(String(msg.code ?? ""));
        if (this.partyOf.get(me.id) === code) return;
        const party = this.parties.get(code);
        if (!isPartyCode(code) || !party) return fail("No party with that code.");
        if (party.members.length >= MAX_PARTY) return fail("That party is full (4 players).");
        if (this.queue.some((g) => g.key === code)) return fail("That party is already looking for a game.");
        this.unqueue(me.id);
        this.leaveParty(me.id);
        party.members.push({ id: me.id, name: me.name });
        this.partyOf.set(me.id, code);
        this.tellParty(code);
        return;
      }
      case "leaveParty":
        this.leaveParty(me.id);
        send(connection, { type: "party", party: null });
        return;
      case "queue": {
        const code = this.partyOf.get(me.id);
        const party = code ? this.parties.get(code) : null;
        if (party && party.leaderId !== me.id) return fail("Only the party leader can start.");
        const key = party ? party.code : me.id;
        if (this.queue.some((g) => g.key === key)) return;
        const members = party ? party.members.map((m) => this.member(m.id)).filter((m): m is Member => !!m) : [me];
        this.queue.push({ key, members, joinedAt: Date.now() });
        await this.fill();
        return;
      }
      case "unqueue":
        this.unqueue(this.partyOf.get(me.id) ?? me.id);
        return;
    }
  }

  /* --- parties --- */

  /** A code no party has ever had: every code handed out is remembered for good. */
  async claimCode(): Promise<string> {
    const storage = this.ctx.storage;
    for (;;) {
      const code = newPartyCode(() => false);
      if (!(await storage.get(`code:${code}`))) {
        await storage.put(`code:${code}`, Date.now());
        return code;
      }
    }
  }

  leaveParty(playerId: string) {
    const code = this.partyOf.get(playerId);
    if (!code) return;
    this.partyOf.delete(playerId);
    this.unqueue(code);
    const party = this.parties.get(code);
    if (!party) return;
    party.members = party.members.filter((m) => m.id !== playerId);
    if (party.members.length === 0) {
      this.parties.delete(code); // the code is never handed out again
      return;
    }
    if (party.leaderId === playerId) party.leaderId = party.members[0].id;
    this.tellParty(code);
  }

  tellParty(code: string) {
    const party = this.parties.get(code);
    if (!party) return;
    for (const m of party.members) {
      const member = this.member(m.id);
      if (member) send(member.connection, { type: "party", party });
    }
  }

  member(playerId: string) {
    for (const m of this.players.values()) if (m.id === playerId) return m;
    return undefined;
  }

  drop(connectionId: string) {
    const me = this.players.get(connectionId);
    if (!me) return;
    this.players.delete(connectionId);
    this.unqueue(me.id);
    this.leaveParty(me.id);
  }

  /* --- the queue --- */

  unqueue(key: string) {
    const out = this.queue.filter((g) => g.key === key);
    if (out.length === 0) return;
    this.queue = this.queue.filter((g) => g.key !== key);
    // The whole party stops looking, not just the one who cancelled or left.
    for (const m of out.flatMap((g) => g.members)) if (this.players.has(m.connection.id)) send(m.connection, { type: "unqueued" });
    this.tellQueue();
  }

  /** When bots fill the empty seats: a minute after the longest-waiting group joined. */
  botsAt() {
    return this.queue.length > 0 ? this.queue[0].joinedAt + BOT_FILL_MS : null;
  }

  tellQueue() {
    const at = this.botsAt();
    const botsIn = at === null ? null : Math.max(0, at - Date.now());
    // Everyone sees how full the table they'd join is: their group plus the groups that fit with it.
    for (const g of this.queue) {
      const waiting = Math.min(PLAYERS, this.pick(g).reduce((n, x) => n + x.members.length, 0));
      for (const m of g.members) send(m.connection, { type: "queue", waiting, needed: PLAYERS, botsIn });
    }
    if (this.botTimer) clearTimeout(this.botTimer);
    this.botTimer = at === null ? null : setTimeout(() => void this.fill(), Math.max(0, at - Date.now()) + 50);
  }

  /** Groups that fit at one table with `first`, oldest first. */
  pick(first: Group): Group[] {
    const table = [first];
    let seats = PLAYERS - first.members.length;
    for (const g of this.queue) {
      if (g !== first && g.members.length <= seats) {
        table.push(g);
        seats -= g.members.length;
      }
    }
    return table;
  }

  /** Start every full table; after a minute, start the oldest group's table with bots. */
  async fill() {
    for (let i = 0; i < this.queue.length; i++) {
      const table = this.pick(this.queue[i]);
      const count = table.reduce((n, g) => n + g.members.length, 0);
      const botsDue = i === 0 && Date.now() >= (this.botsAt() ?? Infinity);
      if (count === PLAYERS || botsDue) {
        this.queue = this.queue.filter((g) => !table.includes(g));
        await this.start(table.flatMap((g) => g.members));
        i = -1;
      }
    }
    this.tellQueue();
  }

  async start(group: Member[]) {
    if (group.length === 0) return;
    const room = crypto.randomUUID();
    const players: Player[] = [...group.map(({ id, name }) => ({ id, name })), ...makeBots(PLAYERS - group.length, room.slice(0, 8))];
    const stub = await getServerByName(this.env.MatchRoom, room);
    await stub.fetch(new Request("https://match/setup", { method: "POST", body: JSON.stringify(players) }));
    for (const m of group) send(m.connection, { type: "matched", room });
  }
}

/* ------------------------------------------------------------------- game */

/** One game. The rules, timers and bots live in MatchEngine, shared with practice games. */
export class MatchRoom extends Server<Env> {
  engine: MatchEngine | null = null;
  /** Which connections belong to which player. */
  sockets = new Map<string, string>();

  /** The queue sends the 4 players here before telling them to come. */
  async onRequest(request: Request) {
    if (request.method === "POST" && new URL(request.url).pathname.endsWith("/setup")) {
      if (!this.engine) {
        const players = (await request.json()) as Player[];
        this.engine = new MatchEngine(players, {
          state: (view) => this.broadcast(JSON.stringify({ type: "state", view } satisfies ServerMessage)),
          reject: (playerId, message) => {
            for (const c of this.getConnections()) if (this.sockets.get(c.id) === playerId) send(c, { type: "rejected", message });
          },
        });
        // If someone never turns up, start anyway after 15 seconds.
        setTimeout(() => this.engine?.startNow(), 15_000);
      }
      return new Response("ok");
    }
    return new Response("Not found", { status: 404 });
  }

  onConnect(connection: Connection, ctx: ConnectionContext) {
    const id = new URL(ctx.request.url).searchParams.get("id") ?? "";
    if (!this.engine?.join(id)) {
      send(connection, { type: "error", message: "This game is for other players." });
      connection.close();
      return;
    }
    this.sockets.set(connection.id, id);
    send(connection, { type: "state", view: this.engine.view() });
  }

  onClose(connection: Connection) {
    const id = this.sockets.get(connection.id);
    this.sockets.delete(connection.id);
    // Still here in another tab? Then they haven't left.
    if (id && ![...this.sockets.values()].includes(id)) this.engine?.leave(id);
  }

  onMessage(connection: Connection, raw: string | ArrayBuffer | ArrayBufferView) {
    const id = this.sockets.get(connection.id);
    if (!id || typeof raw !== "string") return;
    try {
      const msg = JSON.parse(raw) as ClientMessage;
      if (msg.type === "submit" && typeof msg.word === "string") this.engine?.submit(id, msg.word);
      if (msg.type === "skip") this.engine?.skip(id);
      if (msg.type === "back") this.engine?.back(id);
      if (msg.type === "abandon") this.engine?.abandon(id);
    } catch {
      // Not a message we understand: ignore it.
    }
  }
}

export default {
  async fetch(request: Request, env: Env) {
    return (await routePartykitRequest(request, env)) ?? new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
