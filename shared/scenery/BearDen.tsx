"use client";

import { type CSSProperties, useRef } from "react";
import { ANIMALS, BURROW, type DigPlan, digTimeline, type Size } from "../sky";
import { sc, showWhen, STEP, useClock } from "./timeline";
import { Animal, EYE, FAR_LEG, FUR, MARK } from "./Animal";
import { vars } from "./scene";

export type Den = DigPlan & { id: number; startedAt: number };

/**
 * Runs a list of animations on the den's parts, all on the bear's clock: each step is
 * [seconds since the bear appeared, CSS]. Steps hold until the next one.
 */
function useDenTimeline(den: Den, parts: [React.RefObject<SVGElement | null>, [number, Keyframe][]][]) {
  useClock(den.startedAt, digTimeline(den).end, parts);
}

/** When the bear has turned round in the den and starts climbing out. */
const turnedAt = (den: Den) => digTimeline(den).climbStart + 0.8;
/**
 * The tunnel opens just ahead of the bear as it digs. On the way out it fills up behind the bear
 * as it climbs, leaving only the opening, which is sealed last from the surface.
 */
const tunnelReveal = (den: Den): [number, Keyframe][] => {
  const t = digTimeline(den);
  const off = (k: number) => ({ strokeDashoffset: `${k}` });
  return [
    [0, off(1)],
    [t.digStart, off(1)],
    [t.tunnelEnd, off(0)],
    [turnedAt(den) + 2.5, off(0)],
    [t.coverStart, off(1 - BURROW.openingLeft)],
    [t.coverEnd, off(1)],
    [t.end, off(1)],
  ];
};

/** The round den is hollowed out after the tunnel, and is the first part kicked full on the way out. */
const denSize = (den: Den): [number, Keyframe][] => {
  const t = digTimeline(den);
  return [[0, sc(0)], [t.tunnelEnd, sc(0)], [t.sleepStart, sc(1)], [turnedAt(den), sc(1)], [turnedAt(den) + 2.5, sc(0)], [t.end, sc(0)]];
};

/** Draws in the bear's own units from the entrance, facing the way it digs. */
const burrowSpace = (den: Den) =>
  `translate(${den.holeX} ${den.groundY}) scale(${den.leftward ? -den.scale : den.scale} ${den.scale})`;

/** The tunnel and den, as one shape; `color` fills them, `rim` (optional) outlines them. */
function BurrowShape({ den, color, rim, id }: { den: Den; color: string; rim?: string; id: string }) {
  const tunnel = useRef<SVGPathElement>(null);
  const tunnelRim = useRef<SVGPathElement>(null);
  const room = useRef<SVGEllipseElement>(null);
  useDenTimeline(den, [
    [tunnel, tunnelReveal(den)],
    [tunnelRim, tunnelReveal(den)],
    [room, denSize(den)],
  ]);
  const d = BURROW.den;
  return (
    <g transform={burrowSpace(den)}>
      {/* Only below the surface: the opening is just where the tunnel meets the ground. */}
      <clipPath id={id}>
        <rect x={-60} y={-2} width={260} height={120} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
      <path
        ref={tunnelRim}
        d={BURROW.tunnel}
        pathLength={1}
        fill="none"
        stroke={rim ?? color}
        strokeWidth={BURROW.tunnelWidth + (rim ? 3 : 0)}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ strokeDasharray: 1, strokeDashoffset: 1 }}
      />
      <g transform={`translate(${d.cx} ${d.cy})`}>
        <ellipse ref={room} rx={d.rx} ry={d.ry} fill={color} stroke={rim} strokeWidth={rim ? 1.5 : 0} style={{ transformOrigin: "0 0", transform: "scale(0)" }} />
      </g>
      <path
        ref={tunnel}
        d={BURROW.tunnel}
        pathLength={1}
        fill="none"
        stroke={color}
        strokeWidth={BURROW.tunnelWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ strokeDasharray: 1, strokeDashoffset: 1 }}
      />
      </g>
    </g>
  );
}

/** Cuts every burrow's tunnel and den out of the ridge so you can see inside. */
export function HoleMask({ dens, size }: { dens: Den[]; size: Size }) {
  return (
    <defs>
      <mask id="amb-hole-mask" maskUnits="userSpaceOnUse" x={0} y={0} width={size.w} height={size.h}>
        <rect width={size.w} height={size.h} fill="white" />
        {dens.map((den) => (
          <BurrowShape key={den.id} den={den} color="black" id={`amb-burrow-clip-mask-${den.id}`} />
        ))}
      </mask>
    </defs>
  );
}

