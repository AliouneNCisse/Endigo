import { beforeAll, describe, expect, it } from "vitest";
import { usernameProblem } from "../lib/accountRules";
import { SCHEMA, startDatabase } from "./helpers/database";

describe("usernames in the database", () => {
  let base: Awaited<ReturnType<typeof startDatabase>>;
  beforeAll(async () => {
    base = await startDatabase();
  }, 60_000);

  it("are judged the same as on the website", async () => {
    const names = ["Wendy", "Cassandra", "Nigel", "Nigeria", "Peacock", "nigga", "xXniggerXx", "N1GG4", "n_i_g_g_a", "niiiggaaa", "niqqa", "reggin", "snigger", "therapist", "Uranus", "manus", "nazim", "sh1t", "a_s_s", "CumLord", "abc_88"];
    for (const name of names) {
      const { rows } = await base.db.query<{ ok: boolean }>("select public.username_allowed($1) as ok", [name]);
      expect(rows[0].ok, name).toBe(usernameProblem(name) === null);
    }
  });

  it("that stopped being allowed are replaced when the file is run again", async () => {
    const id = "00000000-0000-4000-8000-000000000009";
    await base.addPlayer(id, "Somebody");
    await base.db.exec("alter table public.profiles drop constraint profiles_username_check; update public.profiles set username = 'Uranus'");
    await base.db.exec(SCHEMA);
    const { rows } = await base.db.query<{ username: string }>("select username from public.profiles");
    expect(rows[0].username).toMatch(/^Player_\d{7}$/);
  });
});
