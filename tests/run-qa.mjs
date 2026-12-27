// Run from the repository root. Never start against a supplied DB or deployed URL.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { mkdtempSync, openSync, closeSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";

const dir = mkdtempSync(join(tmpdir(), "remade-qa-"));
const db = join(dir, "demo.sqlite");
const host = "127.0.0.1";
const socket = createServer();
socket.listen(0, host);
await once(socket, "listening");
const { port } = socket.address();
socket.close();
await once(socket, "close");
const env = {
  ...process.env,
  TEST_URL: "http://" + host + ":" + port,
  SHOTS: dir,
  REMADE_LOCAL_DB: db,
  ENABLE_DEMO_MODE: "true",
  OPENAI_API_KEY: "",
  GITHUB_TOKEN: "",
  NEXT_PUBLIC_SUPABASE_URL: "",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
};
const run = async (...args) => {
  console.log("node", ...args);
  const child = spawn(process.execPath, args, { env, stdio: "inherit" });
  const [code] = await once(child, "exit");
  assert.equal(code, 0, args.join(" "));
};
console.log("Screenshots and server log:", dir);
const log = openSync(join(dir, "server.log"), "w");
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "dev", "-H", host, "-p", String(port)],
  { env, stdio: ["ignore", log, log] },
);
closeSync(log);
try {
  let response;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null)
      throw Error(
        "Next stopped. Check server.log and stop any other dev server in this repository.",
      );
    try {
      response = await fetch(env.TEST_URL + "/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
        redirect: "error",
        signal: AbortSignal.timeout(30000),
      });
      break;
    } catch {
      await delay(200);
    }
  }
  assert.equal(
    (await response?.json())?.demo,
    true,
    "Fresh local demo required",
  );
  // The original integration script assumes an otherwise untouched seed.
  await run("integration.mjs");
  await run(
    "--test",
    "tests/qa-navigation.mjs",
    "tests/qa-social.mjs",
    "tests/qa-projects.mjs",
    "tests/qa-model.mjs",
  );
  await run("smoke.mjs");
  await Promise.all([
    run("tests/qa-a11y.mjs"),
    run("tests/qa-a11y.mjs", "--mobile"),
  ]);
  await run("redesign.mjs");
  await run("demo/cli.mjs", "seed");
  await run("--test", "tests/qa-demo.mjs");
} finally {
  if (server.exitCode === null && !server.signalCode) {
    server.kill("SIGTERM");
    await once(server, "exit");
  }
  rmSync(db, { force: true });
}

// Start a separate Next process with dummy public settings for SDK-only tests.
// The browser intercepts /api and provider requests before any network access.
const authLog = openSync(join(dir, "auth-server.log"), "w");
const sdk = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "dev", "-H", host, "-p", String(port)],
  {
    env: {
      ...env,
      ENABLE_DEMO_MODE: "",
      NEXT_PUBLIC_SUPABASE_URL: "https://remade-test.invalid",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
        "sb_publishable_0000000000000000000000000",
    },
    stdio: ["ignore", authLog, authLog],
  },
);
closeSync(authLog);
try {
  let ready = false;
  for (let i = 0; i < 100 && !ready; i++) {
    if (sdk.exitCode !== null) throw Error("Check auth-server.log");
    try {
      ready = (await fetch(env.TEST_URL + "/login")).ok;
    } catch {
      await delay(200);
    }
  }
  assert.ok(ready);
  await run("--test", "tests/qa-providers.mjs");
} finally {
  if (sdk.exitCode === null && !sdk.signalCode) {
    sdk.kill("SIGTERM");
    await once(sdk, "exit");
  }
}
