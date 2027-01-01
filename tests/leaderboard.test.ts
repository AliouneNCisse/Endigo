import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../app/api/daily/score/route";
import { getCategory, playableWords } from "../features/categories";
import { createReducer, initialState, requiredLetter, totalScore, type Move } from "../features/game/reducer";
import { replay } from "../features/game/replay";
import { puzzleFor } from "../features/game/schedule";
import { puzzleNumberFor } from "../lib/daily";
import { isMoves } from "../lib/savedRun";
import { startDatabase } from "./helpers/database";

const WENDY = "00000000-0000-4000-8000-000000000001";
const OTHER = "00000000-0000-4000-8000-000000000002";

/** Plays a round the way the browser does: some words, a skip, more words, then the clock runs out. */
function playRound(puzzle: { category: string; start: string }, words: number) {
  const category = getCategory(puzzle.category);
  const reducer = createReducer(category);
  let now = 5_000_000;
  let state = reducer(reducer(initialState(puzzle.start), { type: "reveal", now }), { type: "tick", now: (now += 5_000) });
  for (let n = 0; n < words; n++) {
    now += 3_000;
    if (n === 1) state = reducer(state, { type: "pass", now, roll: 0.37 });
    now += 1_000;
    const word = Object.keys(playableWords(category)).find((w) => w[0] === requiredLetter(state) && !state.chain.some((e) => e.word === w))!;
    for (const letter of word.slice(1)) state = reducer(state, { type: "type", letter });
    state = reducer(state, { type: "submit", now });
  }
  return reducer(state, { type: "tick", now: now + 15_000 });
}

describe("replaying a round", () => {
  const puzzle = { category: "animals", start: "TIGER" };

  it("reaches the same score the player saw", () => {
    for (const words of [0, 1, 2, 9]) {
      const played = playRound(puzzle, words);
      expect(isMoves(played.moves)).toBe(true);
      const again = replay(puzzle, JSON.parse(JSON.stringify(played.moves)) as Move[]);
      expect(again).toMatchObject({ score: totalScore(played.chain), words });
    }
  });

  it("refuses rounds that couldn't have happened", () => {
    const cheats: Record<string, Move[]> = {
      "not a word we know": [{ at: 2_000, word: "RXXXX" }],
      "the wrong letter": [{ at: 2_000, word: "ZEBRA" }],
      "the same word twice": [{ at: 2_000, word: "RABBIT" }, { at: 4_000, word: "TIGER" }],
      "too late": [{ at: 15_001, word: "RABBIT" }],
      "faster than anyone types": [{ at: 100, word: "RABBIT" }],
      "back in time": [{ at: 5_000, word: "RABBIT" }, { at: 4_000, word: "TAPIR" }],
      "a fourth skip": [1, 2, 3, 4].map((n) => ({ at: n * 1_000, roll: 0.5 })),
      "after the round ended": [{ at: 2_000, word: "RABBIT" }, { at: 17_500, roll: 0.5 }],
    };
    for (const [name, moves] of Object.entries(cheats)) expect(replay(puzzle, moves), name).toBeNull();
  });

  it("isn't fooled by damaged moves", () => {
    for (const bad of [null, {}, [null], [{ at: -1, word: "RABBIT" }], [{ at: 1.5, roll: 0.5 }], [{ at: 1, roll: 1 }], [{ at: 1, word: "rabbit" }], [{ word: "RABBIT" }]]) {
      expect(isMoves(bad)).toBe(false);
    }
  });
});

