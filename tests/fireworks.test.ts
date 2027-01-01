import { describe, it, expect } from "vitest";
import { BACKGROUNDS } from "../lib/backgrounds";
import { seededRandom } from "../lib/random";
import { DESKTOP, nextTemplate, PHONE } from "../shared/sky";
import { colorAt, FADES, glowAt, makeFirework, planFirework, sparkAt, viewOf } from "../shared/scenery/sparks";

const plan = (n: number, size = DESKTOP, calm = false) => {
  const rand = seededRandom("fireworks");
  const view = viewOf(size, size.w, size.h);
  return Array.from({ length: n }, () => planFirework("fireflies", size, view, calm, 1, rand));
};

describe("fireworks", () => {
  it("come in every kind, in many sizes and colors, and plenty change color", () => {
    const all = plan(300);
    expect(new Set(all.map((f) => f.kind)).size).toBe(6);
    const sizes = all.map((f) => f.radius);
    expect(Math.max(...sizes) / Math.min(...sizes)).toBeGreaterThan(3);
    expect(new Set(all.map((f) => f.groups[0].colors[0].join())).size).toBeGreaterThan(6);
    const changers = all.filter((f) => f.kind === "change").length;
    expect(changers).toBeGreaterThan(60);
  });

  it("go through all their colors before going out", () => {
    for (const fade of FADES) {
      expect(colorAt(fade, 0)).toEqual(fade[0]);
      expect(colorAt(fade, 0.8)).toEqual(fade[2]);
      expect(colorAt(fade, 1)).toEqual(fade[2]);
    }
    expect(colorAt([[1, 2, 3]], 0.7)).toEqual([1, 2, 3]);
  });

  it("fade away to nothing", () => {
    expect(glowAt(0)).toBe(1);
    expect(glowAt(0.75)).toBeLessThan(0.5);
    expect(glowAt(0.98)).toBeLessThan(0.02);
    expect(glowAt(1)).toBe(0);
    for (const f of plan(50)) for (const g of f.groups) expect(f.rise + g.life).toBeLessThanOrEqual(f.seconds + 1e-9);
  });

  it("start at the burst and spread about as far as planned", () => {
    const f = makeFirework({ x: 0, y: 500 }, { x: 0, y: 200 }, 100, 1, seededRandom("a"), "round");
    const g = f.groups[2];
    expect(sparkAt(g.speeds[0], g.speeds[1], g, 0)).toEqual([0, 0]);
    const reach = f.groups.flatMap((g) => g.speeds.flatMap((v, i) => (i % 2 ? [] : [Math.abs(sparkAt(v, 0, g, g.life)[0])])));
    expect(Math.max(...reach)).toBeGreaterThan(75);
    expect(Math.max(...reach)).toBeLessThanOrEqual(101);
  });

  it("are smaller and beside the game during a round", () => {
    const middle = plan(200, DESKTOP, true).filter((f) => f.at.x > 1440 * 0.3 && f.at.x < 1440 * 0.7);
    expect(middle).toHaveLength(0);
    const biggest = (calm: boolean) => Math.max(...plan(200, DESKTOP, calm).map((f) => f.radius));
    expect(biggest(true)).toBeLessThan(biggest(false) * 0.8);
  });

  it.each(BACKGROUNDS.map((b) => b.id))("burst on screen on %s, whatever the window's shape", (id) => {
    const rand = seededRandom(id);
    for (const [size, w, h] of [[PHONE, 320, 568], [PHONE, 430, 932], [PHONE, 760, 420], [DESKTOP, 768, 1024], [DESKTOP, 1440, 900], [DESKTOP, 2560, 900]] as const) {
      const view = viewOf(size, w, h);
      for (let i = 0; i < 60; i++) {
        const { at } = planFirework(id, size, view, false, 1, rand);
        expect(at.x).toBeGreaterThan(view.left);
        expect(at.x).toBeLessThan(view.right);
        expect(at.y).toBeGreaterThan(view.top);
        expect(at.y).toBeLessThan(size.h * 0.85);
      }
    }
  });
});

describe("constellations at New Year", () => {
  it("drop the sleigh and reindeer but keep the other festive ones", () => {
    const rand = seededRandom("stars");
    const names = (santa: boolean) => new Set(Array.from({ length: 800 }, () => nextTemplate(null, rand, true, santa).name));
    expect(names(true)).toContain("The Sleigh");
    const after = names(false);
    expect(after).not.toContain("The Sleigh");
    expect(after).not.toContain("The Reindeer");
    expect(after).toContain("The Snowman");
  });
});
