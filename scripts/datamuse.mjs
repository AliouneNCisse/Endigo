#!/usr/bin/env node
/**
 * Build new Endigo categories from Datamuse (https://www.datamuse.com/api/): the words AND
 * their rarity. Nothing to install; it only needs Node.
 *
 *   npm run words                  # every category below
 *   npm run words -- sports body   # just these
 *   npm run words -- --refresh     # download again instead of using the saved answers
 *
 * For each category it:
 *   1. starts from the hand-picked `seeds` (always kept),
 *   2. asks Datamuse for related words, and for more specific kinds of them,
 *   3. keeps the words a person has approved in scripts/curated/datamuse.json,
 *   4. turns Datamuse's frequency (uses per million words) into the game's 0-8 rarity scale,
 *   5. writes data/categories/<id>.json, and lists every other likely word in
 *      scripts/review/<id>.txt. To add one, put it in that category's "approved" list.
 *
 * Datamuse often returns words that only brush past the category (TAMPON for instruments),
 * so nothing it finds reaches the game without being approved.
 *
 * From February 1, 2027 Datamuse needs a key: put DATAMUSE_KEY=... in .env.local (never commit it)
 * and check their docs for how to send it; this script sends it as `key`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const API = process.env.DATAMUSE_URL ?? "https://api.datamuse.com/words";
const OUT = process.env.WORDS_OUT ?? ROOT;
const CACHE_FILE = join(OUT, "scripts", ".cache", "datamuse.json");

/** Words rarer than this (0-8 scale) are too obscure to be fair. Seeds are always kept. */
export const MIN_FREQUENCY = 1.7;
/** Requests at once. Datamuse allows 100,000 a day; this uses a few hundred. */
const PARALLEL = 4;
const MEANINGS_CHECKED = 2;

const words = (s) => s.trim().split(/\s+/);

/**
 * topic:   sent as a hint, so "bat" leans toward sports
 * ask:     phrases to find related words for
 * kinds:   words whose more specific kinds we want (followed 2 levels down)
 * is:      a meaning must match this near its start
 * not:     ...and must not match this
 * general: too broad to count ("Be more specific")
 */