/** The inside of the burrow, behind the bear: a hollow lit faintly by the aurora, so the bear shows. */
export function DenBack({ den }: { den: Den }) {
  return <BurrowShape den={den} color="#231C5C" rim="#2E2668" id={`amb-burrow-clip-${den.id}`} />;
}

/**
 * The bear: walks to the spot, digs head-first down a sloping tunnel like a dog, hollows out
 * a den at the end, curls up and sleeps, then turns round and climbs out head first, kicking the
 * tunnel full behind it as it goes, seals the opening with the dirt pile, and walks off the way it came.
 */
export function DiggingBear({ den }: { den: Den }) {
  const t = digTimeline(den);
  const move = useRef<SVGGElement>(null);
  const turn = useRef<SVGGElement>(null);
  const tilt = useRef<SVGGElement>(null);
  const walkPose = useRef<SVGGElement>(null);
  const digPose = useRef<SVGGElement>(null);
  const climbPose = useRef<SVGGElement>(null);
  const scrapePose = useRef<SVGGElement>(null);
  const sleepPose = useRef<SVGGElement>(null);
  const wakingPose = useRef<SVGGElement>(null);
  const standPose = useRef<SVGGElement>(null);
  const s = den.scale;
  const dir = den.leftward ? -1 : 1;
  const standUp = t.wakeStart + 1.2; // eyes open and head up first, then it gets to its feet
  // Screen position of a point in burrow units.
  const at = ([u, v]: [number, number]) => ({ transform: `translate(${den.holeX + dir * u * s}px, ${den.groundY + v * s}px)` });
  const home = { transform: `translate(${den.from}px, ${den.groundY}px)` };
  const rot = (deg: number) => ({ transform: `rotate(${deg}deg)` });
  const face = (k: number) => ({ transform: `scaleX(${k})` });
  const slope = BURROW.slope;
  const turned = turnedAt(den); // turns round in the den before climbing out
  const outside = t.coverStart + 0.6; // steps over to the dirt pile
  useDenTimeline(den, [
    [
      move,
      [
        [0, home],
        [t.digStart, at([0, 0])],
        [t.tunnelEnd, at(BURROW.tunnelEnd)],
        [t.tunnelEnd + 1, at(BURROW.denDigAt)],
        [t.sleepStart, at(BURROW.denDigAt)],
        [t.sleepStart + STEP, at(BURROW.sleepAt)],
        [t.climbStart, at(BURROW.sleepAt)],
        [turned, at(BURROW.denDigAt)],
        [t.coverStart, at([0, 0])], // climbs up the tunnel, kicking it full behind
        [outside, at([BURROW.coverAt, 0])],
        [t.coverEnd, at([BURROW.coverAt, 0])],
        [t.end, home],
      ],
    ],
    // Faces into the burrow while digging; turns round to come out head first and leave the way it came.
    [turn, [[0, face(1)], [t.climbStart, face(1)], [turned, face(-1)], [t.end, face(-1)]]],
    [
      tilt,
      [
        [0, rot(0)],
        [t.digStart, rot(0)],
        [t.digStart + 0.8, rot(slope)], // nose down into the tunnel
        [t.tunnelEnd, rot(slope)],
        [t.tunnelEnd + 0.8, rot(8)],
        [t.sleepStart, rot(8)],
        [t.sleepStart + STEP, rot(0)],
        [standUp, rot(0)],
        [standUp + 0.7, rot(-12)], // a big nose-up stretch
        [t.climbStart, rot(0)],
        [turned, rot(0)],
        [turned + 0.5, rot(-slope)], // nose up, climbing out
        [t.coverStart, rot(-slope)],
        [outside, rot(12)], // head down at the pile
        [t.coverEnd, rot(12)],
        [t.coverEnd + 0.5, rot(0)],
        [t.end, rot(0)],
      ],
    ],
    [walkPose, showWhen([[0, t.digStart], [t.coverEnd, t.end]], t.end)],
    [digPose, showWhen([[t.digStart, t.sleepStart]], t.end)],
    [climbPose, showWhen([[t.climbStart, outside]], t.end)],
    [scrapePose, showWhen([[outside, t.coverEnd]], t.end)],
    [sleepPose, showWhen([[t.sleepStart, t.wakeStart]], t.end)],
    [wakingPose, showWhen([[t.wakeStart, standUp]], t.end)],
    [standPose, showWhen([[standUp, t.climbStart]], t.end)],
  ]);
  const walk = ANIMALS.bear.paces[0];

  return (
    <g ref={move} style={{ transform: `translate(${den.from}px, ${den.groundY}px)` }}>
      <g transform={`scale(${dir * s} ${s})`}>
        <g ref={turn} style={{ transformOrigin: "0 0" }}>
          <g ref={tilt} style={{ transformOrigin: "0 0" }}>
            <g ref={walkPose}>
              <Animal kind="bear" pace={walk} grazing={false} />
            </g>
            <g ref={digPose} opacity={0}>
              <BearWorking front="dig" back="shuffle" />
            </g>
            <g ref={climbPose} opacity={0}>
              <BearWorking front="walk" back="kick" />
            </g>
            <g ref={scrapePose} opacity={0}>
              <BearWorking front="dig" back="kick" />
            </g>
            <g ref={sleepPose} opacity={0}>
              <BearAsleep />
            </g>
            <g ref={wakingPose} opacity={0}>
              <BearAsleep awake />
            </g>
            <g ref={standPose} opacity={0}>
              <BearWorking front="walk" back="shuffle" />
            </g>
          </g>
        </g>
      </g>
    </g>
  );
}