describe("the database", () => {
  let base: Awaited<ReturnType<typeof startDatabase>>;
  let secret: string;
  let today: number;

  const sign = (player: string, puzzle: number, score: number, words: number, took: number) =>
    createHmac("sha256", secret).update([player, puzzle, score, words, took].join("|")).digest("hex");
  const save = (player: string | null, puzzle: number, score: number, words: number, took: number, signature: string) =>
    base.as(player, "select public.save_daily_score($1, $2, $3, $4, $5)", [puzzle, score, words, took, signature]);
  const board = (player: string | null) => base.as<{ place: number; username: string; score: number; you: boolean }>(player, "select * from public.daily_leaderboard($1)", [today]);
  const beganAgo = (seconds: number) => base.db.query("update public.daily_scores set started_at = now() - make_interval(secs => $1)", [seconds]);

  beforeAll(async () => {
    base = await startDatabase();
    await base.addPlayer(WENDY, "Wendy");
    await base.addPlayer(OTHER, "Other");
    secret = (await base.db.query<{ secret: string }>("select secret from private.score_key")).rows[0].secret;
    today = puzzleNumberFor(new Date());
  }, 60_000);
  beforeEach(async () => {
    await base.db.exec("delete from public.daily_scores; update public.profiles set on_leaderboard = false");
  });

  it("agrees with the website about which puzzle is live", async () => {
    for (const moment of ["2026-11-01T00:00:00Z", "2026-11-30T22:00:00Z", "2026-12-31T21:59:59Z", "2026-12-31T22:00:00Z", "2028-02-29T12:00:00Z"]) {
      const { rows } = await base.db.query<{ n: number }>("select private.puzzle_at($1) as n", [moment]);
      expect(rows[0].n, moment).toBe(puzzleNumberFor(new Date(moment)));
    }
  });

  it("takes a signed score once, and shows it only if the player wants that", async () => {
    await base.as(WENDY, "select public.start_daily($1)", [today]);
    await beganAgo(47);
    await save(WENDY, today, 900, 4, 40_000, sign(WENDY, today, 900, 4, 40_000));
    expect(await board(WENDY)).toEqual([]);
    await base.as(WENDY, "select public.show_on_leaderboard(true)");
    expect(await board(null)).toMatchObject([{ place: 1, username: "Wendy", score: 900, you: false }]);
    expect(await board(WENDY)).toMatchObject([{ you: true }]);
    await expect(save(WENDY, today, 9_000, 9, 40_000, sign(WENDY, today, 9_000, 9, 40_000))).rejects.toThrow("already counted");
    // Starting again gives no second try.
    await base.as(WENDY, "select public.start_daily($1)", [today]);
    expect(await board(null)).toMatchObject([{ score: 900 }]);
    await base.as(WENDY, "select public.show_on_leaderboard(false)");
    expect(await board(null)).toEqual([]);
  });

  it("refuses scores the server didn't sign, or signed for something else", async () => {
    await base.as(WENDY, "select public.start_daily($1)", [today]);
    await base.as(OTHER, "select public.start_daily($1)", [today]);
    await beganAgo(47);
    const good = sign(WENDY, today, 900, 4, 40_000);
    for (const attempt of [
      () => save(WENDY, today, 50_000, 4, 40_000, good),
      () => save(OTHER, today, 900, 4, 40_000, good),
      () => save(WENDY, today, 900, 4, 40_000, ""),
      () => save(WENDY, today, 900, 4, 41_000, good),
    ]) {
      await expect(attempt()).rejects.toThrow("Not signed");
    }
  });

  it("refuses a round whose time doesn't fit, or that never started", async () => {
    const good = sign(WENDY, today, 900, 4, 40_000);
    await expect(save(WENDY, today, 900, 4, 40_000, good)).rejects.toThrow("not started");
    await base.as(WENDY, "select public.start_daily($1)", [today]);
    for (const seconds of [10, 400]) {
      await beganAgo(seconds);
      await expect(save(WENDY, today, 900, 4, 40_000, good)).rejects.toThrow("time does not fit");
    }
  });

  describe("a round played before logging in", () => {
    const ROUND = "11111111-1111-4111-8111-111111111111";
    const claim = (player: string | null, score = 900, signedFor = player, round = ROUND) =>
      base.as(player, "select public.claim_daily_score($1, $2, 4, 40000, $3, $4)", [
        today, score, round, createHmac("sha256", secret).update(["claim", signedFor, today, 900, 4, 40_000, round].join("|")).digest("hex"),
      ]);

    it("counts after logging in, on one account only", async () => {
      await base.db.exec("update public.profiles set on_leaderboard = true");
      await claim(WENDY);
      expect(await board(null)).toMatchObject([{ username: "Wendy", score: 900 }]);
      await expect(claim(OTHER)).rejects.toThrow("already counted");
      await expect(claim(WENDY, 900, WENDY, ROUND.replaceAll("1", "2"))).rejects.toThrow("Already played");
      expect(await board(null)).toHaveLength(1);
    });

    it("isn't a second try for someone who already started", async () => {
      await base.as(WENDY, "select public.start_daily($1)", [today]);
      await expect(claim(WENDY)).rejects.toThrow("Already played");
    });

    it("needs the server's signature, for that player and score", async () => {
      await expect(claim(WENDY, 50_000)).rejects.toThrow("Not signed");
      await expect(claim(WENDY, 900, OTHER)).rejects.toThrow("Not signed");
      await expect(claim(null)).rejects.toThrow("permission denied");
      // A signature for the ordinary way in doesn't work here.
      await expect(base.as(WENDY, "select public.claim_daily_score($1, 900, 4, 40000, $2, $3)", [today, ROUND, sign(WENDY, today, 900, 4, 40_000)])).rejects.toThrow("Not signed");
    });
  });

  it("only starts today's puzzle", async () => {
    for (const n of [today - 1, today + 2, 0]) await expect(base.as(WENDY, "select public.start_daily($1)", [n])).rejects.toThrow("not live");
  });

  it("keeps the key, the scores and other players' profiles out of reach", async () => {
    for (const who of [null, WENDY]) {
      await expect(base.as(who, "select secret from private.score_key")).rejects.toThrow("permission denied");
      await expect(base.as(who, "select * from public.daily_scores")).rejects.toThrow("permission denied");
      await expect(base.as(who, "update public.daily_scores set score = 1")).rejects.toThrow("permission denied");
      await expect(base.as(who, "update public.profiles set on_leaderboard = true")).rejects.toThrow("permission denied");
    }
    await expect(base.as(null, "select public.start_daily($1)", [today])).rejects.toThrow("permission denied");
    expect(await base.as(WENDY, "select username from public.profiles")).toEqual([{ username: "Wendy" }]);
  });

  it("ranks players, and the same score shares a place", async () => {
    const third = "00000000-0000-4000-8000-000000000003";
    await base.addPlayer(third, "Third");
    await base.db.exec("update public.profiles set on_leaderboard = true");
    for (const [id, score] of [[WENDY, 500], [OTHER, 800], [third, 500]] as const) {
      await base.db.query("insert into public.daily_scores values ($1, $2, now(), $3, 1, now())", [id, today, score]);
    }
    expect((await board(null)).map((r) => [Number(r.place), r.score])).toEqual([[1, 800], [2, 500], [2, 500]]);
  });
});