export const CATEGORIES = {
  sports: {
    name: "Sports", singular: "sport", topic: "sports",
    ask: ["sport", "team sport", "water sport", "winter sport", "martial art", "ball game", "racing", "athletics event"],
    kinds: words("sport athletics swimming skating skiing racing football wrestling riding rowing"),
    is: /\b(sport|game|martial art|racing|race|athletic|gymnastic|wrestling|skiing|skating|activity of)\b/i,
    not: /\b(player|person|someone|one who|equipment|video game|card game|board game|animal)\b/i,
    general: words("sport game sports games athletics race contest match exercise"),
    seeds: words(`archery badminton baseball basketball biathlon bobsled bowling boxing canoeing climbing cricket croquet
      curling cycling darts decathlon diving dressage fencing fishing football golf gymnastics handball hockey hurling
      javelin judo karate kayaking kickboxing lacrosse luge marathon netball paintball parkour pentathlon pickleball polo
      racquetball rafting rodeo rowing rugby running sailing skateboarding skating skiing snorkeling snowboarding soccer
      softball squash sumo surfing swimming taekwondo tennis trampolining triathlon volleyball weightlifting windsurfing wrestling yoga`),
  },
  instruments: {
    name: "Instruments", singular: "instrument", topic: "music",
    ask: ["musical instrument", "instrument", "string instrument", "wind instrument", "percussion instrument", "keyboard instrument", "brass instrument", "drum"],
    kinds: words("drum guitar horn flute pipe organ piano lute harp bell trumpet clarinet zither fiddle"),
    is: /\b(instruments?|drums?|guitar|lute|zither|flute|horn|trumpet|bells?|cymbals?|bagpipes?|percussion|woodwind)\b/i,
    not: /\b(person|player of|someone|one who|musician|measuring|surgical|writing|scientific)\b/i,
    general: words("instrument instruments string strings brass percussion woodwind wind keyboard"),
    seeds: words(`accordion bagpipes balalaika banjo bass bassoon bongo bugle castanets cello clarinet clavichord cornet cowbell
      cymbal didgeridoo dulcimer euphonium fiddle fife flugelhorn flute glockenspiel gong guitar harmonica harmonium harp
      harpsichord horn kazoo keytar lute lyre mandolin maracas marimba melodica oboe ocarina organ piano piccolo recorder
      saxophone sitar sousaphone synthesizer tabla tambourine theremin timpani triangle trombone trumpet tuba ukulele
      vibraphone viola violin vuvuzela whistle xylophone zither`),
  },
  clothing: {
    name: "Clothing", singular: "piece of clothing", topic: "clothing",
    ask: ["clothing", "garment", "footwear", "hat", "outerwear", "underwear", "dress", "jewelry"],
    kinds: words("garment hat shoe boot coat jacket dress skirt trousers shirt headdress footwear glove cap robe cloak scarf hosiery"),
    is: /\b(garments?|clothing|worn|hats?|caps?|shoes?|boots?|coats?|jackets?|dress|skirts?|trousers|shirts?|cloaks?|robes?|sandals?|underwear|footwear|headgear|scarf|headdress)\b/i,
    not: /\b(person|someone|one who|maker|fabric|cloth used|colou?r|worn out|animal|horse)\b/i,
    general: words("clothing clothes garment garments wear footwear outerwear underwear apparel attire outfit headgear costume uniform"),
    seeds: words(`anorak apron ascot balaclava bandana beanie belt beret bikini blazer blouse bonnet boot bowtie bra cape cap
      cardigan cloak clog coat corset cummerbund dress dungarees earmuffs fedora fleece galoshes gilet glove gown hat headband
      helmet hoodie jacket jeans jersey jumper jumpsuit kaftan kilt kimono leggings leotard loafer mitten moccasin necktie
      nightgown overalls overcoat pajamas pants parka poncho pullover raincoat robe romper sandal sari sarong scarf shawl
      shirt shoe shorts skirt slipper sneaker sock sombrero stocking suit sweater sweatshirt swimsuit tiara tie tights toga
      trousers tunic turban tutu tuxedo undershirt underpants veil vest visor waistcoat windbreaker yarmulke`),
  },
  body: {
    name: "Body parts", singular: "body part", topic: "anatomy",
    ask: ["body part", "bone", "organ", "muscle", "human body", "face", "limb", "gland"],
    kinds: words("bone muscle organ gland limb joint artery vein nerve finger tooth tissue"),
    is: /\b(bones?|muscles?|organs?|glands?|limbs?|joint|artery|veins?|nerves?|fingers?|tooth|teeth|body|skull|face|foot|leg|arm|hand|head|neck|throat|eyes?|ears?|skin|abdomen|chest)\b/i,
    not: /\b(person|someone|one who|garment|worn|disease|inflammation|pain|plant|surgical|musical|clothing|act of|blow)\b/i,
    general: words("body part organ bone muscle gland limb tissue joint anatomy"),
    seeds: words(`abdomen ankle aorta appendix arm armpit artery back beard belly biceps bladder brain brow calf cartilage cheek
      chest chin clavicle cochlea cornea cranium diaphragm ear eardrum elbow esophagus eye eyebrow eyelash eyelid face femur
      fibula finger fingernail fist foot forearm forehead gallbladder groin gum hair hamstring hand head heart heel hip
      humerus instep intestine iris jaw kidney knee knuckle larynx leg ligament lip liver lung mandible midriff mouth nail
      navel neck nerve nose nostril palm pancreas patella pelvis pupil quadriceps radius retina rib scalp shin shoulder
      sinus skin skull spine spleen sternum stomach temple tendon thigh throat thumb tibia toe toenail tongue tonsil tooth
      torso trachea triceps ulna uvula vein vertebra waist wrist`),
  },
  vehicles: {
    name: "Vehicles", singular: "vehicle", topic: "transportation",
    ask: ["vehicle", "car", "boat", "ship", "aircraft", "truck", "train", "carriage", "motorcycle", "spacecraft"],
    kinds: words("vehicle car boat ship aircraft airplane truck train carriage bicycle motorcycle sled wagon sailboat bus van cart"),
    is: /\b(vehicles?|cars?|automobile|boats?|ships?|vessel|aircraft|airplane|aeroplane|trucks?|trains?|carriages?|bicycles?|motorcycles?|sleds?|sledge|wagons?|locomotive|watercraft|spacecraft|sailing)\b/i,
    not: /\b(person|someone|one who|driver|part of|device|place|container|animal|crew|engine of|station|fleet)\b/i,
    general: words("vehicle vehicles transport transportation craft watercraft vessel machine"),
    seeds: words(`airplane airship ambulance barge bicycle bike blimp boat bobsled bulldozer buggy bus cab camper canoe car
      caravan catamaran chariot convertible coupe cruiser dinghy dirigible dragster dump excavator ferry forklift freighter
      frigate galleon glider gondola hatchback hearse helicopter hovercraft icebreaker jeep jet kayak limousine locomotive
      lorry minibus minivan moped monorail motorbike motorcycle motorboat pickup plane raft rickshaw rocket rowboat sailboat
      schooner scooter sedan segway ship skateboard sled sleigh snowmobile snowplow speedboat spaceship stagecoach streetcar
      submarine subway tandem tank tanker taxi toboggan tractor trailer train tram tricycle trolley truck tugboat unicycle
      van wagon wheelchair yacht zeppelin`).filter((w) => w !== "dump"),
  },
  plants: {
    name: "Plants", singular: "plant", topic: "botany",
    ask: ["plant", "flower", "tree", "shrub", "herb", "wildflower", "grass", "fern", "houseplant", "vine"],
    kinds: words("flower tree shrub herb grass fern vine palm conifer lily orchid cactus moss weed oak pine rose succulent"),
    is: /\b(plants?|trees?|shrubs?|flowers?|herbs?|herbaceous|grass|grasses|ferns?|vines?|conifers?|evergreen|moss|cactus|genus|perennial|annual|palm|weed|flowering)\b/i,
    not: /\b(person|someone|one who|factory|colou?r|part of a|disease|insect|wood of|place|dish|drink|city|town|given name)\b/i,
    general: words("plant plants flower flowers tree trees shrub bush herb weed vegetation flora perennial annual evergreen genus vine"),
    seeds: words(`acacia aloe amaryllis anemone aspen aster azalea bamboo baobab basil beech begonia birch bluebell bougainvillea
      buttercup cactus camellia carnation cedar chrysanthemum clover cottonwood crocus cypress daffodil dahlia daisy dandelion
      dogwood elder elm eucalyptus fern fir foxglove freesia fuchsia gardenia geranium ginkgo gladiolus hawthorn heather
      hemlock hibiscus holly honeysuckle hyacinth hydrangea iris ivy jasmine juniper lavender lilac lily lotus magnolia maple
      marigold mimosa mint mistletoe moss myrtle narcissus nettle oak oleander orchid palm pansy peony petunia pine poinsettia
      poplar poppy primrose redwood rhododendron rose rosemary sage sequoia snapdragon spruce sunflower sycamore thistle thyme
      tulip venus verbena violet walnut willow wisteria yarrow yew yucca zinnia`).filter((w) => w !== "venus"),
  },
  household: {
    name: "Household items", singular: "household item", topic: "household",
    ask: ["furniture", "kitchen utensil", "household appliance", "cookware", "tableware", "bedding", "hand tool", "lamp", "container"],
    kinds: words("furniture utensil appliance chair table bed lamp cutlery knife pan pot tool cabinet rug towel container clock"),
    is: /\b(furniture|utensils?|appliances?|household|kitchen|chairs?|tables?|beds?|lamps?|cooking|seat|cupboard|cabinet|bedding|cleaning|tools?|container|rug|mat|curtain|cutlery|crockery|dish|bowl|pan)\b/i,
    not: /\b(person|someone|one who|food|vehicle|animal|weapon|software|act of|room|place where|musical|shipping|ship)\b/i,
    general: words("furniture utensil appliance tool tools item container cookware tableware cutlery crockery bedding device household kitchen equipment"),
    seeds: words(`armchair ashtray basket bathtub bed bedspread bench blanket blender bookcase bookshelf bottle bowl broom bucket
      cabinet candle candlestick carpet chair chandelier chopsticks clock colander comforter cooker couch cradle cup cupboard
      curtain cushion desk dishwasher doormat drawer dresser dryer dustpan duvet easel faucet fork freezer fridge funnel futon
      grater griddle hairdryer hammock hanger heater iron jar jug kettle knife ladder ladle lamp lantern mattress microwave
      mirror mixer mop mug napkin nightstand ottoman oven pan pillow pitcher plate plunger pot quilt radiator recliner
      refrigerator rug saucepan saucer scissors screwdriver shelf sieve sink skillet sofa spatula sponge spoon stool stove
      table tablecloth teapot television thermostat toaster toilet toothbrush towel tray trivet tumbler tweezers umbrella
      vacuum vase wardrobe washer wastebasket whisk wok`),
  },
};

