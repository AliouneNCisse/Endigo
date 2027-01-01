import { describe, it, expect, vi, afterEach } from "vitest";
import { MatchEngine } from "../features/match/engine";
import { makeBots, type MatchView } from "../features/match/rules";

afterEach(() => vi.useRealTimers());

describe("Round Table game engine", () => {
  it("plays a practice game against 3 bots from start to podium", () => {
    vi.useFakeTimers();
    let view: MatchView | null = null;
    const game = new MatchEngine([{ id: "me", name: "Me" }, ...makeBots(3, "t")], { state: (v) => (view = v), reject: () => {} });
    game.join("me");
    expect(view!.phase).toBe("intro");
    expect(view!.background).not.toBe("fireflies");
    vi.advanceTimersByTime(10 * 60_000);
    expect(view!.phase).toBe("done");
    expect(view!.history).toHaveLength(5);
    // The bots answered and built chains; the idle player ran out of time each round.
    expect(view!.players.filter((p) => p.bot).every((p) => p.score > 0)).toBe(true);
    expect(view!.history.every((h) => h.entries.find((e) => e.playerId === "me")?.word === null)).toBe(true);
  });

  it("rejects a word from a player whose turn it isn't", () => {
    vi.useFakeTimers();
    const rejects: string[] = [];
    const game = new MatchEngine([{ id: "a", name: "A" }, { id: "b", name: "B" }, ...makeBots(2, "t")], {
      state: () => {},
      reject: (_, m) => rejects.push(m),
    });
    game.join("a");
    game.join("b");
    vi.advanceTimersByTime(4_000); // intro over: a's turn
    game.submit("b", "anything");
    expect(game.entries).toHaveLength(0);
    game.submit("a", "ZZZZ");
    expect(rejects).toHaveLength(1);
  });

  it("never repeats a word anywhere in the 5 rounds", () => {
    vi.useFakeTimers();
    let view: MatchView | null = null;
    const game = new MatchEngine(makeBots(4, "t").map((b, i) => (i === 0 ? { ...b, bot: false, id: "me" } : b)), {
      state: (v) => (view = v),
      reject: () => {},
    });
    game.join("me");
    vi.advanceTimersByTime(4 * 60_000);
    const words = [...view!.history.flatMap((h) => h.entries.flatMap((e) => (e.word ? [e.word] : []))), ...game.rounds.map((r) => r.startWord)];
    expect(new Set(words).size).toBe(words.length);
  });

  it("marks a player AFK after 3 turns without trying, and handles Return? yes / no", () => {
    vi.useFakeTimers();
    let view: MatchView | null = null;
    const game = new MatchEngine([{ id: "a", name: "A" }, { id: "b", name: "B" }, ...makeBots(2, "t")], {
      state: (v) => (view = v),
      reject: () => {},
    });
    game.join("a");
    game.join("b");
    // 3 rounds of nobody human doing anything
    while (view!.round < 4) vi.advanceTimersByTime(1_000);
    expect(view!.players.filter((p) => p.afk).map((p) => p.id).sort()).toEqual(["a", "b"]);
    game.back("a"); // Yes
    game.abandon("b"); // No
    const a = view!.players.find((p) => p.id === "a")!;
    const b = view!.players.find((p) => p.id === "b")!;
    expect([a.afk, a.abandoned, b.afk, b.abandoned]).toEqual([false, false, false, true]);
    while (view!.phase !== "roundEnd") vi.advanceTimersByTime(500);
    expect(view!.entries.find((e) => e.playerId === "b")?.note).toBe("abandoned");
  });

  it("puts a bot in the seat of a player who closes their tab, keeping their score", () => {
    vi.useFakeTimers();
    let view: MatchView | null = null;
    const game = new MatchEngine([{ id: "a", name: "Alice" }, { id: "b", name: "Bob" }, ...makeBots(2, "t")], {
      state: (v) => (view = v),
      reject: () => {},
    });
    game.join("a");
    game.join("b");
    vi.advanceTimersByTime(5_000);
    game.leave("b");
    const seat = view!.players.find((p) => p.id === "b")!;
    expect(seat.bot).toBe(true);
    expect(seat.name).toMatch(/^Bot\d$/);
    expect(seat.standIn).toBe("Bob");
  });

  it("gives a free new letter in the chain race when nothing can follow a word", () => {
    vi.useFakeTimers();
    let view: MatchView | null = null;
    const game = new MatchEngine([{ id: "me", name: "Me" }, ...makeBots(3, "t")], { state: (v) => (view = v), reject: () => {} });
    game.chainRound = { categoryId: "body", startWord: "NECK" };
    game.join("me");
    while (view!.phase !== "chain") vi.advanceTimersByTime(500);
    const before = view!.players.find((p) => p.id === "me")!;
    game.submit("me", "KIDNEY");
    const after = view!.players.find((p) => p.id === "me")!;
    expect(view!.chain!.words.me.map((w) => w.word)).toEqual(["KIDNEY"]);
    expect(view!.letters.me).toMatch(/^[A-XZ]$/);
    expect(after.score).toBeGreaterThan(before.score);
    expect(after.skipsUsed).toBe(0);
  });

  it("has a stand-in bot answer with the letter the player skipped to", () => {
    vi.useFakeTimers();
    let answered = 0;
    for (let game = 0; game < 30; game++) {
      let view: MatchView | null = null;
      const match = new MatchEngine([{ id: "a", name: "A" }, { id: "b", name: "B" }, ...makeBots(2, "t")], { state: (v) => (view = v), reject: () => {} });
      match.join("a");
      match.join("b");
      vi.advanceTimersByTime(4_000);
      match.skip("a");
      const letter = view!.letters.a;
      match.leave("a");
      while (view!.entries.length === 0) vi.advanceTimersByTime(500);
      const { word } = view!.entries[0];
      if (word) expect(word[0]).toBe(letter);
      if (word) answered++;
      match.stop();
    }
    expect(answered).toBeGreaterThan(15); // now and then a bot lets its time run out
  });

  it("goes quiet once stopped", () => {
    vi.useFakeTimers();
    let updates = 0;
    const game = new MatchEngine([{ id: "me", name: "Me" }, ...makeBots(3, "t")], { state: () => updates++, reject: () => {} });
    game.join("me");
    game.stop();
    const before = updates;
    vi.advanceTimersByTime(10 * 60_000);
    game.skip("me");
    game.submit("me", "TIGER");
    expect(updates).toBe(before);
    expect(vi.getTimerCount()).toBe(0);
  });
});
