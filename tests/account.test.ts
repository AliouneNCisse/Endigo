import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { ALLOWED, ANYWHERE, CODES, WHOLE_WORD } from "../lib/nameFilter";
import { friendlyError } from "../lib/account";
import { emailProblem, passwordProblem, usernameProblem, oldEnough, realBirthday } from "../lib/accountRules";
import { toStats, type GameResult } from "../lib/results";
import { gamesFor, newest } from "../lib/waitingGames";
import { matchResult } from "../features/match/matchResult";
import type { MatchView } from "../features/match/rules";

describe("sign-up rules", () => {
  it("accepts every ordinary kind of email address", () => {
    for (const e of [
      "name@example.com", "first.last@example.com", "name+games@example.com", "n@x.io", "o'brien@example.ie", "a_b-c@example.org",
      "name@mail.example.co.uk", "name@my-site24.com", "123@example.museum", "NAME@EXAMPLE.COM", "name@müller.de", "name@example.xn--p1ai",
    ]) expect(emailProblem(e), e).toBeNull();
  });

  it("turns away anything else", () => {
    for (const e of [
      "", "name", "name@", "@example.com", "name@example", "name@localhost", "name@@example.com", "a@b@example.com", "name@.com", "name@example.",
      "name@exam ple.com", "na me@example.com", ".name@example.com", "name.@example.com", "na..me@example.com", "name@-example.com",
      "name@example-.com", "name@example..com", "name@example.c", "name@example.123", "name@example.com, b@x.com", `${"x".repeat(65)}@example.com`,
      "<name@example.com>",
    ]) expect(emailProblem(e), e).not.toBeNull();
  });

  it("checks usernames", () => {
    for (const n of ["Wendy", "abc", "Word_Wizard_99", "Cassandra"]) expect(usernameProblem(n), n).toBeNull();
    for (const n of ["ab", "x".repeat(17), "has space", "dash-ed", "émile", "Bot2", "bot_2", "sh1t", "f_u_c_k", "", "Admin", "endigo_team", "Support1"]) expect(usernameProblem(n), n).not.toBeNull();
  });

  it("keeps the database's list of rude words the same as the website's", () => {
    const sql = readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8");
    for (const list of [ANYWHERE, WHOLE_WORD, ALLOWED, CODES]) {
      expect(sql).toContain(`array[${list.map((w) => `'${w}'`).join(", ")}]`);
    }
  });

  it("checks passwords", () => {
    expect(passwordProblem("1234567")).not.toBeNull();
    expect(passwordProblem("12345678")).toBeNull();
    expect(passwordProblem("é".repeat(37))).not.toBeNull(); // 74 bytes
  });

  it("explains Supabase's errors", () => {
    expect(friendlyError({ code: "invalid_credentials" })).toMatch(/don't match/);
    expect(friendlyError({ code: "user_already_exists" })).toMatch(/already has an account/);
    expect(friendlyError({ message: "Database error saving new user" })).toMatch(/username isn't available/);
    expect(friendlyError({})).toMatch(/went wrong/);
  });
});

describe("saving games", () => {
  const result: GameResult = { mode: "daily", gameKey: "daily-1", score: 1, category: null, place: null, words: [] };

  it("adds your own games, and logged-out ones from the last day, never someone else's", () => {
    const now = 1e12;
    const day = 86_400_000;
    const mine = { owner: "me", at: now - 9 * day, result };
    const guest = { owner: null, at: now - day / 2, result };
    const oldGuest = { owner: null, at: now - 2 * day, result };
    const theirs = { owner: "you", at: now, result };
    expect(gamesFor("me", [mine, guest, oldGuest, theirs], now)).toEqual([mine, guest]);
    // Made an account after playing, but confirmed the email days later
    const held = { ...oldGuest, heldFor: "me" };
    expect(gamesFor("me", [held], now)).toEqual([held]);
    expect(gamesFor("you", [held], now)).toEqual([]);
  });

  it("a long run of Infinite never pushes out the daily", () => {
    const daily = { owner: null, at: 1, result };
    const infinite = Array.from({ length: 200 }, (_, i) => ({ owner: null, at: 2 + i, result: { ...result, mode: "infinite" as const, gameKey: `i-${i}` } }));
    const kept = newest([daily, ...infinite]);
    expect(kept[0]).toBe(daily);
    expect(kept).toHaveLength(51);
    expect(kept.at(-1)).toBe(infinite.at(-1));
  });

  it("turns a finished Round Table game into one result", () => {
    const player = { skipsUsed: 0, skipPoints: 0, afk: false, abandoned: false, connected: true };
    const view = {
      players: [{ id: "me", name: "Me", score: 300, ...player }, { id: "b", name: "Bot1", score: 500, ...player }],
      history: [
        { round: 1, category: "Animals", startWord: "TIGER", entries: [{ playerId: "me", word: "RHINO", points: 100, tier: "common" }, { playerId: "b", word: "RAT", points: 40, tier: "common" }] },
        { round: 2, category: "Foods", startWord: "MANGO", entries: [{ playerId: "me", word: null, points: 0, tier: null }] },
      ],
      chain: { category: { name: "Plants", singular: "plant" }, startWord: "ROSE", words: { me: [{ word: "ELDER", points: 200, tier: "rare" }], b: [] } },
    } as unknown as MatchView;
    expect(matchResult(view, "me")).toEqual({
      mode: "round_table", gameKey: "TIGER-MANGO-ROSE", score: 300, category: null, place: 2,
      words: [{ word: "RHINO", points: 100, tier: "common" }, { word: "ELDER", points: 200, tier: "rare" }],
    });
  });

  it("reads stats back, whether numbers arrive as numbers or text", () => {
    expect(toStats([{ mode: "daily", games: "2", average: "401", wins: 0, best_run: null, best_words: null }])).toEqual([
      { mode: "daily", games: 2, average: 401, wins: 0, best: null, bestWords: [] },
    ]);
  });
});

describe("the age check", () => {
  it("lets players in from their 13th birthday", () => {
    const now = new Date(2026, 11, 26, 9);
    expect(oldEnough(2013, 12, 26, now)).toBe(true); // today
    expect(oldEnough(2013, 12, 27, now)).toBe(false); // tomorrow
    expect(oldEnough(1980, 6, 1, now)).toBe(true);
    expect(oldEnough(2026, 12, 1, now)).toBe(false);
    // Born on February 29: 13 on March 1 in a year without one
    expect(oldEnough(2012, 2, 29, new Date(2025, 1, 28, 12))).toBe(false);
    expect(oldEnough(2012, 2, 29, new Date(2025, 2, 1))).toBe(true);
  });

  it("only takes dates that exist", () => {
    const now = new Date(2026, 11, 26);
    expect(realBirthday(2012, 2, 29, now)).toBe(true);
    expect(realBirthday(2013, 2, 29, now)).toBe(false);
    expect(realBirthday(2000, 4, 31, now)).toBe(false);
    expect(realBirthday(2026, 12, 27, now)).toBe(false);
  });
});

describe("sign-up problems", () => {
  it("only blames the connection when nothing answered", () => {
    expect(friendlyError({ code: "unexpected_failure", status: 500, message: "Error sending confirmation email" })).toMatch(/couldn't send the confirmation email/);
    expect(friendlyError({ status: 500, message: "boom" })).toMatch(/on our side/);
    expect(friendlyError({})).toMatch(/connection/);
  });
});
