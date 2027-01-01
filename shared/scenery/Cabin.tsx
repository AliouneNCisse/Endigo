"use client";

import { CHIMNEYS, WINDOWS } from "../sky";
import { Glow } from "./Forest";
import { vars } from "./scene";

/** Warm lights in every house and castle window, each flickering gently like a candle on its own rhythm. */
export function LitWindows({ wide }: { wide: boolean }) {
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

export function ChimneySmoke({ wide }: { wide: boolean }) {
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
