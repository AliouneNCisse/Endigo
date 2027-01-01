import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as claim } from "../app/api/daily/guest/claim/route";
import { POST as finish } from "../app/api/daily/guest/finish/route";
import { POST as start } from "../app/api/daily/guest/start/route";
import { getCategory, playableWords } from "../features/categories";
import { puzzleFor } from "../features/game/schedule";
import { puzzleNumberFor } from "../lib/daily";

const WENDY = "00000000-0000-4000-8000-000000000001";
const LOGIN = `x.${Buffer.from(JSON.stringify({ sub: WENDY })).toString("base64url")}.x`;
const NOON = new Date("2027-01-02T12:00:00Z");
const today = puzzleNumberFor(NOON);
/** One good word, three seconds in. The clock then runs out 15 seconds later. */
const puzzle = puzzleFor(today);
const moves = [{ at: 3_000, word: Object.keys(playableWords(getCategory(puzzle.category))).find((w) => w[0] === puzzle.start.slice(-1) && w !== puzzle.start && w.length < 12)! }];

const request = (body: unknown, token?: string) =>
  new NextRequest("http://localhost/api/daily/guest", { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: JSON.stringify(body) });
const database = vi.fn();

beforeEach(() => {
  vi.useFakeTimers({ now: NOON, toFake: ["Date"] });
  vi.stubEnv("SCORE_SECRET", "test-secret");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  database.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", database);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const ticketNow = async () => ((await (await start()).json()) as { ticket: string }).ticket;
const after = (ms: number) => vi.setSystemTime(Date.now() + ms);
async function receiptNow() {
  const ticket = await ticketNow();
  after(23_000);
  return ((await (await finish(request({ ticket, moves }))).json()) as { receipt: string }).receipt;
}

describe("a daily played without logging in", () => {
  it("is timed and checked as a guest, then signed for whoever logs in", async () => {
    const receipt = await receiptNow();
    expect(database).not.toHaveBeenCalled();
    after(3_600_000);
    const res = await claim(request({ receipt, score: 50_000 }, LOGIN));
    expect(res.status).toBe(200);
    const [url, init] = database.mock.calls[0] as [string, { body: string }];
    expect(url).toBe("https://db.test/rest/v1/rpc/claim_daily_score");
    const sent = JSON.parse(init.body) as Record<string, string | number>;
    expect(sent).toMatchObject({ puzzle: today, words: 1, took_ms: 18_000 });
    expect(sent.score).toBeLessThan(50_000);
    expect(sent.signature).toBe(createHmac("sha256", "test-secret").update(["claim", WENDY, today, sent.score, 1, 18_000, sent.round].join("|")).digest("hex"));
  });

  it("can't be worked out slowly, or finished before it could have been", async () => {
    for (const ms of [5_000, 200_000]) {
      const ticket = await ticketNow();
      after(ms);
      expect((await finish(request({ ticket, moves }))).status, `${ms} ms`).toBe(422);
    }
  });

  it("turns away notes this server didn't sign", async () => {
    const ticket = await ticketNow();
    after(23_000);
    const [text, signature] = ticket.split(".");
    const edited = Buffer.from(JSON.stringify({ puzzle: today, at: Date.now() - 23_000, round: "x" })).toString("base64url");
    for (const bad of [undefined, null, 7, "", ".", "nonsense", text, `${edited}.${signature}`]) {
      expect((await finish(request({ ticket: bad, moves }))).status).toBe(400);
      expect((await claim(request({ receipt: bad }, LOGIN))).status).toBe(400);
    }
    // A ticket isn't a receipt, nor the other way round.
    expect((await claim(request({ receipt: ticket }, LOGIN))).status).toBe(400);
    expect((await finish(request({ ticket: await receiptNow(), moves }))).status).toBe(400);
    expect(database).not.toHaveBeenCalled();
  });

  it("needs a login, and only counts that day or the next", async () => {
    const receipt = await receiptNow();
    expect((await claim(request({ receipt }))).status).toBe(401);
    after(24 * 3_600_000);
    expect((await claim(request({ receipt }, LOGIN))).status).toBe(200);
    after(24 * 3_600_000);
    expect((await claim(request({ receipt }, LOGIN))).status).toBe(400);
  });

  it("does nothing when the leaderboard isn't set up", async () => {
    vi.stubEnv("SCORE_SECRET", "");
    for (const res of [await start(), await finish(request({})), await claim(request({}, LOGIN))]) expect(res.status).toBe(503);
  });
});

describe("in the browser", () => {
  let session: { access_token: string } | null;
  const rpc = vi.fn();
  const store = new Map<string, string>();

  /** The real server code, answering the browser's requests. */
  const website = async (url: string, init: { body: string; headers: Record<string, string> }) => {
    if (url.startsWith("https://db.test")) return database(url, init) as Promise<Response>;
    const req = new NextRequest(`http://localhost${url}`, { method: "POST", headers: init.headers, body: init.body });
    return url.endsWith("start") ? start() : url.endsWith("finish") ? finish(req) : claim(req);
  };
  async function visit() {
    vi.resetModules();
    vi.doMock("../lib/account", () => ({ getAccount: () => ({ status: session ? "in" : "out" }), client: async () => ({ auth: { getSession: async () => ({ data: { session } }) }, rpc }) }));
    return { board: await import("../lib/leaderboard"), guest: await import("../lib/guestDaily") };
  }
  beforeEach(() => {
    session = null;
    store.clear();
    rpc.mockReset().mockResolvedValue({ error: null });
    vi.stubGlobal("fetch", vi.fn(website));
    vi.stubGlobal("window", { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } });
  });
  afterEach(() => vi.doUnmock("../lib/account"));

  async function playAsGuest() {
    const page = await visit();
    await page.board.startDaily(today);
    after(23_000);
    await page.board.submitDaily(today, moves);
    return page;
  }

  it("keeps a guest's score until they log in, then adds it and joins if they asked", async () => {
    const first = await playAsGuest();
    expect(first.guest.loadGuestRound()?.receipt).toBeTruthy();
    await first.board.claimGuestDaily();
    expect(database).not.toHaveBeenCalled();
    first.guest.askToJoin(true);

    session = { access_token: LOGIN };
    const { board, guest } = await visit();
    await Promise.all([board.claimGuestDaily(), board.claimGuestDaily()]);
    expect(database).toHaveBeenCalledTimes(1);
    expect(rpc.mock.calls).toEqual([["show_on_leaderboard", { show: true }]]);
    expect(guest.loadGuestRound()).toBeNull();
    expect(guest.askedToJoin()).toBe(false);
  });

  it("waits for the round that just ended, even if the board is asked for first", async () => {
    const { board } = await visit();
    await board.startDaily(today);
    after(23_000);
    rpc.mockResolvedValue({ data: [], error: null });
    const shown = board.loadBoard(today);
    void board.submitDaily(today, moves);
    expect(await shown).toEqual({ rows: [], shown: null, waiting: true });
  });

  it("never shows a name that wasn't asked to be shown", async () => {
    await playAsGuest();
    session = { access_token: LOGIN };
    await (await visit()).board.claimGuestDaily();
    expect(database).toHaveBeenCalledTimes(1);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("tries again later if the database can't answer, and gives up once it's refused", async () => {
    const { board, guest } = await playAsGuest();
    session = { access_token: LOGIN };
    for (const [status, kept] of [[404, true], [500, true], [400, false]] as const) {
      database.mockResolvedValue(new Response("{}", { status }));
      await board.claimGuestDaily();
      expect(guest.loadGuestRound() !== null, String(status)).toBe(kept);
    }
  });

  it("keeps the first start after a refresh, even when logging in halfway", async () => {
    const { board, guest } = await visit();
    await board.startDaily(today);
    const ticket = guest.loadGuestRound()!.ticket;
    after(4_000);
    await board.startDaily(today);
    session = { access_token: LOGIN };
    await board.startDaily(today);
    expect(guest.loadGuestRound()!.ticket).toBe(ticket);
    expect(rpc).not.toHaveBeenCalled();
    after(19_000);
    await board.submitDaily(today, moves);
    await board.claimGuestDaily();
    expect(database).toHaveBeenCalledTimes(1);
  });
});
