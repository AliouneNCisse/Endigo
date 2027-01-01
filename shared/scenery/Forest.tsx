"use client";

import { type ReactNode, useMemo } from "react";
import {
  breezeStrength,
  makeFireflies,
  makeForest,
  makeOwlVisit,
  owlTimeline,
  type Size,
  type Tree,
  WIND,
} from "../sky";
import { useSpawner, vars, type WordGust } from "./scene";
import { FlyingOwl, type Owl, PerchedOwl } from "./Owls";
import { Campsite } from "./Campsite";

export function Forest({ size, word, snowy = false }: { size: Size; word?: WordGust; snowy?: boolean }) {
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
export function Glow({ id, color }: { id: string; color: string }) {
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
