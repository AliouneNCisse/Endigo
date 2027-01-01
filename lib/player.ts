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

/**
 * Behavior: Makes up a name for someone who hasn't chosen one.
 * Exceptions: None.
 * Returns: A name like "Player 4821".
 * Parameters: None.
 */
const guestName = () => `Player ${Math.floor(1000 + Math.random() * 9000)}`;
// Even asking for window.localStorage throws when a browser blocks storage, so it happens in here.
type Store = "sessionStorage" | "localStorage";

/**
 * Behavior: Reads something saved in this browser.
 * Exceptions: None. Blocked storage counts as empty.
 * Returns: The saved text, or null.
 * Parameters:
 *   store - for this tab only, or for the whole browser
 *   key - its name
 */
const read = (store: Store, key: string) => {
  try {
    return window[store].getItem(key);
  } catch {
    return null;
  }
};

/**
 * Behavior: Saves something in this browser. If storage is blocked, it only lasts until the page is
 *   closed.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   store - for this tab only, or for the whole browser
 *   key - its name
 *   value - the text to save
 */
const write = (store: Store, key: string, value: string) => {
  try {
    window[store].setItem(key, value);
  } catch {
    // Storage blocked: it lasts until the page is closed.
  }
};

/**
 * Behavior: Gives this tab's player, making one up the first time. A saved name that's no longer
 *   allowed is swapped for a guest name.
 * Exceptions: None.
 * Returns: The player's id and name, or null on the server.
 * Parameters: None.
 */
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

/**
 * Behavior: Changes the player's name here and for new tabs, and tells every part of the page that
 *   shows it.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   name - the new name, cut to 16 characters
 */
export function setPlayerName(name: string): void {
  const me = getPlayer();
  if (!me) return;
  cache = { ...me, name: name.slice(0, 16) };
  write("sessionStorage", TAB_KEY, JSON.stringify(cache));
  write("localStorage", NAME_KEY, cache.name);
  window.dispatchEvent(new Event(EVENT));
}

/**
 * Behavior: Goes back to a guest name, on this device too.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters: None.
 */
export function forgetPlayerName(): void {
  setPlayerName(guestName());
  try {
    window.localStorage.removeItem(NAME_KEY);
  } catch {
    // Storage blocked: it was never kept.
  }
}

/**
 * Behavior: Calls a function whenever the player's name changes in this tab.
 * Exceptions: None.
 * Returns: A function that stops it.
 * Parameters:
 *   onChange - what to call
 */
export function subscribePlayer(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}
