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

/**
 * A soft, breathy owl "hoo": a low, round note that swells in, sags a little in pitch and
 * fades, with a hint of air on top.
 */
export function playHoo(): void {
  const a = audio();
  if (!a) return;
  const start = a.currentTime + 0.02;
  const length = 0.62;
  const out = a.createGain();
  out.gain.setValueAtTime(0.0001, start);
  out.gain.exponentialRampToValueAtTime(0.11, start + 0.12);
  out.gain.setValueAtTime(0.11, start + 0.3);
  out.gain.exponentialRampToValueAtTime(0.0001, start + length);
  const soften = a.createBiquadFilter();
  soften.type = "lowpass";
  soften.frequency.value = 900;
  soften.connect(out).connect(a.destination);
  // the hoo itself, with a gentle wobble, and a quieter note an octave down for body
  [
    [392, 1],
    [196, 0.35],
  ].forEach(([freq, level]) => {
    const osc = a.createOscillator();
    const g = a.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq * 0.97, start);
    osc.frequency.linearRampToValueAtTime(freq, start + 0.1);
    osc.frequency.linearRampToValueAtTime(freq * 0.9, start + length);
    const wobble = a.createOscillator();
    const depth = a.createGain();
    wobble.frequency.value = 5.5;
    depth.gain.value = freq * 0.012;
    wobble.connect(depth).connect(osc.frequency);
    g.gain.value = level;
    osc.connect(g).connect(soften);
    osc.start(start);
    wobble.start(start);
    osc.stop(start + length + 0.05);
    wobble.stop(start + length + 0.05);
  });
}
