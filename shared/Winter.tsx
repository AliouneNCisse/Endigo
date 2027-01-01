"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type Ref } from "react";
import type { BackgroundId } from "@/lib/backgrounds";
import { seededRandom } from "@/lib/random";
import { useSettings } from "./useSettings";
import { DESKTOP, PHONE, RIDGE, type Size } from "./sky";
import { useMedia } from "./useMedia";
import { seasonNow } from "./useSeason";
import { whenVisible } from "./whenVisible";

/**
 * The holiday-season dressing for the maps (Dec 1 – Jan 6, with Santa until New Year; see lib/season.ts), drawn on top of
 * the still picture and the moving scenery, in the same coordinates:
 *
 * - Storybook night hills: snow on the hills, roofs and chimneys, string lights on the castle and
 *   cottages, a wreath, a decorated tree with presents, a snowman, Santa's sleigh across the moon.
 * - Aurora sky: snowcapped mountains, a snowy ridge, a decorated tree with presents, a snowman,
 *   the sleigh crossing under the aurora.
 * - Creature constellations: a low snowy hill with a tree, presents and a snowman, and the sleigh.
 * - Folklore tapestry: wintry colours, embroidered snowflakes and holly in the cloth, a stitched
 *   garland of lights, a stitched tree, presents, snowman and sleigh.
 *
 * - Firefly forest: snow on the ground and on every tree (drawn with the swaying trees in
 *   <Ambient>), a decorated tree with presents beside the campfire, a snowman, and the sleigh
 *   flying far off behind the trees.
 *
 * Falling snow on every one. Still parts always show; the snowfall, twinkling and sleigh only
 * move when moving backgrounds are on.
 */
