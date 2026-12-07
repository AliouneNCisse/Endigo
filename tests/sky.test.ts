import { describe, it, expect } from "vitest";
import {
  CLASSIC,
  CONSTELLATIONS,
  DESKTOP,
  PHONE,
  SKIES,
  ZODIAC,
  makeFireflies,
  makeForest,
  makeShootingStar,
  makeStars,
  nextTemplate,
  placeConstellation,
} from "../shared/sky";
import { seededRandom } from "../lib/random";

const layouts = Object.entries(SKIES).flatMap(([id, s]) => [
  { name: `${id} phone`, size: PHONE, sky: s!.phone },
  { name: `${id} desktop`, size: DESKTOP, sky: s!.desktop },
]);

describe("constellation shapes", () => {
  it("includes all 12 zodiac signs and the classic ones", () => {
    expect(ZODIAC.length).toBe(12);
    expect(CLASSIC.length).toBeGreaterThan(5);
  });

  it("have unique names", () => {
    expect(new Set(CONSTELLATIONS.map((c) => c.name)).size).toBe(CONSTELLATIONS.length);
  });

  it("fit in their 100×70 box", () => {
    for (const c of CONSTELLATIONS)
      for (const line of c.lines)
        for (const [x, y] of line) {
          expect(x >= 0 && x <= 100).toBe(true);
          expect(y >= 0 && y <= 70).toBe(true);
        }
  });

  it("never picks the same one twice in a row", () => {
    const rand = seededRandom("t");
    let prev: string | null = null;
    for (let i = 0; i < 200; i++) {
      const t = nextTemplate(prev, rand);
      expect(t.name === prev).toBe(false);
      prev = t.name;
    }
  });
});

describe.each(layouts)("$name sky", ({ size, sky }) => {
  it("keeps stars inside the sky", () => {
    const stars = makeStars("s", size, sky);
    expect(stars.length).toBeGreaterThan(sky.stars * 0.8);
    for (const s of stars) {
      expect(s.x >= 0 && s.x <= size.w).toBe(true);
      expect(s.y >= 0 && s.y <= sky.maxY).toBe(true);
    }
  });

  it("gives the same stars every time", () => {
    expect(makeStars("s", size, sky)).toEqual(makeStars("s", size, sky));
  });

  it("places every constellation and its label on screen", () => {
    const rand = seededRandom("place");
    for (let i = 0; i < 300; i++) {
      const c = placeConstellation(CONSTELLATIONS[i % CONSTELLATIONS.length], sky, rand);
      for (const s of c.stars) {
        expect(s.x >= 0 && s.x <= size.w).toBe(true);
        expect(s.y >= 0 && s.y <= size.h).toBe(true);
      }
      expect(c.label.y < size.h).toBe(true);
    }
  });

  it("sends shooting stars down and to the left", () => {
    const rand = seededRandom("shoot");
    for (let i = 0; i < 50; i++) {
      const s = makeShootingStar(size, sky, rand);
      expect(s.dx < 0).toBe(true);
      expect(s.dy > 0).toBe(true);
    }
  });
});

describe("forest", () => {
  it("is the same every time", () => {
    expect(makeForest(PHONE)).toEqual(makeForest(PHONE));
    expect(makeFireflies(DESKTOP)).toEqual(makeFireflies(DESKTOP));
  });

  it("has trees on both sides of the screen", () => {
    for (const size of [PHONE, DESKTOP]) {
      const { near } = makeForest(size);
      expect(near.some((t) => t.x < size.w * 0.2)).toBe(true);
      expect(near.some((t) => t.x > size.w * 0.8)).toBe(true);
    }
  });
});

describe("wind", () => {
  it("blows harder for rarer words", async () => {
    const { WIND, breezeStrength } = await import("../shared/sky");
    const order = ["common", "uncommon", "rare", "epic", "legendary"] as const;
    for (let i = 1; i < order.length; i++) {
      expect(WIND[order[i]]).toBeGreaterThan(WIND[order[i - 1]]);
      expect(breezeStrength(order[i])).toBeGreaterThan(breezeStrength(order[i - 1]));
    }
    expect(breezeStrength(null)).toBe(1);
  });
});

describe("night animals", () => {
  it("walk all the way across the screen, from either side", async () => {
    const { makeWalker } = await import("../shared/sky");
    const rand = seededRandom("walk");
    const sides = new Set<boolean>();
    const kinds = new Set<string>();
    for (const size of [PHONE, DESKTOP])
      for (let i = 0; i < 200; i++) {
        const w = makeWalker(size, rand);
        sides.add(w.leftward);
        kinds.add(w.kind);
        expect(Math.min(w.from, w.to) < 0).toBe(true);
        expect(Math.max(w.from, w.to) > size.w).toBe(true);
        expect(w.leftward ? w.from > w.to : w.from < w.to).toBe(true);
        expect(w.seconds > 5 && w.seconds < 120).toBe(true);
      }
    expect(sides.size).toBe(2);
    expect(kinds.size).toBe(6);
  });
});

