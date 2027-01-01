import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { puzzleNumberFor } from "../lib/daily";
import { friendAnswer, type Friend, type PlayerProfile } from "../lib/friends";
import { startDatabase } from "./helpers/database";

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const [WENDY, ADA, TROLL] = [id(1), id(2), id(3)];

describe("other players", () => {
  let base: Awaited<ReturnType<typeof startDatabase>>;
  const today = puzzleNumberFor(new Date());
  const call = async <T = string>(who: string | null, name: string, ...values: unknown[]) =>
    (await base.as<{ r: T }>(who, `select public.${name}(${values.map((_, i) => `$${i + 1}`).join(", ")}) as r`, values))[0]?.r;
  const profile = (who: string | null, name: string) => call<PlayerProfile | null>(who, "player_profile", name);
  const friends = (who: string) => base.as<Friend>(who, "select * from public.my_friends()");

  beforeAll(async () => {
    base = await startDatabase();
    for (const [who, name] of [[WENDY, "Wendy"], [ADA, "Ada"], [TROLL, "Troll"]]) await base.addPlayer(who, name);
  }, 60_000);
  beforeEach(async () => {
    await base.db.exec("delete from public.friendships; delete from public.blocks; delete from private.name_reports; delete from public.daily_scores; delete from public.game_results; update public.profiles set on_leaderboard = false");
    await base.db.query("insert into public.daily_scores values ($1, $2, now(), 900, 4, now())", [ADA, today]);
    await base.as(ADA, "insert into public.game_results (mode, game_key, score) values ('infinite', 'a', 500)");
  });

  it("become friends once both say yes, and then see each other's scores", async () => {
    expect(await call(WENDY, "add_friend", "ADA")).toBe("sent");
    expect(await call(WENDY, "add_friend", "Ada")).toBe("sent");
    expect(await call(ADA, "friend_requests")).toBe(1);
    expect(await friends(ADA)).toEqual([{ username: "Wendy", standing: "received", today: null }]);
    expect(await friends(WENDY)).toEqual([{ username: "Ada", standing: "sent", today: null }]);
    // Asking isn't enough to see anything.
    expect(await profile(WENDY, "Ada")).toMatchObject({ standing: "sent", daily: null, modes: null });

    expect(await call(ADA, "add_friend", "Wendy")).toBe("friends");
    expect(await call(ADA, "friend_requests")).toBe(0);
    expect(await friends(WENDY)).toEqual([{ username: "Ada", standing: "friends", today: 900 }]);
    expect(await profile(WENDY, "ada")).toMatchObject({ username: "Ada", standing: "friends", daily: { played: 1, best: 900, today: 900 }, modes: [{ mode: "infinite", games: 1, best: 500 }] });

    await call(WENDY, "remove_friend", "Ada");
    expect(await friends(ADA)).toEqual([]);
    expect(await profile(WENDY, "Ada")).toMatchObject({ standing: "none", daily: null, modes: null });
  });

  it("show strangers daily scores only if they're on the leaderboard, and nothing else", async () => {
    expect(await profile(null, "Ada")).toBeNull();
    await base.as(ADA, "select public.show_on_leaderboard(true)");
    for (const who of [null, WENDY]) expect(await profile(who, "Ada")).toMatchObject({ standing: "none", daily: { best: 900 }, modes: null });
    expect(JSON.stringify(await profile(WENDY, "Ada"))).not.toContain(ADA);
    expect(await profile(WENDY, "Nobody")).toBeNull();
  });

  it("can be blocked: the friendship ends and they can't find you again", async () => {
    await call(TROLL, "add_friend", "Wendy");
    await call(WENDY, "add_friend", "Troll");
    await call(WENDY, "block_player", "Troll");
    expect(await profile(TROLL, "Wendy")).toBeNull();
    expect(await call(TROLL, "add_friend", "Wendy")).toBe("missing");
    expect(await friends(TROLL)).toEqual([]);
    expect(await friends(WENDY)).toEqual([{ username: "Troll", standing: "blocked", today: null }]);
    expect(await call(WENDY, "add_friend", "Troll")).toBe("blocked");
    await call(TROLL, "unblock_player", "Troll");
    await call(TROLL, "unblock_player", "Wendy");
    expect(await profile(TROLL, "Wendy")).toBeNull();
    await call(WENDY, "unblock_player", "Troll");
    expect(await call(TROLL, "add_friend", "Wendy")).toBe("sent");
  });

  it("can't befriend, block or report themselves, or ask without end", async () => {
    expect(await call(WENDY, "add_friend", "wendy")).toBe("self");
    await call(WENDY, "block_player", "Wendy");
    await call(WENDY, "report_name", "Wendy");
    expect(await friends(WENDY)).toEqual([]);
    expect((await base.db.query("select * from private.reported_names")).rows).toEqual([]);
    await base.db.exec(`
      insert into auth.users select gen_random_uuid(), jsonb_build_object('username', 'Extra_' || n) from generate_series(200, 249) n;
      insert into public.friendships (asked_by, asked) select '${WENDY}', id from public.profiles where username like 'Extra%'`);
    expect(await call(WENDY, "add_friend", "Ada")).toBe("full");
    await base.db.exec("delete from auth.users where raw_user_meta_data ->> 'username' like 'Extra%'");
  });

  it("can have their name reported, once by each player, and the owner decides", async () => {
    for (const who of [WENDY, WENDY, ADA]) await call(who, "report_name", "troll");
    const waiting = async () => (await base.db.query<{ username: string; reports: number }>("select username, reports from private.reported_names")).rows;
    expect(await waiting()).toEqual([{ username: "Troll", reports: 2 }]);
    await base.db.query("select private.keep_name('Troll')");
    expect(await waiting()).toEqual([]);

    await call(WENDY, "report_name", "Ada");
    await base.db.query("select private.rename_player('ada')");
    expect(await waiting()).toEqual([]);
    const { rows } = await base.db.query<{ username: string; saved: string }>("select p.username, u.raw_user_meta_data ->> 'username' as saved from public.profiles p join auth.users u using (id) where id = $1", [ADA]);
    expect(rows[0].username).toMatch(/^Player_\d{7}$/);
    expect(rows[0].saved).toBe(rows[0].username);
    await base.db.query("update public.profiles set username = 'Ada' where id = $1", [ADA]);
  });

  it("keep everything else out of reach", async () => {
    for (const who of [null, WENDY]) {
      for (const sql of ["select * from public.friendships", "insert into public.friendships values ('" + ADA + "', '" + WENDY + "', now(), now())", "select * from public.blocks", "select * from private.reported_names", "select private.rename_player('Ada')"]) {
        await expect(base.as(who, sql), sql).rejects.toThrow("permission denied");
      }
    }
    for (const name of ["add_friend", "block_player", "report_name"]) await expect(call(null, name, "Ada")).rejects.toThrow("permission denied");
  });

  it("are explained in words", () => {
    expect(friendAnswer("sent", "Ada")).toBe("Request sent to Ada");
    expect(friendAnswer("friends", "Ada")).toMatch(/are friends/);
    expect(friendAnswer("missing", "Ada")).toMatch(/no player called Ada/);
  });
});
