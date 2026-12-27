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
    if (name === "next/server") return next("next/server.js", ctx);
    if (name === "next/headers") return next("next/headers.js", ctx);
    if (
      name.startsWith(".") &&
      ctx.parentURL?.endsWith(".ts") &&
      !/\.(ts|mjs)$/.test(name)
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
let transport;
let sessionOffline = false;
let callbackAuth;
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
              if (transport) return transport(table, new URL(url).searchParams, init);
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
      if (callbackAuth) Object.assign(sb.auth, callbackAuth);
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
    for (const list of ["popular tags", "matching makers", "trending topics", "open questions"])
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

// Record SDK requests and supply only the rows relevant to each sequence.
const peerId = "22222222-2222-4222-8222-222222222222";
const topicId = "33333333-3333-4333-8333-333333333333";
const { blank } = await import("../app/model.ts");
function scenario(t, respond = () => undefined) {
  const requests = [];
  const before = signedIn;
  signedIn = true;
  transport = (table, params, init) => {
    const req = { table, params, method: init.method, headers: new Headers(init.headers), body: init.body && JSON.parse(init.body) };
    requests.push(req);
    const value = respond(req);
    if (value instanceof Response) return value;
    if (init.method === "HEAD") return new Response(null, { headers: { "content-range": "*/0" } });
    const profile = { id, username: "fixture", communities: [] };
    return Response.json(value ?? (table === "profiles" ? (init.method === "GET" ? [profile] : profile) : []));
  };
  t.after(() => { transport = undefined; signedIn = before; });
  return requests;
}

test("a session switched in another tab cannot submit the previous member's form", async (t) => {
  const calls = scenario(t);
  const change = { path: "/settings", action: "profile", profile: { bio: "My bio" } };
  assert.equal((await post({ ...change, expectedViewer: peerId })).status, 409);
  assert.ok(calls.every((r) => r.method === "GET"));
  assert.equal((await post({ ...change, expectedViewer: id })).status, 200);
});

test("malformed HTTPS demo links and duplicate poll choices are rejected before saving", async (t) => {
  const calls = scenario(t);
  const item = { ...blank, title: "Project", summary: "Summary", materials: "Fan", source: "Desk", original: "Cooler", use: "Vent" };
  for (const patch of [{ demoUrl: "https://%" }, { topic: true, status: "Poll", tasks: "Red\nBlue\n Red " }]) {
    const result = await post({ action: "publish", item: { ...item, ...patch } });
    assert.equal(result.status, 400);
    assert.ok(!calls.some((r) => r.table === "save_project"));
  }
});

test("feed time windows apply to Top only, ignoring invalid values", async (t) => {
  const calls = scenario(t);
  for (const [query, days] of [["New&days=1", 0], ["Top&days=7", 7], ["Top&days=1e90", 0]]) {
    assert.equal((await post({ path: "/?sort=" + query })).status, 200);
    assert.equal(calls.filter((r) => r.table === "feed").at(-1).body.p_days, days);
  }
});

test("opening the own profile loads saved cards and their reactions only once", async (t) => {
  const calls = scenario(t, ({ table, params }) => {
    if (table === "projects" && params.has("owner_id")) return [{ id: topicId, owner: { username: "fixture" } }];
    if (table === "bookmarks") return [{ project_id: topicId }];
    if (table === "project_votes") return [{ project_id: topicId }];
  });
  const view = await (await post({ path: "/profile/fixture" })).json();
  for (const kind of ["save", "vote"]) assert.equal(view.events.filter((e) => e.kind === kind).length, 1);
  assert.equal(calls.filter((q) => q.table === "project_votes").length, 1);
});

test("feed metrics de-duplicate shared lineage edges and omit private drafts", async (t) => {
  const draft = "44444444-4444-4444-8444-444444444444";
  const calls = scenario(t, ({ table, params }) => {
    if (table === "feed") return [id, peerId].map((id) => ({ id, total: 2 }));
    if (table === "projects" && params.has("id")) return [id, peerId, draft].filter((key) => params.get("id").includes(key))
      .map((key) => ({ id: key, visibility: key === draft ? "draft" : "published", kind: "project" }));
    if (table === "project_relationships") return [peerId, draft].map((child_id) => ({ child_id, parent_id: id }));
  });
  const view = await (await post({ path: "/" })).json();
  assert.equal(view.board.metrics[id].remakes, 1);
  assert.deepEqual(view.board.index.map((x) => x.id), [id, peerId]);
  assert.equal(calls.filter((r) => r.table === "project_relationships").length, 1);
});

test("family members retain full match fields and malformed analysis values never reach React", async (t) => {
  scenario(t, ({ table, params }) => {
    if (table === "projects") return [{ id: params.get("id") === "eq." + id ? id : peerId, kind: "project",
      ...(params.get("select").includes("reuse") && { reuse: "Portable code" }) }];
    if (["lineage_family", "match_candidates"].includes(table)) return [{ id: peerId }];
    if (table === "project_analysis" && params.get("project_id") === "eq." + id)
      return [{ analysis: { inputs: "USB", outputs: { invalid: true } } }];
  });
  const { items } = await (await post({ path: "/build/" + id })).json();
  assert.equal(items.find((p) => p.id === peerId).reuse, "Portable code");
  assert.deepEqual(items.find((p) => p.id === id).analysis, { inputs: "USB" });
});

test("opening a conversation returns the updated unread state immediately", async (t) => {
  const calls = scenario(t, ({ table, params, method }) => {
    if (table === "conversation_members" && method === "GET") return [{ conversation_id: topicId, user: { username: "peer" } }];
    if (table === "notifications" && method === "GET") return [{ id: peerId, type: "message", link: "/messages/peer", actor: { username: "peer" }, read_at: null }];
    if (table === "messages" && params.has("conversation_id")) return [{ conversation_id: topicId, sender: { username: "peer" }, body: "hello" }];
  });
  const { events } = await (await post({ path: "/messages/peer" })).json();
  assert.equal(events.some((e) => e.kind === "notice" && !e.read), false);
  assert.equal(events.some((e) => e.kind === "message" && e.body === "hello"), true);
  assert.ok(calls.some((q) => q.table === "notifications" && q.method === "PATCH"));
});

test("profile edits retain a provider avatar and return current fields and memberships", async (t) => {
  const avatar = "https://avatars.githubusercontent.com/u/1";
  scenario(t, ({ table, method, body }) => {
    if (table === "profiles") {
      const row = { id, username: "fixture", avatar_url: avatar, communities: [], ...body };
      return method === "GET" ? [row] : row;
    }
    if (table === "community_memberships") return [{ community: "hardware" }];
  });
  const response = await post({ path: "/settings", action: "profile", profile: { avatar, bio: "Updated" } });
  assert.equal(response.status, 200);
  const { auth: { viewer } } = await response.json();
  assert.equal(viewer.avatar, avatar);
  assert.equal(viewer.bio, "Updated");
  assert.deepEqual(viewer.communities, ["hardware"]);
  const invalid = await post({ action: "profile", profile: { avatar: "https://example.org/untrusted" } });
  assert.equal(invalid.status, 400);
});

test("old avatar removal waits for the profile write and only removes owned storage files", async (t) => {
  const path = id + "/" + topicId + ".jpg";
  const avatar = prod.NEXT_PUBLIC_SUPABASE_URL + "/storage/v1/object/public/avatars/" + path;
  let fail = true;
  const calls = scenario(t, ({ table, method }) => {
    if (table === "profiles" && method === "GET") return [{ id, username: "fixture", avatar_url: avatar }];
    if (table === "profiles" && fail) return Response.json({ code: "23505" }, { status: 409 });
  });
  const remove = () => post({ path: "/settings", action: "profile", profile: { avatar: "" } });
  assert.equal((await remove()).status, 400);
  assert.ok(!calls.some((r) => r.method === "DELETE"));
  fail = false;
  assert.equal((await remove()).status, 200);
  assert.deepEqual(calls.filter((r) => r.method === "DELETE").map((r) => r.body.prefixes), [[path]]);
});

test("marking an upvote group read limits the update to its members", async (t) => {
  const calls = scenario(t);
  const read = (target) => post({ action: "read", path: "/notifications", target });
  assert.equal((await read([id, topicId])).status, 200);
  const patch = calls.find((r) => r.method === "PATCH");
  assert.equal(patch.params.get("id"), "in.(" + id + "," + topicId + ")");
  assert.equal((await read([])).status, 400);
  assert.equal((await read("bogus")).status, 400);
  assert.equal(calls.filter((q) => q.method === "PATCH").length, 1);
  assert.equal((await read()).status, 200);
});

test("stale tabs send idempotent reaction writes and avoid redundant checks", async (t) => {
  const calls = scenario(t, ({ table, method }) => {
    if (table === "projects" && method === "HEAD")
      return new Response(null, { headers: { "content-range": "*/1" } });
  });
  for (const kind of ["save", "vote"]) {
    const table = kind === "vote" ? "project_votes" : "bookmarks";
    for (const selected of [true, true, false, false]) {
      const result = await post({ action: "event", path: "/settings", kind, target: topicId, body: "", ref: "", selected });
      assert.equal(result.status, 200);
      const write = calls.at(calls.findLastIndex(c => c.table === table));
      assert.equal(write.method, selected ? "POST" : "DELETE");
      if (selected) assert.match(write.headers.get("prefer"), /resolution=ignore-duplicates/);
      else assert.equal(write.params.get("user_id"), "eq." + id);
    }
    assert.equal(calls.filter(c=>c.table===table).length,4);
  }
});

test("community feed does not fetch unused featured cards", async t => {
  const calls=scenario(t);
  for (const path of ["/software","/hardware"]) assert.equal((await post({path})).status,200);
  assert.ok(!calls.some(c=>c.table==="projects" && c.params.get("kind")==="eq.project"));
});

test("OAuth exchange, email confirmations, password recovery and expired returns", async t => {
  const { GET } = await import("../app/auth/callback/route.ts");
  const verified=[];
  callbackAuth = {
    exchangeCodeForSession: async code=>({error:code!=="valid"}),
    verifyOtp: async ({type,token_hash})=>{verified.push(type);return {error:token_hash!=="valid"}},
    getUser: async ()=>({data:{user:null}}),
  };
  t.after(()=>{callbackAuth=undefined});
  const origin="https://remade-test.invalid";
  async function check(query, expected) {
    const response=await GET({nextUrl:new URL("/auth/callback?"+query,origin)});
    assert.equal(response.headers.get("location"),origin+expected);
  }
  await check("code=valid&next=/collections","/collections");
  await check("code=expired","/login?error=expired");
  await check("error=denied","/login?error=oauth");
  await check("type=invalid&token_hash=valid","/login?error=invalid");
  for (const type of ["signup","email","email_change","magiclink","invite","recovery"]) {
    await check("type="+type+"&token_hash=valid&next=/settings", type==="recovery"?"/reset-password":"/settings");
  }
  assert.equal(verified.length,6);
  await check("type=email&token_hash=expired","/login?error=expired");
});

test("recommendations recheck published visibility, refresh edits and omit long fields", async t => {
  let version = 1, visible = true, reads = 0;
  const calls = scenario(t, ({table,params}) => {
    if (table !== "projects") return;
    if (params.has("id")) reads++;
    return visible ? [{
      id:peerId, owner_id:peerId, owner:{username:"peer"}, updated_at:String(version),
      title: version===1 ? "Raspberry Pi automated gardening" : "Piano tuner",
      community:"hardware",kind:"project",visibility:"published",readme:""
    }] : [];
  });
  const query = async () => (await post({recommend:{title:"Arduino irrigation"}})).json();
  const first = await query();
  assert.equal(first[0].id,peerId);
  assert.ok(!("readme" in first[0]));
  assert.deepEqual(await query(),first);
  assert.equal(reads,1);
  version++;
  assert.deepEqual(await query(),[]);
  assert.equal(reads,2);
  visible=false;
  assert.deepEqual(await (await post({recommend:{title:"Piano tuner"}})).json(),[]);
  assert.ok(calls.filter(r=>r.table==="projects").every(r=>r.params.get("visibility")==="eq.published" && r.params.get("kind")==="eq.project"));
});

test("a failing or missing sample lookup never takes a feed down", async (t) => {
  mock.method(console, "error", () => {});
  t.after(() => mock.restoreAll());
  const failures = [[503, "XX000"], [400, "PGRST200"], [404, "PGRST205"], [404, "42P01"]];
  for (const [status, code] of failures) {
    scenario(t, ({ table, params }) => {
      if (table === "sample_links") return Response.json({ code, message: "internal-test-detail" }, { status });
      if (table === "feed") return [{ id, total: 1 }];
      if (table === "projects" && params.has("id")) return [{ id, visibility: "published", kind: "project" }];
    });
    const response = await post({ path: "/" });
    assert.equal(response.status, 200, code);
    assert.deepEqual((await response.json()).items.map((x) => x.id), [id]);
  }
});

test("a failing lookup of saved samples never takes a signed-in page down", async (t) => {
  mock.method(console, "error", () => {});
  t.after(() => mock.restoreAll());
  const calls = scenario(t, ({ table }) => (table === "sample_bookmarks" ? Response.json({ code: "XX000", message: "internal-test-detail" }, { status: 503 }) : undefined));
  for (const path of ["/", "/profile/fixture", "/collections", "/settings"]) assert.equal((await post({ path })).status, 200, path);
  assert.equal(calls.filter((r) => r.table === "sample_bookmarks").length, 4, "asked once per page, without retries");
});

test("a repeated submission is recognised without putting its text in the address", async (t) => {
  const calls = scenario(t, ({ table }) => (table === "save_project" ? id : undefined));
  const item = { ...blank, title: "Project", summary: "\u4fee".repeat(5000), materials: "Fan", source: "Desk", original: "Cooler", use: "Vent" };
  assert.equal((await post({ action: "publish", item })).status, 200);
  const lookup = calls.find((r) => r.table === "projects" && r.params.has("created_at"));
  assert.ok(lookup.params.toString().length < 1000);
  assert.ok(calls.some((r) => r.table === "save_project"));
});
