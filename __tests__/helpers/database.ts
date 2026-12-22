import { readFileSync } from "node:fs";
import { PGlite, type Transaction } from "@electric-sql/pglite";

export type Row = Record<string, unknown>;

const readSql = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
export const SCHEMA = readSql("../../supabase/schema.sql");
export const SCHEMA_V1 = readSql("./schema-v1.sql");
export const SCHEMA_V2 = readSql("./schema-v2.sql");

/** An in-memory Postgres with the parts of Supabase that the schema relies on. */
export async function createDatabase(...schemas: string[]): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    grant usage on schema auth, public to anon, authenticated, service_role;
    create table auth.users (
      id uuid primary key default gen_random_uuid(), email text unique, password text, raw_user_meta_data jsonb
    );
    create function auth.uid() returns uuid language sql stable as
      $$ select (nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub')::uuid $$;
    -- Supabase grants these by default, so the schema has to revoke them.
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  `);
  for (const schema of schemas) await db.exec(schema);
  return db;
}

export type ApiRole = "anon" | "authenticated" | "service_role";

/** Runs a query the way Supabase's API would for this user. */
export async function runAs<T extends Row = Row>(
  db: PGlite,
  role: ApiRole,
  userId: string | null,
  sql: string,
  params: unknown[] = [],
): Promise<{ rows: T[]; count: number }> {
  return db.transaction(async (tx: Transaction) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [
      userId ? JSON.stringify({ sub: userId, role }) : "",
    ]);
    await tx.exec(`set local role ${role}`);
    const result = await tx.query<T>(sql, params);
    return { rows: result.rows, count: result.rows.length || (result.affectedRows ?? 0) };
  });
}

export async function createUser(db: PGlite, email: string, role: string): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    "insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id",
    [email, { full_name: email.split("@")[0], role }],
  );
  return rows[0]!.id;
}
