import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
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

  it("can't be read by players", async () => {
    for (const table of ["usage", "errors", "daily_totals", "error_reports"]) {
      await expect(base.as(null, `select * from private.${table}`)).rejects.toThrow("permission denied");
    }
  });
});
