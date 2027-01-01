/**
 * Small game sounds, made on the fly with the Web Audio API (no sound files to download).
 * Callers check the player's sound settings before playing.
 */
import type { Tier } from "@/lib/scoring";
import { getSettings } from "@/lib/settings";

let ctx: AudioContext | null = null;

/**
 * Behavior: Gives the page's one audio connection, shared with the music (lib/music.ts). Wakes it
 *   up if the phone had put it to sleep.
 * Exceptions: None.
 * Returns: The connection, or null on the server or if the browser can't make sound.
 * Parameters: None.
 */
export function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  // iPhones also say "interrupted", after a call or when the game was in the background.
  if (ctx.state !== "running" && ctx.state !== "closed") ctx.resume().catch(() => {});
  return ctx;
}

/**
 * Behavior: Starts the sound during a tap or key press, and again whenever the phone has stopped
 *   it. Phones only let a page make sound once it has started during a tap, and the game's sounds
 *   play a moment after one, so iPhones kept them all silent.
 * Exceptions: None.
 * Returns: A function that stops listening.
 * Parameters: None.
 */
export function wakeSoundOnTap(): () => void {
  const wake = () => {
    if (!getSettings().sound || ctx?.state === "running") return;
    const a = audio();
    if (!a) return;
    // Playing something, even silence, is what unlocks it on iPhones.
    const silence = a.createBufferSource();
    silence.buffer = a.createBuffer(1, 1, a.sampleRate);
    silence.connect(a.destination);
    silence.start();
  };
  const events = ["touchend", "click", "keydown"] as const;
  events.forEach((e) => document.addEventListener(e, wake, { capture: true, passive: true }));
  return () => events.forEach((e) => document.removeEventListener(e, wake, { capture: true }));
}

/**
 * Behavior: Says whether the player is on another tab. They don't get sounds, even if a round's
 *   clock is still running here.
 * Exceptions: None.
 * Returns: True if this tab is hidden.
 * Parameters: None.
 */
const away = () => typeof document !== "undefined" && document.hidden;

/**
 * Behavior: Plays one soft note: a quick rise, then a gentle fade. Does nothing if the player is on
 *   another tab.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   freq - its pitch, in hertz
 *   at - seconds from now
 *   length - seconds
 *   type - the shape of the sound wave
 *   volume - from 0 to 1
 */
function note(freq: number, at: number, length: number, type: OscillatorType = "sine", volume = 0.12) {
  if (away()) return;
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

/**
 * Behavior: Plays a little chime for an accepted word, longer and brighter for rarer ones.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   tier - how rare the word is
 *   soft - keeps it in the background, for when the combo drums play too
 */
export function playWordSound(tier: Tier, soft = false): void {
  CHIMES[tier].forEach((f, i) => note(f, i * 0.075, 0.35, "sine", soft ? 0.04 : 0.1));
}

/**
 * Behavior: Plays a low, soft "nope" when a word isn't accepted.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters: None.
 */
export function playErrorSound(): void {
  note(220, 0, 0.12, "triangle", 0.09);
  note(175, 0.1, 0.18, "triangle", 0.09);
}

/**
 * Behavior: Plays one tick of the clock, for the last 5 seconds.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters: None.
 */
export function playTick(): void {
  note(1100, 0, 0.05, "triangle", 0.05);
}

/** The notes a combo climbs (C major pentatonic, from C5), one step a word. */
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093, 2349.32];
/** From the 9th word the pitch would get shrill, so it moves between these steps of the scale instead. */
const AFTER_CLIMB = [8, 10, 9, 11];

/** The drums go through a compressor, so a big hit is punchy without crackling. */
let drums: GainNode | null = null;
/** One second of noise, for the snap of a hit. */
let noise: AudioBuffer | null = null;

/**
 * Behavior: Sets up the combo's drums the first time they're needed.
 * Exceptions: None.
 * Returns: Where the drums play to, and a second of noise for the snap of a hit.
 * Parameters:
 *   a - the page's audio connection
 */