export function Winter({ id, santa }: { id: BackgroundId; santa: boolean }) {
  const wide = useMedia("(min-width: 768px)");
  const still = useMedia("(prefers-reduced-motion: reduce)");
  const { motion } = useSettings();
  const alive = motion && !still;
  const size = wide ? DESKTOP : PHONE;

  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${size.w} ${size.h}`}
      preserveAspectRatio="xMidYMax slice"
      className={`absolute inset-0 h-full w-full will-change-transform ${alive ? "" : "wn-still"}`}
    >
      {id === "fireflies" && <FirefliesWinter wide={wide} />}
      {id === "storybook" && <StorybookWinter wide={wide} />}
      {id === "aurora" && <AuroraWinter wide={wide} />}
      {id === "constellations" && <ConstellationsWinter wide={wide} />}
      {id === "tapestry" && <TapestryWinter wide={wide} size={size} alive={alive} />}
      {/* (on the Firefly forest the sleigh flies behind the trees, so <Ambient> draws it there) */}
      {alive && santa && id !== "fireflies" && <Sleigh {...SLEIGH[id]![wide ? "desktop" : "phone"]} />}
    </svg>
  );
}

/* ----------------------------------------------------------------- colours */

const SNOW = "#E9EEFC";
const SNOW_SHADE = "#B9C3EA";
const NIGHT_SNOW = "#C7CFEE";
const LIGHTS = ["#FF6B6B", "#FFD27A", "#8DB8FF", "#6EE7B7"];

/* ------------------------------------------------------------ fireflies */

function FirefliesWinter({ wide }: { wide: boolean }) {
  const ground = wide ? "M0 760 Q720 720 1440 760" : "M0 690 Q195 650 390 690";
  // (the snow along the far forest floor is drawn in <Ambient>, behind the tall edge trees)
  return (
    <g>
      <SnowCap top={ground} bottom={wide ? 900 : 844} width={wide ? 12 : 8} />
      {wide ? (
        <>
          <ChristmasTree x={600} base={745} h={72} />
          <Snowman x={1000} base={747} k={1.3} />
        </>
      ) : (
        <>
          <ChristmasTree x={146} base={675} h={46} />
          <Snowman x={62} base={684} k={0.85} />
        </>
      )}
    </g>
  );
}

/* ------------------------------------------------------------ storybook */

export const STORYBOOK_HILLS = {
  back: { top: "M0 600 Q60 560 120 585 T240 570 T390 585", shiftDesktop: 60 },
  mid: { top: "M0 660 Q90 620 190 650 T390 640", shiftDesktop: 40 },
  front: { top: "M0 720 Q120 690 230 715 T390 705", shiftDesktop: 20 },
};

function StorybookWinter({ wide }: { wide: boolean }) {
  return (
    <g>
      {Object.entries(STORYBOOK_HILLS).map(([name, h]) => (
        <SnowCap
          key={name}
          top={h.top}
          bottom={844}
          transform={wide ? `translate(0 ${h.shiftDesktop}) scale(3.6923 1)` : undefined}
          width={wide ? 12 : 7}
        />
      ))}
      {/* the castle on the far hill (drawn bigger on desktop, as in the picture) */}
      <g transform={wide ? "translate(60 -170) scale(1.4)" : undefined}>
        <RoofSnow l={[50, 548]} apex={[58, 532]} r={[66, 548]} />
        <RoofSnow l={[86, 552]} apex={[93, 538]} r={[100, 552]} />
        <rect x={66} y={558.5} width={22} height={2.6} rx={1.2} fill={SNOW} />
        <rect x={79.5} y={548.6} width={6} height={2.2} rx={1} fill={SNOW} />
        <LightString points={[[66.5, 561.5], [77, 563.5], [87.5, 561.5]]} spacing={3.6} r={0.75} />
        <LightString points={[[51, 549.5], [58, 534], [65, 549.5]]} spacing={3.4} r={0.7} seed={3} />
        <LightString points={[[87, 553.5], [93, 540], [99, 553.5]]} spacing={3.4} r={0.7} seed={5} />
      </g>
      {(wide
        ? [
            { roof: [[1176, 720], [1193, 704], [1210, 720]], chimney: [1198, 699] },
            { roof: [[636, 738], [653, 722], [670, 738]], chimney: [658, 717] },
          ]
        : [{ roof: [[296, 680], [313, 664], [330, 680]], chimney: [318, 657] }]
      ).map(({ roof, chimney }, i) => (
        <g key={i}>
          <RoofSnow l={roof[0] as Pt} apex={roof[1] as Pt} r={roof[2] as Pt} />
          <rect x={chimney[0]} y={chimney[1]} width={6} height={2.4} rx={1} fill={SNOW} />
          <LightString points={roof.map(([x, y]) => [x, y + 1.6]) as Pt[]} spacing={3.8} r={0.85} seed={i * 7 + 1} />
          <Wreath x={roof[1][0]} y={roof[1][1] + 9} r={2.6} />
        </g>
      ))}
      {wide ? (
        <>
          <ChristmasTree x={430} base={683} h={78} />
          <Snowman x={900} base={742} k={1.35} />
        </>
      ) : (
        <>
          <ChristmasTree x={170} base={650} h={50} />
          <Snowman x={92} base={709} k={0.95} />
        </>
      )}
    </g>
  );
}

/* ---------------------------------------------------------------- aurora */

export const MOUNTAINS = {
  phone: [[0, 640], [60, 600], [110, 630], [170, 580], [230, 625], [290, 590], [350, 630], [390, 610]] as Pt[],
  desktop: [
    [0, 700], [110, 650], [220, 690], [340, 620], [470, 680], [600, 640], [720, 690],
    [850, 630], [980, 680], [1100, 610], [1230, 670], [1340, 640], [1440, 670],
  ] as Pt[],
};

function AuroraWinter({ wide }: { wide: boolean }) {
  const ridge = RIDGE[wide ? "desktop" : "phone"];
  const peaks = MOUNTAINS[wide ? "desktop" : "phone"];
  // the ridge's top edge: the ridge path without its closing corners
  const ridgeTop = ridge.path.replace(/ L.*$/, "");
  return (
    <g>
      {peaks.map((p, i) =>
        i > 0 && i < peaks.length - 1 && p[1] < peaks[i - 1][1] && p[1] < peaks[i + 1][1] ? (
          <PeakSnow key={i} peak={p} left={peaks[i - 1]} right={peaks[i + 1]} />
        ) : null
      )}
      <SnowCap top={ridgeTop} bottom={wide ? 900 : 844} width={wide ? 10 : 8} />
      {wide ? (
        <>
          <ChristmasTree x={1290} base={791} h={90} />
          <Snowman x={170} base={795} k={1.35} />
        </>
      ) : (
        <>
          <ChristmasTree x={346} base={613} h={56} />
          <Snowman x={46} base={618} k={0.95} />
        </>
      )}
    </g>
  );
}

/* -------------------------------------------------------- constellations */

function ConstellationsWinter({ wide }: { wide: boolean }) {
  const top = wide ? "M0 862 Q360 834 720 852 T1440 846" : "M0 814 Q120 794 230 808 T390 802";
  const h = wide ? 900 : 844;
  return (
    <g>
      {/* a low snowy hill along the bottom, below where the constellations form */}
      <path d={`${top} L${wide ? 1440 : 390} ${h} L0 ${h} Z`} fill="#1B1650" />
      <SnowCap top={top} bottom={h} width={wide ? 16 : 12} fill={NIGHT_SNOW} />
      {wide ? (
        <>
          <ChristmasTree x={1200} base={852} h={72} />
          <Snowman x={250} base={860} k={1.25} />
        </>
      ) : (
        <>
          <ChristmasTree x={318} base={808} h={48} />
          <Snowman x={70} base={816} k={0.85} />
        </>
      )}
    </g>
  );
}

/* -------------------------------------------------------------- tapestry */

const STITCH = "#E6ECFF";

function TapestryWinter({ wide, size, alive }: { wide: boolean; size: Size; alive: boolean }) {
  const garland = useMemo(() => {
    // a looping string of lights stitched across the top of the cloth
    const swags = wide ? 6 : 3;
    const w = size.w / swags;
    const y = wide ? 26 : 34;
    const sag = wide ? 34 : 26;
    let d = `M0 ${y}`;
    const bulbs: { x: number; y: number }[] = [];
    // baubles hanging from each swag on threads of different lengths
    const ornaments: { x: number; y: number; len: number; kind: OrnamentKind; color: string }[] = [];
    const hang: [number, number][] = [[0.27, 0.55], [0.5, 1], [0.73, 0.7]];
    for (let i = 0; i < swags; i++) {
      const x0 = i * w;
      d += ` Q${x0 + w / 2} ${y + sag * 2} ${x0 + w} ${y}`;
      hang.forEach(([t, l], j) => {
        const n = i * hang.length + j;
        ornaments.push({
          x: x0 + w * t,
          y: y + 4 * sag * t * (1 - t),
          len: (wide ? 30 : 22) * l + (n % 3) * 4,
          kind: ORNAMENT_KINDS[n % ORNAMENT_KINDS.length],
          color: ORNAMENT_COLORS[(n * 5) % ORNAMENT_COLORS.length],
        });
      });
      for (let j = 1; j < 6; j++) {
        const t = j / 6;
        bulbs.push({ x: x0 + w * t, y: y + 4 * sag * t * (1 - t) });
      }
    }
    return { d, bulbs, ornaments };
  }, [wide, size.w]);

  return (
    <g>
      <defs>
        <pattern id="wn-folk" x={48} y={48} width={96} height={96} patternUnits="userSpaceOnUse">
          <g fill="none" stroke={STITCH} strokeWidth={1.2} strokeLinecap="round" strokeDasharray="2.4 1.6">
            {/* snowflake */}
            <path d="M48 36 V60 M37.6 42 L58.4 54 M37.6 54 L58.4 42 M48 40 l-3 -3 M48 40 l3 -3 M48 56 l-3 3 M48 56 l3 3" />
          </g>
          {/* holly: two spiky leaves and a cluster of berries */}
          <g fill="#3E9C7A" opacity={0.9}>
            <path d="M22 81 L18 76 L16.5 79.5 L12 75.5 L10.5 79.5 L5 77.5 L8 82 L4 85.5 L10 85.5 L11 89.5 L15 85.5 L17 88.5 L19 84.5 Z" />
            <path d="M25 81 L29 76 L30.5 79.5 L35 75.5 L36.5 79.5 L42 77.5 L39 82 L43 85.5 L37 85.5 L36 89.5 L32 85.5 L30 88.5 L28 84.5 Z" />
          </g>
          <g fill="#FF6B6B">
            <circle cx={22} cy={80.5} r={2.3} />
            <circle cx={25.5} cy={81.5} r={2.3} />
            <circle cx={23.8} cy={77.6} r={2.3} />
          </g>
        </pattern>
      </defs>
      {/* a cool, wintry wash over the whole cloth */}
      <rect width={size.w} height={size.h} fill="#9EC2FF" opacity={0.07} />
      <g className={alive ? "amb-drift" : undefined}>
        <rect x={-96} y={-96} width={size.w + 192} height={size.h + 192} fill="url(#wn-folk)" opacity={0.2} />
      </g>
      <path d={garland.d} fill="none" stroke={STITCH} strokeWidth={1.2} strokeDasharray="3 2" opacity={0.7} />
      {garland.bulbs.map((b, i) => (
        <circle
          key={i}
          cx={b.x}
          cy={b.y}
          r={wide ? 3 : 2.4}
          fill={LIGHTS[i % LIGHTS.length]}
          className="wn-twinkle"
          style={vars({ "--d": `${1.4 + (i % 4) * 0.35}s`, "--delay": `${-((i * 0.37) % 2)}s` })}
        />
      ))}
      {garland.ornaments.map((o, i) => (
        <g key={i} transform={`translate(${o.x} ${o.y})`}>
          <g
            className="wn-swing"
            style={vars({ "--d": `${2.6 + (i % 4) * 0.45}s`, "--delay": `${-((i * 0.83) % 3)}s` })}
          >
            <Ornament kind={o.kind} color={o.color} len={o.len} r={wide ? 9 : 7} />
          </g>
        </g>
      ))}
      {/* stitched scene in the bottom corners */}
      <g fill="none" stroke={STITCH} strokeWidth={1.3} strokeDasharray="3 2" strokeLinecap="round" opacity={0.75}>
        {wide ? (
          <>
            <StitchedTree x={1240} base={820} h={110} />
            <StitchedSnowman x={210} base={826} k={1.6} />
            <StitchedPresent x={1170} base={820} w={30} h={24} />
            <StitchedPresent x={1290} base={820} w={24} h={30} />
          </>
        ) : (
          <>
            <StitchedTree x={300} base={770} h={80} />
            <StitchedSnowman x={78} base={776} k={1.1} />
            <StitchedPresent x={250} base={770} w={22} h={18} />
            <StitchedPresent x={338} base={770} w={18} h={22} />
          </>
        )}
      </g>
    </g>
  );
}

type OrnamentKind = "ball" | "drop" | "finial" | "star";
const ORNAMENT_KINDS: OrnamentKind[] = ["ball", "drop", "ball", "finial", "star", "ball", "drop"];
const ORNAMENT_COLORS = ["#E5484D", "#FFD27A", "#5E7FD6", "#3E9C7A", "#C4A3FF", "#FF9F43"];

/**
 * A hanging tree ornament, embroidered: a thread from the garland, a gold cap, and a bauble
 * with a stitched outline, a stitched band and a little shine. Hangs down from (0, 0).
 */
function Ornament({ kind, color, len, r }: { kind: OrnamentKind; color: string; len: number; r: number }) {
  const top = len + r * 0.32; // where the bauble starts, below its cap
  const cy = top + r;
  const body =
    kind === "ball" ? (
      <circle cx={0} cy={cy} r={r} />
    ) : kind === "drop" ? (
      <path d={`M0 ${top} C${r * 1.2} ${top + r * 0.9} ${r * 1.1} ${top + r * 2.1} 0 ${top + r * 2.6} C${-r * 1.1} ${top + r * 2.1} ${-r * 1.2} ${top + r * 0.9} 0 ${top} Z`} />
    ) : kind === "finial" ? (
      <path d={`M0 ${top} C${r * 0.9} ${top + r * 0.4} ${r} ${top + r * 1.3} ${r * 0.35} ${top + r * 1.8} L0 ${top + r * 3.2} L${-r * 0.35} ${top + r * 1.8} C${-r} ${top + r * 1.3} ${-r * 0.9} ${top + r * 0.4} 0 ${top} Z`} />
    ) : (
      <path d={starPath(0, top + r * 1.05, r * 1.15)} />
    );
  return (
    <g>
      <line x1={0} y1={0} x2={0} y2={len} stroke={STITCH} strokeWidth={0.8} strokeDasharray="2 1.5" opacity={0.7} />
      <rect x={-r * 0.28} y={len - r * 0.05} width={r * 0.56} height={r * 0.38} rx={r * 0.08} fill="#FFD27A" />
      <g fill={color} stroke={STITCH} strokeWidth={0.9} strokeDasharray="2.2 1.4" opacity={0.92}>
        {body}
      </g>
      {kind !== "star" && (
        <path
          d={`M${-r * 0.8} ${cy} q${r * 0.2} ${-r * 0.3} ${r * 0.4} 0 t${r * 0.4} 0 t${r * 0.4} 0 t${r * 0.4} 0`}
          fill="none"
          stroke={kind === "ball" && color === "#FFD27A" ? "#E5484D" : "#FFE9B8"}
          strokeWidth={0.9}
          strokeLinecap="round"
          opacity={0.85}
        />
      )}
      <path
        d={`M${-r * 0.45} ${top + r * 0.55} q${r * 0.12} ${-r * 0.3} ${r * 0.42} ${-r * 0.36}`}
        fill="none"
        stroke="#FFFFFF"
        strokeWidth={0.9}
        strokeLinecap="round"
        opacity={0.6}
      />
    </g>
  );
}

function StitchedTree({ x, base, h }: { x: number; base: number; h: number }) {
  const w = h * 0.5;
  return (
    <g>
      <path d={`M${x} ${base - h} L${x - w * 0.35} ${base - h * 0.62} L${x - w * 0.2} ${base - h * 0.62} L${x - w * 0.55} ${base - h * 0.3} L${x - w * 0.35} ${base - h * 0.3} L${x - w * 0.75} ${base - h * 0.08} L${x + w * 0.75} ${base - h * 0.08} L${x + w * 0.35} ${base - h * 0.3} L${x + w * 0.55} ${base - h * 0.3} L${x + w * 0.2} ${base - h * 0.62} L${x + w * 0.35} ${base - h * 0.62} Z`} />
      <path d={`M${x - h * 0.05} ${base - h * 0.08} V${base} H${x + h * 0.05} V${base - h * 0.08}`} />
      <path d={starPath(x, base - h - h * 0.05, h * 0.07)} stroke="#FFD27A" />
    </g>
  );
}

function StitchedSnowman({ x, base, k }: { x: number; base: number; k: number }) {
  return (
    <g>
      <circle cx={x} cy={base - 9 * k} r={9 * k} />
      <circle cx={x} cy={base - 22 * k} r={6.5 * k} />
      <circle cx={x} cy={base - 32.5 * k} r={5 * k} />
      <path d={`M${x - 5 * k} ${base - 27 * k} h${10 * k} l${2 * k} ${6 * k}`} stroke="#FF6B6B" />
      <path d={`M${x + 4 * k} ${base - 32.5 * k} l${5 * k} ${1 * k}`} stroke="#FFB45C" />
    </g>
  );
}

function StitchedPresent({ x, base, w, h }: { x: number; base: number; w: number; h: number }) {
  return (
    <g>
      <rect x={x - w / 2} y={base - h} width={w} height={h} />
      <path d={`M${x} ${base - h} V${base} M${x - w / 2} ${base - h / 2} H${x + w / 2}`} stroke="#FF6B6B" />
      <path d={`M${x} ${base - h} q-5 -6 -7 0 z M${x} ${base - h} q5 -6 7 0 z`} stroke="#FF6B6B" />
    </g>
  );
}

/* ----------------------------------------------------- shared decorations */

type Pt = [number, number];
const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const vars = (v: Record<string, string>) => v as CSSProperties;

/** Snow lying along the top edge of a hill or ridge: a thick line along the edge, kept inside the hill. */
function SnowCap({
  top,
  bottom,
  transform,
  width,
  fill = SNOW,
}: {
  top: string;
  bottom: number;
  transform?: string;
  width: number;
  fill?: string;
}) {
  const id = useMemo(() => `wn-cap-${Math.abs(hashString(top + (transform ?? "")))}`, [top, transform]);
  const end = top.match(/(-?[\d.]+) (-?[\d.]+)$/);
  const lastX = end ? end[1] : "390";
  const area = `${top} L${lastX} ${bottom} L0 ${bottom} Z`;
  return (
    <g>
      <defs>
        <clipPath id={id}>
          <path d={area} transform={transform} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        <path
          d={top}
          transform={transform}
          fill="none"
          stroke={fill}
          strokeWidth={width * 2}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          opacity={0.92}
        />
        <path
          d={top}
          transform={`${transform ?? ""} translate(0 ${width * 0.9})`}
          fill="none"
          stroke={SNOW_SHADE}
          strokeWidth={1.2}
          strokeDasharray="10 14"
          vectorEffect="non-scaling-stroke"
          opacity={0.6}
        />
      </g>
    </g>
  );
}

/** A snowy cap on a pointed roof, with a wavy lower edge. */
function RoofSnow({ l, apex, r }: { l: Pt; apex: Pt; r: Pt }) {
  const a = lerp(apex, l, 0.62);
  const b = lerp(apex, r, 0.62);
  const m1 = lerp(b, a, 0.33);
  const m2 = lerp(b, a, 0.66);
  const d = `M${apex[0]} ${apex[1] - 0.8} L${b[0] + 0.4} ${b[1] + 0.6} Q${m1[0]} ${m1[1] + 2.4} ${(m1[0] + m2[0]) / 2} ${m1[1] + 0.6} Q${m2[0]} ${m2[1] + 2.2} ${a[0] - 0.4} ${a[1] + 0.6} Z`;
  return <path d={d} fill={SNOW} />;
}

/** Snow on a mountain peak, reaching about a third of the way down each side. */
function PeakSnow({ peak, left, right }: { peak: Pt; left: Pt; right: Pt }) {
  const a = lerp(peak, left, 0.36);
  const b = lerp(peak, right, 0.36);
  const zig = [0.25, 0.5, 0.75].map((t, i) => {
    const p = lerp(b, a, t);
    return `${p[0]} ${p[1] + (i % 2 === 0 ? 4 : -2)}`;
  });
  return <path d={`M${peak[0]} ${peak[1]} L${b[0]} ${b[1]} L${zig.join(" L")} L${a[0]} ${a[1]} Z`} fill={NIGHT_SNOW} opacity={0.85} />;
}

/** Little coloured bulbs every `spacing` along a line, twinkling out of step. */
function LightString({ points, spacing, r, seed = 0 }: { points: Pt[]; spacing: number; r: number; seed?: number }) {
  const bulbs: Pt[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.floor(len / spacing));
    for (let j = i === 0 ? 0 : 1; j <= n; j++) bulbs.push(lerp(a, b, j / n));
  }
  return (
    <g>
      <polyline points={points.map((p) => p.join(",")).join(" ")} fill="none" stroke="#2B2468" strokeWidth={0.4} />
      {bulbs.map(([x, y], i) => (
        <circle
          key={i}
          cx={x}
          cy={y}
          r={r}
          fill={LIGHTS[(i + seed) % LIGHTS.length]}
          className="wn-twinkle"
          style={vars({ "--d": `${1.2 + ((i + seed) % 4) * 0.3}s`, "--delay": `${-(((i + seed) * 0.41) % 2)}s` })}
        />
      ))}
    </g>
  );
}

function Wreath({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="none" stroke="#3E9C7A" strokeWidth={r * 0.7} />
      <path d={`M${x} ${y + r} l${-r * 0.7} ${r * 0.6} M${x} ${y + r} l${r * 0.7} ${r * 0.6}`} stroke="#E5484D" strokeWidth={r * 0.35} />
      <circle cx={x} cy={y + r} r={r * 0.35} fill="#E5484D" />
    </g>
  );
}

/** A decorated tree: three snowy tiers, twinkling lights, a glowing star and presents underneath. */
function ChristmasTree({ x, base, h }: { x: number; base: number; h: number }) {
  const w = h * 0.5;
  const tiers = [0, 1, 2].map((k) => {
    const apex = base - h + k * 0.26 * h;
    const bottom = base - h * (0.5 - k * 0.22);
    const half = w * (0.5 + k * 0.25);
    return { apex, bottom, half };
  });
  const lights: Pt[] = [];
  tiers.forEach(({ apex, bottom, half }) => {
    const from: Pt = [x - half * 0.72, bottom - (bottom - apex) * 0.12];
    const to: Pt = [x + half * 0.42, apex + (bottom - apex) * 0.42];
    for (let i = 0; i < 5; i++) lights.push(lerp(from, to, i / 4));
  });
  const starR = h * 0.085;
  return (
    <g>
      <ellipse cx={x} cy={base} rx={w * 0.85} ry={h * 0.05} fill={SNOW} opacity={0.9} />
      <rect x={x - h * 0.035} y={base - h * 0.08} width={h * 0.07} height={h * 0.09} fill="#3A2A33" />
      {tiers.map(({ apex, bottom, half }, i) => (
        <g key={i}>
          <polygon points={`${x},${apex} ${x - half},${bottom} ${x + half},${bottom}`} fill="#18443E" />
          <path
            d={`M${x - half} ${bottom} Q${x} ${bottom - h * 0.06} ${x + half} ${bottom}`}
            fill="none"
            stroke={SNOW}
            strokeWidth={Math.max(1.4, h * 0.035)}
            strokeLinecap="round"
          />
        </g>
      ))}
      {lights.map(([lx, ly], i) => (
        <circle
          key={i}
          cx={lx}
          cy={ly}
          r={Math.max(0.9, h * 0.022)}
          fill={LIGHTS[i % LIGHTS.length]}
          className="wn-twinkle"
          style={vars({ "--d": `${1.1 + (i % 4) * 0.3}s`, "--delay": `${-((i * 0.43) % 2)}s` })}
        />
      ))}
      <circle cx={x} cy={base - h} r={starR * 2.6} fill="#FFD27A" opacity={0.18} className="wn-twinkle" />
      <path d={starPath(x, base - h, starR)} fill="#FFD27A" />
      <Present x={x - h * 0.34} base={base} w={h * 0.16} h={h * 0.12} box="#C93A47" ribbon="#FFD27A" />
      <Present x={x + h * 0.3} base={base} w={h * 0.13} h={h * 0.16} box="#2F8A6C" ribbon="#F3F1EA" />
      <Present x={x + h * 0.1} base={base + h * 0.01} w={h * 0.1} h={h * 0.08} box="#5E7FD6" ribbon="#FF6B6B" />
    </g>
  );
}

function Present({ x, base, w, h, box, ribbon }: { x: number; base: number; w: number; h: number; box: string; ribbon: string }) {
  return (
    <g>
      <rect x={x - w / 2} y={base - h} width={w} height={h} rx={w * 0.06} fill={box} />
      <rect x={x - w * 0.08} y={base - h} width={w * 0.16} height={h} fill={ribbon} />
      <rect x={x - w / 2} y={base - h * 0.62} width={w} height={h * 0.14} fill={ribbon} />
      <path d={`M${x} ${base - h} q${-w * 0.35} ${-h * 0.45} ${-w * 0.4} 0 z M${x} ${base - h} q${w * 0.35} ${-h * 0.45} ${w * 0.4} 0 z`} fill={ribbon} />
    </g>
  );
}

/** A snowman with a scarf, carrot nose, coal eyes and twig arms (k = size). */
function Snowman({ x, base, k }: { x: number; base: number; k: number }) {
  return (
    <g>
      <ellipse cx={x} cy={base} rx={12 * k} ry={2.4 * k} fill={SNOW} opacity={0.9} />
      <g stroke="#4A3A3A" strokeWidth={1.1 * k} strokeLinecap="round" fill="none">
        <path d={`M${x - 6 * k} ${base - 22 * k} l${-8 * k} ${-5 * k} m${3 * k} ${2 * k} l${-1 * k} ${-4 * k}`} />
        <path d={`M${x + 6 * k} ${base - 22 * k} l${8 * k} ${-6 * k} m${-3 * k} ${2 * k} l${3 * k} ${-1 * k}`} />
      </g>
      <g fill={SNOW} stroke={SNOW_SHADE} strokeWidth={0.6 * k}>
        <circle cx={x} cy={base - 9 * k} r={9.5 * k} />
        <circle cx={x} cy={base - 22.5 * k} r={7 * k} />
        <circle cx={x} cy={base - 33.5 * k} r={5.4 * k} />
      </g>
      <path d={`M${x - 5.6 * k} ${base - 28.6 * k} q${5.6 * k} ${3 * k} ${11.2 * k} 0 l${0.4 * k} ${2.4 * k} q${-6 * k} ${3 * k} ${-12 * k} 0 z`} fill="#E5484D" />
      <path d={`M${x + 3 * k} ${base - 27.4 * k} l${1.2 * k} ${7 * k} l${2.6 * k} ${-0.4 * k} l${-1 * k} ${-6.6 * k} z`} fill="#E5484D" />
      <g fill="#1E1A3A">
        <circle cx={x - 2 * k} cy={base - 35 * k} r={0.8 * k} />
        <circle cx={x + 2 * k} cy={base - 35 * k} r={0.8 * k} />
        <circle cx={x} cy={base - 20 * k} r={0.8 * k} />
        <circle cx={x} cy={base - 16.5 * k} r={0.8 * k} />
        <circle cx={x} cy={base - 9 * k} r={0.8 * k} />
      </g>
      <path d={`M${x} ${base - 33.3 * k} l${5.5 * k} ${1.2 * k} l${-5.5 * k} ${1.1 * k} z`} fill="#FF9F43" />
      <path d={`M${x - 5 * k} ${base - 38.2 * k} h${10 * k} v${-1.2 * k} h${-2 * k} v${-6 * k} h${-6 * k} v${6 * k} h${-2 * k} z`} fill="#1E1A3A" />
      <rect x={x - 3 * k} y={base - 41 * k} width={6 * k} height={1.4 * k} fill="#C93A47" />
    </g>
  );
}

function starPath(cx: number, cy: number, r: number): string {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    return `${(cx + Math.cos(a) * rr).toFixed(2)} ${(cy + Math.sin(a) * rr).toFixed(2)}`;
  });
  return `M${pts.join(" L")} Z`;
}

/* -------------------------------------------------------------- snowfall */

/** How far one step of a snow layer falls (px) before it starts over: the pattern's height. */
const SNOW_TILE = 420;
/** Far, middle and near flakes: the nearer, the bigger and faster. */
const SNOW_LAYERS = [
  { r: [0.7, 1.1], o: [0.4, 0.7], seconds: 8.4, sway: 4.6, w: 1 },
  { r: [1, 1.6], o: [0.5, 0.85], seconds: 6.2, sway: 3.7, w: 0.87 },
  { r: [1.5, 2.2], o: [0.6, 0.95], seconds: 4.6, sway: 2.9, w: 1.13 },
] as const;

/**
 * Falling snow: three see-through layers with a repeating pattern of flakes, each sliding down
 * and starting over without a seam (embroidered crosses on the tapestry). The graphics chip moves them, so it costs almost nothing
 * (a moving shape for every flake was the biggest reason the game was slow on phones).
 */
export function Snowfall({ stitched }: { stitched: boolean }) {
  const wide = useMedia("(min-width: 768px)");
  const still = useMedia("(prefers-reduced-motion: reduce)");
  const { motion } = useSettings();
  const layers = useMemo(() => {
    const rand = seededRandom(`endigo-snow-${wide}-${stitched}`);
    const between = ([a, b]: readonly [number, number]) => a + rand() * (b - a);
    return SNOW_LAYERS.map((l) => {
      const w = Math.round((wide ? 760 : 390) * l.w);
      const n = Math.round((wide ? 10 : 8) * (stitched ? 0.55 : 1));
      const flakes = Array.from({ length: n }, () => {
        // Kept off the pattern's edges, so no flake is cut in half
        const x = (4 + rand() * (w - 8)).toFixed(1);
        const y = (4 + rand() * (SNOW_TILE - 8)).toFixed(1);
        const o = between(l.o).toFixed(2);
        return stitched
          ? `<path d="M${x} ${y}m-2-2l4 4m0-4l-4 4" stroke="${STITCH}" stroke-width=".9" stroke-linecap="round" opacity="${o}"/>`
          : `<circle cx="${x}" cy="${y}" r="${between(l.r).toFixed(2)}" fill="#F4F7FF" opacity="${o}"/>`;
      });
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${SNOW_TILE}">${flakes.join("")}</svg>`;
      return { ...l, picture: `url("data:image/svg+xml,${encodeURIComponent(svg)}")` };
    });
  }, [wide, stitched]);
  if (still || !motion) return null;
  return (
    <div className="absolute inset-0 overflow-hidden">
      {layers.map((l, i) => (
        <div key={i} className="wn-sway absolute -inset-x-3 inset-y-0" style={vars({ "--s": `${l.sway}s`, "--delay": `${-i * 1.3}s` })}>
          <div
            className="wn-fall absolute inset-x-0"
            style={{
              ...vars({ "--d": `${stitched ? l.seconds * 1.6 : l.seconds}s`, "--delay": `${-i * 1.7}s`, "--h": `${SNOW_TILE}px` }),
              top: -SNOW_TILE,
              bottom: 0,
              backgroundImage: l.picture,
            }}
          />
        </div>
      ))}
    </div>
  );
}

