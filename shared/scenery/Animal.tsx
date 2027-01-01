"use client";

import { type AnimalKind, ANIMALS, GAITS, type Pace } from "../sky";
import { vars } from "./scene";

export const FUR = "#0B0828";
export const FAR_LEG = "#17134A";
export const MARK = "#3A3470";
export const EYE = "#FFE9B8";
export const GROUND = "#0E0B2C";

/**
 * A small animal silhouette facing right, feet on y = 0.
 * Each leg bends at the hip and knee, timed by the gait (walk, trot, gallop or hop);
 * while grazing the legs stand still and the head dips to the grass and nibbles.
 */
export function Animal({ kind, pace, grazing }: { kind: AnimalKind; pace: Pace; grazing: boolean }) {
  const a = ANIMALS[kind];
  const gait = GAITS[pace.gait];
  const [px, py] = a.head.pivot;
  const timing = (phase: number) => vars({ "--cycle": `${pace.cycle}s`, "--phase-delay": `${(-phase * pace.cycle).toFixed(3)}s` });
  const near = (l: (typeof a.legs)[number]) => l.role.endsWith("Near");
  const leg = (l: (typeof a.legs)[number], i: number) => (
    <g key={i} transform={`translate(${l.x} ${l.y})`} stroke={near(l) ? FUR : FAR_LEG} strokeWidth={a.legWidth} strokeLinecap="round">
      <g className={`amb-hip amb-hip-${pace.gait}`} style={timing(gait.phase[l.role])}>
        <line x1={0} y1={0} x2={0} y2={l.upper} />
        <g transform={`translate(0 ${l.upper})`}>
          <g className={`amb-knee amb-knee-${pace.gait}`} style={timing(gait.phase[l.role])}>
            <line x1={0} y1={0} x2={0} y2={l.lower} />
          </g>
        </g>
      </g>
    </g>
  );
  // Walks and trots bob twice per stride (once per footfall pair); gallops and hops once.
  const bobTime = pace.cycle / (2 * gait.bobsPerStride);

  return (
    <g className={grazing ? "amb-grazing" : undefined} style={{ filter: "drop-shadow(0 -1px 1px rgba(159, 240, 224, 0.55))" }}>
      <g className="amb-gait-bob" style={vars({ "--bob": `${-pace.bob}px`, "--bobd": `${bobTime.toFixed(3)}s` })}>
        <g transform={`translate(0 ${a.bodyY})`}>
          {/* A galloping body rocks nose-up, nose-down around its middle. */}
          <g className={gait.rocks ? "amb-rock" : undefined} style={vars({ "--rockd": `${(pace.cycle / 2).toFixed(3)}s` })}>
            <g transform={`translate(0 ${-a.bodyY})`}>
              {a.legs.filter((l) => !near(l)).map(leg)}
              <path d={a.body} fill={FUR} />
              {a.marks && <path d={a.marks} fill={MARK} />}
              {a.spines && <path d={a.spines} fill="none" stroke={MARK} strokeWidth={0.8} strokeLinecap="round" />}
              {a.legs.filter(near).map(leg)}
              <g transform={`translate(${px} ${py})`}>
                <g className="amb-head" style={vars({ "--graze": `${a.head.graze ?? 0}deg` })}>
                  <g transform={`translate(${-px} ${-py})`}>
                    <path d={a.head.d} fill={FUR} />
                    {a.head.marks && <path d={a.head.marks} fill={MARK} />}
                    <circle cx={a.head.eye[0]} cy={a.head.eye[1]} r={0.6} fill={EYE} />
                  </g>
                </g>
              </g>
            </g>
          </g>
        </g>
      </g>
    </g>
  );
}

/** A clump of grass on the ridge (base at y = 0). */
export function Tuft({ x, h }: { x: number; h: number }) {
  const blade = (dx: number, k: number) =>
    `M${x + dx - 1.2} 0 Q${x + dx - 0.4} ${-h * k * 0.6} ${x + dx + 0.6} ${-h * k} Q${x + dx + 0.2} ${-h * k * 0.5} ${x + dx + 1.2} 0 Z`;
  return <path d={[blade(-2.5, 0.7), blade(0, 1), blade(2.5, 0.8)].join(" ")} fill={GROUND} />;
}
