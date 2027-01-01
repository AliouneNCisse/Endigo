"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BEAR_DIG_EVENT,
  BURROW,
  crossingFor,
  digTimeline,
  makeDigPlan,
  makeTufts,
  makeWalker,
  RIDGE,
  type Size,
  type Walker,
} from "../sky";
import { type Den, DenBack, DenFront, DiggingBear, HoleMask } from "./BearDen";
import { useSpawner } from "./scene";
import { Animal, GROUND, Tuft } from "./Animal";

/** How a passing animal gets by the burrows: behind a bear at work, and leaping any open holes. */
type Passer = Walker & { behind: boolean; jumps: { start: number; end: number }[] };

let denCount = 0;
function newDen(size: Size, others: Den[]): Den | null {
  const plan = makeDigPlan(size, Math.random, others);
  return plan ? { ...plan, id: ++denCount, startedAt: performance.now() } : null;
}

export function NightWalkers({ size, wide }: { size: Size; wide: boolean }) {
  const ridge = RIDGE[wide ? "desktop" : "phone"];
  const tufts = useMemo(() => makeTufts(size), [size]);
  const densNow = useRef<Den[]>([]);

  // Very rarely (first after 2–15 min, then every 7–20 min) a bear digs a burrow and hibernates for
  // 5 minutes. Each burrow has its own bear; a new one is only dug well away from any other.
  const spawned = useSpawner(
    [420000, 1200000],
    (d: Den | null) => (d ? digTimeline(d).end * 1000 + 500 : 0),
    () => newDen(size, densNow.current),
    [120000, 900000]
  );
  // Test mode's "Bear digs" button adds one straight away, if there is room for another burrow.
  const [forced, setForced] = useState<Den[]>([]);
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const start = () => {
      const den = newDen(size, densNow.current);
      if (!den) return;
      densNow.current = [...densNow.current, den];
      setForced((list) => [...list, den]);
      timers.push(setTimeout(() => setForced((list) => list.filter((d) => d !== den)), digTimeline(den).end * 1000 + 500));
    };
    window.addEventListener(BEAR_DIG_EVENT, start);
    return () => {
      window.removeEventListener(BEAR_DIG_EVENT, start);
      timers.forEach(clearTimeout);
    };
  }, [size]);
  const dens = useMemo(
    () => [...spawned.flatMap(({ value }) => (value ? [value] : [])), ...forced],
    [spawned, forced]
  );
  useEffect(() => {
    densNow.current = dens;
  });

  // A small animal sets off every 10–24 s (the first within a few seconds) and walks right across.
  // While a burrow is open nobody stops to graze; they walk behind a bear at work and leap open holes.
  const walkers = useSpawner(
    [10000, 24000],
    (w: Passer) => w.seconds * 1000 + 500,
    (): Passer => {
      const open = densNow.current;
      const w = makeWalker(size, Math.random, open.length > 0 ? [] : tufts);
      const now = performance.now();
      const ways = open.map((d) => crossingFor(w, d, (now - d.startedAt) / 1000));
      return {
        ...w,
        behind: ways.some((c) => c.mode === "behind"),
        jumps: ways.flatMap((c) => (c.mode === "jump" ? [{ start: c.start, end: c.end }] : [])).sort((x, y) => x.start - y.start),
      };
    },
    [2500, 6000]
  );
  const behind = walkers.filter(({ value }) => value.behind);
  const front = walkers.filter(({ value }) => !value.behind);
  const draw = ({ key, value: w }: { key: number; value: Passer }) => (
    <g key={key} transform={`translate(0 ${ridge.groundY})`}>
      <WalkingAnimal w={w} scale={ridge.scale} />
    </g>
  );

  return (
    <g>
      {dens.length > 0 && <HoleMask dens={dens} size={size} />}
      {/* Animals passing behind a digging bear walk a little further back. */}
      <g transform={`translate(0 ${-5 * ridge.scale})`} opacity={0.8}>
        {behind.map(draw)}
      </g>
      {dens.map((den) => (
        <DenBack key={den.id} den={den} />
      ))}
      {dens.map((den) => (
        <DiggingBear key={den.id} den={den} />
      ))}
      {front.map(draw)}
      {/* The near ridge they walk along, in front of the mountains, with grass growing on it. */}
      <path d={ridge.path} fill={GROUND} mask={dens.length > 0 ? "url(#amb-hole-mask)" : undefined} />
      <g transform={`translate(0 ${ridge.groundY + 1.5})`}>
        {tufts
          .filter((t) => !dens.some((den) => overBurrow(den, t.x)))
          .map((t, i) => (
            <Tuft key={i} x={t.x} h={t.h} />
          ))}
      </g>
      {dens.map((den) => (
        <DenFront key={den.id} den={den} />
      ))}
    </g>
  );
}

/** Is this x above the burrow (from the entrance to the far side of the den)? */
function overBurrow(den: Den, x: number): boolean {
  const u = ((x - den.holeX) / den.scale) * (den.leftward ? -1 : 1);
  return u > -BURROW.entranceHalf - 4 && u < BURROW.reach;
}

/** Moves one animal across, stopping to graze or jumping a den if its plan says so. */
function WalkingAnimal({ w, scale }: { w: Passer; scale: number }) {
  const ref = useRef<SVGGElement>(null);
  const hopRef = useRef<SVGGElement>(null);
  const [grazing, setGrazing] = useState(false);

  useEffect(() => {
    const el = ref.current;
    const hop = hopRef.current;
    if (!el || !hop) return;
    const at = (x: number) => ({ transform: `translateX(${x}px)` });
    const frames: Keyframe[] = w.graze
      ? [
          { ...at(w.from), offset: 0 },
          { ...at(w.graze.x), offset: w.graze.start / w.seconds },
          { ...at(w.graze.x), offset: (w.graze.start + w.graze.seconds) / w.seconds },
          { ...at(w.to), offset: 1 },
        ]
      : [at(w.from), at(w.to)];
    const anims = [el.animate(frames, { duration: w.seconds * 1000, easing: "linear", fill: "forwards" })];
    if (w.jumps.length > 0) {
      // A leap over each open burrow: up from one edge, down past the other.
      const o = (t: number) => Math.min(1, Math.max(0, t / w.seconds));
      const up = (y: number) => ({ transform: `translateY(${-y}px)` });
      const frames: Keyframe[] = [{ ...up(0), offset: 0 }];
      for (const { start, end } of w.jumps) {
        frames.push(
          { ...up(0), offset: o(start), easing: "ease-out" },
          { ...up(16 * scale), offset: o((start + end) / 2), easing: "ease-in" },
          { ...up(0), offset: o(end) }
        );
      }
      frames.push({ ...up(0), offset: 1 });
      anims.push(hop.animate(frames, { duration: w.seconds * 1000, fill: "forwards" }));
    }
    const timers = w.graze
      ? [
          setTimeout(() => setGrazing(true), w.graze.start * 1000),
          setTimeout(() => setGrazing(false), (w.graze.start + w.graze.seconds) * 1000),
        ]
      : [];
    return () => {
      anims.forEach((a) => a.cancel());
      timers.forEach(clearTimeout);
    };
  }, [w, scale]);

  return (
    <g ref={ref} style={{ transform: `translateX(${w.from}px)` }}>
      <g ref={hopRef}>
        <g transform={`scale(${w.leftward ? -scale : scale} ${scale})`}>
          <Animal kind={w.kind} pace={w.pace} grazing={grazing} />
        </g>
      </g>
    </g>
  );
}