/* ----------------------------------------------------------- the sleigh */

/** A map's sleigh route: picture size, heights at the start and end of a crossing, usual size. */
type SleighPath = {
  w: number;
  h: number;
  y0: number;
  y1: number;
  k: number;
  tone: "glow" | "stitch";
  /** The highest treetop it passes behind: the whole team stays above it, so it never vanishes into trees. */
  treetops?: number;
};

/** Where the sleigh usually flies on each map and how big it is (k); each trip varies it (see planTrip). */
export const SLEIGH: Partial<Record<BackgroundId, { phone: SleighPath; desktop: SleighPath }>> = {
  // high over the forest, above even the tallest pines at the edges (it's drawn behind the trees)
  fireflies: {
    phone: { w: 390, h: 844, y0: 265, y1: 220, k: 1.2, tone: "glow", treetops: 313 },
    desktop: { w: 1440, h: 900, y0: 335, y1: 285, k: 1.6, tone: "glow", treetops: 390 },
  },
  // over the hills, up by the moon
  storybook: {
    phone: { w: 390, h: 844, y0: 170, y1: 120, k: 1.6, tone: "glow" },
    desktop: { w: 1440, h: 900, y0: 220, y1: 160, k: 2.3, tone: "glow" },
  },
  aurora: {
    phone: { w: 390, h: 844, y0: 210, y1: 150, k: 1.6, tone: "glow" },
    desktop: { w: 1440, h: 900, y0: 260, y1: 190, k: 2.3, tone: "glow" },
  },
  constellations: {
    phone: { w: 390, h: 844, y0: 210, y1: 140, k: 1.6, tone: "glow" },
    desktop: { w: 1440, h: 900, y0: 270, y1: 200, k: 2.3, tone: "glow" },
  },
  // below the garland and its ornaments
  tapestry: {
    phone: { w: 390, h: 844, y0: 280, y1: 200, k: 1.7, tone: "stitch" },
    desktop: { w: 1440, h: 900, y0: 280, y1: 210, k: 2.4, tone: "stitch" },
  },
};

