"use client";

import { memo, useEffect, useId, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import type { BackgroundId } from "@/lib/backgrounds";
import { DEFAULT_SPOT, getWendySpot, subscribeWendy, wendyCenter, type WendySpot } from "@/lib/wendy";
import { CAMPFIRE, DESKTOP, PHONE, RIDGE, makeForest, type Size } from "./sky";
import { useMedia } from "./useMedia";
import { useSettings } from "./useSettings";
import { LIGHT_DEVICE } from "./useSteppedScenery";

/** How far Wendy's light reaches on screen (px, radius). */
const LIGHT_RADIUS = 140;

/**
 * Wendy's lantern-glow: a faint light around her that shows up only where she floats in front
 * of the scenery (trees, hills, mountains, the ground), never against open sky, and that reveals
 * little hidden things painted into the scene: hoofprints, glowing mushrooms, a carved rune,
 * shy eyes, crystals, an old spiral fossil, an X marking a secret spot.
 *
 * Its own layer on top of the moving scenery, with the same viewBox. The masks that keep it on
 * the scenery are slow to draw, so on phones it goes dark while she moves and comes back, without
 * its gentle breathing, once she's there.
 */
export function WendyGlow({ id }: { id: BackgroundId }) {
  const wide = useMedia("(min-width: 768px)");
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const light = useMedia(LIGHT_DEVICE);
  const { motion } = useSettings();
  const spot = useSyncExternalStore(subscribeWendy, getWendySpot, () => DEFAULT_SPOT);
  const [rested, setRested] = useState(spot);
  useEffect(() => {
    const timer = setTimeout(() => setRested(spot), 180);
    return () => clearTimeout(timer);
  }, [spot]);
  if (reduced || !motion) return null;
  const size = wide ? DESKTOP : PHONE;
  return (
    <svg
      viewBox={`0 0 ${size.w} ${size.h}`}
      preserveAspectRatio="xMidYMax slice"
      className={`absolute inset-0 h-full w-full transition-opacity duration-300 will-change-[opacity] ${light ? "wl-calm" : ""}`}
      style={{ opacity: light && rested !== spot ? 0 : 1 }}
    >
      <WendyLight id={id} size={size} spot={light ? rested : spot} />
    </svg>
  );
}

const WendyLight = memo(function WendyLight({ id, size, spot }: { id: BackgroundId; size: Size; spot: WendySpot }) {
  const viewport = useSyncExternalStore(subscribeResize, readViewport, () => "0x0");
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const ground = useMemo(() => groundShapes(id, size, uid), [id, size, uid]);
  const secrets = useMemo(() => SECRETS[id]?.[size.w > 1000 ? "desktop" : "phone"] ?? [], [id, size]);
  if (!ground) return null;

  const [vw, vh] = viewport.split("x").map(Number);
  if (!vw || !vh) return null;
  // The scene is scaled to cover the screen and anchored to the bottom middle (xMidYMax slice):
  // turn Wendy's screen position into the scene's own coordinates.
  const scale = Math.max(vw / size.w, vh / size.h);
  const offX = (vw - size.w * scale) / 2;
  const offY = vh - size.h * scale;
  const c = wendyCenter(spot, vw, vh);
  const cx = (c.x - offX) / scale;
  const cy = (c.y - offY) / scale;
  const r = LIGHT_RADIUS / scale;
  const k = size.w > 1000 ? 1.4 : 1;

  return (
    <g aria-hidden="true">
      <defs>
        {/* A mask, not a clip path: it accepts grouped shapes (whole trees) and soft gradient edges */}
        <linearGradient id={`${uid}-floor`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff" stopOpacity={0} />
          <stop offset="100%" stopColor="#fff" stopOpacity={1} />
        </linearGradient>
        <mask id={`${uid}-ground`} maskUnits="userSpaceOnUse" x={0} y={0} width={size.w} height={size.h}>
          <g fill="#fff">{ground}</g>
        </mask>
        <radialGradient id={`${uid}-glow`}>
          {/* warm, like a flashlight: a bright golden middle fading through amber */}
          <stop offset="0%" stopColor="#FFE2A8" stopOpacity={0.34} />
          <stop offset="35%" stopColor="#FFCF7A" stopOpacity={0.2} />
          <stop offset="70%" stopColor="#FFB45C" stopOpacity={0.07} />
          <stop offset="100%" stopColor="#FFA94D" stopOpacity={0} />
        </radialGradient>
        <radialGradient id={`${uid}-fade`}>
          <stop offset="0%" stopColor="#fff" stopOpacity={1} />
          <stop offset="55%" stopColor="#fff" stopOpacity={0.85} />
          <stop offset="100%" stopColor="#fff" stopOpacity={0} />
        </radialGradient>
        <mask id={`${uid}-reveal`} maskUnits="userSpaceOnUse" x={0} y={0} width={size.w} height={size.h}>
          <circle cx={cx} cy={cy} r={r * 0.95} fill={`url(#${uid}-fade)`} />
        </mask>
      </defs>
      <g mask={`url(#${uid}-ground)`}>
        <circle className="wl-glow" cx={cx} cy={cy} r={r} fill={`url(#${uid}-glow)`} />
        <g mask={`url(#${uid}-reveal)`}>
          {secrets.map((s, i) => (
            <Secret key={i} s={s} k={k} />
          ))}
        </g>
      </g>
    </g>
  );
});

/* ---------------------------------------------------------------- viewport */

function subscribeResize(onChange: () => void) {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
}
const readViewport = () => `${window.innerWidth}x${window.innerHeight}`;

/* ------------------------------------------- what counts as "scenery" per map */

/** The shapes of everything that isn't sky, as clip-path children (null: no scenery at all). */
function groundShapes(id: BackgroundId, size: Size, uid: string): ReactNode | null {
  const phone = size.w < 1000;
  switch (id) {
    case "fireflies": {
      const { far, near } = makeForest(size);
      const tree = (t: (typeof far)[number], i: number) => (
        <g key={i}>
          {t.tiers.map((p, j) => (
            <polygon key={j} points={p} />
          ))}
          <rect x={t.trunk.x} y={t.trunk.y} width={t.trunk.w} height={t.trunk.h} />
        </g>
      );
      return (
        <>
          {far.map(tree)}
          {near.map((t, i) => tree(t, i + far.length))}
          {/* the far forest floor: its top edge is faint in the scene, so the light fades in over it
              instead of stopping at a hard line */}
          <rect x={0} y={phone ? 615 : 660} width={size.w} height={phone ? 60 : 70} fill={`url(#${uid}-floor)`} />
          <rect x={0} y={phone ? 674 : 729} width={size.w} height={size.h} />
          {/* the tent by the campfire */}
          <path
            transform={`translate(${CAMPFIRE[phone ? "phone" : "desktop"].x} ${CAMPFIRE[phone ? "phone" : "desktop"].y}) scale(${CAMPFIRE[phone ? "phone" : "desktop"].scale})`}
            d="M50 1 L71 -29 L92 1 Z"
          />
          {phone && (
            <>
              <rect x={-10} y={600} width={135} height={260} />
              <rect x={275} y={600} width={125} height={260} />
            </>
          )}
        </>
      );
    }
    case "storybook":
      return phone ? (
        <path d="M0 600 Q60 560 120 585 T240 570 T390 585 L390 844 L0 844 Z" />
      ) : (
        <path transform="translate(0 60) scale(3.6923 1)" d="M0 600 Q60 560 120 585 T240 570 T390 585 L390 844 L0 844 Z" />
      );
    case "aurora":
      return (
        <>
          {phone ? (
            <path d="M0 640 L60 600 L110 630 L170 580 L230 625 L290 590 L350 630 L390 610 L390 844 L0 844 Z" />
          ) : (
            <polygon points="0,700 110,650 220,690 340,620 470,680 600,640 720,690 850,630 980,680 1100,610 1230,670 1340,640 1440,670 1440,900 0,900" />
          )}
          <path d={RIDGE[phone ? "phone" : "desktop"].path} />
        </>
      );
    case "tapestry":
      // The whole tapestry is cloth: her light shows anywhere on it.
      return <rect x={0} y={0} width={size.w} height={size.h} />;
    default:
      // Constellations is all sky: nothing to light up.
      return null;
  }
}

/* ------------------------------------------------------------ the secrets */

type SecretKind = "hoofprints" | "mushrooms" | "rune" | "eyes" | "crystals" | "spiral" | "x" | "camper";
type SecretSpot = { kind: SecretKind; x: number; y: number; rot?: number; to?: [number, number] };
type Placed = { phone: SecretSpot[]; desktop: SecretSpot[] };

/** Where each map hides its secrets (in the scene's own coordinates, always on scenery). */
const SECRETS: Partial<Record<BackgroundId, Placed>> = {
  fireflies: {
    phone: [
      { kind: "camper", x: 0, y: 0 },
      { kind: "hoofprints", x: 120, y: 742, to: [292, 776] },
      { kind: "mushrooms", x: 58, y: 712 },
      { kind: "mushrooms", x: 334, y: 716 },
      { kind: "rune", x: 46, y: 520 },
      { kind: "eyes", x: 346, y: 470 },
      { kind: "x", x: 250, y: 806 },
      { kind: "spiral", x: 196, y: 760 },
    ],
    desktop: [
      { kind: "camper", x: 0, y: 0 },
      { kind: "hoofprints", x: 300, y: 820, to: [600, 862] },
      { kind: "mushrooms", x: 1010, y: 800 },
      { kind: "mushrooms", x: 236, y: 780 },
      { kind: "rune", x: 72, y: 620 },
      { kind: "eyes", x: 1372, y: 560 },
      { kind: "eyes", x: 430, y: 668 },
      { kind: "x", x: 1150, y: 862 },
      { kind: "spiral", x: 880, y: 846 },
    ],
  },
  storybook: {
    phone: [
      { kind: "hoofprints", x: 150, y: 660, to: [272, 700] },
      { kind: "mushrooms", x: 86, y: 712 },
      { kind: "rune", x: 300, y: 766 },
      { kind: "x", x: 66, y: 796 },
      { kind: "eyes", x: 344, y: 640 },
      { kind: "spiral", x: 200, y: 790 },
    ],
    desktop: [
      { kind: "hoofprints", x: 430, y: 720, to: [820, 760] },
      { kind: "mushrooms", x: 1010, y: 812 },
      { kind: "rune", x: 300, y: 780 },
      { kind: "x", x: 180, y: 866 },
      { kind: "eyes", x: 1310, y: 716 },
      { kind: "spiral", x: 760, y: 850 },
    ],
  },
  aurora: {
    phone: [
      { kind: "rune", x: 176, y: 604 },
      { kind: "crystals", x: 300, y: 640 },
      { kind: "hoofprints", x: 50, y: 700, to: [214, 742] },
      { kind: "spiral", x: 322, y: 708 },
      { kind: "x", x: 110, y: 796 },
      { kind: "crystals", x: 40, y: 660 },
    ],
    desktop: [
      { kind: "rune", x: 340, y: 664 },
      { kind: "crystals", x: 1100, y: 660 },
      { kind: "crystals", x: 610, y: 690 },
      { kind: "hoofprints", x: 480, y: 826, to: [820, 860] },
      { kind: "spiral", x: 1252, y: 760 },
      { kind: "x", x: 200, y: 864 },
    ],
  },
  tapestry: {
    phone: [
      { kind: "rune", x: 84, y: 210 },
      { kind: "eyes", x: 300, y: 320 },
      { kind: "spiral", x: 196, y: 470 },
      { kind: "crystals", x: 94, y: 626 },
      { kind: "mushrooms", x: 304, y: 700 },
      { kind: "x", x: 200, y: 790 },
    ],
    desktop: [
      { kind: "rune", x: 210, y: 210 },
      { kind: "eyes", x: 1200, y: 250 },
      { kind: "spiral", x: 720, y: 450 },
      { kind: "crystals", x: 350, y: 700 },
      { kind: "mushrooms", x: 1110, y: 760 },
      { kind: "x", x: 900, y: 150 },
    ],
  },
};

const AMBER = "#FFD27A";
const LILAC = "#C4A3FF";
const ICE = "#9FE3FF";

function Secret({ s, k }: { s: SecretSpot; k: number }) {
  if (s.kind === "camper") {
    // Someone sitting inside the tent, their shadow thrown on the canvas by a lamp inside:
    // knees drawn up, hands around a warm mug, gently rocking. (Drawn in the tent's own
    // coordinates, the same as the campsite in <Ambient>.)
    const c = CAMPFIRE[k > 1 ? "desktop" : "phone"];
    return (
      <g transform={`translate(${c.x} ${c.y}) scale(${c.scale})`}>
        <path d="M53 0 L71 -26 L89 0 Z" fill="#FFB45C" opacity={0.32} />
        <path d="M60 0 L71 -16 L82 0 Z" fill="#FFD27A" opacity={0.18} />
        <g className="wl-rock" fill="#140C26" opacity={0.85}>
          {/* head and shoulders, back, knees and feet */}
          <circle cx={68.5} cy={-15.5} r={2.9} />
          <path d="M66.2 -12.6 Q63.6 -10.8 63.4 -6 Q63.2 -2 64 0 L77.5 0 Q78.2 -1.4 76.6 -2.2 L74.2 -2.4 Q75.2 -5.8 73.6 -7.6 Q71.6 -8.6 70.2 -7.2 Q71 -10.8 69.6 -12.4 Z" />
          {/* arms around the knees, holding a mug */}
          <path d="M68.6 -10.4 Q71.4 -9 73.2 -6.6" fill="none" stroke="#140C26" strokeWidth={1.2} strokeLinecap="round" />
          <rect x={72.6} y={-8.4} width={1.9} height={2.2} rx={0.4} />
        </g>
        {/* a wisp of steam from the mug */}
        <path className="wl-rock" d="M73.6 -9 q-0.8 -1.4 0 -2.6 q0.8 -1.2 0 -2.4" fill="none" stroke="#FFE9B8" strokeWidth={0.5} opacity={0.5} strokeLinecap="round" />
      </g>
    );
  }
  if (s.kind === "hoofprints" && s.to) {
    // A trail of cloven deer prints, left-right-left, heading from (x, y) to `to`.
    const [x1, y1] = s.to;
    const steps = 6;
    const angle = (Math.atan2(y1 - s.y, x1 - s.x) * 180) / Math.PI + 90;
    return (
      <g fill={LILAC} opacity={0.9}>
        {Array.from({ length: steps }, (_, i) => {
          const t = i / (steps - 1);
          const side = i % 2 === 0 ? -1 : 1;
          const nx = Math.cos(((angle - 90) * Math.PI) / 180 + Math.PI / 2) * 3.5 * k * side;
          const ny = Math.sin(((angle - 90) * Math.PI) / 180 + Math.PI / 2) * 3.5 * k * side;
          return (
            <g key={i} transform={`translate(${s.x + (x1 - s.x) * t + nx} ${s.y + (y1 - s.y) * t + ny}) rotate(${angle}) scale(${k})`}>
              <ellipse cx={-1.5} cy={0} rx={1.2} ry={2.6} transform="rotate(-8)" />
              <ellipse cx={1.5} cy={0} rx={1.2} ry={2.6} transform="rotate(8)" />
            </g>
          );
        })}
      </g>
    );
  }
  const at = `translate(${s.x} ${s.y}) rotate(${s.rot ?? 0}) scale(${k})`;
  switch (s.kind) {
    case "mushrooms":
      return (
        <g transform={at}>
          {[
            [-9, 0, 1],
            [0, -2, 1.3],
            [8, 1, 0.9],
          ].map(([x, y, m], i) => (
            <g key={i} transform={`translate(${x} ${y}) scale(${m})`}>
              <rect x={-1} y={-5} width={2} height={6} rx={1} fill="#D6F4FF" opacity={0.8} />
              <path d="M-5 -5 Q0 -11 5 -5 Z" fill={ICE} />
              <circle cx={-1.5} cy={-7} r={0.7} fill="#fff" />
            </g>
          ))}
          <ellipse cx={0} cy={1} rx={16} ry={3} fill={ICE} opacity={0.18} />
        </g>
      );
    case "rune":
      // An antler sign, like Wendy's own, carved into the bark or stone.
      return (
        <g transform={at} fill="none" stroke={AMBER} strokeWidth={1.4} strokeLinecap="round" opacity={0.95}>
          <circle r={11} strokeOpacity={0.6} />
          <path d="M0 8 L0 -8 M0 -2 L-6 -8 M0 -2 L6 -8 M0 3 L-5 -2 M0 3 L5 -2 M-6 -8 L-8 -6 M6 -8 L8 -6" />
        </g>
      );
    case "eyes":
      // Someone shy watching from the dark… blinking now and then.
      return (
        <g transform={at}>
          <g className="wl-eyes" fill={AMBER}>
            <ellipse cx={-4} cy={0} rx={1.8} ry={1.3} />
            <ellipse cx={4} cy={0} rx={1.8} ry={1.3} />
          </g>
        </g>
      );
    case "crystals":
      return (
        <g transform={at} fill={LILAC} stroke="#EEE5FF" strokeWidth={0.6} strokeLinejoin="round">
          <polygon points="-7,2 -5,-9 -2,2" opacity={0.85} />
          <polygon points="-2,2 1,-14 4,2" />
          <polygon points="3,2 6,-7 8,2" opacity={0.8} />
        </g>
      );
    case "spiral":
      // An old ammonite fossil.
      return (
        <g transform={at} fill="none" stroke={AMBER} strokeWidth={1.1} strokeLinecap="round" opacity={0.85}>
          <path d="M0 0 a1.5 1.5 0 1 1 3 0 a3 3 0 1 1 -6 0 a4.5 4.5 0 1 1 9 0 a6 6 0 1 1 -12 0 a7.5 7.5 0 1 1 15 0" />
        </g>
      );
    case "x":
      // X marks the spot, with a dotted trail leading to it.
      return (
        <g transform={at} fill="none" stroke={AMBER} strokeLinecap="round">
          <path d="M-26 6 Q-18 -6 -8 -1" strokeWidth={1.2} strokeDasharray="0.1 3.4" />
          <path d="M-4 -4 L4 4 M4 -4 L-4 4" strokeWidth={2} />
        </g>
      );
    default:
      return null;
  }
}