/**
 * The bear at work, facing right, feet on y = 0. Front paws either scrape (dig) or walk;
 * back legs either shuffle and brace with small steps, or kick dirt back hard, one after the other.
 */
function BearWorking({ front, back }: { front: "dig" | "walk"; back: "shuffle" | "kick" }) {
  const b = ANIMALS.bear;
  const walkCycle = 0.9;
  const shuffleCycle = 1.4;
  const leg = (x: number, isFront: boolean, near: boolean) => {
    const turnTime = near ? 0 : 0.5; // the two legs of a pair take turns
    let hip: string;
    let knee: string | undefined;
    let style: CSSProperties;
    if (isFront && front === "dig") {
      hip = "amb-dig";
      style = vars({ "--delay": `${-turnTime * 0.32}s` });
    } else if (!isFront && back === "kick") {
      hip = "amb-kick";
      style = vars({ "--delay": `${-turnTime * 0.45}s` });
    } else {
      const cycle = isFront ? walkCycle : shuffleCycle;
      hip = "amb-hip amb-hip-walk";
      knee = "amb-knee amb-knee-walk";
      style = vars({ "--cycle": `${cycle}s`, "--phase-delay": `${(-(turnTime + (isFront ? 0.25 : 0)) * cycle).toFixed(3)}s` });
    }
    return (
      <g key={`${x}`} transform={`translate(${x} -8)`} stroke={near ? FUR : FAR_LEG} strokeWidth={b.legWidth} strokeLinecap="round">
        <g className={hip} style={style}>
          <line x1={0} y1={0} x2={0} y2={4.2} />
          <g transform="translate(0 4.2)">
            <g className={knee} style={knee ? style : undefined}>
              <line x1={0} y1={0} x2={0} y2={3.8} />
            </g>
          </g>
        </g>
      </g>
    );
  };
  return (
    <g style={{ filter: "drop-shadow(0 -1px 1px rgba(159, 240, 224, 0.55))" }}>
      {leg(-12, false, false)}
      {leg(7, true, false)}
      <path d={b.body} fill={FUR} />
      {leg(-9, false, true)}
      {leg(10, true, true)}
      <path d={b.head.d} fill={FUR} />
      <circle cx={b.head.eye[0]} cy={b.head.eye[1]} r={0.6} fill={EYE} />
      {back === "kick" && (
        // Dirt kicked out behind it by the back feet.
        <g fill="#2A2258">
          {[0, 1, 2].map((i) => (
            <circle key={i} className="amb-kickdirt" cx={-12} cy={-0.5} r={1.1} style={vars({ "--delay": `${-i * 0.15}s` })} />
          ))}
        </g>
      )}
    </g>
  );
}

