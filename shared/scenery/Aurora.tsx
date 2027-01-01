"use client";

import { useSyncExternalStore } from "react";
import { useSettings } from "../useSettings";
import { DESKTOP, PHONE } from "../sky";
import { useMedia } from "../useMedia";
import { onResize, readViewport } from "./Tapestry";
import { vars } from "./scene";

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
