/**
 * Keeps player names clean: no profanity, slurs, sexual terms, hate symbols or violent threats.
 * Used by the browser (to tell the player right away) and by the game server (which has the
 * final say, so nobody can get around it).
 *
 * It catches the usual disguises: capitals, spacing and punctuation ("f.u c-k"), stretched
 * letters ("fuuuck"), look-alike numbers and symbols ("sh1t", "@ss", "$lut") and accents.
 * Camel case is split ("CumLord"). A few real words that happen to contain a blocked one (Scunthorpe, therapist, shiitake…)
 * are let through on purpose.
 *
 * The same lists are in supabase/schema.sql, so the database refuses rude usernames too (a test
 * checks they match).
 *
 * To block another word: add it to ANYWHERE if it should never appear inside a name, or to
 * WHOLE_WORD if it's only bad as a word on its own (e.g. "ass" but not "Cassandra").
 */

/** Never allowed anywhere in a name, even inside a longer word. */
export const ANYWHERE = [
  // profanity
  "fuck", "fck", "shit", "cunt", "bitch", "biatch", "bastard", "asshole", "arsehole", "motherf",
  "dickhead", "douche", "wanker", "bollock", "bullshit", "twat",
  // sexual
  "porn", "sexy", "penis", "vagina", "pussy", "dildo", "blowjob", "handjob", "rimjob", "boner", "erection",
  "orgasm", "masturb", "jizz", "whore", "slut", "hentai", "milf", "horny", "nude", "naked", "titties",
  "boobs", "anus", "clit", "molest", "pedo", "paedo", "rapist", "incest", "bestiality", "fetish",
  // slurs and hate
  "nigg", "nigr", "faggot", "fagot", "retard", "tranny", "shemale", "wetback", "beaner", "raghead",
  "towelhead", "gook", "chingchong", "kyke", "hitler", "nazi", "siegheil", "whitepower", "whitepride",
  "kkk", "holocaust", "gaschamber", "skinhead",
  // violence, self-harm and danger
  "killyourself", "killurself", "suicide", "selfharm", "cutyourself", "terrorist", "jihad",
  "schoolshoot", "massshoot", "genocide", "murder", "behead",
];

/** Only blocked as a word on its own (or as the whole name squashed together). */
export const WHOLE_WORD = [
  "fuk", "fukk", "ass", "arse", "asses", "dick", "dicks", "cock", "cocks", "cum", "tit", "tits", "fag", "fags",
  "hoe", "hoes", "sex", "anal", "semen", "rape", "raped", "raping", "spic", "spick", "coon", "coons", "chink",
  "kike", "dyke", "homo", "jap", "paki", "negro", "slave", "kys", "isis", "kill", "die", "gun", "guns", "bomb",
  "nsfw", "wtf", "stfu", "gtfo", "piss", "crap", "damn", "hell", "thot", "incel",
];

/** Hate-symbol numbers, checked as typed. */
export const CODES = ["88", "1488"];

/** Real words and names that contain a blocked word, which are fine. */
export const ALLOWED = [
  "scunthorpe", "penistone", "shiitake", "matsushita", "therapist", "retardant", "snigger",
  "anusha", "anushka", "manus", "janus", "uranus", "nazir", "nazim",
];

const LOOKALIKES: Record<string, string> = {
  "0": "o", "1": "i", "!": "i", "|": "i", "3": "e", "4": "a", "@": "a", "5": "s", "$": "s",
  "7": "t", "+": "t", "8": "b", "9": "g", "6": "g", "2": "z", "€": "e", "£": "l", "¡": "i",
};

/**
 * Behavior: Takes the accents off letters and makes them small.
 * Exceptions: None.
 * Returns: The plain text.
 * Parameters:
 *   s - any text
 */
const deaccent = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * Behavior: Turns look-alike numbers and symbols into the letters they stand for, like "sh1t".
 * Exceptions: None.
 * Returns: The text with letters in their place.
 * Parameters:
 *   s - text in small letters
 */
const unLeet = (s: string) => [...s].map((c) => LOOKALIKES[c] ?? c).join("");
/**
 * Behavior: Makes a pattern for a word that still finds it when letters are stretched ("fuuuck"). A
 *   double letter must stay at least double.
 * Exceptions: None.
 * Returns: The pattern.
 * Parameters:
 *   word - the word, in small letters
 */
const stretchy = (word: string) => new RegExp([...word].map((c) => `${c}+`).join(""));
const ANYWHERE_RE = ANYWHERE.map(stretchy);
const WHOLE_RE = WHOLE_WORD.map((w) => new RegExp(`^${[...w].map((c) => `${c}+`).join("")}$`));

/**
 * Behavior: Checks a player's name for anything rude, hateful or dangerous, however it's disguised.
 *   The reason never repeats the bad word.
 * Exceptions: None.
 * Returns: Why it isn't allowed, or null if it's fine.
 * Parameters:
 *   name - the name as typed
 */
export function nameProblem(name: string): string | null {
  // Split camel case too, so "CumLord" is checked as "Cum Lord".
  const plain = deaccent(name.replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2")).trim();
  if (!plain) return "Pick a name";

  // Hate-symbol codes and symbols, as typed.
  const rawTokens = plain.split(/[^\p{L}\p{N}卐卍]+/u).filter(Boolean);
  if (rawTokens.some((t) => CODES.includes(t)) || /[卐卍]/u.test(plain)) return "Please choose a different name";

  const letters = unLeet(plain);
  // Words on their own: split on anything that isn't a letter (after undoing look-alikes).
  const words = letters.split(/[^\p{L}]+/u).filter(Boolean);
  // The whole name with spaces and punctuation removed, to catch "f u c k" or "k.y.s".
  let squashed = words.join("");
  for (const ok of ALLOWED) squashed = squashed.split(ok).join("_");

  const bad =
    ANYWHERE_RE.some((re) => squashed.split("_").some((part) => re.test(part))) ||
    [...words, squashed.replace(/_/g, "")].some((w) => !ALLOWED.includes(w) && WHOLE_RE.some((re) => re.test(w)));
  return bad ? "Please choose a different name" : null;
}

/**
 * Behavior: Says whether a name may be used.
 * Exceptions: None.
 * Returns: True if nameProblem() finds nothing wrong.
 * Parameters:
 *   name - the name as typed
 */
export const isNameAllowed = (name: string) => nameProblem(name) === null;