/** Never used, whatever the category. */
const BLOCKED = new Set(words(`anus arse ass balls boob boobs bollocks breast breasts clitoris cock condom crotch cunt dick dildo
  foreskin genitalia genitals labia nipple nipples penis prick pubis pussy rectum scrotum shit testicle testicles testis tit tits
  vagina vibrator vulva whore slut noose cannabis marijuana hashish`));

/* ------------------------------------------------------------- pure helpers */

/** Uses per million words -> the game's 0-8 scale (Zipf). 1 per million = 3. */
export function toZipf(perMillion) {
  if (!(perMillion > 0)) return 1;
  return Math.max(1, Math.round((Math.log10(perMillion) + 3) * 100) / 100);
}

export function frequencyOf(entry) {
  const tag = (entry.tags ?? []).find((t) => t.startsWith("f:"));
  return toZipf(tag ? Number(tag.slice(2)) : 0);
}

/** The noun meanings, main one first. Datamuse writes each as "n<tab>meaning". */
export function nounMeanings(entry) {
  return (entry.defs ?? [])
    .map((d) => (d.includes("\t") ? d.split("\t") : ["n", d]))
    .filter(([pos]) => pos === "n")
    .map(([, text]) => text.trim());
}

/** Does one of the word's first meanings say it belongs to this category? */
export function belongs(entry, cat) {
  return nounMeanings(entry)
    .slice(0, MEANINGS_CHECKED)
    .some((m) => {
      if (/^(\([^)]*\)\s*)*(plural|alternative|obsolete|archaic|misspelling|abbreviation|initialism|a surname)\b/i.test(m)) return false;
      const start = m.slice(0, 90);
      return cat.is.test(start) && !cat.not.test(start);
    });
}

