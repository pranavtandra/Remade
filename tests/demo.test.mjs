// The demo content and its seed and cleanup scripts, against a temporary SQLite file and the real Supabase
// migrations on PGlite. No network and no app server. Run: npm run test:demo
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { dataset, isDemoId, EMAIL_DOMAIN } from "../demo/dataset.mjs";
import { cleanLocal, seedLocal } from "../demo/local.mjs";
import { checkTarget, cleanSupabase, projectOf, seedSupabase } from "../demo/supabase.mjs";
import { blank, parents, rankMatches } from "../app/model.ts";

const DAY = 86400000;
const NOW = Date.now();
const data = dataset(NOW);
const post = (key) => data.posts.find((p) => p.key === key).item;

test("content covers what the demo promises", () => {
  const items = data.posts.map((p) => p.item);
  assert.equal(items.filter((x) => x.community === "hardware").length, 20);
  assert.equal(items.filter((x) => x.community === "software").length, 20);
  assert.equal(new Set(items.map((x) => x.title)).size, 40);
  assert.equal(data.users.filter((u) => !u.voter).length, 25);
  const votes = data.posts.map((p) => p.votes);
  const between = (a, b) => votes.filter((v) => v >= a && v <= b).length;
  assert.ok(between(200, 800) >= 3 && between(40, 199) >= 8 && between(5, 39) >= 10 && between(0, 4) >= 2);
  assert.ok(new Set(data.comments.map((c) => c.post)).size >= 30);
  assert.ok(data.comments.filter((c) => c.parent).length >= 60);
  const roots = new Set(items.filter((x) => x.parent).map((x) => {
    while (x.parent) x = items.find((y) => y.id === x.parent);
    return x.id;
  }));
  assert.ok(roots.size >= 6, "remake families");
  assert.ok(items.filter((x) => /help|contributor|adoption|question/i.test(x.status)).length >= 10);
  assert.ok(items.filter((x) => !x.photos.length).length >= 4, "some posts have no image");
});

test("references, times and images are consistent", () => {
  assert.equal(JSON.stringify(dataset(NOW)), JSON.stringify(data), "deterministic");
  const all = [data.users, data.posts.map((p) => p.item), data.comments, data.votes, data.commentVotes, data.follows, data.interests].flat();
  assert.equal(new Set(all.map((x) => x.id)).size, all.length);
  assert.ok(all.every((x) => isDemoId(x.id) && /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/.test(x.id)));
  const byId = new Map([...data.posts.map((p) => p.item), ...data.comments].map((x) => [x.id, x]));
  for (const { item } of data.posts) {
    assert.ok(item.date > NOW - 90 * DAY && item.date < NOW);
    for (const p of parents(item)) assert.ok(byId.get(p).date < item.date, item.title);
    assert.equal(item.repo, "", "no invented repositories");
  }
  for (const c of data.comments) assert.ok(c.date > byId.get(c.parent || c.post).date && c.date < NOW);
  for (const v of data.votes) assert.ok(v.user !== byId.get(v.target).user && v.date <= NOW && v.date >= byId.get(v.target).date);
  const photos = data.posts.flatMap((p) => p.item.photos);
  assert.equal(new Set(photos).size, photos.length, "no image is used twice");
  for (const url of photos) assert.ok(existsSync("public" + url), url);
  for (const u of data.users.filter((u) => !u.voter)) assert.ok(existsSync(`public/avatars/${u.username}.webp`), u.username);
});

test("every project gets a match suggestion, and some cross communities", () => {
  const builds = data.posts.map((p) => p.item).filter((x) => !x.topic);
  for (const x of builds) assert.ok(rankMatches(x, builds, false).length, x.title);
  assert.ok(builds.filter((x) => rankMatches(x, builds, true).length).length >= 15);
});

const read = (file) => {
  const db = new DatabaseSync(file);
  const state = JSON.parse(String(db.prepare("select data from state where id=1").get().data));
  db.close();
  return state;
};

