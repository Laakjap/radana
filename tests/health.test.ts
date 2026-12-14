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

describe("clinic page check", () => {
  it("runs every Studio loader for each live clinic and names the failing one", async () => {
    const { clinicPageChecks } = await import("@/lib/clinic-check");
    const { approvedClinic } = await import("./helpers");
    const admin = await import("@/lib/admin");
    const c = await approvedClinic("Check Dental");
    await admin.savePlan(c.tenant.id, "clinic", "none", { website: true, tool: true, voice: false });
    const site = await approvedClinic("Site Only Dental");
    let r = await clinicPageChecks();
    const mine = r.find((x) => x.name === "Clinic: Check Dental")!;
    expect(mine).toMatchObject({ ok: true, required: true });
    expect(mine.detail).toMatch(/All Studio pages load/);
    expect(r.find((x) => x.name === "Clinic: Site Only Dental")).toMatchObject({ ok: true, required: false });
    // A broken loader is named, with its error, and fails the check.
    const { store } = await import("@/lib/store");
    const orig = store.clinic.searchPatients;
    store.clinic.searchPatients = async () => { throw new Error("boom"); };
    try { r = await clinicPageChecks(); } finally { store.clinic.searchPatients = orig; }
    expect(r.find((x) => x.name === "Clinic: Check Dental")).toMatchObject({ ok: false, detail: "Patients: boom" });
    void site;
  });
});

describe("pooler safety", () => {
  it("never pipelines queries on one connection (Supabase transaction pooler loses replies)", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "src/lib/store/postgres.ts"), "utf8");
    expect(src).toMatch(/max_pipeline: 1,/);
    expect(src).toMatch(/prepare: false/);
  });
});
