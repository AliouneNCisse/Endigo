import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

/** What Supabase has before schema.sql runs: its roles, the users table, and who's asking. */
const SUPABASE = `
  create role anon; create role authenticated;
  create schema auth; create schema extensions;
  grant usage on schema public, auth, extensions to anon, authenticated;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
`;
export const SCHEMA = readFileSync(new URL("../../supabase/schema.sql", import.meta.url), "utf8");

/** Runs schema.sql in a real Postgres, twice, since it has to be safe to run again. */
export async function startDatabase() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(SUPABASE);
  await db.exec(SCHEMA);
  await db.exec(SCHEMA);
  return {
    db,
    /** Runs a query the way a player's browser would: as their role, with the same limits. */
    async as<T>(player: string | null, sql: string, values: unknown[] = []): Promise<T[]> {
      return db.transaction(async (tx) => {
        await tx.query("select set_config('request.uid', $1, true)", [player ?? ""]);
        await tx.exec(`set local role ${player ? "authenticated" : "anon"}`);
        return (await tx.query<T>(sql, values)).rows;
      });
    },
    async addPlayer(id: string, username: string) {
      await db.query("insert into auth.users values ($1, $2)", [id, { username }]);
    },
  };
}