test("local: seeding twice adds nothing, cleaning leaves a member's own data", () => {
  const file = join(mkdtempSync(join(tmpdir(), "remade-demo-")), "demo.sqlite");
  seedLocal(file, NOW - DAY);
  const first = read(file);
  seedLocal(file, NOW);
  const second = read(file);
  assert.deepEqual([second.items.length, second.events.length, second.users.length], [first.items.length, first.events.length, first.users.length]);
  assert.equal(second.items.length, 40);

  // A visitor signs up, posts their own work, remakes a demo post, comments and votes.
  const db = new DatabaseSync(file);
  db.prepare("insert into accounts values('visitor','v@example.com','x')").run();
  const e = (id, kind, target, more = {}) => ({ id, user: "visitor", target, kind, body: "", ref: "", date: NOW, ...more });
  second.users.push("visitor");
  second.items.push({ ...blank, id: "own", user: "visitor", title: "Mine" }, { ...blank, id: "remix", user: "visitor", title: "Remix", parent: post("nas").id, extra: "own" });
  second.events.push(e("e1", "vote", post("nas").id), e("e2", "comment", post("nas").id), e("e3", "comment", "own"), e("e4", "save", "own"),
    { ...e("e5", "vote", "e2"), user: "someone" }, { ...e("e6", "vote", "own"), user: "someone" });
  db.prepare("update state set data=?").run(JSON.stringify(second));
  db.close();

  seedLocal(file, NOW);
  assert.ok(read(file).events.some((x) => x.id === "e2"), "seeding again keeps visitors' activity");
  assert.equal(cleanLocal(file).posts, 40);
  const left = read(file);
  assert.deepEqual(left.items.map((x) => [x.id, x.parent, x.extra]).sort(), [["own", "", ""], ["remix", "own", ""]]);
  assert.deepEqual(left.events.map((x) => x.id).sort(), ["e3", "e4", "e6"]);
  assert.deepEqual(left.users, ["visitor"]);
  assert.deepEqual(left.profiles, {});
  assert.equal(cleanLocal(file).posts, 0);

  const taken = new DatabaseSync(file);
  taken.prepare("insert into accounts values('Nettle','n@example.com','x')").run();
  taken.close();
  assert.throws(() => seedLocal(file), /existing accounts: Nettle/);
  assert.equal(read(file).items.length, 2);
});

async function database() {
  const db = new PGlite();
  await db.exec(readFileSync("tests/supabase-stubs.sql", "utf8"));
  for (const f of readdirSync("supabase/migrations").filter((f) => f >= "003").sort()) await db.exec(readFileSync("supabase/migrations/" + f, "utf8"));
  return { db, query: async (sql, params) => (await db.query(sql, params)).rows };
}
const tables = ["auth.users", "public.profiles", "public.projects", "public.project_images", "public.project_relationships", "public.comments", "public.project_votes", "public.comment_votes", "public.follows", "public.community_memberships", "public.task_interests", "public.notifications", "public.project_history"];
const counts = async (query) => Object.fromEntries(await Promise.all(tables.map(async (t) => [t, (await query(`select count(*)::int n from ${t}`))[0].n])));
const rules = (query) => query(`select 'policy' k, schemaname||tablename||policyname||coalesce(qual,'')||coalesce(with_check,'')||roles::text v from pg_policies
  union all select 'grant', table_schema||table_name||grantee||privilege_type from information_schema.role_table_grants where grantee in ('anon','authenticated') and table_schema in ('public','auth','remade_demo')
  union all select 'rls', relname||relrowsecurity::text from pg_class where relnamespace='public'::regnamespace and relkind='r'
  union all select 'trigger', tgname||tgenabled::text from pg_trigger where not tgisinternal order by 1,2`);

