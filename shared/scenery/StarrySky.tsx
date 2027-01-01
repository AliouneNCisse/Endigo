"use client";

import { useMemo, useRef } from "react";
import type { BackgroundId } from "@/lib/backgrounds";
import {
  makeShootingStar,
  makeStars,
  nextTemplate,
  placeConstellation,
  type PlacedConstellation,
  type ShootingStar,
  type Size,
  type Sky,
} from "../sky";
import { useSpawner, vars } from "./scene";

export function StarrySky({ id, size, sky, festive, santa }: { id: BackgroundId; size: Size; sky: Sky; festive: boolean; santa: boolean }) {
  const stars = useMemo(() => makeStars(`endigo-stars-${id}-${size.w}`, size, sky), [id, size, sky]);

  // A random star flares up every 1.5–4.5 s.
  const flares = useSpawner([1500, 4500], 1700, () => stars[Math.floor(Math.random() * stars.length)]);
  // A shooting star every 9–26 s, on its own timer.
  const shooting = useSpawner([9000, 26000], 1300, () => makeShootingStar(size, sky, Math.random));
  // A constellation forms every 20–45 s (the first one sooner) and stays about 8 s.
  const last = useRef<string | null>(null);
  const constellations = useSpawner(
    [20000, 45000],
    8000,
    () => {
      const t = nextTemplate(last.current, Math.random, festive, santa);
      last.current = t.name;
      return placeConstellation(t, sky, Math.random);
    },
    [5000, 12000]
  );

  return (
    <g>
      <g fill="#F3F1EA">
        {stars.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.r} opacity={s.o} />
        ))}
      </g>
      {flares.map(({ key, value: s }) => (
        <g key={key} className="amb-flare" fill="#FFF6DD">
          <circle cx={s.x} cy={s.y} r={1.8} />
          <path d={`M${s.x - 5} ${s.y}h10M${s.x} ${s.y - 5}v10`} stroke="#FFF6DD" strokeWidth={0.7} strokeLinecap="round" />
        </g>
      ))}
      {constellations.map(({ key, value }) => (
        <Constellation key={key} c={value} />
      ))}
      {shooting.map(({ key, value }) => (
        <Shooting key={key} s={value} />
      ))}
    </g>
  );
}

function Constellation({ c }: { c: PlacedConstellation }) {
  return (
    <g>
      {c.lines.map((points, i) => (
        <polyline
          key={i}
          className="amb-line"
          points={points}
          pathLength={1}
          fill="none"
          stroke="#C9C3F2"
          strokeOpacity={0.55}
          strokeWidth={1}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {c.stars.map((s, i) => (
        <circle key={i} className="amb-cstar" cx={s.x} cy={s.y} r={1.9} fill="#FFF6DD" style={vars({ "--delay": `${i * 0.07}s` })} />
      ))}
      <text
        className="amb-label"
        x={c.label.x}
        y={c.label.y}
        textAnchor="middle"
        fill="#D6D3EE"
        fontSize={c.label.size}
        letterSpacing="0.14em"
        style={{ fontFamily: "var(--font-display)", fontWeight: 700 }}
      >
        {c.name.toUpperCase()}
      </text>
    </g>
  );
}

function Shooting({ s }: { s: ShootingStar }) {
  return (
    <g className="amb-shoot" style={vars({ "--dx": `${s.dx}px`, "--dy": `${s.dy}px` })}>
      <line x1={s.x} y1={s.y} x2={s.tailX} y2={s.tailY} stroke="#FFF6DD" strokeOpacity={0.85} strokeWidth={1.4} strokeLinecap="round" />
      <circle cx={s.x} cy={s.y} r={1.7} fill="#FFFFFF" />
    </g>
  );
}
