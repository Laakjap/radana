// The System check knows every table the migrations create, and runs against the real schema.
import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { freshStore } from "./helpers";
import { EXPECTED_TABLES, EXPECTED_COLUMNS, keyChecks, runChecks } from "@/lib/health";

freshStore();

describe("system check", () => {
  it("lists every table and added column the migrations create", () => {
    const dir = path.join(process.cwd(), "supabase/migrations");
    const sql = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");
    const tables = Array.from(sql.matchAll(/create table radana\.([a-z_]+)/g)).map((m) => m[1]).sort();
    expect([...EXPECTED_TABLES].sort()).toEqual(tables);
    const added = Array.from(sql.matchAll(/alter table radana\.([a-z_]+) add column if not exists ([a-z_]+)/g)).map((m) => [m[1], m[2]]);
    expect(EXPECTED_COLUMNS).toEqual(expect.arrayContaining(added));
  });

  it("all checks pass on the current schema (Postgres when TEST_DATABASE_URL is set)", async () => {
    const r = await runChecks();
    const db = r.checks.filter((c) => c.name !== "Data store" && !c.name.match(/^[A-Z_]+$/));
    expect(db.filter((c) => !c.ok)).toEqual([]);
  });

  it("flags missing required keys and a wrong backend in production", () => {
    const c = keyChecks({ VERCEL_ENV: "production", STORE_BACKEND: "aaly" });
    expect(c.find((x) => x.name === "Data store")!.ok).toBe(false);
    expect(keyChecks({ VERCEL_ENV: "production", DATABASE_URL: "postgres://x" }).find((x) => x.name === "Data store")).toMatchObject({ ok: true, detail: "Supabase (Mumbai)" });
    expect(keyChecks({ DATABASE_URL: "postgres://x" }).find((x) => x.name === "Data store")!.detail).toBe("Supabase (Mumbai)");
    expect(c.find((x) => x.name === "SESSION_SECRET")).toMatchObject({ ok: false, required: true });
    expect(c.find((x) => x.name === "SARVAM_API_KEY")).toMatchObject({ ok: false, required: false });
  });
});
