/**
 * Turns Merriam-Webster's answers into what the results screen shows: a word's meaning (the one
 * that fits the category, so BASS under Instruments isn't a fish) and a few similar words.
 * Used by app/api/define/route.ts. Nothing here is stored.
 */
import { isNameAllowed } from "./nameFilter";

/** What the results screen gets for a word. */
export type Definition = {
  word: string;
  /** e.g. "noun" */
  partOfSpeech: string | null;
  meanings: string[];
  similar: string[];
};

/** The parts of a Merriam-Webster entry we use (dictionary and thesaurus share this shape). */
export type MwEntry = {
  meta: { id: string; stems?: string[]; offensive?: boolean; syns?: string[][] };
  fl?: string;
  shortdef?: string[];
};

/** Words that show a meaning is about the category. */
const ABOUT: Record<string, RegExp> = {
  animals: /\b(animals?|mammals?|birds?|fish(es)?|insects?|reptiles?|amphibians?|rodents?|carnivor\w+|ruminants?|crustaceans?|mollusks?|snakes?|lizards?|dogs?|cats?|bovine|marine|genus|family|order)\b/i,
  foods: /\b(food|dish|fruit|vegetable|sauce|bread|cheese|meat|pasta|soup|cake|dessert|seasoning|spice|herb|edible|eaten|cooked|baked|flesh|seed|nut|drink|beverage)\b/i,
  countries: /\b(country|republic|kingdom|nation|state|island|islands)\b/i,
  jobs: /\b(one (that|who)|person|worker|someone|official|officer|specialist|member|expert|maker|professional)\b/i,
  mythical: /\b(myth\w*|legend\w*|folklore|monster|spirit|supernatural|imaginary|fabulous|creature|demon|god|goddess|fairy|magical)\b/i,
  sports: /\b(sport|game|race|racing|athletic|contest|exercise|art of|players?|act of|activity|competition)\b/i,
  instruments: /\b(instruments?|musical|drums?|strings?|wind|percussion|played|bells?|cymbals?)\b/i,
  clothing: /\b(garments?|clothing|worn|wear|hats?|caps?|shoes?|boots?|coats?|jackets?|dress|skirts?|trousers|pants|shirts?|cloaks?|footwear|covering|jewelry|ornament)\b/i,
  body: /\b(body|bones?|muscles?|organs?|glands?|limbs?|joints?|skull|face|foot|leg|arm|hand|head|neck|throat|eyes?|ears?|skin|abdomen|chest|vertebrates?|teeth|tooth|jaw|hairs?|finger|anatomical)\b/i,
  vehicles: /\b(vehicles?|cars?|automobile|boats?|ships?|vessel|aircraft|airplane|trucks?|trains?|carriages?|bicycles?|motorcycles?|sleds?|wagons?|craft|wheels|transport\w*)\b/i,
  plants: /\b(plants?|trees?|shrubs?|flowers?|herbs?|herbaceous|grass|grasses|ferns?|vines?|conifers?|evergreen|genus|perennial|annual|family|blossom)\b/i,
  household: /\b(furniture|utensils?|appliances?|household|kitchen|chairs?|tables?|beds?|lamps?|cooking|seat|cupboard|bedding|tools?|containers?|vessels?|rug|curtain|dish|bowl|pan|device|implement|for (holding|cutting|cleaning|sleeping))\b/i,
};

const headword = (e: MwEntry) => e.meta.id.replace(/:\d+$/, "").toLowerCase();

/** Noun entries for exactly this word (or that list it as a form, like BAGPIPES under "bagpipe"), never offensive ones. */
function entriesFor(answer: unknown, word: string): MwEntry[] {
  // For a word it doesn't know, Merriam-Webster sends a list of spelling suggestions (plain strings).
  if (!Array.isArray(answer)) return [];
  const w = word.toLowerCase();
  const usable = (answer as unknown[]).filter(
    (e): e is MwEntry => typeof e === "object" && e !== null && "meta" in e && !(e as MwEntry).meta.offensive && ((e as MwEntry).shortdef?.length ?? 0) > 0
  );
  const exact = usable.filter((e) => headword(e) === w);
  const found = exact.length > 0 ? exact : usable.filter((e) => e.meta.stems?.includes(w) && !headword(e).includes(" "));
  const nouns = found.filter((e) => /noun|geographical/i.test(e.fl ?? ""));
  return nouns.length > 0 ? nouns : found;
}

export function toDefinition(word: string, categoryId: string, dictionary: unknown, thesaurus: unknown): Definition {
  const about = ABOUT[categoryId];
  const fits = (text: string) => about?.test(text) ?? false;

  const entries = entriesFor(dictionary, word);
  const entry = entries.find((e) => e.shortdef!.some(fits)) ?? entries[0];
  // The meanings that fit the category come first; without any, the word's main ones.
  const fitting = entry?.shortdef!.filter(fits) ?? [];
  const meanings = (fitting.length > 0 ? fitting : (entry?.shortdef ?? [])).slice(0, 2);

  // Similar words only for a meaning that fits: a wrong meaning's synonyms are worse than none.
  let similar: string[] = [];
  for (const e of entriesFor(thesaurus, word)) {
    const sense = e.shortdef!.findIndex(fits);
    if (sense < 0) continue;
    similar = (e.meta.syns?.[sense] ?? []).filter((s) => isNameAllowed(s)).slice(0, 5);
    break;
  }
  return { word: word.toUpperCase(), partOfSpeech: entry?.fl ?? null, meanings, similar };
}
