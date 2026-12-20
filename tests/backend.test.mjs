import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { createClient } from "@supabase/supabase-js";
import { backend } from "../lib/supabase/config.ts";

const prod = {
  NODE_ENV: "production",
  NEXT_PUBLIC_SUPABASE_URL: "https://remade-test.invalid",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_" + "0".repeat(32),
};
const demo = { NODE_ENV: "development", ENABLE_DEMO_MODE: "true" };

test("production uses Supabase even with the demo opt-in set", () => {
  assert.equal(
    backend({ ...prod, ENABLE_DEMO_MODE: "true" }).mode,
    "supabase",
  );
});
test("missing, partial, invalid or privileged public settings fail closed", () => {
  const jwt = (role) =>
    "header." +
    Buffer.from(JSON.stringify({ role })).toString("base64url") +
    ".signature";
  for (const patch of [
    { NEXT_PUBLIC_SUPABASE_URL: "" },
    { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "" },
    { NEXT_PUBLIC_SUPABASE_URL: "http://example.com" },
    { NEXT_PUBLIC_SUPABASE_URL: "invalid" },
    { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_" + "0".repeat(32) },
    { NEXT_PUBLIC_SUPABASE_ANON_KEY: jwt("service_role") },
    { NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY: "mock" },
  ])
    assert.throws(() => backend({ ...prod, ...patch }));
  assert.equal(
    backend({
      ...prod,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: jwt("anon"),
    }).mode,
    "supabase",
  );
});
test("production and previews cannot opt into the local store", () => {
  for (const patch of [
    { NODE_ENV: "production" },
    { VERCEL_ENV: "preview" },
    { VERCEL: "1" },
    { VERCEL_TARGET_ENV: "preview" },
  ])
    assert.throws(() => backend({ ...demo, ...patch }));
  assert.throws(() => backend(demo, true));
});
test("local SQLite requires explicit opt-in and no partial Supabase settings", () => {
  assert.equal(backend(demo).mode, "demo");
  assert.throws(() =>
    backend({ NODE_ENV: "development", REMADE_MODE: "demo" }),
  );
  assert.throws(() =>
    backend({
      ...demo,
      NEXT_PUBLIC_SUPABASE_URL: prod.NEXT_PUBLIC_SUPABASE_URL,
    }),
  );
});

// Load Next's extensionless TS imports under Node 24. Only the request-scoped
// client factory is mocked. Queries use the Supabase SDK with a fake transport.
registerHooks({
  resolve(name, ctx, next) {
    if (name === "next/headers") return next("next/headers.js", ctx);
    if (
      name.startsWith(".") &&
      ctx.parentURL?.endsWith(".ts") &&
      !name.endsWith(".ts")
    )
      return next(name + ".ts", ctx);
    return next(name, ctx);
  },
});
Object.assign(process.env, prod, { ENABLE_DEMO_MODE: "true" });
for (const name of Object.keys(process.env))
  if (/^NEXT_PUBLIC_SUPABASE_(ANON|SERVICE_ROLE|SECRET)/.test(name))
    delete process.env[name];
let signedIn = false;
let sessionOffline = false;
// When set, every request succeeds with an empty result except those this predicate picks, which return 503.
let failOnly = null;
// Requests the client re-sent after a failure (postgrest-js marks each retry with X-Retry-Count).
const retried = [];
const writes = [];
const id = "11111111-1111-4111-8111-111111111111";
mock.module("../lib/supabase/server.ts", {
  namedExports: {
    createClient: async () => {
      const sb = createClient(
        prod.NEXT_PUBLIC_SUPABASE_URL,
        prod.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
        {
          auth: { persistSession: false, autoRefreshToken: false },
          global: {
            fetch: async (url, init) => {
              const table = new URL(url).pathname.split("/").pop();
              if (init.method !== "GET") writes.push(table);
              if (new Headers(init.headers).has("X-Retry-Count")) retried.push(table);
              if (failOnly) {
                if (failOnly(table, new URL(url).searchParams))
                  return Response.json({ message: "internal-test-detail" }, { status: 503 });
                if (table !== "profiles")
                  return Response.json(init.method === "HEAD" ? null : [], { headers: { "content-range": "0-0/0" } });
              }
              if (table === "profiles") {
                const row = { id, username: "fixture" };
                return Response.json(init.method === "GET" ? [row] : row);
              }
              return Response.json(
                { message: "internal-test-detail" },
                { status: 503 },
              );
            },
          },
        },
      );
      sb.auth.getClaims = async () =>
        sessionOffline
          ? { data: null, error: { status: 503 } }
          : { data: signedIn ? { claims: { sub: id } } : null, error: null };
      return sb;
    },
  },
});
const { POST } = await import("../app/api/route.ts");
const post = (body) =>
  POST(
    new Request("https://remade-test.invalid/api", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: "session=demo" },
      body: JSON.stringify(body),
    }),
  );