test("Supabase: seed, reseed and clean on the real schema", async () => {
  const { db, query } = await database();
  const empty = await counts(query);
  const before = await rules(query);
  await seedSupabase(query, { now: NOW - DAY });
  const first = await counts(query);
  assert.equal(first["public.projects"], 40);
  assert.equal(first["public.comments"], data.comments.length);
  assert.equal(first["public.project_votes"], data.votes.length);
  assert.equal(first["public.project_relationships"], data.posts.reduce((n, p) => n + parents(p.item).length, 0));
  assert.equal(first["public.notifications"], 0, "demo activity notifies nobody");

  // A real member joins the demo, then the demo is refreshed.
  const [{ id: visitor }] = await query("insert into auth.users (email, raw_user_meta_data) values ('v@example.com', $1) returning id", [{ username: "visitor" }]);
  const as = (sql, params) => db.transaction(async (tx) => {
    await tx.query("select set_config('role','authenticated',true), set_config('request.jwt.claim.sub',$1,true)", [visitor]);
    return (await tx.query(sql, params)).rows;
  });
  const nas = post("nas").id;
  await as("insert into public.project_votes (project_id, user_id) values ($1, $2)", [nas, visitor]);
  await as("insert into public.bookmarks (project_id, user_id) values ($1, $2)", [nas, visitor]);
  await as("insert into public.comments (project_id, author_id, body) values ($1, $2, 'Nice')", [nas, visitor]);
  const [{ id: own }] = await as("insert into public.projects (owner_id, community, title, summary) values ($1, 'hardware', 'Mine', 'Real') returning id", [visitor]);
  await as("insert into public.project_relationships (child_id, parent_id, kind) values ($1, $2, 'remade_from')", [own, nas]);
  await assert.rejects(as("update public.projects set title = 'x' where id = $1 returning id", [nas]).then((r) => assert.ok(r.length)));

  await seedSupabase(query, { now: NOW });
  const again = await counts(query);
  for (const t of tables) {
    const added = { "auth.users": 1, "public.profiles": 1, "public.projects": 1, "public.project_relationships": 1, "public.comments": 1, "public.project_votes": 1 }[t] || 0;
    assert.equal(again[t], first[t] + added, t);
  }
  assert.deepEqual(await rules(query), before, "policies, grants and triggers are untouched");

  for (const p of data.posts) {
    const [row] = await query("select vote_count, comment_count, published_at, accepted_comment_id from public.projects where id = $1", [p.item.id]);
    const extra = p.key === "nas" ? 1 : 0;
    assert.equal(row.vote_count, p.votes + extra, p.key);
    assert.equal(row.comment_count, data.comments.filter((c) => c.post === p.item.id).length + extra, p.key);
    assert.equal(+new Date(row.published_at), p.item.date);
    assert.equal(row.accepted_comment_id, p.accepted ?? null);
  }
  const [{ wrong }] = await query("select count(*)::int wrong from public.comments c join public.projects p on p.id = c.project_id where c.created_at <= p.published_at or c.edited_at is not null");
  assert.equal(wrong, 0);

  assert.deepEqual(await cleanSupabase(query), { posts: 40, users: data.users.length });
  const left = await counts(query);
  assert.deepEqual({ ...left }, { ...empty, "auth.users": 1, "public.profiles": 1, "public.projects": 1 });
  assert.equal((await query("select title from public.projects"))[0].title, "Mine");
  await assert.rejects(cleanSupabase(query), /not seeded/);
  await assert.rejects(seedSupabase(query), /already has 1 account/);
  assert.deepEqual(await counts(query), left);
  await db.close();
});

test("Supabase: refuses the wrong target", async () => {
  const ref = "abcdefghijklmnopqrst";
  const url = `postgresql://postgres:pw@db.${ref}.supabase.co:5432/postgres`;
  assert.equal(projectOf(url), ref);
  assert.equal(projectOf(`postgresql://postgres.${ref}:pw@aws-0-eu-west-1.pooler.supabase.com:5432/postgres`), ref);
  assert.equal(projectOf("postgresql://postgres:postgres@127.0.0.1:54322/postgres"), "local");
  assert.equal(projectOf("postgresql://u:p@db.example.com/x"), "");
  assert.equal(checkTarget({ env: { DEMO_DATABASE_URL: url }, project: ref }), ref);
  assert.throws(() => checkTarget({ env: {}, project: ref }), /DEMO_DATABASE_URL/);
  assert.throws(() => checkTarget({ env: { DATABASE_URL: url }, project: ref }), /DEMO_DATABASE_URL/);
  assert.throws(() => checkTarget({ env: { DEMO_DATABASE_URL: url } }), /--project/);
  for (const production of [{ NODE_ENV: "production" }, { VERCEL: "1" }])
    assert.throws(() => checkTarget({ env: { DEMO_DATABASE_URL: url, ...production }, project: ref }), /production/);
  const { db, query } = await database();
  await assert.rejects(seedSupabase(query, { ref, appRefs: [ref] }), /app is configured/);
  assert.equal((await counts(query))["auth.users"], 0);
  await db.close();
  assert.ok(data.users.every((u) => u.email.endsWith("@" + EMAIL_DOMAIN)));
});
