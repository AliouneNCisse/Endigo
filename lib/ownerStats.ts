/** The owner's numbers about the game. The database gives them to nobody else (supabase/schema.sql). */
import { client } from "./account";

export type OwnerStats = {
  /** Open tabs: in a round of each mode, or looking around between rounds. */
  now: { daily: number; infinite: number; round_table: number; looking: number };
  totals: { games: number; players: number; daily: number; infinite: number; round_table: number; since: string | null };
  accounts: number;
  new_accounts: number;
  /** The last 30 days, newest first. */
  days: { day: string; games: number; players: number; new_players: number }[];
  reports: { username: string; reports: number }[];
  problems: { message: string; place: string; total: number; last_seen: string }[];
};

/**
 * Behavior: Gets the numbers for the owner's page.
 * Exceptions: Rejects if they can't be loaded.
 * Returns: The numbers, or null if the player isn't an owner.
 * Parameters: None.
 */
export async function loadOwnerStats(): Promise<OwnerStats | null> {
  const { data, error } = await (await client()).rpc("owner_stats");
  if (error) throw new Error(error.message);
  return data as OwnerStats | null;
}

/**
 * Behavior: Settles a reported username.
 * Exceptions: Rejects if it couldn't be done.
 * Returns: A promise that's done when it has been.
 * Parameters:
 *   name - the reported name
 *   keep - true if it's fine, false to give the player a plain name
 */
export async function decideName(name: string, keep: boolean): Promise<void> {
  const { error } = await (await client()).rpc("decide_name", { name, keep });
  if (error) throw new Error(error.message);
}