/** When the sleigh comes by, and how long a crossing takes. */
const SLEIGH_FIRST: [number, number] = [14, 24]; // seconds until the first trip
const SLEIGH_GAP: [number, number] = [35, 75]; // seconds between trips
const SLEIGH_SECONDS = 12; // time to cross at the map's usual distance (farther = slower)

type Trip = { id: number; dir: 1 | -1; k: number; y0: number; y1: number; seconds: number; opacity: number };

/**
 * How much of the picture's top is cut off on this screen. The scenery fills the window and is
 * pinned to the bottom, so a window wider than the picture's shape loses some of its sky.
 */
function hiddenTop(p: SleighPath): number {
  if (typeof window === "undefined") return 0;
  const scale = Math.max(window.innerWidth / p.w, window.innerHeight / p.h);
  return Math.max(0, p.h - window.innerHeight / scale);
}

/**
 * Each trip picks its own direction and how near or far Santa is: closer trips are bigger,
 * a little lower and quicker; farther ones smaller, higher, slower and fainter.
 */
function planTrip(id: number, p: SleighPath): Trip {
  const near = 0.6 + Math.random() * 0.9; // 0.6 (far off) … 1.5 (close)
  const k = p.k * near;
  const lift = (1 - near) * 45; // far trips fly a little higher
  const jitter = (Math.random() - 0.5) * 30;
  // Keep the whole team on screen: the antlers and Santa's hat reach about 28k above the flight
  // line once the wave lifts them, so never fly closer than that to the visible top.
  const lowest = hiddenTop(p) + 28 * k + 14;
  // ...and above the treetops: the runners and hooves hang about 14k below the flight line.
  const highest = p.treetops === undefined ? Infinity : p.treetops - 14 * k - 8;
  // If a very wide, short window leaves no room for both, staying on screen wins.
  const place = (y: number) => Math.max(lowest, Math.min(highest, y));
  return {
    id,
    dir: Math.random() < 0.5 ? 1 : -1,
    k,
    y0: place(p.y0 - lift + jitter),
    y1: place(p.y1 - lift + jitter),
    seconds: SLEIGH_SECONDS / Math.sqrt(near),
    opacity: near < 0.9 ? 0.65 + (near - 0.6) : 1,
  };
}

