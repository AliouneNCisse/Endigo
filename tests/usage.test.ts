import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { OwnerStats } from "../lib/ownerStats";
import { startDatabase } from "./helpers/database";

const sent = vi.fn();
const calls = (): Record<string, string | undefined>[] => sent.mock.calls.map(([url, init]) => ({ to: String(url).split("/").pop(), ...(JSON.parse((init as { body: string }).body) as Record<string, string>) }));

/** A fresh copy of the module, as on a new visit. */
async function visit(options: { live?: boolean; privacy?: object } = {}) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  vi.stubEnv("NEXT_PUBLIC_VERCEL_ENV", options.live === false ? "preview" : "production");
  vi.stubGlobal("navigator", options.privacy ?? {});
  return import("../lib/usage");
}

describe("usage numbers", () => {
  beforeEach(() => {
    sent.mockReset().mockResolvedValue(new Response());
    const store = new Map<string, string>();
    vi.stubGlobal("fetch", sent);
    vi.stubGlobal("window", {
      location: { origin: "https://endigo.test", pathname: "/infinite" },
      localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) },
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("counts each game once, and each browser once a day", async () => {
    vi.useFakeTimers({ now: new Date("2027-01-02T10:00:00Z") });
    const usage = await visit();
    usage.countGame("daily", "daily-33");
    usage.countGame("daily", "daily-33");
    usage.countGame("infinite", "a");
    expect(calls().map((c) => c.event)).toEqual(["daily_finished", "player", "new_player", "infinite_finished"]);
    sent.mockClear();
    vi.setSystemTime(new Date("2027-01-03T10:00:00Z"));
    usage.countGame("daily", "daily-34");
    expect(calls().map((c) => c.event)).toEqual(["daily_finished", "player"]);
  });

  it("sends nothing from test sites or browsers that ask for privacy", async () => {
    for (const options of [{ live: false }, { privacy: { globalPrivacyControl: true } }, { privacy: { doNotTrack: "1" } }]) {
      const usage = await visit(options);
      usage.countGame("daily", "daily-33");
      usage.reportError(Object.assign(new Error("x"), { stack: "at https://endigo.test/a.js:1:1" }));
    }
    expect(sent).not.toHaveBeenCalled();
  });

  it("says it's still here every minute, and when a round starts, but not while hidden", async () => {
    vi.useFakeTimers({ now: new Date("2027-01-02T10:00:00Z") });
    const usage = await visit();
    const store = new Map<string, string>();
    Object.assign(window, { sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } });
    const page = { hidden: false, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    vi.stubGlobal("document", page);
    const stop = usage.startStillHere();
    usage.nowPlaying("daily");
    vi.advanceTimersByTime(60_000);
    expect(calls().map((c) => [c.to, c.doing])).toEqual([["still_here", "looking"], ["still_here", "daily"], ["still_here", "daily"]]);
    expect(new Set(calls().map((c) => c.visit)).size).toBe(1);
    page.hidden = true;
    vi.advanceTimersByTime(180_000);
    page.hidden = false;
    stop();
    usage.nowPlaying(null);
    vi.advanceTimersByTime(180_000);
    expect(sent).toHaveBeenCalledTimes(3);
  });

  it("reports an error once, without anything personal or from extensions", async () => {
    const usage = await visit();
    const error = Object.assign(new Error("No row for wendy@mail.test at /account?token=abc 00000000-0000-4000-8000-000000000001"), {
      stack: "Error: …\n    at run (https://endigo.test/_next/static/chunks/a.js?dpl=1:2:345)",
    });
    usage.reportError(error);
    usage.reportError(error);
    usage.reportError(Object.assign(new Error("Other"), { stack: "at chrome-extension://abc/x.js:1:1" }));
    usage.reportError("no stack");
    expect(calls()).toEqual([
      { to: "report_error", message: "Error: No row for [email] at /account [id]", place: "/infinite /_next/static/chunks/a.js:2:345", version: "unknown" },
    ]);
  });

  it("stops after a few different errors", async () => {
    const usage = await visit();
    for (let n = 0; n < 20; n++) usage.reportError(Object.assign(new Error(`Problem ${n}`), { stack: "at https://endigo.test/a.js:1:1" }));
    expect(sent).toHaveBeenCalledTimes(5);
  });
});

describe("the totals in the database", () => {
  let base: Awaited<ReturnType<typeof startDatabase>>;
  beforeAll(async () => {
    base = await startDatabase();
  }, 60_000);

  it("adds up known events and ignores made-up ones", async () => {
    for (const event of ["player", "daily_finished", "daily_finished", "infinite_finished", "drop table", null]) {
      await base.as(null, "select public.count_event($1)", [event]);
    }
    const { rows } = await base.db.query("select players, new_players, games, daily, infinite, round_table from private.usage");
    expect(rows.map((r) => Object.values(r as object).map(Number))).toEqual([[1, 0, 3, 2, 1, 0]]);
  });

  it("keeps one row per problem, cut short, and stops at a thousand", async () => {
    const report = (message: string | null) => base.as(null, "select public.report_error($1, $2, $3)", [message, "/", "abc1234"]);
    await report("Same");
    await report("Same");
    await report("x".repeat(5_000));
    await report(null);
    await base.db.exec("insert into private.error_reports (message, place, version) select 'n' || n, '/', 'v' from generate_series(1, 1100) n");
    await report("One too many");
    await report("Same");
    const { rows } = await base.db.query<{ message: string; total: number }>("select message, total from private.errors where version = 'abc1234' order by total desc, message");
    expect(rows.map((r) => [r.message.length, Number(r.total)])).toEqual([[4, 3], [0, 1], [300, 1]]);
  });

  describe("the owner's page", () => {
    const OWNER = "00000000-0000-4000-8000-000000000001";
    const PLAYER = "00000000-0000-4000-8000-000000000002";
    const visit = (n: number) => `11111111-1111-4111-8111-${String(n).padStart(12, "0")}`;
    const here = (n: number, doing: string | null) => base.as(null, "select public.still_here($1, $2)", [visit(n), doing]);
    const stats = async (who: string) => (await base.as<{ s: OwnerStats | null }>(who, "select public.owner_stats() as s"))[0].s;
    beforeAll(async () => {
      await base.addPlayer(OWNER, "Alioune");
      await base.addPlayer(PLAYER, "Wendy");
      await base.db.query("select private.make_owner('alioune')");
    });

    it("counts who's here now, each tab once, and forgets them soon after", async () => {
      await here(1, "looking");
      await here(1, "daily");
      await here(2, "infinite");
      await here(3, "looking");
      for (const bad of ["hacking", null]) await here(4, bad);
      expect((await stats(OWNER))!.now).toEqual({ daily: 1, infinite: 1, round_table: 0, looking: 1 });
      await base.db.query("update private.here_now set seen_at = now() - interval '3 minutes' where visit = $1", [visit(2)]);
      expect((await stats(OWNER))!.now.infinite).toBe(0);
      await base.db.exec("update private.here_now set seen_at = now() - interval '6 minutes'");
      await here(5, "daily");
      expect((await base.db.query("select * from private.here_now")).rows).toHaveLength(1);
    });

    it("has the totals, 30 days and the accounts", async () => {
      const s = (await stats(OWNER))!;
      expect(s.totals).toMatchObject({ games: 3, daily: 2, infinite: 1, round_table: 0 });
      expect(s.days).toHaveLength(30);
      expect(s.days[0]).toMatchObject({ day: new Date().toISOString().slice(0, 10), games: 3, players: 1 });
      expect([s.accounts, s.new_accounts]).toEqual([2, 2]);
    });

    it("settles reported names", async () => {
      await base.as(OWNER, "select public.report_name('Wendy')");
      expect((await stats(OWNER))!.reports).toEqual([{ username: "Wendy", reports: 1 }]);
      await base.as(OWNER, "select public.decide_name('Wendy', true)");
      expect((await stats(OWNER))!.reports).toEqual([]);
      await base.as(OWNER, "select public.decide_name('Wendy', false)");
      expect((await base.db.query<{ username: string }>("select username from public.profiles where id = $1", [PLAYER])).rows[0].username).toMatch(/^Player_/);
    });

    it("gives nothing to anyone else", async () => {
      expect(await stats(PLAYER)).toBeNull();
      await expect(base.as(PLAYER, "select public.decide_name('Alioune', false)")).rejects.toThrow("Only for the owner");
      await expect(base.as(null, "select public.owner_stats()")).rejects.toThrow("permission denied");
      for (const sql of ["select private.make_owner('Wendy')", `insert into private.owners values ('${PLAYER}')`, "select * from private.here_now"]) {
        await expect(base.as(PLAYER, sql), sql).rejects.toThrow("permission denied");
      }
    });
  });

  it("can't be read by players", async () => {
    for (const table of ["usage", "errors", "daily_totals", "error_reports"]) {
      await expect(base.as(null, `select * from private.${table}`)).rejects.toThrow("permission denied");
    }
  });
});