/**
 * Turn all the answers into the finished word list, plus likely words nobody has checked yet.
 * `checked` is the category's part of scripts/curated/datamuse.json.
 */
export function build(cat, entries, checked = {}) {
  const general = new Set(cat.general.map((w) => w.toUpperCase()));
  const aliases = checked.aliases ?? {};
  const chosen = new Set([...cat.seeds.map((w) => w.toUpperCase()), ...(checked.approved ?? [])].filter((w) => !(w in aliases) && !general.has(w)));
  const byWord = new Map();
  for (const e of entries) {
    const w = e.word.toUpperCase();
    const old = byWord.get(w);
    // The same word can come back from several searches; keep the fullest answer.
    if (!old || (e.defs?.length ?? 0) > (old.defs?.length ?? 0)) byWord.set(w, e);
  }
  const out = {};
  const missing = []; // approved, but Datamuse didn't return it, so it has no rarity
  for (const w of [...chosen].sort()) {
    if (byWord.has(w)) out[w] = frequencyOf(byWord.get(w));
    else missing.push(w);
  }
  // Words nothing can follow stay in (KIDNEY, TRAIN): Round Table hands out a new letter after
  // them. The Daily Challenge doesn't, so check these before using a category there.
  const starts = new Set([...Object.keys(out), ...Object.keys(aliases)].map((w) => w[0]));
  const deadEnds = Object.keys(out).filter((w) => !starts.has(w.at(-1)));
  const names = Object.fromEntries(Object.entries(aliases).filter(([a, main]) => main in out && !(a in out)));

  const unchecked = { likely: [], obscure: [] };
  for (const [w, e] of byWord) {
    if (chosen.has(w) || w in aliases || general.has(w) || BLOCKED.has(w.toLowerCase()) || !/^[A-Z]{3,}$/.test(w)) continue;
    if (!(e.tags ?? []).includes("n") || e.tags.includes("prop") || !belongs(e, cat)) continue;
    unchecked[frequencyOf(e) < MIN_FREQUENCY ? "obscure" : "likely"].push(w);
  }

  // Rarity is measured from `top`. Setting it 2 above the middle word makes a typical word
  // "rare" (100 points), about the same as in the game's first categories.
  const sorted = Object.values(out).sort((a, b) => a - b);
  const top = Math.round((sorted[Math.floor(sorted.length / 2)] + 2) * 10) / 10;
  return {
    data: { name: cat.name, singular: cat.singular, top, words: out, aliases: names, general: [...general].sort() },
    missing,
    deadEnds,
    unchecked,
  };
}