describe("animal art", () => {
  it("moves faster at a trot or gallop than at a walk", async () => {
    const { ANIMALS } = await import("../shared/sky");
    for (const a of Object.values(ANIMALS)) {
      const walk = a.paces.find((p) => p.gait === "walk");
      for (const p of a.paces) if (walk && p.gait !== "walk") expect(p.speed).toBeGreaterThan(walk.speed);
    }
    expect(ANIMALS.fawn.paces.some((p) => p.gait === "gallop")).toBe(true);
  });

  it("every leg reaches the ground", async () => {
    const { ANIMALS } = await import("../shared/sky");
    for (const a of Object.values(ANIMALS))
      for (const l of a.legs) expect(Math.abs(l.y + l.upper + l.lower) < 0.001).toBe(true);
  });

  it("only grazers stop, at a clump of grass that is already there, for a few seconds", async () => {
    const { ANIMALS, RIDGE, makeTufts, makeWalker } = await import("../shared/sky");
    const rand = seededRandom("graze");
    const tufts = makeTufts(DESKTOP);
    let stops = 0;
    for (let i = 0; i < 500; i++) {
      const w = makeWalker(DESKTOP, rand, tufts);
      if (!w.graze) continue;
      stops++;
      const mouth = w.graze.x + (ANIMALS[w.kind].mouthX ?? 0) * RIDGE.desktop.scale * (w.leftward ? -1 : 1);
      expect(tufts.some((t) => Math.abs(t.x - mouth) < 0.2)).toBe(true);
      expect(ANIMALS[w.kind].grazes).toBe(true);
      expect(w.graze.seconds >= 3 && w.graze.seconds <= 7).toBe(true);
      expect(w.graze.x > 0 && w.graze.x < DESKTOP.w).toBe(true);
      expect(w.graze.start + w.graze.seconds < w.seconds).toBe(true);
    }
    expect(stops).toBeGreaterThan(0);
  });
});

describe("the digging bear", () => {
  it("digs, sleeps 5 minutes, wakes, climbs out, fills the hole, then leaves", async () => {
    const { DIG_SECONDS, digTimeline, makeDigPlan } = await import("../shared/sky");
    const p = makeDigPlan(DESKTOP, seededRandom("den"))!;
    const t = digTimeline(p);
    expect(DIG_SECONDS.sleep).toBe(300);
    expect(t.digStart < t.sleepStart && t.sleepStart < t.climbStart && t.climbStart < t.coverStart).toBe(true);
    expect(t.wakeStart - t.sleepStart).toBe(300);
    expect(t.wakeStart < t.climbStart).toBe(true);
    expect(t.coverEnd < t.end).toBe(true);
    expect(t.digStart < t.tunnelEnd && t.tunnelEnd < t.sleepStart).toBe(true);
    // the whole burrow, entrance to den, stays on screen and above the bottom edge
    const { BURROW } = await import("../shared/sky");
    const far = p.holeX + (p.leftward ? -1 : 1) * BURROW.reach * p.scale;
    expect(far > 0 && far < DESKTOP.w).toBe(true);
    expect(p.groundY + (BURROW.den.cy + BURROW.den.ry) * p.scale < DESKTOP.h).toBe(true);
  });

  it("makes others walk behind it while it digs, and jump the hole while it sleeps", async () => {
    const { crossingFor, digTimeline, makeDigPlan, makeWalker } = await import("../shared/sky");
    const p = makeDigPlan(DESKTOP, seededRandom("den2"))!;
    const t = digTimeline(p);
    const w = makeWalker(DESKTOP, seededRandom("w"), []);
    const at = ((p.holeX - w.from) / (w.to - w.from)) * w.seconds; // seconds until it reaches the den
    expect(crossingFor(w, p, t.digStart + 1 - at).mode).toBe("behind");
    const jump = crossingFor(w, p, t.sleepStart + 60 - at);
    expect(jump.mode).toBe("jump");
    if (jump.mode === "jump") expect(jump.start < at && at < jump.end).toBe(true);
    expect(crossingFor(w, p, t.climbStart + 1 - at).mode).toBe("behind");
    expect(crossingFor(w, p, t.end + 10 - at).mode).toBe("normal");
  });
});

describe("several burrows", () => {
  it("are always well apart, and stop when there is no room left", async () => {
    const { BURROW_GAP, burrowSpan, makeDigPlan } = await import("../shared/sky");
    for (const size of [PHONE, DESKTOP]) {
      const rand = seededRandom("many" + size.w);
      const plans = [];
      for (let i = 0; i < 20; i++) {
        const p = makeDigPlan(size, rand, plans);
        if (p) plans.push(p);
      }
      expect(plans.length).toBeGreaterThan(0);
      expect(plans.length).toBeLessThan(20); // the screen fills up
      for (let i = 0; i < plans.length; i++)
        for (let j = i + 1; j < plans.length; j++) {
          const [a, b] = burrowSpan(plans[i]);
          const [c, d] = burrowSpan(plans[j]);
          const gap = BURROW_GAP * plans[i].scale;
          expect(b + gap <= c + 0.001 || d + gap <= a + 0.001).toBe(true);
        }
    }
  });
});
