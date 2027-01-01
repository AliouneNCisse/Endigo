"use client";

import type { Size } from "../sky";

export function onResize(onChange: () => void) {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
}

export const readViewport = () => `${window.innerWidth}x${window.innerHeight}`;

export function Tapestry({ size }: { size: Size }) {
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
