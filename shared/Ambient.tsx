"use client";

import { whenVisible } from "./whenVisible";
import { Sleigh, SLEIGH } from "./Winter";
import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import type { BackgroundId } from "@/lib/backgrounds";
import { useSettings } from "./useSettings";
import type { Tier } from "@/lib/scoring";
import {
  ANIMALS,
  BEAR_DIG_EVENT,
  BURROW,
  GAITS,
  CAMPFIRE,
  CHIMNEYS,
  RIDGE,
  WINDOWS,
  DESKTOP,
  PHONE,
  SKIES,
  WIND,
  between,
  breezeStrength,
  makeFireflies,
  makeOwlVisit,
  makeBatColonyVisit,
  batColonySeconds,
  type BatColonyVisit,
  batFlockSeconds,
  type BatFlock,
  makeForest,
  owlTimeline,
  makeShootingStar,
  makeStars,
  crossingFor,
  digTimeline,
  makeDigPlan,
  makeTufts,
  makeWalker,
  nextTemplate,
  placeConstellation,
  type PlacedConstellation,
  type ShootingStar,
  type Size,
  type Sky,
  type Tree,
  type AnimalKind,
  type OwlVisit,
  type Pace,
  type DigPlan,
  type Walker,
} from "./sky";
import { useMedia } from "./useMedia";

/**
 * The moving layer of the day's background: twinkling stars, shooting stars,
 * constellations that form and get a name, swaying trees, a drifting aurora
 * and chimney smoke. Each kind of event runs on its own random timer, so two
 * of them only line up by coincidence.
 *
 * When the device asks for reduced motion, or the player switches off "Moving background" in
 * Settings, the same trees, stars and campfire are there but stand still, and nothing passes by.
 */
/** The player's latest word: `id` changes with every new word. */
export type WordGust = { id: number; tier: Tier };

export function Ambient({ id, word, holiday = false }: { id: BackgroundId; word?: WordGust; holiday?: boolean }) {
  const wide = useMedia("(min-width: 768px)");
  const still = useMedia("(prefers-reduced-motion: reduce)");
  const { motion } = useSettings();
  const frozen = still || !motion;
  // Remount when the layout changes so every timer starts fresh.
  return (
    <Frozen value={frozen}>
      <Scene key={`${id}-${wide}`} id={id} wide={wide} word={frozen ? undefined : word} holiday={holiday} />
    </Frozen>
  );
}

/** True when the scenery should stand still. */
const Frozen = createContext(false);

function Scene({ id, wide, word, holiday }: { id: BackgroundId; wide: boolean; word?: WordGust; holiday: boolean }) {
  const frozen = useContext(Frozen);
  const size = wide ? DESKTOP : PHONE;
  const sky = SKIES[id]?.[wide ? "desktop" : "phone"];

  return (
    <svg
      viewBox={`0 0 ${size.w} ${size.h}`}
      preserveAspectRatio="xMidYMax slice"
      className={`absolute inset-0 h-full w-full will-change-transform ${frozen ? "amb-frozen" : ""}`}
    >
      {id === "tapestry" && <Tapestry size={size} />}
      {sky && <StarrySky id={id} size={size} sky={sky} holiday={holiday} />}
      {(id === "fireflies" || id === "storybook" || id === "aurora") && <BatColony size={size} />}
      {/* In the holiday season Santa's sleigh flies far off behind the firefly forest's trees */}
      {holiday && !frozen && id === "fireflies" && <Sleigh {...SLEIGH.fireflies![wide ? "desktop" : "phone"]} />}
      {id === "fireflies" && <Forest size={size} word={word} snowy={holiday} />}
      {id === "storybook" && <LitWindows wide={wide} />}
      {id === "storybook" && <ChimneySmoke wide={wide} />}
      {id === "aurora" && <NightWalkers size={size} wide={wide} />}
    </svg>
  );
}

/* ------------------------------------------------------------------ stars */