/** Santa's sleigh and four reindeer, crossing the sky now and then, rising and dipping in a wave. */
export function Sleigh(path: SleighPath) {
  const [trip, setTrip] = useState<Trip | null>(null);
  const crossing = useRef<SVGGElement>(null);
  useEffect(() => {
    let id = 0;
    let timer = 0;
    let stopWaiting = () => {};
    const between = ([lo, hi]: [number, number]) => (lo + Math.random() * (hi - lo)) * 1000;
    const next = (wait: number) => {
      timer = window.setTimeout(() => {
        stopWaiting = whenVisible(fly);
      }, wait);
    };
    const fly = () => {
      const t = planTrip(++id, path);
      // Santa goes home at New Year. He only sets off if he can be across before midnight, so the
      // sky is clear when the fireworks start and he never vanishes halfway.
      if (seasonNow(t.seconds * 1000 + 5000) !== "christmas") return;
      setTrip(t);
      /**
       * Clears it once it has crossed, then plans the next one. Asks the flight itself how far it
       * is: it can be behind the clock, and Santa must never vanish halfway.
       */
      const land = () => {
        const flight = crossing.current?.getAnimations?.()[0];
        const left = flight ? t.seconds * 1000 - Number(flight.currentTime ?? 0) : 0;
        if (left > 0) {
          timer = window.setTimeout(land, left + 200);
          return;
        }
        setTrip(null);
        next(between(SLEIGH_GAP));
      };
      timer = window.setTimeout(land, t.seconds * 1000 + 200);
    };
    next(between(SLEIGH_FIRST));
    return () => {
      stopWaiting();
      clearTimeout(timer);
    };
    // the path is fixed for a map and screen size
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path.w, path.y0, path.y1, path.k]);
  if (!trip) return null;
  return <SleighTrip key={trip.id} ref={crossing} trip={trip} w={path.w} tone={path.tone} />;
}

