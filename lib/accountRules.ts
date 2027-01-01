/** Checks for the sign-up form. Each returns what's wrong, or null if it's fine. */
import { isNameAllowed } from "./nameFilter";

export const MIN_PASSWORD = 8;

/** Names a player could use to pose as the people running the game (also in supabase/schema.sql). */
const RESERVED = /^(admin|administrator|moderator|mod|staff|support|help|official|owner|system|security|endigo)(team|support|official|admin|staff|mod)?$/;

/**
 * Behavior: Says whether a name could be used to pose as the people running the game.
 * Exceptions: None.
 * Returns: True if it's kept for the Endigo team.
 * Parameters:
 *   name - the name
 */
export const isReserved = (name: string) => RESERVED.test(name.toLowerCase().replace(/[^a-z]/g, ""));

/**
 * Behavior: Checks a username as it's typed: its length, its characters, and whether it's rude or
 *   reserved. It doesn't know whether the name is taken.
 * Exceptions: None.
 * Returns: What's wrong with it, or null if it's fine.
 * Parameters:
 *   name - the username
 */
export function usernameProblem(name: string): string | null {
  if (name.length < 3) return "Use at least 3 characters";
  if (name.length > 16) return "Use 16 characters or fewer";
  if (!/^[A-Za-z0-9_]+$/.test(name)) return "Use only letters, numbers and _";
  if (/^bot_*\d*$/i.test(name)) return "That name is saved for bots";
  if (isReserved(name)) return "That name is saved for the Endigo team";
  // Underscores count as spaces, so they can't hide a rude word.
  return isNameAllowed(name) && isNameAllowed(name.replace(/_/g, " ")) ? null : "Please choose a different name";
}

/**
 * Behavior: Checks that an address is written like a real one. That it really exists is checked by
 *   the confirmation email. Allowed: dots, plus signs and other marks before the @, any number of
 *   parts after it, and other alphabets. Not allowed, though rare software accepts them: quoted
 *   names, and addresses with no dot, since mail from this game couldn't reach them.
 * Exceptions: None.
 * Returns: What's wrong with it, or null if it's fine.
 * Parameters:
 *   email - the address, without spaces around it
 */
export function emailProblem(email: string): string | null {
  const problem = "Enter a real email address, like name@example.com";
  const at = email.lastIndexOf("@");
  const name = email.slice(0, at);
  const parts = email.slice(at + 1).split(".");
  if (at < 1 || email.length > 254 || name.length > 64) return problem;
  if (!/^[\p{L}\p{N}!#$%&'*+/=?^_`{|}~-]+(\.[\p{L}\p{N}!#$%&'*+/=?^_`{|}~-]+)*$/u.test(name)) return problem;
  if (parts.length < 2 || !parts.every((p) => /^[\p{L}\p{N}]([\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?$/u.test(p))) return problem;
  // The ending is letters (.com, .museum) or an encoded one from another alphabet (.xn--p1ai).
  return /^(\p{L}{2,}|xn--[a-z0-9-]+)$/iu.test(parts[parts.length - 1]) ? null : problem;
}

/**
 * Behavior: Checks that a password is long enough, and not longer than Supabase can use.
 * Exceptions: None.
 * Returns: What's wrong with it, or null if it's fine.
 * Parameters:
 *   password - the password
 */
export function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters`;
  // The most that Supabase can use (72 bytes).
  if (new TextEncoder().encode(password).length > 72) return "That password is too long";
  return null;
}

/* ------------------------------------------------------------------------ age */

/** Younger players can play everything, but can't make an account (see app/privacy/page.tsx). */
export const MIN_AGE = 13;

/**
 * Behavior: Checks that a date exists and has already happened. (Not February 30, and not next
 *   week.)
 * Exceptions: None.
 * Returns: True if it's a real day, up to today.
 * Parameters:
 *   year - the full year
 *   month - from 1 to 12
 *   day - from 1
 *   now - the current time
 */
export function realBirthday(year: number, month: number, day: number, now: Date): boolean {
  const born = new Date(year, month - 1, day);
  return born.getFullYear() === year && born.getMonth() === month - 1 && born.getDate() === day && born <= now;
}

/**
 * Behavior: Checks whether someone is old enough for an account, from the morning of their 13th
 *   birthday.
 * Exceptions: None.
 * Returns: True if they're at least MIN_AGE.
 * Parameters:
 *   year - the full year they were born
 *   month - from 1 to 12
 *   day - from 1
 *   now - the current time
 */
export function oldEnough(year: number, month: number, day: number, now: Date): boolean {
  return new Date(year + MIN_AGE, month - 1, day) <= now;
}
