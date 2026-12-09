// Runs once before the suite when TEST_DATABASE_URL is set: rebuilds the
// "radana" schema from the real migration, so tests run against exactly what
// production (Supabase, Mumbai) runs. Never point this at a live database.
import postgres from "postgres";
import { readFileSync, readdirSync } from "fs";
import path from "path";

export default async function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return;
  if (/supabase\.(co|com)/.test(url)) throw new Error("TEST_DATABASE_URL points at Supabase: tests drop the schema. Use a local database.");
  const sql = postgres(url, { onnotice: () => {} });
  try {
    await sql`drop schema if exists radana cascade`;
    const dir = path.resolve(__dirname, "../supabase/migrations");
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) await sql.unsafe(readFileSync(path.join(dir, f), "utf8"));
  } finally {
    await sql.end();
  }
}
