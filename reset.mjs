import { backend } from "./lib/supabase/config.ts";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
import { existsSync, renameSync } from "node:fs";
if (backend({ ...process.env, NODE_ENV: process.env.NODE_ENV || "development" }).mode !== "demo")
  throw Error("Local demo only");
if (existsSync("remade.sqlite"))
  renameSync("remade.sqlite", "remade.sqlite.backup-" + Date.now());
console.log("Local demo resets on the next server start and first visit.");