describe("POST /api/daily/score", () => {
  const login = `x.${Buffer.from(JSON.stringify({ sub: WENDY })).toString("base64url")}.x`;
  const post = (body: unknown, token = login) =>
    POST(new NextRequest("http://localhost/api/daily/score", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: typeof body === "string" ? body : JSON.stringify(body) }));
  const today = puzzleNumberFor(new Date());
  const sent = vi.fn();

  beforeEach(() => {
    vi.stubEnv("SCORE_SECRET", "test-secret");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    sent.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", sent);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("works out the score itself and signs it for that player", async () => {
    const played = playRound(puzzleFor(today), 3);
    // A score sent along is ignored.
    const res = await post({ puzzle: today, moves: played.moves, score: 50_000 });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ score: totalScore(played.chain), words: 3 });
    const [url, init] = sent.mock.calls[0] as [string, { headers: Record<string, string>; body: string }];
    const body = JSON.parse(init.body) as { score: number; words: number; took_ms: number; signature: string };
    expect(url).toBe("https://db.test/rest/v1/rpc/save_daily_score");
    expect(init.headers.Authorization).toBe(`Bearer ${login}`);
    expect(body.signature).toBe(createHmac("sha256", "test-secret").update([WENDY, today, body.score, 3, body.took_ms].join("|")).digest("hex"));
  });

  it("turns away everything else without asking the database", async () => {
    expect((await post({ puzzle: today, moves: [] }, "nonsense")).status).toBe(401);
    for (const body of ["", "null", "[", { puzzle: today }, { puzzle: today - 2, moves: [] }, { puzzle: today + 1, moves: [] }, { puzzle: today, moves: Array(400).fill({ at: 1, roll: 0.5 }) }, "x".repeat(40_000)]) {
      expect((await post(body)).status, JSON.stringify(body).slice(0, 60)).toBe(400);
    }
    expect((await post({ puzzle: today, moves: [{ at: 2_000, word: "QQQQQ" }] })).status).toBe(422);
    expect(sent).not.toHaveBeenCalled();
    vi.stubEnv("SCORE_SECRET", "");
    expect((await post({ puzzle: today, moves: [] })).status).toBe(503);
  });

  it("lets the browser try again when the database can't answer", async () => {
    for (const status of [404, 429, 500]) {
      sent.mockResolvedValue(new Response("{}", { status }));
      expect((await post({ puzzle: today, moves: [] })).status).toBe(503);
    }
  });

  it("passes on a refusal from the database", async () => {
    sent.mockResolvedValue(new Response("{}", { status: 400 }));
    expect((await post({ puzzle: today, moves: [] })).status).toBe(409);
  });
});
