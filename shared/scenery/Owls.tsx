"use client";

import { useRef } from "react";
import { owlTimeline, type OwlVisit } from "../sky";
import { showWhen, useClock } from "./timeline";
import { vars } from "./scene";

export type Owl = OwlVisit & { startedAt: number };

const hooText = (s: number) => ({
  textAnchor: "middle" as const,
  fontSize: 6 * s,
  fill: "#D6D3EE",
  opacity: 0,
  style: { fontFamily: "var(--font-display)", fontWeight: 700, fontStyle: "italic" as const },
});

const OWL_FUR = "#14103A";
const OWL_FACE = "#2C2566";
const OWL_EYE = "#FFE066";
const owlGlow = { filter: "drop-shadow(0 -1px 1px rgba(159, 240, 224, 0.5))" };
const eyeGlow = { filter: "drop-shadow(0 0 2px #FFD24D)" };

/** The owl in flight: wings beating, glowing eye leading. Shown only while flying in or out. */
export function FlyingOwl({ owl }: { owl: Owl }) {
  const t = owlTimeline();
  const move = useRef<SVGGElement>(null);
  const flip = useRef<SVGGElement>(null);
  const show = useRef<SVGGElement>(null);
  const at = (x: number, y: number) => ({ transform: `translate(${x}px, ${y}px)` });
  const [fx, fy] = owl.from;
  const [tx, ty] = owl.to;
  const s = owl.scale;
  // Swoops down past the perch and glides up onto it; leaves with a dip, then climbs away.
  useClock(owl.startedAt, t.end, [
    [
      move,
      [
        [0, at(fx, fy)],
        [t.land * 0.6, at((fx + owl.x) / 2, owl.y + 30 * s)],
        [t.land, at(owl.x, owl.y)],
        [t.takeoff, at(owl.x, owl.y)],
        [t.takeoff + 0.8, at(owl.x - owl.face * 20 * s, owl.y + 16 * s)],
        [t.end, at(tx, ty)],
      ],
    ],
    // Faces the way it flies: toward the perch coming in, away from it going out.
    [flip, [[0, { transform: `scaleX(${-owl.face})` }], [t.land, { transform: `scaleX(${-owl.face})` }], [t.land + 0.01, { transform: `scaleX(${owl.face})` }], [t.takeoff, { transform: `scaleX(${-owl.face})` }], [t.end, { transform: `scaleX(${-owl.face})` }]]],
    [show, showWhen([[0, t.land], [t.takeoff, t.end]], t.end)],
  ]);
  return (
    <g ref={move} style={{ transform: `translate(${fx}px, ${fy}px)` }}>
      <g transform={`scale(${s})`}>
        <g ref={flip}>
          <g ref={show} opacity={0} style={owlGlow}>
            <path className="amb-flap" d="M-2 -7 C-6 -17 -13 -15 -15 -10 C-10 -10 -5 -8 -1 -6 Z" fill={OWL_FUR} />
            <ellipse cx={0} cy={-6} rx={6.5} ry={3.6} fill={OWL_FUR} />
            <circle cx={5.5} cy={-7.5} r={3.2} fill={OWL_FUR} />
            <path d="M4 -10.2 L4.6 -12.2 L5.8 -10.5 Z" fill={OWL_FUR} />
            <circle cx={7} cy={-8} r={0.9} fill={OWL_EYE} style={eyeGlow} />
            <path className="amb-flap" d="M-1 -6.5 C-4 -14 -9 -13 -11 -9.5 C-7 -9 -4 -7.5 0 -5.5 Z" fill={OWL_FACE} style={vars({ "--delay": "-0.11s" })} />
          </g>
        </g>
      </g>
    </g>
  );
}

/**
 * The owl on its branch: sits side-on, then turns its head to stare straight out of the screen with
 * two glowing eyes, blinking now and then, says "hoo… hoo", turns back and is gone.
 */
