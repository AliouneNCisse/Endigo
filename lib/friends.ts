/**
 * Other players: their profiles, friends, blocking, and reporting a name. The database decides what
 * each player may see and do (supabase/schema.sql); this only asks it.
 */
import { client } from "./account";
import type { ModeKey } from "./results";

/** What another player is to you. "sent": you asked. "received": they asked. */
export type Standing = "self" | "none" | "sent" | "received" | "friends" | "blocked";

export type PlayerProfile = {
  username: string;
  joined: string;
  standing: Standing;
  /** Their checked daily scores, or null if they aren't on the leaderboard and you aren't friends. */
  daily: { played: number; best: number | null; average: number | null; today: number | null } | null;
  /** Their stats, for friends only. */
  modes: { mode: ModeKey; games: number; average: number; best: number; wins: number }[] | null;
};

export type Friend = { username: string; standing: Exclude<Standing, "self" | "none">; today: number | null };

/** What can be done about another player, by the database's name for it. */
export type PlayerAction = "remove_friend" | "block_player" | "unblock_player" | "report_name";

const listeners = new Set<() => void>();

/**
 * Behavior: Calls a function whenever the player's friends may have changed.
 * Exceptions: None.
 * Returns: A function that stops it.
 * Parameters:
 *   onChange - what to call
 */
export function subscribeFriends(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

/**
 * Behavior: Calls one of the database's functions.
 * Exceptions: Rejects if there's no connection, or the database refuses.
 * Returns: What it answered.
 * Parameters:
 *   name - the function's name
 *   values - what to call it with
 */
async function ask<T>(name: string, values: Record<string, string> = {}): Promise<T> {
  const { data, error } = await (await client()).rpc(name, values);
  if (error) throw new Error(error.message);
  return data as T;
}

/**
 * Behavior: Gets what you may see of a player.
 * Exceptions: Rejects if it can't be loaded.
 * Returns: Their profile, or null if there's no such player to show.
 * Parameters:
 *   name - their username, in any capitals
 */
export const loadPlayer = (name: string) => ask<PlayerProfile | null>("player_profile", { name });

/**
 * Behavior: Gets everyone on your list: friends, requests and blocked players.
 * Exceptions: Rejects if it can't be loaded.
 * Returns: The list, friends with today's best scores first.
 * Parameters: None.
 */
export const loadFriends = () => ask<Friend[]>("my_friends");

/**
 * Behavior: Counts the friend requests waiting for an answer.
 * Exceptions: None.
 * Returns: How many, or 0 if they couldn't be counted.
 * Parameters: None.
 */
export const countRequests = () => ask<number>("friend_requests").catch(() => 0);

/**
 * Behavior: Asks a player to be friends, or says yes if they already asked.
 * Exceptions: Rejects if it couldn't be done.
 * Returns: What they are to you now, "missing" if there's no such player, or "full" if too many of
 *   your requests are still waiting.
 * Parameters:
 *   name - their username
 */
export async function addFriend(name: string): Promise<Standing | "missing" | "full"> {
  const answer = await ask<Standing | "missing" | "full">("add_friend", { name });
  listeners.forEach((l) => l());
  return answer;
}

/**
 * Behavior: Does something about a player: ends a friendship or a request, blocks or unblocks them,
 *   or reports their name. They're never told.
 * Exceptions: Rejects if it couldn't be done.
 * Returns: A promise that's done when it has been.
 * Parameters:
 *   action - what to do
 *   name - their username
 */
export async function actOn(action: PlayerAction, name: string): Promise<void> {
  await ask(action, { name });
  listeners.forEach((l) => l());
}

/**
 * Behavior: Says what came of asking someone to be friends.
 * Exceptions: None.
 * Returns: A sentence for the player.
 * Parameters:
 *   answer - what addFriend() returned
 *   name - who they asked
 */
export function friendAnswer(answer: Standing | "missing" | "full", name: string): string {
  switch (answer) {
    case "friends":
      return `You and ${name} are friends`;
    case "sent":
      return `Request sent to ${name}`;
    case "self":
      return "That's you!";
    case "blocked":
      return `You've blocked ${name}. Unblock them first`;
    case "full":
      return "Too many requests are waiting for an answer. Take some back first";
    default:
      return `There's no player called ${name}`;
  }
}
