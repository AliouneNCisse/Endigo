/**
 * The player's identity for Round Table: a random id and a display name. There are no accounts
 * yet, so the id only ties a player to their party and their seat in a game.
 *
 * Each browser tab is its own player (the id lives in sessionStorage), so two tabs can be in a
 * party together, which is also how practice parties are tested. The name is remembered for
 * new tabs (localStorage), and each tab can change its own.
 */
import { isNameAllowed } from "./nameFilter";

export type PlayerInfo = { id: string; name: string };

const TAB_KEY = "endigo-tab-player";
const NAME_KEY = "endigo-player-name";
const EVENT = "endigo-player-change";
let cache: PlayerInfo | null = null;

const guestName = () => `Player ${Math.floor(1000 + Math.random() * 9000)}`;
// Even asking for window.localStorage throws when a browser blocks storage, so it happens in here.
type Store = "sessionStorage" | "localStorage";
const read = (store: Store, key: string) => {
  try {
    return window[store].getItem(key);
  } catch {
    return null;
  }
};
const write = (store: Store, key: string, value: string) => {
  try {
    window[store].setItem(key, value);
  } catch {
    // Storage blocked: it lasts until the page is closed.
  }
};

export function getPlayer(): PlayerInfo | null {
  if (typeof window === "undefined") return null;
  if (cache) return cache;
  let saved: PlayerInfo | null = null;
  try {
    saved = JSON.parse(read("sessionStorage", TAB_KEY) ?? "null") as PlayerInfo | null;
  } catch {
    saved = null;
  }
  const id = (typeof saved?.id === "string" ? saved.id : null) ?? crypto.randomUUID();
  const name = (typeof saved?.name === "string" ? saved.name : null) ?? read("localStorage", NAME_KEY) ?? guestName();
  // A saved name that's no longer allowed is swapped for a guest name.
  cache = { id, name: isNameAllowed(name) ? name : guestName() };
  write("sessionStorage", TAB_KEY, JSON.stringify(cache));
  return cache;
}

export function setPlayerName(name: string): void {
  const me = getPlayer();
  if (!me) return;
  cache = { ...me, name: name.slice(0, 16) };
  write("sessionStorage", TAB_KEY, JSON.stringify(cache));
  write("localStorage", NAME_KEY, cache.name);
  window.dispatchEvent(new Event(EVENT));
}

/** Back to a guest name, on this device too. */
export function forgetPlayerName(): void {
  setPlayerName(guestName());
  try {
    window.localStorage.removeItem(NAME_KEY);
  } catch {
    // Storage blocked: it was never kept.
  }
}

export function subscribePlayer(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}
