/**
 * The player's settings, saved in this browser (localStorage) and shared by every part of the game.
 * Read them in components with `useSettings()` (shared/useSettings.ts).
 */

import type { TrackId } from "./music";

export type KeyboardMode = "auto" | "always" | "never";

export type Settings = {
  /** Offer "Did you mean …?" for misspelled words. */
  autocorrect: boolean;
  /** Empty the box when a word isn't accepted and there's no "Did you mean …?" to offer. */
  clearWrong: boolean;
  /** 10 seconds to read the category and starting word instead of 5. */
  longReveal: boolean;
  /** On-screen keyboard: auto = phones only. */
  keyboard: KeyboardMode;
  /** Everything you can hear, music too (the speaker button in the header). */
  sound: boolean;
  /** Background music. */
  music: boolean;
  musicTrack: TrackId;
  /** 0 to 100. */
  musicVolume: number;
  /** A soft tick each second in the last 5 seconds. */
  tick: boolean;
  /** A short buzz on phones when a word isn't accepted. */
  vibration: boolean;
  /** The moving background (twinkling stars, swaying trees, animals…). */
  motion: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  autocorrect: true,
  clearWrong: false,
  longReveal: false,
  keyboard: "auto",
  sound: true,
  music: true,
  musicTrack: "campfire",
  musicVolume: 50,
  tick: true,
  vibration: true,
  motion: true,
};

const KEY = "endigo-settings";
const EVENT = "endigo-settings-change";
let cache: Settings | null = null;

/**
 * Behavior: Gives the player's settings, with the default for anything they haven't changed.
 * Exceptions: None.
 * Returns: The settings. Always the same object until something changes.
 * Parameters: None.
 */
export function getSettings(): Settings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  if (cache) return cache;
  let saved: Partial<Settings> = {};
  try {
    saved = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Partial<Settings>;
  } catch {
    // Storage blocked or unreadable: use the defaults.
  }
  cache = { ...DEFAULT_SETTINGS, ...saved };
  return cache;
}

/**
 * Behavior: Changes one setting, saves it in this browser, and tells every part of the page that
 *   uses it.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   key - which setting
 *   value - its new value
 */
export function setSetting<K extends keyof Settings>(key: K, value: Settings[K]): void {
  cache = { ...getSettings(), [key]: value };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // Storage blocked: the change still applies until the page is reloaded.
  }
  window.dispatchEvent(new Event(EVENT));
}

/**
 * Behavior: Calls a function whenever a setting changes, in this tab or another.
 * Exceptions: None.
 * Returns: A function that stops it.
 * Parameters:
 *   onChange - what to call
 */
export function subscribeSettings(onChange: () => void): () => void {
  const fromOtherTab = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    cache = null;
    onChange();
  };
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", fromOtherTab);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", fromOtherTab);
  };
}

/**
 * Behavior: Works out how long the player gets to read the category and starting word before the
 *   clock starts.
 * Exceptions: None.
 * Returns: Milliseconds.
 * Parameters:
 *   s - the player's settings
 */
export function revealMsFor(s: Settings): number {
  return s.longReveal ? 10_000 : 5_000;
}
