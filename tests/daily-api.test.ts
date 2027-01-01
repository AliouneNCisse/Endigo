import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "../app/api/daily/route";
import { NO_REPEATS_FROM, puzzleFor } from "../features/game/schedule";

const ask = async (n: string) => {
  const res = GET(new NextRequest(`http://localhost/api/daily?n=${n}`));
  return { status: res.status, cache: res.headers.get("cache-control"), body: await res.json() };
};

describe("GET /api/daily", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("gives today's and past puzzles, never one that isn't live", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-27T21:00:00Z") }); // #27
    const today = await ask("27");
    expect(today.body).toEqual({ number: 27, category: puzzleFor(27).category, start: puzzleFor(27).start });
    expect((await ask("5")).body.number).toBe(5);
    for (const n of ["28", "29", "400"]) {
      const early = await ask(n);
      expect(early.body).toEqual(today.body);
      expect(early.cache).toBe("no-store");
    }
    vi.setSystemTime(new Date("2026-12-27T22:00:00Z"));
    expect((await ask("28")).body.number).toBe(28);
  });

  it("turns away nonsense", async () => {
    for (const n of ["", "0", "-1", "1.5", "abc", "NaN", "Infinity", "1e99", "constructor"]) expect((await ask(n)).status, n).toBe(400);
  });

  it("the secret decides the puzzles from #30 on, and changes nothing before", () => {
    const days = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => puzzleFor(from + i));
    const past = days(1, NO_REPEATS_FROM);
    const plain = days(NO_REPEATS_FROM, 90).map((p) => p.start);
    vi.stubEnv("DAILY_SECRET", "a-test-secret");
    expect(days(1, NO_REPEATS_FROM)).toEqual(past);
    const hidden = days(NO_REPEATS_FROM, 90).map((p) => p.start);
    expect(hidden.filter((w, i) => w === plain[i]).length).toBeLessThan(5);
    expect(days(NO_REPEATS_FROM, 90).map((p) => p.start)).toEqual(hidden);
  });

  it("the schedule is only used by the server", () => {
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
    const users = ["app", "features", "lib", "shared"].flatMap(files).filter((f) => /\.tsx?$/.test(f) && /from "[^"]*\/schedule"/.test(readFileSync(f, "utf8")));
    expect(users.every((f) => f.startsWith(join("app", "api")))).toBe(true);
    expect(users).toContain(join("app", "api", "daily", "route.ts"));
  });
});