function StarrySky({ id, size, sky, holiday }: { id: BackgroundId; size: Size; sky: Sky; holiday: boolean }) {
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
      const t = nextTemplate(last.current, Math.random, holiday);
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

/* ------------------------------------------------------------------- bats */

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
function BatColony({ size }: { size: Size }) {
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

/* ----------------------------------------------------------------- forest */

function Forest({ size, word, snowy = false }: { size: Size; word?: WordGust; snowy?: boolean }) {
  const { far, near } = useMemo(() => makeForest(size), [size]);
  const flies = useMemo(() => makeFireflies(size), [size]);
  // Every 9–22 s a breeze rolls across from left to right.
  const gusts = useSpawner([9000, 22000], 5000, () => true, [3000, 8000]);
  // The far row is more exposed, so smaller breezes reach it more often (every 4–9 s).
  const farGusts = useSpawner([4000, 9000], 4000, () => true, [1500, 4000]);
  const breeze = {
    key: gusts.length > 0 ? gusts[gusts.length - 1].key : 0,
    strength: breezeStrength(word?.tier ?? null),
  };
  const farBreeze = {
    key: farGusts.length > 0 ? farGusts[farGusts.length - 1].key : 0,
    strength: breeze.strength,
  };
  // Every accepted word also sends its own gust: the rarer the word, the harder it blows.
  const wordGust = { key: word?.id ?? 0, strength: word ? WIND[word.tier] : 1 };
  const phone = size.w < 1000;
  // Every 30–70 s (the first after 8–20 s) an owl flies in, perches on a branch, stares out at you and flies off.
  const owls = useSpawner(
    [30000, 70000],
    (v: Owl | null) => (v ? owlTimeline().end * 1000 + 300 : 0),
    (): Owl | null => {
      const v = makeOwlVisit(size, near, Math.random);
      return v ? { ...v, startedAt: performance.now() } : null;
    },
    [8000, 20000]
  );
  const owl = owls.find((o) => o.value)?.value ?? null;

  return (
    <g>
      <g fill="#2A2366" opacity={0.8}>
        {far.map((t, i) => (
          <PineTree key={i} t={t} breeze={farBreeze} wordGust={wordGust} size={size} far snowy={snowy} />
        ))}
      </g>
      <rect x={0} y={phone ? 640 : 690} width={size.w} height={size.h} fill="#2A2366" opacity={0.8} />
      {/* holiday season: a dusting of snow along the far forest floor, behind the tall trees */}
      {snowy && <rect x={0} y={phone ? 639 : 689} width={size.w} height={phone ? 3 : 4} rx={1.5} fill="#C7CFEE" opacity={0.85} />}
      <g fill="#110D2C">
        {near.map((t, i) => (
          <PineTree key={i} t={t} breeze={breeze} wordGust={wordGust} size={size} snowy={snowy} owl={owl && owl.tree === i ? owl : undefined} />
        ))}
        {phone && (
          <>
            <rect x={-10} y={600} width={135} height={260} />
            <rect x={275} y={600} width={125} height={260} />
          </>
        )}
        <path d={phone ? "M0 690 Q195 650 390 690 L390 844 L0 844 Z" : "M0 760 Q720 720 1440 760 L1440 900 L0 900 Z"} />
      </g>
      <Campsite wide={!phone} />
      {owl && <FlyingOwl key={owl.startedAt} owl={owl} />}
      <Glow id="amb-wisp" color="#9FE3FF" />
      <g className="amb-bob">
        <circle cx={phone ? 74 : 90} cy={phone ? 402 : 420} r={30} fill="url(#amb-wisp)" opacity={0.34} />
        <circle cx={phone ? 74 : 90} cy={phone ? 402 : 420} r={4} fill="#E4F7FF" />
      </g>
      <Glow id="amb-fly" color="#FFC24D" />
      {flies.map((f, i) => (
        <g key={i} className="amb-firefly" style={vars({ "--dx": `${f.dx}px`, "--dy": `${f.dy}px`, "--d": `${f.d}s`, "--delay": `${f.delay}s` })}>
          <circle cx={f.x} cy={f.y} r={7} fill="url(#amb-fly)" opacity={0.6} />
          <circle cx={f.x} cy={f.y} r={1.8} fill="#FFC24D" />
        </g>
      ))}
    </g>
  );
}

/**
 * A soft round light. A gradient, not a blur: anything blurred is worked out again every time the
 * scenery is drawn, which is slow on phones.
 */
function Glow({ id, color }: { id: string; color: string }) {
  return (
    <radialGradient id={id}>
      <stop offset="0%" stopColor={color} stopOpacity={1} />
      <stop offset="35%" stopColor={color} stopOpacity={0.62} />
      <stop offset="70%" stopColor={color} stopOpacity={0.16} />
      <stop offset="100%" stopColor={color} stopOpacity={0} />
    </radialGradient>
  );
}

type Gust = { key: number; strength: number };

type Owl = OwlVisit & { startedAt: number };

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
function FlyingOwl({ owl }: { owl: Owl }) {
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
function PerchedOwl({ owl }: { owl: Owl }) {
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

/**
 * A little campsite in the clearing: a crackling fire on crossed logs with a warm glow,
 * logs to sit on around it, a tent nearby lit by the fire, rising embers and a faint smoke trail.
 */
function Campsite({ wide }: { wide: boolean }) {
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

/** Snow on one tier of a pine: a soft line along its lower edge, and a cap on the treetop. */
function TierSnow({ points, h, top }: { points: string; h: number; top: boolean }) {
  const [[ax, ay], [lx, ly], [rx]] = points.split(" ").map((p) => p.split(",").map(Number));
  const lift = (ly - ay) * 0.14;
  return (
    <g fill="#E9EEFC" stroke="none">
      <path
        d={`M${lx + 1} ${ly} Q${ax} ${ly - lift} ${rx - 1} ${ly} Q${ax} ${ly - lift * 0.45} ${lx + 1} ${ly} Z`}
        stroke="#E9EEFC"
        strokeWidth={Math.max(1, h * 0.012)}
        strokeLinejoin="round"
      />
      {top && (
        <path d={`M${ax} ${ay} L${ax + (rx - ax) * 0.2} ${ay + (ly - ay) * 0.2} Q${ax} ${ay + (ly - ay) * 0.26} ${ax - (ax - lx) * 0.2} ${ay + (ly - ay) * 0.2} Z`} />
      )}
    </g>
  );
}

function PineTree({
  t,
  breeze,
  wordGust,
  size,
  far = false,
  owl,
  snowy = false,
}: {
  t: Tree;
  breeze: Gust;
  wordGust: Gust;
  size: Size;
  far?: boolean;
  owl?: Owl;
  /** Holiday season: snow lying on each tier (it sways with the tree). */
  snowy?: boolean;
}) {
  const shapes = (
    <>
      {t.tiers.map((points, i) => (
        <polygon key={i} points={points} />
      ))}
      {snowy && t.tiers.map((points, i) => <TierSnow key={`s${i}`} points={points} h={t.h} top={i === 0} />)}

      <rect x={t.trunk.x} y={t.trunk.y} width={t.trunk.w} height={t.trunk.h} />
      {/* An owl perched on this tree sways with it. */}
      {owl && <PerchedOwl key={owl.startedAt} owl={owl} />}
    </>
  );
  return (
    <g className="amb-sway" style={vars({ "--d": `${t.sway}s`, "--delay": `${t.delay}s` })}>
      {/* The word gust and the random breeze are nested, so when they overlap they add together. */}
      <GustLayer gust={wordGust} t={t} size={size} far={far}>
        <GustLayer gust={breeze} t={t} size={size} far={far}>
          {shapes}
        </GustLayer>
      </GustLayer>
    </g>
  );
}

/** A new key restarts the gust; the delay makes it travel across the forest from left to right. */
function GustLayer({ gust, t, size, far, children }: { gust: Gust; t: Tree; size: Size; far: boolean; children: ReactNode }) {
  return (
    <g
      key={gust.key}
      className={gust.key ? (far ? "amb-gust-far" : "amb-gust") : undefined}
      style={vars({ "--delay": `${((t.x / size.w) * 1.8).toFixed(2)}s`, "--amp": String(gust.strength) })}
    >
      {children}
    </g>
  );
}

/* ----------------------------------------------------------------- aurora */

const RIBBON_A = "M-40 150 C 60 70, 140 230, 230 140 S 380 90, 440 170 L 440 230 C 380 160, 300 220, 230 210 S 60 140, -40 230 Z";
/** Each ribbon runs from x = -40 to 440, so copies 480 apart join up end to end. */
const RIBBON_SPAN = 480;
const RIBBON_B = "M-40 300 C 80 240, 170 360, 260 290 S 400 260, 440 320 L 440 360 C 380 310, 300 360, 250 340 S 80 290, -40 350 Z";

/**
 * The aurora: two blurred ribbons, each drawn once on a layer of its own that the graphics chip
 * slides and fades. (Blurring them again as they moved was too slow for phones.) It goes behind
 * the rest of the scenery.
 */
export function AuroraRibbons() {
  const wide = useMedia("(min-width: 768px)");
  const still = useMedia("(prefers-reduced-motion: reduce)");
  const { motion } = useSettings();
  const viewport = useSyncExternalStore(onResize, readViewport, () => "0x0");
  const [vw, vh] = viewport.split("x").map(Number);
  if (!vw || !vh) return null;
  const size = wide ? DESKTOP : PHONE;
  // The scenery covers the screen from the bottom middle (xMidYMax slice); this lines up with it.
  const scale = Math.max(vw / size.w, vh / size.h);
  const kx = (size.w / 390) * scale;
  const height = 420 * scale;
  const ribbons = [
    // Different lengths (17 s and 23 s) so the two ribbons glow out of step.
    { d: RIBBON_A, seconds: 17, delay: 0, colors: [["#3FE0C5", 0], ["#3FE0C5", 0.8], ["#7C8CFF", 0.7], ["#B07CFF", 0]] as const, stops: [0, 35, 70, 100] },
    { d: RIBBON_B, seconds: 23, delay: -6, colors: [["#B07CFF", 0], ["#B07CFF", 0.7], ["#5FD0FF", 0]] as const, stops: [0, 50, 100] },
  ];
  return (
    <div className={`absolute inset-0 overflow-hidden ${still || !motion ? "amb-frozen" : ""}`}>
      {ribbons.map((r, i) => (
        <div key={i} className="amb-ribbon absolute inset-0" style={vars({ "--d": `${r.seconds}s`, "--delay": `${r.delay}s` })}>
          {/* Two copies side by side slide slowly right to left and loop, so the aurora drifts across the sky. */}
          <div
            className="amb-slide absolute"
            style={{
              ...vars({ "--slide": `${-RIBBON_SPAN * kx}px` }),
              left: (vw - size.w * scale) / 2 - 40 * kx,
              top: vh - size.h * scale,
              width: (RIBBON_SPAN * 2 + 40) * kx,
              height,
            }}
          >
            <svg viewBox={`-40 0 ${RIBBON_SPAN * 2 + 40} 420`} preserveAspectRatio="none" className="h-full w-full">
              <defs>
                <linearGradient id={`amb-ribbon-${i}`} x1="0" y1="0" x2="1" y2="0">
                  {r.colors.map(([color, opacity], k) => (
                    <stop key={k} offset={`${r.stops[k]}%`} stopColor={color} stopOpacity={opacity} />
                  ))}
                </linearGradient>
                <filter id={`amb-blur-${i}`} x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation={14} />
                </filter>
              </defs>
              {[0, RIBBON_SPAN].map((x) => (
                <g key={x} transform={`translate(${x} 0)`}>
                  <path d={r.d} fill={`url(#amb-ribbon-${i})`} filter={`url(#amb-blur-${i})`} opacity={0.55} />
                  {i === 0 && <path d="M10 170 C 110 110, 170 250, 260 160 S 370 130, 390 170" fill="none" stroke="#9FF0E0" strokeOpacity={0.18} />}
                </g>
              ))}
            </svg>
          </div>
        </div>
      ))}
    </div>
  );
}

function onResize(onChange: () => void) {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
}
const readViewport = () => `${window.innerWidth}x${window.innerHeight}`;

/* --------------------------------------------------------------- tapestry */

function Tapestry({ size }: { size: Size }) {
  return (
    <g>
      <defs>
        <pattern id="amb-folk" width={96} height={96} patternUnits="userSpaceOnUse">
          <g fill="none" stroke="#C9C3F2" strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round">
            <path d="M28 12 a11 11 0 1 0 0 20 a8.5 8.5 0 1 1 0 -20 z" />
            <path d="M72 10 L75 19 L84 22 L75 25 L72 34 L69 25 L60 22 L69 19 Z" />
            <path d="M14 86 C20 68 32 58 40 54 C36 66 28 78 14 86 Z" />
            <path d="M14 86 L32 64" />
            <path d="M54 76 q7 -12 14 0 t14 0 t10 -6" />
            <circle cx={91} cy={68} r={1.2} fill="#C9C3F2" />
            <circle cx={48} cy={44} r={4} />
            <path d="M44 44 h8 M48 40 v8" />
          </g>
          <g fill="#FFD27A">
            <circle cx={48} cy={6} r={1} />
            <circle cx={6} cy={48} r={1} />
            <circle cx={90} cy={90} r={1} />
          </g>
        </pattern>
        <radialGradient id="amb-vignette" cx="50%" cy="45%" r="75%">
          <stop offset="0%" stopColor="#2A2366" stopOpacity={0} />
          <stop offset="70%" stopColor="#140F38" stopOpacity={0.35} />
          <stop offset="100%" stopColor="#0E0A2A" stopOpacity={0.85} />
        </radialGradient>
      </defs>
      {/* The fabric drifts slowly from top right to bottom left; one pattern tile every 6 s, so the loop is seamless. */}
      <g className="amb-drift">
        <rect x={-96} y={-96} width={size.w + 192} height={size.h + 192} fill="url(#amb-folk)" opacity={0.16} />
      </g>
      <rect width={size.w} height={size.h} fill="url(#amb-vignette)" />
    </g>
  );
}

/* ----------------------------------------------------- aurora night walkers */

type Den = DigPlan & { id: number; startedAt: number };
/** How a passing animal gets by the burrows: behind a bear at work, and leaping any open holes. */
type Passer = Walker & { behind: boolean; jumps: { start: number; end: number }[] };

let denCount = 0;
function newDen(size: Size, others: Den[]): Den | null {
  const plan = makeDigPlan(size, Math.random, others);
  return plan ? { ...plan, id: ++denCount, startedAt: performance.now() } : null;
}

function NightWalkers({ size, wide }: { size: Size; wide: boolean }) {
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

/* ------------------------------------------------------------ the bear's den */

/**
 * Runs a list of animations on the den's parts, all on the bear's clock: each step is
 * [seconds since the bear appeared, CSS]. Steps hold until the next one.
 */
function useDenTimeline(den: Den, parts: [React.RefObject<SVGElement | null>, [number, Keyframe][]][]) {
  useClock(den.startedAt, digTimeline(den).end, parts);
}

/**
 * Runs a list of animations on one shared clock that started at `startedAt` and lasts `total` seconds:
 * each step is [seconds since the start, CSS], held until the next. Remounting picks up where it was.
 */
function useClock(startedAt: number, total: number, parts: [React.RefObject<SVGElement | null>, [number, Keyframe][]][]) {
  useEffect(() => {
    const anims = parts.flatMap(([ref, steps]) => {
      const el = ref.current;
      if (!el) return [];
      const frames = steps.map(([t, k]) => ({ ...k, offset: Math.min(1, Math.max(0, t / total)) }));
      const a = el.animate(frames, { duration: total * 1000, fill: "both" });
      a.currentTime = performance.now() - startedAt;
      return [a];
    });
    return () => anims.forEach((a) => a.cancel());
    // The parts are fixed for one run of the clock; it only restarts when the clock does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startedAt, total]);
}

const STEP = 0.01; // a near-instant switch between two states
const showWhen = (ranges: [number, number][], total: number): [number, Keyframe][] => {
  const steps: [number, Keyframe][] = [[0, { opacity: 0 }]];
  for (const [a, b] of ranges) {
    steps.push([a, { opacity: 0 }], [a + STEP, { opacity: 1 }], [b, { opacity: 1 }], [b + STEP, { opacity: 0 }]);
  }
  steps.push([total, { opacity: 0 }]);
  return steps.sort((x, y) => x[0] - y[0]);
};
const sc = (k: number) => ({ transform: `scale(${k})` });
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
function HoleMask({ dens, size }: { dens: Den[]; size: Size }) {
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
function DenBack({ den }: { den: Den }) {
  return <BurrowShape den={den} color="#231C5C" rim="#2E2668" id={`amb-burrow-clip-${den.id}`} />;
}

/**
 * The bear: walks to the spot, digs head-first down a sloping tunnel like a dog, hollows out
 * a den at the end, curls up and sleeps, then turns round and climbs out head first, kicking the
 * tunnel full behind it as it goes, seals the opening with the dirt pile, and walks off the way it came.
 */
function DiggingBear({ den }: { den: Den }) {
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
function DenFront({ den }: { den: Den }) {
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

const FUR = "#0B0828";
const FAR_LEG = "#17134A";
const MARK = "#3A3470";
const EYE = "#FFE9B8";
const GROUND = "#0E0B2C";

/**
 * A small animal silhouette facing right, feet on y = 0.
 * Each leg bends at the hip and knee, timed by the gait (walk, trot, gallop or hop);
 * while grazing the legs stand still and the head dips to the grass and nibbles.
 */
function Animal({ kind, pace, grazing }: { kind: AnimalKind; pace: Pace; grazing: boolean }) {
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
function Tuft({ x, h }: { x: number; h: number }) {
  const blade = (dx: number, k: number) =>
    `M${x + dx - 1.2} 0 Q${x + dx - 0.4} ${-h * k * 0.6} ${x + dx + 0.6} ${-h * k} Q${x + dx + 0.2} ${-h * k * 0.5} ${x + dx + 1.2} 0 Z`;
  return <path d={[blade(-2.5, 0.7), blade(0, 1), blade(2.5, 0.8)].join(" ")} fill={GROUND} />;
}

/* -------------------------------------------------------------- storybook */

/** Warm lights in every house and castle window, each flickering gently like a candle on its own rhythm. */
function LitWindows({ wide }: { wide: boolean }) {
  return (
    <g>
      <Glow id="amb-window" color="#FFC86B" />
      {WINDOWS[wide ? "desktop" : "phone"].map(([x, y, w, h], i) => (
        <g key={i} className="amb-candle" style={vars({ "--d": `${2.6 + (i % 3) * 0.7}s`, "--delay": `${-i * 0.9}s` })}>
          <circle cx={x + w / 2} cy={y + h / 2} r={wide ? 15 : 12} fill="url(#amb-window)" opacity={0.4} />
          <rect x={x} y={y} width={w} height={h} rx={1} fill="#FFE2A0" />
        </g>
      ))}
    </g>
  );
}

function ChimneySmoke({ wide }: { wide: boolean }) {
  return (
    <g fill="#D6D3EE">
      {CHIMNEYS[wide ? "desktop" : "phone"].map(([x, y], c) =>
        [0, 1, 2, 3].map((i) => (
          <circle
            key={`${c}-${i}`}
            className="amb-smoke"
            cx={x}
            cy={y}
            r={wide ? 5 : 4}
            style={vars({ "--delay": `${-(i * 1.9 + c * 0.8)}s` })}
          />
        ))
      )}
    </g>
  );
}

/* ---------------------------------------------------------------- helpers */

/** Lets inline styles set CSS variables like --delay. */
function vars(v: Record<string, string>): CSSProperties {
  return v as CSSProperties;
}

/** Keys for spawned items, unique across the whole page so a restarted spawner never reuses one. */
let spawnKey = 0;

/**
 * Makes a new item every so often (a random gap between gap[0] and gap[1] ms)
 * and removes it after `lifeMs`. Items are shown while they exist.
 */
function useSpawner<T>(
  gap: [number, number],
  lifeMs: number | ((value: T) => number),
  make: () => T,
  firstGap: [number, number] = gap
) {
  const [items, setItems] = useState<{ key: number; value: T }[]>([]);
  const makeRef = useRef(make);
  const lifeRef = useRef(lifeMs);
  useEffect(() => {
    makeRef.current = make;
    lifeRef.current = lifeMs;
  });
  const [g0, g1] = gap;
  const [f0, f1] = firstGap;
  const frozen = useContext(Frozen);

  useEffect(() => {
    if (frozen) return;
    let alive = true;
    let stopWaiting = () => {};
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const later = (ms: number, run: () => void) => {
      const t = setTimeout(() => {
        timers.delete(t);
        if (alive) run();
      }, ms);
      timers.add(t);
    };
    const spawn = () => {
      const k = ++spawnKey;
      const value = makeRef.current();
      setItems((list) => [...list, { key: k, value }]);
      const life = lifeRef.current;
      later(typeof life === "function" ? life(value) : life, () => setItems((list) => list.filter((item) => item.key !== k)));
      later(between(g0, g1), launch);
    };
    /** Nothing sets off while nobody is looking. */
    const launch = () => {
      stopWaiting = whenVisible(spawn);
    };
    later(between(f0, f1), launch);
    return () => {
      alive = false;
      stopWaiting();
      timers.forEach(clearTimeout);
      // Their removal timers are gone, so clear them out now rather than leave them stuck.
      setItems([]);
    };
  }, [g0, g1, f0, f1, frozen]);

  return items;
}