function SleighTrip({ ref, trip, w, tone }: { ref: Ref<SVGGElement>; trip: Trip; w: number; tone: SleighPath["tone"] }) {
  const { k, dir } = trip;
  const margin = 75 * k + 12; // far enough out that the whole team is off screen
  const [x0, x1] = dir === 1 ? [-margin, w + margin] : [w + margin, -margin];
  const left = dir === -1;
  return (
    <g
      ref={ref}
      className="wn-cross"
      opacity={trip.opacity}
      style={vars({
        "--x0": `${x0}px`,
        "--y0": `${trip.y0}px`,
        "--x1": `${x1}px`,
        "--y1": `${trip.y1}px`,
        "--d": `${trip.seconds}s`,
      })}
    >
      {/* the whole team rises and dips in a smooth sine wave as it flies... */}
      <g className="wn-wave" style={vars({ "--a": `${6 * k}px`, "--d": "2.4s" })}>
        <g transform={`scale(${left ? -k : k} ${k})`}>
          {/* a trail of golden sparkles */}
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <circle key={i} cx={-26 - i * 7} cy={4 + i * 1.2} r={1.1 - i * 0.12} fill="#FFE9B8" opacity={0.8 - i * 0.12} />
          ))}
          <g
            stroke={tone === "stitch" ? STITCH : "none"}
            strokeWidth={tone === "stitch" ? 0.3 : 0}
            strokeDasharray={tone === "stitch" ? "0.9 0.6" : undefined}
          >
            {/* ...and a wave travels back along it: the lead reindeer rises first, then each one
                behind it a beat later, and the sleigh last, like a ribbon rippling through the sky */}
            {[58, 44, 30, 16].map((rx, i) => (
              <g key={rx} transform={`translate(${rx} 0)`}>
                <g className="wn-wave" style={vars({ "--a": "3.2px", "--d": "0.8s", "--delay": `${i * 0.22 - 1.6}s` })}>
                  {/* harness strap reaching back toward the one behind */}
                  <path d="M-4.8 -1.2 L-10 -1.2" stroke="#7A4A2A" strokeWidth={0.5} />
                  <Reindeer lead={i === 0} />
                </g>
              </g>
            ))}
            <g className="wn-wave" style={vars({ "--a": "3.2px", "--d": "0.8s", "--delay": `${4 * 0.22 - 1.6}s` })}>
              <path d="M-6 -6.2 Q2 -7 8 -1.6" fill="none" stroke="#7A4A2A" strokeWidth={0.5} />
              <SantaSleigh />
            </g>
          </g>
        </g>
      </g>
    </g>
  );
}