/**
 * Curled up on the den floor; the belly rises and falls with each slow breath.
 * `awake`: just woken, eyes open and head lifted.
 */
function BearAsleep({ awake = false }: { awake?: boolean }) {
  const ell = (cx: number, cy: number, rx: number, ry: number) =>
    `M${cx - rx} ${cy} a${rx} ${ry} 0 1 0 ${2 * rx} 0 a${rx} ${ry} 0 1 0 ${-2 * rx} 0 Z`;
  return (
    <g style={{ filter: "drop-shadow(0 -1px 1px rgba(159, 240, 224, 0.45))" }}>
      <g className={awake ? undefined : "amb-breathe"}>
        <path d={`${ell(-1, -7, 16, 6.5)} ${ell(4, -10, 6.5, 4.2)}`} fill={FUR} />
      </g>
      <path d={ell(20, -1.3, 3.4, 1.3)} fill={FUR} />
      <g transform={awake ? "rotate(-14 12 -6)" : undefined}>
        <path d={`${ell(16, -5.5, 5, 3.6)} ${ell(20.5, -4.6, 3, 2)} ${ell(13.5, -8.8, 1.6, 1.6)} ${ell(17, -9.2, 1.4, 1.4)}`} fill={FUR} />
        {awake ? (
          <circle cx={18} cy={-6.4} r={0.7} fill={EYE} />
        ) : (
          <path d="M17 -6.3 q1 0.9 2.1 0" fill="none" stroke={MARK} strokeWidth={0.6} strokeLinecap="round" />
        )}
      </g>
    </g>
  );
}

/** In front of the ground: the dirt pile, flying dirt while digging or filling, and the snoring Zs. */
export function DenFront({ den }: { den: Den }) {
  const t = digTimeline(den);
  const pile = useRef<SVGPathElement>(null);
  const dirt = useRef<SVGGElement>(null);
  const zs = useRef<SVGGElement>(null);
  useDenTimeline(den, [
    [pile, [[0, sc(0)], [t.digStart, sc(0)], [t.tunnelEnd, sc(0.7)], [t.sleepStart, sc(1)], [t.coverStart, sc(1)], [t.coverEnd, sc(0)], [t.end, sc(0)]]],
    [dirt, showWhen([[t.digStart + 0.5, t.sleepStart - 0.5]], t.end)],
    [zs, showWhen([[t.sleepStart + 2, t.wakeStart]], t.end)],
  ]);
  const dir = den.leftward ? -1 : 1;
  const s = den.scale;
  const pileX = den.holeX + dir * BURROW.pileAt * s;
  const [sx, sy] = BURROW.sleepAt;
  const head = { x: den.holeX + dir * (sx + 16) * s, y: den.groundY + (sy - 12) * s };
  return (
    <g>
      {/* Dug-out dirt is flung out of the entrance onto a pile behind it; at the end the bear scrapes the
          pile with its front paws and kicks it back into the opening. */}
      <g transform={`translate(${pileX} ${den.groundY + 1})`}>
        <path ref={pile} d={`M${-14 * s} 0 A${14 * s} ${8 * s} 0 0 1 ${14 * s} 0 Z`} fill="#1B1540" style={{ transformOrigin: "0 0", transform: "scale(0)" }} />
      </g>
      <g ref={dirt} opacity={0} fill="#2A2258">
        {[0, 1, 2, 3].map((i) => (
          <circle
            key={i}
            className="amb-dirt"
            cx={den.holeX}
            cy={den.groundY - 2}
            r={1.4 * s}
            style={vars({ "--dx": `${-dir * (30 + i * 4) * s}px`, "--dy": `${-(12 + (i % 2) * 5) * s}px`, "--delay": `${-i * 0.17}s` })}
          />
        ))}
      </g>
      <g ref={zs} opacity={0}>
        {[0, 1, 2].map((i) => (
          <text
            key={i}
            className="amb-z"
            x={head.x}
            y={head.y}
            fill="#D6D3EE"
            fontSize={(6 + i * 2) * s}
            style={vars({ "--zx": `${dir * 10 * s}px`, "--zy": `${-30 * s}px`, "--delay": `${-i * 1.4}s`, fontFamily: "var(--font-display)", fontWeight: "700" })}
          >
            z
          </text>
        ))}
      </g>
    </g>
  );
}
