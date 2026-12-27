import { describe, it, expect } from "vitest";
import { formatCountdown, msUntilNextPuzzle, nextPuzzleAt, pickPuzzle, puzzleNumberFor } from "../lib/daily";
import { clockColor, clockInk, formatClock } from "../lib/timer";

describe("daily puzzle", () => {
  it("switches puzzles at 22:00 UTC for everyone", () => {
    expect(puzzleNumberFor(new Date(Date.UTC(2026, 10, 30, 22, 0)))).toBe(1);
    expect(puzzleNumberFor(new Date(Date.UTC(2026, 11, 1, 21, 59)))).toBe(1);
    expect(puzzleNumberFor(new Date(Date.UTC(2026, 11, 1, 22, 0)))).toBe(2);
    expect(puzzleNumberFor(new Date(Date.UTC(2026, 10, 20)))).toBe(1);
  });

  it("cycles through the puzzle list", () => {
    expect(pickPuzzle(["a", "b", "c"], 1)).toBe("a");
    expect(pickPuzzle(["a", "b", "c"], 4)).toBe("a");
  });

  it("counts down to the next 22:00 UTC", () => {
    expect(msUntilNextPuzzle(new Date(Date.UTC(2026, 11, 1, 21, 0)))).toBe(3_600_000);
    expect(nextPuzzleAt(new Date(Date.UTC(2026, 11, 1, 23, 0))).toISOString()).toBe("2026-12-02T22:00:00.000Z");
    expect(formatCountdown(3_661_000)).toBe("01:01:01");
  });
});

describe("timer", () => {
  it("goes from light blue to indigo", () => {
    expect(clockColor(15)).toBe("rgb(168, 220, 255)");
    expect(clockColor(10)).toBe("rgb(77, 163, 255)");
    expect(clockColor(1)).toBe("rgb(75, 47, 214)");
  });

  it("switches to white digits once the color gets dark", () => {
    expect(clockInk(12)).toBe("#1B1648");
    expect(clockInk(6)).toBe("#FFFFFF");
  });

  it("formats the time left", () => {
    expect(formatClock(90_000)).toBe("1:30");
    expect(formatClock(60_000)).toBe("1:00");
    expect(formatClock(38_000)).toBe("0:38");
    expect(formatClock(4_500)).toBe("0:05");
  });
});