const FUR = "#8B5E3C";
const FUR_LIGHT = "#C9A27A";
const FUR_DARK = "#4A2F22";
const ANTLER = "#D9C3A0";
const SLEIGH_RED = "#C93A47";
const GOLD = "#FFD27A";

/** Hips of the four legs (back far, back near, front far, front near) and when each swings. */
const LEGS: [number, number, number][] = [
  [-3.4, 1.2, 0],
  [-2.3, 1.5, -0.12],
  [2.5, 1.5, -0.28],
  [3.5, 1.2, -0.4],
];

/** One reindeer, facing right, galloping (the lead one wears a golden harness, bells and holly). */
function Reindeer({ lead }: { lead: boolean }) {
  return (
    <g>
      {/* legs galloping: each swings from the hip, front and back pairs out of step */}
      <g fill="none" stroke={FUR_DARK} strokeWidth={0.9} strokeLinecap="round">
        {LEGS.map(([hx, hy, delay], i) => (
          <g key={i} transform={`translate(${hx} ${hy})`}>
            <g className="wn-leg" style={vars({ "--delay": `${delay}s` })}>
              <path d="M0 0 L0 1.8 L0.6 3.4" />
              <path d="M0.6 3.4 L1.3 3.5" stroke="#2A1A12" strokeWidth={1} />
            </g>
          </g>
        ))}
      </g>
      {/* body, pale belly and white tail */}
      <ellipse cx={0} cy={0} rx={5.2} ry={2.6} fill={FUR} />
      <ellipse cx={0.4} cy={1.1} rx={3.6} ry={1.1} fill={FUR_LIGHT} />
      <circle cx={-5.3} cy={-1.3} r={0.9} fill="#F3E6D0" />
      {/* neck and head */}
      <path d="M3 -1.2 L5.4 -4.8 L7.2 -4.3 L5.2 -0.3 Z" fill={FUR} />
      <ellipse cx={7.6} cy={-5.2} rx={2} ry={1.3} fill={FUR} transform="rotate(-12 7.6 -5.2)" />
      <ellipse cx={9.3} cy={-4.8} rx={0.95} ry={0.72} fill={FUR_LIGHT} />
      <circle cx={10.05} cy={-4.95} r={0.42} fill="#3A2418" />
      <circle cx={7.3} cy={-5.65} r={0.3} fill="#1E1410" />
      <path d="M6.5 -5.8 L5.6 -6.9 L6.9 -6.3 Z" fill={FUR_DARK} />
      {/* antlers */}
      <path
        d="M7 -6.2 L6.2 -9 M6.5 -7.8 L5.2 -8.5 M6.3 -8.6 L5.6 -9.8 M7.9 -6.2 L8.7 -9.2 M8.4 -7.9 L9.9 -8.5 M8.6 -8.8 L9.5 -9.9"
        fill="none"
        stroke={ANTLER}
        strokeWidth={0.55}
        strokeLinecap="round"
      />
      {/* harness with a bell */}
      <path d="M3.1 -2.2 L4.5 1.7" stroke={lead ? GOLD : SLEIGH_RED} strokeWidth={lead ? 1 : 0.8} strokeLinecap="round" />
      <circle cx={4.3} cy={2} r={0.55} fill={GOLD} />
      {lead && (
        <g>
          {/* a collar of jingle bells and a sprig of holly */}
          <path d="M4.6 -3.6 Q5.8 -2.6 6.6 -3.6" fill="none" stroke={GOLD} strokeWidth={0.7} />
          <circle cx={4.9} cy={-3.1} r={0.45} fill={GOLD} />
          <circle cx={5.7} cy={-2.7} r={0.45} fill={GOLD} />
          <circle cx={6.4} cy={-3.1} r={0.45} fill={GOLD} />
          <path d="M1.2 -2.4 l-1.4 -1 l1.6 0.1 z M1.4 -2.4 l1.3 -1.1 l-0.2 1.5 z" fill="#3E9C7A" />
          <circle cx={1.3} cy={-2.4} r={0.45} fill="#E5484D" />
        </g>
      )}
    </g>
  );
}

