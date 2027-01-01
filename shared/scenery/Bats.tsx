"use client";

import { useRef } from "react";
import {
  batColonySeconds,
  type BatColonyVisit,
  type BatFlock,
  batFlockSeconds,
  makeBatColonyVisit,
  type Size,
} from "../sky";
import { useSpawner, vars } from "./scene";
import { useClock } from "./timeline";

/** A bat seen from the side, facing right: a slim body with tail and feet, a small head and pointed ears. */
const BAT_BODY =
  "M-2.4 0.2 a2.4 0.75 0 1 0 4.8 0 a2.4 0.75 0 1 0 -4.8 0 Z M1.7 -0.2 a0.8 0.8 0 1 0 1.6 0 a0.8 0.8 0 1 0 -1.6 0 Z M2.3 -0.8 L2.15 -1.9 L2.8 -0.9 Z M-2.2 0.5 L-3.4 1.1 L-2.3 0.8 Z";
/**
 * One big wing from the side, hinged at the shoulder (0, 0) and raised: the arm runs out to the wrist
 * (with a little thumb claw), the fingers fan out from there, and the membrane between them dips in
 * scallops along the edge, like a real bat's.
 */
const BAT_WING = "M0 0 L-2.4 -4.6 L-4.6 -7.8 L-5 -8.6 L-4.9 -7.7 L-9.8 -6.4 Q-8.2 -4.8 -9.2 -3 Q-7.4 -2.6 -7.2 -0.8 Q-5 -1.2 -3.2 0.6 Z";
/** The finger bones showing through the wing. */
const BAT_BONES = "M-4.6 -7.8 L-9.2 -3 M-4.6 -7.8 L-7.2 -0.8";

/** Every 40–90 s (the first after 10–25 s) a colony of bats circles round: past in front, then back behind, smaller. */
export function BatColony({ size }: { size: Size }) {
  const visits = useSpawner(
    [40000, 90000],
    (v: BatColonyVisit & { startedAt: number }) => batColonySeconds(v) * 1000 + 300,
    () => ({ ...makeBatColonyVisit(size, Math.random), startedAt: performance.now() }),
    [10000, 25000]
  );
  return (
    <g>
      {visits.map(({ key, value }) => (
        <g key={key}>
          {/* the smaller, more distant wave is drawn first, behind the main colony */}
          <Flock flock={{ ...value.back, startedAt: value.startedAt + value.lag * 1000 }} width={size.w} />
          <Flock flock={{ ...value.main, startedAt: value.startedAt }} width={size.w} />
        </g>
      ))}
    </g>
  );
}

function Flock({ flock, width }: { flock: BatFlock & { startedAt: number }; width: number }) {
  const fly = useRef<SVGGElement>(null);
  const total = batFlockSeconds(flock);
  const { front, back, dir, spread } = flock;
  // Off-screen points on each side, far enough out for the whole cloud.
  const out = (p: { scale: number }) => (spread * p.scale) / 2 + 30;
  const left = (p: { scale: number }) => -out(p);
  const right = (p: { scale: number }) => width + out(p);
  const [f0, f1] = dir === 1 ? [left(front), right(front)] : [right(front), left(front)];
  const [b0, b1] = dir === 1 ? [right(back), left(back)] : [left(back), right(back)];
  // One transform for position, size (distance) and facing, so they always move together.
  const pose = (x: number, y: number, k: number, face: number, opacity: number): Keyframe => ({
    transform: `translate(${x}px, ${y}px) scale(${face * k}, ${k})`,
    opacity,
  });
  const t1 = front.seconds;
  const t2 = t1 + flock.turn;
  useClock(flock.startedAt, total, [
    [
      fly,
      [
        // near side of the circle: bigger, dipping slightly as it sweeps past
        [0, pose(f0, front.y0, front.scale, dir, front.opacity)],
        [t1 * 0.5, pose((f0 + f1) / 2, (front.y0 + front.y1) / 2 + 10 * front.scale, front.scale, dir, front.opacity)],
        [t1, pose(f1, front.y1, front.scale, dir, front.opacity)],
        // round the bend off screen, then back along the far side: smaller, higher, fainter, slower
        [t2, pose(b0, back.y0, back.scale, -dir, back.opacity)],
        [t2 + back.seconds * 0.5, pose((b0 + b1) / 2, (back.y0 + back.y1) / 2 - 10 * back.scale, back.scale, -dir, back.opacity)],
        [total, pose(b1, back.y1, back.scale, -dir, back.opacity)],
      ],
    ],
  ]);
  return (
    <g ref={fly} style={{ transform: `translate(${f0}px, ${front.y0}px) scale(0)`, opacity: 0 }}>
      {flock.bats.map((b, i) => (
        <g key={i} transform={`translate(${b.dx} ${b.dy})`}>
          {/* each bat dips and rises on its own */}
          <g className="amb-batbob" style={vars({ "--d": `${b.bob}s`, "--delay": `${b.delay}s` })}>
            <g transform={`scale(${b.size})`}>
              {/* far wing (slightly lighter, behind), body, then near wing; both beat from the shoulder */}
              <g transform="translate(1.6 -0.5)">
                <g className="amb-sidewing" style={vars({ "--d": `${b.flap}s`, "--delay": `${b.delay - 0.04}s` })}>
                  <path d={BAT_WING} fill="#1B1650" />
                  <path d={BAT_BONES} fill="none" stroke="#2A2363" strokeWidth={0.25} />
                </g>
              </g>
              <path d={BAT_BODY} fill="#08061E" />
              <g transform="translate(1.2 -0.4)">
                <g className="amb-sidewing" style={vars({ "--d": `${b.flap}s`, "--delay": `${b.delay}s` })}>
                  <path d={BAT_WING} fill="#08061E" />
                  <path d={BAT_BONES} fill="none" stroke="#1F1A55" strokeWidth={0.25} />
                </g>
              </g>
            </g>
          </g>
        </g>
      ))}
    </g>
  );
}