/** Same steps as lib/scoring.ts. */
export function tierOf(frequency, top) {
  const r = Math.max(0, Math.min(250, Math.round((top - frequency) * 50)));
  return r >= 180 ? "legendary" : r >= 150 ? "epic" : r >= 100 ? "rare" : r >= 50 ? "uncommon" : "common";
}

/* ----------------------------------------------------------------- download */

let cache = {};
let key;

async function ask(params) {
  const id = new URLSearchParams(params).toString();
  if (cache[id]) return cache[id];
  const q = new URLSearchParams({ ...params, md: "dfp", max: params.max ?? "1000", ...(key ? { key } : {}) });
  for (let attempt = 1; ; attempt++) {
    let problem;
    try {
      const res = await fetch(`${API}?${q}`, { signal: AbortSignal.timeout(30_000) });
      if (res.ok) return (cache[id] = await res.json());
      problem = `Datamuse answered ${res.status}`;
      if (res.status === 401 || res.status === 403) throw Object.assign(new Error(`${problem}. It may need a key now; see the top of this script.`), { fatal: true });
    } catch (err) {
      if (err.fatal) throw err;
      problem ??= err.message;
    }
    if (attempt === 5) throw new Error(`${problem}. Try again in a few minutes; finished searches are saved.`);
    await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
  }
}

async function askAll(list) {
  const results = new Array(list.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      while (next < list.length) {
        const i = next++;
        results[i] = await ask(list[i]);
      }
    })
  );
  return results.flat();
}

async function collect(cat, checked = {}) {
  const entries = [];
  const add = async (list) => {
    const got = await askAll(list);
    entries.push(...got);
    return got;
  };
  await add(cat.ask.flatMap((ml) => [{ ml }, { ml, topics: cat.topic }]));
  await add(cat.seeds.map((ml) => ({ ml, topics: cat.topic, max: "100" })));
  // More specific kinds, two levels down: bird -> parrot -> macaw.
  let level = cat.kinds;
  const seen = new Set(level);
  for (let depth = 0; depth < 2; depth++) {
    const got = await add(level.map((rel_gen) => ({ rel_gen })));
    level = [...new Set(got.filter((e) => belongs(e, cat)).map((e) => e.word))].filter((w) => !seen.has(w)).slice(0, 300);
    level.forEach((w) => seen.add(w));
  }
  // The exact entry for every chosen word the searches didn't return, so each has a real rarity.
  const found = new Set(entries.map((e) => e.word));
  const chosen = [...new Set([...cat.seeds, ...(checked.approved ?? []).map((w) => w.toLowerCase())])];
  const exact = await askAll(chosen.filter((w) => !found.has(w)).map((sp) => ({ sp, max: "1" })));
  entries.push(...exact.filter((e) => chosen.includes(e.word)));
  return entries;
}

