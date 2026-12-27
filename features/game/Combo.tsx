"use client";

import { useEffect, useRef, type CSSProperties, type Ref } from "react";
import { useMedia } from "@/shared/useMedia";
import { useSettings } from "@/shared/useSettings";
import { COMBO_FULL, COMBO_LANDS, boxIn, playComboEffects } from "./comboEffects";
import { litFor, startComboFire, type ComboFire } from "./comboFire";
import { COMBO_MAX, comboBonus } from "./reducer";

/** True when the player would rather things didn't move (in the game's settings or their device's). */
export function useStill(): boolean {
  const { motion } = useSettings();
  return useMedia("(prefers-reduced-motion: reduce)") || !motion;
}

/** Runs the combo's effects. Put the refs it returns on the parts of the play screen they use. */
export function useComboScene(combo: number) {
  const still = useStill();
  const sky = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const fire = useRef<HTMLCanvasElement>(null);
  const letter = useRef<HTMLDivElement>(null);
  const counter = useRef<HTMLDivElement>(null);
  const flames = useRef<ComboFire | null>(null);

  // The fire is set up the first time it's needed, and follows the counter if the layout moves.
  useEffect(() => {
    if (still || !layer.current || !fire.current || !stage.current) return;
    const area = layer.current;
    const canvas = fire.current;
    if (!flames.current && litFor(combo) > 0) flames.current = startComboFire(canvas);
    const burn = () => flames.current?.burn(combo, counter.current && boxIn(area, counter.current));
    burn();
    const moved = new ResizeObserver(burn);
    moved.observe(stage.current);
    return () => moved.disconnect();
  }, [combo, still]);
  useEffect(
    () => () => {
      flames.current?.stop();
      flames.current = null;
    },
    []
  );
  // Motion turned off mid-round: put it out.
  useEffect(() => {
    if (!still) return;
    flames.current?.stop();
    flames.current = null;
  }, [still]);

  // A word was just added (not on a refresh, or when a skip ends the combo).
  const before = useRef(combo);
  useEffect(() => {
    const grew = combo > before.current;
    before.current = combo;
    if (!grew || still) return;
    if (sky.current && stage.current && layer.current && letter.current && counter.current) {
      playComboEffects(combo, {
        sky: sky.current,
        stage: stage.current,
        layer: layer.current,
        letter: letter.current,
        counter: counter.current,
      });
    }
    const id = window.setTimeout(() => flames.current?.flare(), COMBO_LANDS * 1000);
    return () => clearTimeout(id);
  }, [combo, still]);

  return { sky, stage, layer, fire, letter, counter };
}

/** Halfway (or any `k`, 0-1) between two colors. */
const blend = (a: number[], b: number[], k: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(", ")})`;

/**
 * How many words in a row without a skip, and what the next one adds. With every word the number
 * slams down like a stamp and the counter shakes. As it catches fire it darkens, so the number
 * stands out from the flames; with motion off it fills with color at the biggest bonus instead.
 */
export function Combo({ count, ref }: { count: number; ref: Ref<HTMLDivElement> }) {
  const still = useStill();
  // Keeps its place when empty, so the letter never moves.
  if (count === 0) return <div aria-hidden="true" data-wendy-avoid className="h-12 w-28" />;
  const next = comboBonus(count + 1);
  const filled = still && next >= COMBO_MAX;
  const heat = still ? 0 : litFor(count);
  return (
    <div
      key={count}
      ref={ref}
      className={`justify-self-start ${still ? "" : "animate-combo-shake"}`}
      style={{ "--shake": `${2 + Math.min(count, COMBO_FULL) * 0.4}px` } as CSSProperties}
    >
      <div
        className={`flex items-center gap-2 rounded-xl border-2 px-2.5 py-1.5 md:gap-3 md:rounded-2xl md:px-4 md:py-2.5 ${
          filled ? "border-[#FFA15C] bg-[#FFA15C] text-ink" : "border-amber bg-surface text-paper"
        }`}
        style={
          heat > 0
            ? { background: blend([36, 30, 92], [43, 16, 32], heat), borderColor: blend([255, 178, 36], [255, 138, 43], heat) }
            : undefined
        }
      >
        <span
          className={`font-display text-2xl font-bold leading-none tabular-nums md:text-5xl ${still ? "" : "animate-combo-stamp"}`}
          style={heat > 0 ? { color: blend([243, 241, 234], [255, 196, 92], heat) } : undefined}
        >
          {count}
        </span>
        <span className="text-left leading-tight">
          <span className={`block text-[11px] font-bold uppercase tracking-[0.08em] md:text-sm ${filled ? "" : "text-amber"}`}>
            Combo
          </span>
          <span className={`block whitespace-nowrap text-[11px] font-semibold md:text-sm ${filled ? "" : "text-soft"}`}>
            <span className="hidden min-[400px]:inline">next </span>+{next.toLocaleString()}
          </span>
        </span>
      </div>
    </div>
  );
}
