/**
 * Party codes: 6 characters, always a mix of letters and numbers (like "K7RM2Q").
 * Look-alike characters (O and 0, I and 1, L) are left out so codes are easy to read out loud
 * and type. Codes that happen to spell something rude are thrown away.
 * Uniqueness is up to whoever hands codes out: pass `taken` to say which are already used.
 */
import { isNameAllowed } from "./nameFilter";

export const PARTY_CODE_LENGTH = 6;
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const ALL = LETTERS + DIGITS;

/**
 * Behavior: Checks that a code looks valid: 6 of the allowed characters, with at least one letter
 *   and one number.
 * Exceptions: None.
 * Returns: True if it does. It may still not belong to a party.
 * Parameters:
 *   code - the code, in capitals
 */
export function isPartyCode(code: string): boolean {
  return (
    code.length === PARTY_CODE_LENGTH &&
    [...code].every((c) => ALL.includes(c)) &&
    [...code].some((c) => LETTERS.includes(c)) &&
    [...code].some((c) => DIGITS.includes(c))
  );
}

/**
 * Behavior: Tidies up a code the way a player typed it: capitals, with spaces and dashes removed.
 * Exceptions: None.
 * Returns: The code, at most 6 characters.
 * Parameters:
 *   input - what they typed
 */
export function normalizePartyCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, PARTY_CODE_LENGTH);
}

/**
 * Behavior: Makes a new random code. It keeps trying until it finds one, so `taken` must leave some
 *   free.
 * Exceptions: None.
 * Returns: The code.
 * Parameters:
 *   taken - says whether a code is already used
 *   rand - gives random numbers from 0 up to 1
 */
export function newPartyCode(taken: (code: string) => boolean, rand: () => number = Math.random): string {
  const pick = (from: string) => from[Math.floor(rand() * from.length)];
  for (;;) {
    const code = Array.from({ length: PARTY_CODE_LENGTH }, () => pick(ALL)).join("");
    if (isPartyCode(code) && isNameAllowed(code) && !taken(code)) return code;
  }
}
