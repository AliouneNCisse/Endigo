import { describe, expect, it, vi } from "vitest";

vi.mock("partyserver", () => ({ Server: class {}, routePartykitRequest: vi.fn(), getServerByName: vi.fn() }));
const { mayConnect, MatchRoom } = await import("../party/server");

describe("the Round Table server", () => {
  it("only lets the game's own pages connect, and only to play", () => {
    const env = { ALLOWED_ORIGINS: "https://endigo.test,http://localhost:3000" };
    const ask = (headers: Record<string, string>) => mayConnect(new Request("https://server.test/parties/match-room/x/setup", { headers }), env);
    // Node won't let a test set "Upgrade" or "Origin" on a Request, so stand in for one.
    const from = (origin: string | null, upgrade: string | null) =>
      mayConnect({ headers: { get: (h: string) => (h === "Origin" ? origin : upgrade) } } as unknown as Request, env);
    expect(ask({})).toBe(false);
    expect(from("https://endigo.test", "websocket")).toBe(true);
    expect(from("http://localhost:3000", "WebSocket")).toBe(true);
    expect(from("https://endigo.test", null)).toBe(false); // e.g. setting up a room from outside
    expect(from("https://evil.test", "websocket")).toBe(false);
    expect(from("https://endigo.test.evil.test", "websocket")).toBe(false);
    expect(from(null, "websocket")).toBe(false);
  });

  it("needs a player's own ticket: knowing their id isn't enough", async () => {
    vi.useFakeTimers();
    type Room = { onRequest(r: Request): Promise<Response>; onConnect(c: unknown, ctx: unknown): void; broadcast: () => void };
    const room = new (MatchRoom as unknown as new () => Room)();
    room.broadcast = () => {};
    const players = ["ana", "ben", "cy", "di"].map((id) => ({ id, name: id }));
    const seats = players.map((p) => [`ticket-${p.id}`, p.id]);
    await room.onRequest(new Request("https://match/setup", { method: "POST", body: JSON.stringify({ players, seats }) }));
    const connect = (query: string) => {
      const connection = { id: query, send: vi.fn(), close: vi.fn() };
      room.onConnect(connection, { request: { url: `https://server.test/?${query}` } });
      return connection.close.mock.calls.length === 0;
    };
    expect(connect("ticket=ticket-ana")).toBe(true);
    for (const query of ["id=ben", "ticket=ben", "ticket=", "", "ticket=ticket-eve"]) expect(connect(query), query).toBe(false);
    vi.useRealTimers();
  });
});
