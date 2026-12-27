/**
 * GET /api/define?category=animals&word=TIGER -> the word's meaning, from Merriam-Webster.
 *
 * Runs on the server so the API keys (MW_KEY and MW_THESAURUS_KEY in .env.local, or in Vercel's
 * settings) never reach the browser. It only looks up words that are in the game, only when a
 * player asks, and keeps nothing: Merriam-Webster's terms allow 1,000 lookups a day per key, no
 * automated lookups, and non-commercial use only.
 */
import type { NextRequest } from "next/server";
import { MATCH_CATEGORIES, playableWords } from "@/features/categories";
import { toDefinition } from "@/lib/define";

const API = process.env.MW_API ?? "https://www.dictionaryapi.com/api/v3/references";

async function lookUp(reference: "collegiate" | "thesaurus", word: string, key: string): Promise<unknown> {
  const res = await fetch(`${API}/${reference}/json/${encodeURIComponent(word.toLowerCase())}?key=${encodeURIComponent(key)}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${reference} answered ${res.status}`);
  try {
    return JSON.parse(text);
  } catch {
    // A problem with the key comes back as a plain sentence instead of JSON.
    throw new Error(`${reference} said: ${text.slice(0, 120).replaceAll(key, "(key)")}`);
  }
}

/**
 * Only the game's own pages may ask, and only so often, so nobody can use up the day's lookups.
 * The count is per server, so it slows a script down rather than stopping it: for a hard limit,
 * add a rate limit rule for /api/define in Vercel's Firewall.
 */
const PER_MINUTE = 20;
const recent = new Map<string, number[]>();

function tooMany(ip: string): boolean {
  const now = Date.now();
  if (recent.size > 5000) recent.clear();
  const times = (recent.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (times.length >= PER_MINUTE) return true;
  recent.set(ip, [...times, now]);
  return false;
}

/** Browsers say where a request came from (older Safari only in the Referer). Other sites can't fake it. */
function fromTheGame(request: NextRequest): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  try {
    return new URL(request.headers.get("referer") ?? "").host === request.headers.get("host");
  } catch {
    return false;
  }
}

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: NextRequest) {
  const categoryId = request.nextUrl.searchParams.get("category") ?? "";
  const word = (request.nextUrl.searchParams.get("word") ?? "").toUpperCase();
  const category = Object.hasOwn(MATCH_CATEGORIES, categoryId) ? MATCH_CATEGORIES[categoryId] : null;
  if (!category || !Object.hasOwn(playableWords(category), word)) return reply({ error: "Not a word in the game" }, 404);

  if (!fromTheGame(request)) return reply({ error: "Only for the game" }, 403);
  if (tooMany(request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown")) {
    return reply({ error: "That's a lot of words at once. Wait a minute" }, 429);
  }

  const key = process.env.MW_KEY;
  if (!key) return reply({ error: "Definitions aren't set up yet" }, 503);
  const thesaurusKey = process.env.MW_THESAURUS_KEY;

  const [dictionary, thesaurus] = await Promise.allSettled([
    lookUp("collegiate", word, key),
    thesaurusKey ? lookUp("thesaurus", word, thesaurusKey) : null,
  ]);
  for (const r of [dictionary, thesaurus]) {
    if (r.status === "rejected") console.error("Definition lookup failed:", r.reason instanceof Error ? r.reason.message : "unknown");
  }
  if (dictionary.status === "rejected") return reply({ error: "Couldn't reach the dictionary" }, 502);
  // Similar words are a bonus: without them the meaning still shows.
  return reply(toDefinition(word, categoryId, dictionary.value, thesaurus.status === "fulfilled" ? thesaurus.value : null));
}
