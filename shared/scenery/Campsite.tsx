"use client";

import { CAMPFIRE } from "../sky";
import { vars } from "./scene";
import { Glow } from "./Forest";

/**
 * A little campsite in the clearing: a crackling fire on crossed logs with a warm glow,
 * logs to sit on around it, a tent nearby lit by the fire, rising embers and a faint smoke trail.
 */
export function Campsite({ wide }: { wide: boolean }) {
  const c = CAMPFIRE[wide ? "desktop" : "phone"];
  const flame = (d: string, color: string, dur: number, delay: number) => (
    <path className="amb-flame" d={d} fill={color} style={vars({ "--d": `${dur}s`, "--delay": `${delay}s` })} />
  );
  const LOG = "#2B1F44";
  const LIT = "#FFB35C";
  return (
    <g transform={`translate(${c.x} ${c.y}) scale(${c.scale})`}>
      {/* warm light on the ground and in the air */}
      <Glow id="amb-ground-glow" color="#FFB35C" />
      <Glow id="amb-air-glow" color="#FF9F45" />
      <ellipse className="amb-fireglow" cx={0} cy={1} rx={58} ry={17} fill="url(#amb-ground-glow)" opacity={0.16} />
      <circle className="amb-fireglow" cx={0} cy={-10} r={48} fill="url(#amb-air-glow)" opacity={0.2} style={vars({ "--delay": "-0.7s" })} />

      {/* the tent, lit on the side facing the fire */}
      <g>
        <path d="M44 1 L52 -1 M98 1 L91 -1" stroke="#3A3470" strokeWidth={0.6} />
        <path d="M52 0 L71 -27 L90 0 Z" fill="#1A1446" />
        <path d="M71 -27 L64.5 0 L77.5 0 Z" fill="#2E2058" />
        <path d="M52 0 L71 -27" stroke={LIT} strokeOpacity={0.35} strokeWidth={1} />
        <path d="M71 -27 L69 -31 M71 -27 L73 -31" stroke="#1A1446" strokeWidth={1.2} strokeLinecap="round" />
      </g>

      {/* logs to sit on: one behind the fire, one on each side */}
      <rect x={-11} y={-10} width={22} height={5} rx={2.5} fill={LOG} />
      <rect x={-46} y={-5} width={22} height={6} rx={3} fill={LOG} />
      <rect x={24} y={-5} width={20} height={6} rx={3} fill={LOG} />
      <path d="M-26 -4.6 h2 M24 -4.6 h2 M-9 -9.6 h18" stroke={LIT} strokeOpacity={0.35} strokeWidth={1} strokeLinecap="round" />

      {/* the fire: crossed logs, then three layers of flickering flame */}
      <path d="M-9 0 L9 -3.5 M-9 -3.5 L9 0" stroke="#3B2A4D" strokeWidth={3} strokeLinecap="round" />
      <path d="M-6 -1 L6 -2.5" stroke="#FF6A3D" strokeOpacity={0.6} strokeWidth={1} strokeLinecap="round" />
      {flame("M0 -22 C6 -14 9 -8 7 -3 C5 1 -5 1 -7 -3 C-9 -8 -5 -14 0 -22 Z", "#FF8A3D", 0.9, 0)}
      {flame("M0 -16 C4 -10 6 -6 4.5 -2.5 C3 0 -3 0 -4.5 -2.5 C-6 -6 -3 -10 0 -16 Z", "#FFC24D", 0.7, -0.3)}
      {flame("M0 -10 C2.5 -6 3.5 -4 2.5 -2 C1.5 -0.5 -1.5 -0.5 -2.5 -2 C-3.5 -4 -2 -6 0 -10 Z", "#FFF0B3", 0.55, -0.15)}

      {/* embers drifting up, and a faint trail of smoke above */}
      {[0, 1, 2, 3].map((i) => (
        <circle
          key={`e${i}`}
          className="amb-ember"
          cx={(i - 1.5) * 2.5}
          cy={-16}
          r={0.8}
          fill="#FFC24D"
          style={vars({ "--dx": `${(i % 2 ? 1 : -1) * (3 + i)}px`, "--delay": `${-i * 0.6}s` })}
        />
      ))}
      {[0, 1, 2, 3, 4].map((i) => (
        <circle key={`s${i}`} className="amb-campsmoke" cx={0} cy={-24} r={3.5} fill="#B9B3D9" style={vars({ "--delay": `${-i * 1.8}s` })} />
      ))}
    </g>
  );
}
