// Applies tests/supabase-stubs.sql and supabase/migrations/003+ to an in-memory PGlite database.
// Usage: node tests/apply-migrations.mjs
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
const db = new PGlite();
await db.exec(readFileSync("tests/supabase-stubs.sql", "utf8"));
for (const f of readdirSync("supabase/migrations").filter((f) => f >= "003").sort()) {
  try { await db.exec(readFileSync("supabase/migrations/" + f, "utf8")); console.log("ok", f); }
  catch (e) { console.log("FAIL", f, e.message); process.exitCode = 1; break; }
}