/* ------------------------------------------------------------------ output */

function writeCategory(id, d) {
  const lines = [
    "{",
    `  "name": ${JSON.stringify(d.name)},`,
    `  "singular": ${JSON.stringify(d.singular)},`,
    `  "top": ${d.top},`,
    '  "words": {',
    Object.entries(d.words).map(([w, f]) => `    "${w}": ${f}`).join(",\n"),
    "  },",
    `  "aliases": ${JSON.stringify(d.aliases)},`,
    `  "general": ${JSON.stringify(d.general)}`,
    "}",
  ];
  writeFileSync(join(OUT, "data", "categories", `${id}.json`), lines.join("\n") + "\n");
}

function writeReview(id, { data, missing, deadEnds, unchecked }) {
  const block = (title, list) => `${title} (${list.length}):\n  ${list.sort().join(", ") || "(none)"}\n`;
  const tiers = {};
  for (const [w, f] of Object.entries(data.words)) (tiers[tierOf(f, data.top)] ??= []).push(w);
  const text = [
    `${data.name}: ${Object.keys(data.words).length} words, rarity measured from ${data.top}\n`,
    ...["common", "uncommon", "rare", "epic", "legendary"].map((t) => block(`IN THE GAME, ${t}`, tiers[t] ?? [])),
    block("NOT CHECKED YET (add good ones to scripts/curated/datamuse.json)", unchecked.likely),
    block("NOT CHECKED YET, very obscure", unchecked.obscure),
    block("APPROVED but Datamuse gave no answer for it", missing),
    block("IN THE GAME, but nothing can follow it", deadEnds),
  ].join("\n");
  writeFileSync(join(OUT, "scripts", "review", `${id}.txt`), text);
}

async function main() {
  if (existsSync(join(ROOT, ".env.local"))) process.loadEnvFile(join(ROOT, ".env.local"));
  key = process.env.DATAMUSE_KEY;
  const args = process.argv.slice(2);
  const refresh = args.includes("--refresh");
  const wanted = args.filter((a) => !a.startsWith("--"));
  const unknown = wanted.filter((id) => !(id in CATEGORIES));
  if (unknown.length) throw new Error(`Unknown category: ${unknown.join(", ")}. Choose from: ${Object.keys(CATEGORIES).join(", ")}`);
  for (const d of ["data/categories", "scripts/review", "scripts/.cache"]) mkdirSync(join(OUT, d), { recursive: true });
  if (!refresh && existsSync(CACHE_FILE)) cache = JSON.parse(readFileSync(CACHE_FILE, "utf8"));
  const checked = JSON.parse(readFileSync(join(ROOT, "scripts", "curated", "datamuse.json"), "utf8"));
  try {
    for (const id of wanted.length ? wanted : Object.keys(CATEGORIES)) {
      process.stdout.write(`${CATEGORIES[id].name} … `);
      const result = build(CATEGORIES[id], await collect(CATEGORIES[id], checked[id]), checked[id]);
      writeCategory(id, result.data);
      writeReview(id, result);
      console.log(`${Object.keys(result.data.words).length} words; ${result.unchecked.likely.length} more found, not checked yet`);
    }
  } finally {
    writeFileSync(CACHE_FILE, JSON.stringify(cache));
  }
  console.log("\nDone. Words nobody has checked yet are listed in scripts/review/.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`\n${err.message}`);
    process.exit(1);
  });
}
