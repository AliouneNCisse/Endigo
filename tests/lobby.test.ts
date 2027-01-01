import { describe, it, expect } from "vitest";
import { PartyRegistry } from "../party/partyRegistry";
import { TableQueue } from "../party/tableQueue";

const person = (id: string) => ({ id, name: id });
const registry = () => {
  const used = new Map<string, number>();
  return { used, parties: new PartyRegistry({ get: async (k) => used.get(k), put: async (k, v) => void used.set(k, v) }) };
};

describe("parties", () => {
  it("fill up to 4 and explain why nobody else can join", async () => {
    const { parties } = registry();
    const { code } = await parties.create(person("a"));
    for (const id of ["b", "c", "d"]) expect(parties.join(code, person(id))?.code).toBe(code);
    expect(parties.problemJoining(code)).toBe("That party is full (4 players).");
    expect(parties.join(code, person("e"))).toBeUndefined();
    expect(parties.partyOf("e")).toBeUndefined();
    expect(parties.problemJoining("AAAAA2")).toBe("No party with that code.");
  });

  it("pass to the next member when the leader leaves, and close when empty", async () => {
    const { parties } = registry();
    const { code } = await parties.create(person("a"));
    parties.join(code, person("b"));
    expect(parties.leave("a")).toMatchObject({ leaderId: "b", members: [person("b")] });
    expect(parties.leave("a")).toBeUndefined();
    parties.leave("b");
    expect(parties.problemJoining(code)).toBe("No party with that code.");
  });

  it("remember every code, even after the party is gone", async () => {
    const { parties, used } = registry();
    const { code } = await parties.create(person("a"));
    parties.leave("a");
    expect(used.has(`code:${code}`)).toBe(true);
  });
});

describe("the queue", () => {
  const queue = (...sizes: number[]) => {
    const q = new TableQueue<string>();
    sizes.forEach((n, i) => q.add(`g${i}`, Array.from({ length: n }, (_, j) => `${i}${j}`), i));
    return q;
  };

  it("starts a table as soon as groups add up to 4, without splitting any", () => {
    expect(queue(1, 1, 1).takeTable(0)).toBeNull();
    expect(queue(1, 1, 1, 1).takeTable(0)).toHaveLength(4);
    const q = queue(3, 2, 2); // 3 doesn't fit with either pair; the pairs fit together
    expect(q.takeTable(0)).toEqual(["10", "11", "20", "21"]);
    expect(q.groups.map((g) => g.key)).toEqual(["g0"]);
  });

  it("starts the longest wait's table with bots after a minute, and nobody else's", () => {
    const q = queue(3, 2);
    expect(q.botsAt()).toBe(60_000);
    expect(q.takeTable(59_999)).toBeNull();
    expect(q.takeTable(60_000)).toHaveLength(3);
    expect(q.takeTable(60_000)).toBeNull(); // the pair joined 1 ms later
  });

  it("keeps one place for each group, and gives back who left", () => {
    const q = queue(2);
    q.add("g0", ["again"], 99);
    expect(q.groups).toHaveLength(1);
    expect(q.remove("g0")).toEqual(["00", "01"]);
    expect(q.remove("g0")).toEqual([]);
    expect(q.botsAt()).toBeNull();
  });
});
