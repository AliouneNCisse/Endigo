/** Checks for the sign-up form. Each returns what's wrong, or null if it's fine. */
import { isNameAllowed } from "./nameFilter";

export const MIN_PASSWORD = 8;

/** Names a player could use to pose as the people running the game (also in supabase/schema.sql). */
const RESERVED = /^(admin|administrator|moderator|mod|staff|support|help|official|owner|system|security|endigo)(team|support|official|admin|staff|mod)?$/;
export const isReserved = (name: string) => RESERVED.test(name.toLowerCase().replace(/[^a-z]/g, ""));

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
 * Is this written like a real address? That it really exists is checked by the confirmation email.
 * name@domain.ending, and the other valid forms:
 * - dots, plus signs, dashes and other marks before the @: first.last+games@example.com
 * - more than two parts after it: name@mail.example.co.uk
 * - digits and dashes in the domain: name@my-site24.com
 * - other alphabets: name@müller.de, name@example.xn--p1ai
 * Not allowed, though rare software accepts them: quoted names and addresses with no dot
 * ("me"@example.com, name@localhost), since mail from this game couldn't reach them.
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
 * Old enough for an account? With only the month and year, someone whose birthday is this month
 * might still be 12, so they wait until the month is over.
 */
export function oldEnough(birthYear: number, birthMonth: number, now: Date): boolean {
  const months = (now.getFullYear() - birthYear) * 12 + (now.getMonth() + 1 - birthMonth);
  return months > MIN_AGE * 12;
}
