import { existsSync, renameSync } from "node:fs";
if (process.env.VERCEL || process.env.REMADE_MODE === "supabase")
  throw Error("Local demo only");
if (existsSync("remade.sqlite"))
  renameSync("remade.sqlite", "remade.sqlite.backup-" + Date.now());
console.log("Local demo resets on the next server start and first visit.");