function drumKit(a: AudioContext): { out: GainNode; noise: AudioBuffer } {
  if (!drums) {
    drums = a.createGain();
    drums.gain.value = 0.7;
    drums.connect(a.createDynamicsCompressor()).connect(a.destination);
  }
  if (!noise) {
    noise = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  return { out: drums, noise };
}

/**
 * Behavior: Plays the sound for the nth word in a row: a drum hit with a chord that climbs and
 *   gains layers as the combo grows. More notes join at 3, 5 and 7, a second hit at 4, a third at
 *   6, a crash at 8, and it all gets louder and brighter on the way. Does nothing if the player is
 *   on another tab.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   n - which word in a row it is, from 1
 *   delay - seconds until it lands
 */
export function playComboSound(n: number, delay = 0): void {
  if (n < 1 || away()) return;
  const a = audio();
  if (!a) return;
  const kit = drumKit(a);
  const hit = a.currentTime + 0.02 + delay;
  const power = Math.min(n, 8) / 8;
  const step = n <= 8 ? n - 1 : AFTER_CLIMB[(n - 9) % AFTER_CLIMB.length];

  /** A hard start and a quick fade. */
  const fade = (at: number, length: number, volume: number) => {
    const gain = a.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    gain.connect(kit.out);
    return gain;
  };
  const tone = (freq: number, at: number, length: number, type: OscillatorType, volume: number, slideTo?: number, muffle?: number) => {
    const osc = a.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + length * 0.7);
    let end: AudioNode = osc;
    if (muffle) {
      const filter = a.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = muffle;
      end = osc.connect(filter);
    }
    end.connect(fade(at, length, volume));
    osc.start(at);
    osc.stop(at + length + 0.05);
  };
  const snap = (at: number, length: number, volume: number, freq: number, type: BiquadFilterType) => {
    const source = a.createBufferSource();
    source.buffer = kit.noise;
    const filter = a.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    source.connect(filter).connect(fade(at, length, volume));
    // Never quite the same bit of noise twice
    source.start(at, Math.random() * 0.05, length + 0.05);
  };

  // The main hit
  tone(190, hit, 0.32, "sine", 0.4 + 0.35 * power, 42);
  snap(hit, 0.12, 0.1 + 0.14 * power, 1400, "bandpass");
  // The chord, opening up as it goes
  const root = (SCALE[step % 5] / 4) * (step >= 10 ? 2 : 1);
  const chord = [1, 1.5, ...(n >= 3 ? [2] : []), ...(n >= 5 ? [3] : []), ...(n >= 7 ? [4] : [])];
  const brightness = 500 + Math.min(n, 12) * 280;
  for (const m of chord) tone(root * m, hit, 0.45 + 0.4 * power, "sawtooth", 0.075, undefined, brightness);
  // Extra hits
  if (n >= 4) tone(150, hit + 0.12, 0.2, "sine", 0.3, 48);
  if (n >= 6) {
    tone(150, hit + 0.24, 0.22, "sine", 0.34, 45);
    snap(hit + 0.24, 0.1, 0.12, 1800, "bandpass");
  }
  if (n >= 8) snap(hit, 0.9, 0.09, 5000, "highpass");
  // A bell on top that climbs the scale
  const bell = SCALE[step];
  const bellVolume = 0.05 + 0.07 * power;
  tone(bell, hit + 0.02, 0.9, "sine", bellVolume);
  tone(bell * 2, hit + 0.02, 0.5, "sine", bellVolume * 0.35);
  tone(bell * 2.76, hit + 0.02, 0.25, "sine", bellVolume * 0.18);
  // Twinkles for the sparks, different every time
  for (let i = 0; i < Math.min(2 + n, 12); i++) {
    tone(2600 + Math.random() * 3200, hit + 0.05 + Math.random() * 0.4, 0.05, "sine", 0.012 + 0.014 * power);
  }
}

/**
 * Behavior: Makes a phone buzz. Does nothing on devices that can't.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   ms - how long, in milliseconds
 */
export function vibrate(ms: number): void {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(ms);
}