export function PerchedOwl({ owl }: { owl: Owl }) {
  const t = owlTimeline();
  const show = useRef<SVGGElement>(null);
  const side = useRef<SVGGElement>(null);
  const front = useRef<SVGGElement>(null);
  const hoo1 = useRef<SVGTextElement>(null);
  const hoo2 = useRef<SVGTextElement>(null);
  const turnHead = (k: number) => ({ transform: `scaleX(${k})` });
  const hoo = (at: number): [number, Keyframe][] => [
    [0, { opacity: 0, transform: "translateY(0px)" }],
    [at, { opacity: 0, transform: "translateY(0px)" }],
    [at + 0.3, { opacity: 0.9, transform: `translateY(${-4 * owl.scale}px)` }],
    [at + 1.8, { opacity: 0, transform: `translateY(${-14 * owl.scale}px)` }],
    [t.end, { opacity: 0, transform: `translateY(${-14 * owl.scale}px)` }],
  ];
  useClock(owl.startedAt, t.end, [
    [show, showWhen([[t.land, t.takeoff]], t.end)],
    // The head turns: the side view narrows away as the face swings round, and back again at the end.
    [side, [[0, { ...turnHead(1), opacity: 1 }], [t.turnStart, { ...turnHead(1), opacity: 1 }], [t.turnStart + 0.35, { ...turnHead(0.15), opacity: 0 }], [t.turnBack + 0.35, { ...turnHead(0.15), opacity: 0 }], [t.turnBack + 0.7, { ...turnHead(1), opacity: 1 }], [t.end, { ...turnHead(1), opacity: 1 }]]],
    [front, [[0, { ...turnHead(0.15), opacity: 0 }], [t.turnStart + 0.35, { ...turnHead(0.15), opacity: 0 }], [t.staring, { ...turnHead(1), opacity: 1 }], [t.turnBack, { ...turnHead(1), opacity: 1 }], [t.turnBack + 0.35, { ...turnHead(0.15), opacity: 0 }], [t.end, { ...turnHead(0.15), opacity: 0 }]]],
    [hoo1, hoo(t.hoos[0])],
    [hoo2, hoo(t.hoos[1])],
  ]);
  const s = owl.scale;
  const f = owl.face;
  const eyes = (cx: number) => (
    <g className="amb-blink" style={vars({ "--delay": `${-cx}s` })}>
      <circle cx={cx} cy={-13.4} r={1.45} fill={OWL_EYE} style={eyeGlow} />
      <circle cx={cx} cy={-13.4} r={0.55} fill="#14103A" />
    </g>
  );
  return (
    <g ref={show} opacity={0}>
      <g transform={`translate(${owl.x} ${owl.y}) scale(${f * s} ${s})`} style={owlGlow}>
        {/* body, folded wing and feet gripping the branch */}
        <ellipse cx={0} cy={-6} rx={4.6} ry={6.2} fill={OWL_FUR} />
        <path d="M-3.8 -9 C-6 -6 -5.6 -2 -3 0" fill="none" stroke={OWL_FACE} strokeWidth={0.8} />
        <path d="M-1.6 0 v1 M1.6 0 v1" stroke="#FFB35C" strokeWidth={0.7} strokeLinecap="round" />
        {/* side-on head */}
        <g transform="translate(0.5 -13)">
          <g ref={side} style={{ transformOrigin: "0 0" }}>
            <g transform="translate(-0.5 13)">
              <circle cx={0.5} cy={-13} r={4} fill={OWL_FUR} />
              <path d="M-1.8 -16.4 L-2.4 -19 L0 -16.8 Z" fill={OWL_FUR} />
              <path d="M4.2 -13 L5.6 -12.2 L4.2 -11.4 Z" fill="#C9A24D" />
              {eyes(2.4)}
            </g>
          </g>
        </g>
        {/* the face, turned to look straight out at you */}
        <g transform="translate(0 -13)">
          <g ref={front} opacity={0} style={{ transformOrigin: "0 0" }}>
            <g transform="translate(0 13)">
              <circle cx={0} cy={-13} r={4.8} fill={OWL_FUR} />
              <path d="M-4 -16.8 L-4.8 -20 L-2 -17.6 Z M4 -16.8 L4.8 -20 L2 -17.6 Z" fill={OWL_FUR} />
              <ellipse cx={-1.9} cy={-13.3} rx={2.2} ry={2.1} fill={OWL_FACE} />
              <ellipse cx={1.9} cy={-13.3} rx={2.2} ry={2.1} fill={OWL_FACE} />
              {eyes(-1.9)}
              {eyes(1.9)}
              <path d="M-0.7 -11.6 L0.7 -11.6 L0 -10.2 Z" fill="#C9A24D" />
            </g>
          </g>
        </g>
      </g>
      <text ref={hoo1} x={owl.x + f * 7 * s} y={owl.y - 18 * s} {...hooText(s)}>
        hoo
      </text>
      <text ref={hoo2} x={owl.x + f * 10 * s} y={owl.y - 20 * s} {...hooText(s)}>
        hoo
      </text>
    </g>
  );
}