test("production API ignores demo cookies and rejects demo signup", async () => {
  const data = await (await post({ path: "/login" })).json();
  assert.equal(data.auth.mode, "supabase");
  assert.equal(data.me, "");
  assert.equal(data.demo, false);
  assert.equal((await post({ action: "signup" })).status, 400);
});
test("database outage returns a redacted 503 and logs the cause on the server", async () => {
  const log = mock.method(console, "error", () => {});
  try {
    const response = await post({ path: "/" });
    assert.equal(response.status, 503);
    assert.deepEqual(Object.keys(await response.clone().json()), ["error"]);
    assert.doesNotMatch(await response.text(), /internal-test-detail/);
    assert.match(log.mock.calls.map((c) => c.arguments.join(" ")).join("\n"), /internal-test-detail/);
  } finally {
    log.mock.restore();
  }
});
test("failing sidebar lists leave them empty instead of failing the feed", async () => {
  // Every optional list on a software search page fails; the feed query itself succeeds.
  // Picked by table and filter values, not URL text. On this request, the people search, the
  // open-questions query and the software community's featured lists are the only queries with these filters.
  failOnly = (table, params) =>
    table === "popular_tags" ||
    table === "trending_topics" ||
    (table === "profiles" && params.get("username")?.startsWith("ilike.")) ||
    (table === "projects" && params.get("kind") === "eq.discussion") ||
    (table === "projects" && params.get("kind") === "eq.project" && params.get("community") === "eq.software");
  const log = mock.method(console, "error", () => {});
  retried.length = 0;
  try {
    const response = await post({ path: "/software?q=fan" });
    assert.equal(response.status, 200);
    // Optional lists fail fast: none of the failing requests is retried.
    assert.deepEqual(retried, []);
    const { board } = await response.json();
    assert.deepEqual(board.popular, []);
    assert.deepEqual(board.makers, []);
    assert.deepEqual(board.questions, []);
    assert.ok(Object.values(board.trending).every((list) => list.length === 0));
    const logged = log.mock.calls.map((c) => c.arguments.join(" ")).join("\n");
    for (const list of ["popular tags", "matching makers", "trending topics", "open questions", "featured lists"])
      assert.match(logged, new RegExp("Optional list unavailable: " + list));
  } finally {
    failOnly = null;
    log.mock.restore();
  }
});
test("failed secondary membership write cannot return profile success", async () => {
  signedIn = true;
  writes.length = 0;
  const response = await post({
    action: "profile",
    profile: { communities: ["software"] },
    path: "/settings",
  });
  assert.deepEqual(writes, ["profiles", "community_memberships"]);
  assert.equal(response.status, 503);
  assert.doesNotMatch(await response.text(), /internal-test-detail/);
});
test("auth outage never signs in a demo account", async () => {
  sessionOffline = true;
  try {
    const response = await post({ path: "/login" });
    assert.equal(response.status, 503);
    assert.deepEqual(Object.keys(await response.json()), ["error"]);
  } finally {
    sessionOffline = false;
  }
});
test("runtime configuration loss fails before authentication", async () => {
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  try {
    assert.equal((await post({ action: "login" })).status, 503);
  } finally {
    Object.assign(process.env, prod);
  }
});
