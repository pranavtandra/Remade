// npm run demo | demo:seed | demo:clean | demo:supabase:seed | demo:supabase:clean. See demo/README.md.
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { DEFAULT_FILE, cleanLocal, seedLocal } from "./local.mjs";
import { appProject, checkTarget, cleanSupabase, seedSupabase } from "./supabase.mjs";

const { positionals: [command], values } = parseArgs({
  allowPositionals: true,
  options: { project: { type: "string" }, port: { type: "string", default: "3000" } },
});
const file = process.env.REMADE_LOCAL_DB || DEFAULT_FILE;
const report = (verb, where, result) =>
  console.log(`${verb} ${where}: ` + Object.entries(result).map(([k, n]) => `${n} ${k}`).join(", "));

function localOnly() {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL || process.env.VERCEL_ENV)
    throw Error("Refusing to run in a production or Vercel environment.");
}

async function supabase(work) {
  const env = process.env;
  const ref = checkTarget({ env, project: values.project });
  const { default: pg } = await import("pg");
  // Remote connections are always verified. Supabase signs with its own CA, downloadable from the dashboard.
  const ca = env.DEMO_DATABASE_CA && readFileSync(env.DEMO_DATABASE_CA, "utf8");
  const url = new URL(env.DEMO_DATABASE_URL);
  url.search = "";
  const client = new pg.Client({ connectionString: url.href, ssl: ref === "local" ? false : { rejectUnauthorized: true, ...(ca ? { ca } : {}) } });
  try {
    await client.connect();
  } catch (error) {
    throw Error(/certificate/i.test(error.message)
      ? "Could not verify the database certificate. Download it from Supabase → Database Settings → SSL and set DEMO_DATABASE_CA to its path."
      : "Could not connect: " + error.message);
  }
  try {
    return await work(async (sql, params) => (await client.query(sql, params)).rows, ref);
  } finally {
    await client.end();
  }
}

const commands = {
  seed: () => { localOnly(); report("Seeded", file, seedLocal(file)); },
  clean: () => {
    localOnly();
    if (!existsSync(file)) return console.log(file + " does not exist. Nothing to remove.");
    report("Removed from", file, cleanLocal(file));
  },
  start: () => {
    commands.seed();
    // Blank values win over .env.local, so this can only ever use the local demo database.
    const env = {
      ...process.env, ENABLE_DEMO_MODE: "true", REMADE_LOCAL_DB: file, OPENAI_API_KEY: "",
      NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_ANON_KEY: "", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
    };
    const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-H", "127.0.0.1", "-p", values.port], { env, stdio: "inherit" });
    for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
    server.on("exit", (code) => process.exit(code ?? 0));
  },
  "supabase:seed": () => supabase(async (query, ref) => {
    const result = await seedSupabase(query, { ref, appRefs: appProject() });
    if (result.joined) console.log(`Moved the dates in ${ref}. ${result.joined} account(s) have joined, so the content is locked.`);
    else report("Seeded", ref, result);
  }),
  "supabase:clean": () => supabase(async (query, ref) => report("Removed from", ref, await cleanSupabase(query))),
};

try {
  if (!commands[command]) throw Error("Use one of: " + Object.keys(commands).join(", "));
  await commands[command]();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
