import { describe, it, expect } from "vitest";
import { clearSpot, covered, type Box } from "../lib/wendySpot";

const vw = 360;
const vh = 740;
const line = (top: number, left = 16, right = 344): Box => ({ left, right, top, bottom: top + 20 });

describe("Wendy keeping clear of text", () => {
  it("stays put when she isn't covering anything", () => {
    const from = { x: 300, y: 400 };
    expect(clearSpot(from, [line(100), line(600)], vw, vh)).toBe(from);
  });

  it("goes to the nearest clear spot, fully on screen", () => {
    const boxes = [line(200), line(230), line(260), line(700)];
    const to = clearSpot({ x: 300, y: 240 }, boxes, vw, vh);
    expect(covered(to, boxes)).toBe(0);
    expect(Math.abs(to.y - 240)).toBeLessThan(100);
    expect(to.x).toBeGreaterThanOrEqual(42);
    expect(to.x).toBeLessThanOrEqual(vw - 42);
  });

  it("finds a small gap on a full screen, or else covers as little as it can", () => {
    const wall = Array.from({ length: 37 }, (_, i) => line(i * 20));
    const gap = wall.map((b) => (b.top >= 300 && b.top < 400 ? { ...b, left: 140 } : b));
    const to = clearSpot({ x: 300, y: 100 }, gap, vw, vh);
    expect(covered(to, gap)).toBe(0);
    const from = { x: 300, y: 100 };
    expect(covered(clearSpot(from, wall, vw, vh), wall)).toBeLessThanOrEqual(covered(from, wall));
  });
});