/** Santa in his sleigh: red with gold trim and runners, and a sack of presents behind him. */
function SantaSleigh() {
  return (
    <g>
      {/* runners */}
      <path d="M-20 5 L2 5 Q5 5 5 2 M-15 2 L-15 5 M-4 2 L-4 5" fill="none" stroke={GOLD} strokeWidth={0.8} strokeLinecap="round" />
      {/* the sack, with presents peeking out */}
      <rect x={-18.8} y={-11.6} width={2.6} height={2.6} fill="#3E9C7A" />
      <path d="M-17.5 -11.6 V-9 M-18.8 -10.3 H-16.2" stroke={GOLD} strokeWidth={0.4} />
      <rect x={-16} y={-12.6} width={2.2} height={3} fill="#5E7FD6" />
      <path d="M-14.9 -12.6 V-9.6" stroke="#F3F1EA" strokeWidth={0.4} />
      <circle cx={-16.2} cy={-7} r={3.3} fill="#8B5A3C" />
      <path d="M-18 -9.4 Q-16.2 -8.6 -14.4 -9.4" fill="none" stroke="#5C3A24" strokeWidth={0.5} />
      {/* Santa */}
      <circle cx={-9} cy={-5} r={3.6} fill="#D8343F" />
      <rect x={-12.5} y={-4.7} width={7} height={1} fill="#1E1A2A" />
      <rect x={-9.6} y={-4.85} width={1.3} height={1.3} fill="none" stroke={GOLD} strokeWidth={0.35} />
      <path d="M-8.4 -7.8 L-5.4 -6.6" stroke="#D8343F" strokeWidth={1.5} strokeLinecap="round" />
      <circle cx={-5.1} cy={-6.5} r={0.75} fill="#1E1A2A" />
      <circle cx={-8} cy={-10} r={1.9} fill="#F2C9A6" />
      <path d="M-9.9 -9.7 Q-8.1 -5.8 -6.1 -9.5 Q-8 -8.7 -9.9 -9.7 Z" fill="#F7F4EE" />
      <circle cx={-7.4} cy={-10.5} r={0.25} fill="#1E1A2A" />
      <path d="M-10 -11 L-7.2 -14.8 L-5.4 -12.4 L-6 -11 Z" fill="#D8343F" />
      <rect x={-10.3} y={-11.5} width={4.6} height={1.1} rx={0.5} fill="#F7F4EE" />
      <circle cx={-5.3} cy={-12.3} r={0.75} fill="#F7F4EE" />
      {/* the sleigh body, with a gold curl, trim and swirl */}
      <path d="M-20 -7 Q-21 1 -14 2 L-1 2 Q3 2 3 -2 L0 -2 Q-1 -1 -4 -1 L-14 -1 Q-17 -1 -17 -7 Z" fill={SLEIGH_RED} />
      <path d="M-20 -7 Q-20.4 -8.8 -18.6 -8.6 Q-17.1 -8.3 -17 -7 M-14 -1 L-4 -1 Q-1 -1 0 -2 L3 -2" fill="none" stroke={GOLD} strokeWidth={0.6} strokeLinecap="round" />
      <path d="M-13 0.4 q1.8 -1.5 3.6 0 t3.6 0" fill="none" stroke={GOLD} strokeWidth={0.45} strokeLinecap="round" />
    </g>
  );
}

/* ----------------------------------------------------------------- helpers */

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return h;
}

