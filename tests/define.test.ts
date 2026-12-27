import { afterEach, describe, it, expect, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "../app/api/define/route";
import { toDefinition } from "../lib/define";

const entry = (id: string, shortdef: string[], extra = {}, fl = "noun") => ({ meta: { id, stems: [id.split(":")[0]], ...extra }, fl, shortdef });
const bass = [
  entry("bass:1", ["any of numerous edible spiny-finned fishes"]),
  entry("bass:2", ["deep or grave in tone"], {}, "adjective"),
  entry("bass:3", ["a deep tone", "a stringed instrument with a low range"]),
];

describe("definitions", () => {
  it("picks the meaning that fits the category", () => {
    expect(toDefinition("BASS", "instruments", bass, null).meanings).toEqual(["a stringed instrument with a low range"]);
    expect(toDefinition("BASS", "animals", bass, null).meanings).toEqual(["any of numerous edible spiny-finned fishes"]);
  });

  it("finds a word listed under another form, and skips offensive entries", () => {
    const pipes = [entry("bagpipe", ["a wind instrument with a bag"], { stems: ["bagpipe", "bagpipes"] })];
    expect(toDefinition("BAGPIPES", "instruments", pipes, null).meanings).toHaveLength(1);
    expect(toDefinition("BASS", "animals", [entry("bass", ["a fish"], { offensive: true })], null).meanings).toEqual([]);
  });

  it("copes with spelling suggestions, which mean the word isn't there", () => {
    expect(toDefinition("QILIN", "mythical", ["kiln", "quill"], [])).toMatchObject({ meanings: [], similar: [] });
  });

  it("shows similar words only for a meaning that fits", () => {
    const syns = [["blazer", "windbreaker"], ["cover", "sleeve"]];
    const thesaurus = [entry("jacket", ["a short coat", "something that encloses a thing"], { syns })];
    expect(toDefinition("JACKET", "clothing", [], thesaurus).similar).toEqual(["blazer", "windbreaker"]);
    expect(toDefinition("JACKET", "animals", [], thesaurus).similar).toEqual([]);
  });
});

describe("GET /api/define", () => {
  const ask = (q: string, headers: Record<string, string> = {}) => GET(new NextRequest(`http://localhost/api/define?${q}`, { headers: { "sec-fetch-site": "same-origin", ...headers } }));
  const answer = (body: unknown) => Promise.resolve(new Response(typeof body === "string" ? body : JSON.stringify(body)));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("only looks up words that are in the game", async () => {
    vi.stubEnv("MW_KEY", "k");
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    for (const q of ["category=animals&word=HELLO", "category=nope&word=TIGER", "category=constructor&word=name", ""]) {
      expect((await ask(q)).status).toBe(404);
    }
    expect(fetched).not.toHaveBeenCalled();
  });

  it("won't let other sites or a script use up the day's lookups", async () => {
    vi.stubEnv("MW_KEY", "k");
    const fetched = vi.fn(() => answer([entry("tiger", ["a large Asian cat"])]));
    vi.stubGlobal("fetch", fetched);
    expect((await ask("category=animals&word=TIGER", { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await GET(new NextRequest("http://localhost/api/define?category=animals&word=TIGER"))).status).toBe(403);
    expect(fetched).not.toHaveBeenCalled();
    const statuses = [];
    for (let i = 0; i < 25; i++) statuses.push((await ask("category=animals&word=TIGER", { "x-forwarded-for": "1.2.3.4" })).status);
    expect(statuses.slice(0, 20)).toEqual(Array(20).fill(200));
    expect(statuses.slice(20)).toEqual(Array(5).fill(429));
  });

  it("asks each reference with its own key and still answers without the thesaurus", async () => {
    vi.stubEnv("MW_KEY", "dict-key");
    vi.stubEnv("MW_THESAURUS_KEY", "thes-key");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const urls: string[] = [];
    vi.stubGlobal("fetch", (u: string) => {
      urls.push(u);
      return u.includes("/thesaurus/") ? answer("Invalid API key.") : answer([entry("tiger", ["a large Asian cat"])]);
    });
    const res = await ask("category=animals&word=tiger");
    expect(await res.json()).toMatchObject({ word: "TIGER", meanings: ["a large Asian cat"], similar: [] });
    expect(urls.find((u) => u.includes("/collegiate/json/tiger"))).toContain("dict-key");
    expect(urls.find((u) => u.includes("/thesaurus/json/tiger"))).toContain("thes-key");
  });

  it("never gives the key away when something goes wrong", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await ask("category=animals&word=TIGER")).status).toBe(503); // no key set
    vi.stubEnv("MW_KEY", "secret-key");
    vi.stubGlobal("fetch", () => answer("Invalid API key secret-key. Not subscribed for this reference."));
    const res = await ask("category=animals&word=TIGER");
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain("secret-key");
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret-key");
  });
});
