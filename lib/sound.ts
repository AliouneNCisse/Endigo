/**
 * Small game sounds, made on the fly with the Web Audio API (no sound files to download).
 * Callers check the player's sound settings before playing.
 */
import type { Tier } from "@/lib/scoring";

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** One soft note: a quick rise, then a gentle fade. */
function note(freq: number, at: number, length: number, type: OscillatorType = "sine", volume = 0.12) {
  const a = audio();
  if (!a) return;
  const start = a.currentTime + at;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain).connect(a.destination);
  osc.start(start);
  osc.stop(start + length + 0.05);
}

/** Rarer words get a longer, brighter little chime. */
const CHIMES: Record<Tier, number[]> = {
  common: [660],
  uncommon: [660, 880],
  rare: [660, 880, 990],
  epic: [523, 659, 784, 1047],
  legendary: [523, 659, 784, 1047, 1319],
};

export function playWordSound(tier: Tier): void {
  CHIMES[tier].forEach((f, i) => note(f, i * 0.075, 0.35, "sine", 0.1));
}

/** A low, soft "nope" when a word isn't accepted. */
export function playErrorSound(): void {
  note(220, 0, 0.12, "triangle", 0.09);
  note(175, 0.1, 0.18, "triangle", 0.09);
}

/** The clock ticking in the last 10 seconds. */
export function playTick(): void {
  note(1100, 0, 0.05, "triangle", 0.05);
}

export function vibrate(ms: number): void {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(ms);
}
