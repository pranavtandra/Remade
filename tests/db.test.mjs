// Database security and behaviour tests for the Supabase migrations, run on PGlite (Postgres in WASM).
// Each test acts as a real Postgres role (anon / authenticated) with auth.uid() set, so RLS policies,
// column grants and triggers are exercised exactly as Supabase's Data API would exercise them.
// Run: npm run test:db
import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";

const db = new PGlite();
await db.exec(readFileSync(new URL("./supabase-stubs.sql", import.meta.url), "utf8"));
const dir = new URL("../supabase/migrations/", import.meta.url);
for (const f of readdirSync(dir).filter((f) => f >= "003").sort()) await db.exec(readFileSync(new URL(f, dir), "utf8"));

/** Run fn as a role. uid null = anonymous visitor. Changes are committed unless fn throws. */
async function as(uid, fn) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('role', $1, true), set_config('request.jwt.claim.sub', $2, true)`, [uid ? "authenticated" : "anon", uid || ""]);
    return fn({ q: async (sql, params) => (await tx.query(sql, params)).rows, one: async (sql, params) => (await tx.query(sql, params)).rows[0] });
  });
}
const admin = async (sql, params) => (await db.query(sql, params)).rows;
async function signUp(email, meta = {}, app = {}) {
  const [u] = await admin(`insert into auth.users (email, raw_user_meta_data, raw_app_meta_data) values ($1, $2, $3) returning id`, [email, meta, app]);
  return u.id;
}
const denied = (p) => assert.rejects(p);

const alice = await signUp("alice@example.com", { username: "Alice", display_name: "Alice A" });
const bob = await signUp("bob@example.com", { username: "bob_builds" });
const carol = await signUp("carol@example.com", { user_name: "carol-gh", name: "Carol" }, { provider: "github" });

const hardware = (over = {}) => ({ community: "hardware", title: "Fan cooler", summary: "A desk fan from a laptop fan", materials: "Laptop fan, Wood", source: "Old laptop", original_purpose: "Cooling", new_purpose: "Desk fan", status: "Completed", ...over });
const save = (u, p, parents = [], images = []) => as(u, ({ one }) => one(`select public.save_project($1, $2::uuid[], 'remade_from', $3) as id`, [p, parents, JSON.stringify(images)])).then((r) => r.id);

test("profiles are created for email and OAuth sign-ups", async () => {
  const rows = await admin(`select id, username, username_confirmed, display_name, github_username from public.profiles order by created_at`);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.find((r) => r.id === alice), { id: alice, username: "Alice", username_confirmed: true, display_name: "Alice A", github_username: "" });
  const c = rows.find((r) => r.id === carol);
  assert.equal(c.username, "carol-gh");
  assert.equal(c.username_confirmed, false, "provider names are confirmed during onboarding");
  assert.equal(c.github_username, "carol-gh");
  assert.equal((await admin(`select count(*)::int n from public.user_preferences`))[0].n, 3);
});

test("usernames are unique case-insensitively, reserved names fall back", async () => {
  const dup = await signUp("dup@example.com", { username: "alice" });
  const res = await signUp("res@example.com", { username: "admin" });
  const [d] = await admin(`select username, username_confirmed from public.profiles where id = $1`, [dup]);
  const [r] = await admin(`select username from public.profiles where id = $1`, [res]);
  assert.match(d.username, /^maker_/);
  assert.equal(d.username_confirmed, false);
  assert.match(r.username, /^maker_/);
  assert.equal((await as(null, ({ one }) => one(`select public.username_available('ALICE') ok`))).ok, false);
  assert.equal((await as(null, ({ one }) => one(`select public.username_available('newmaker') ok`))).ok, true);
  await denied(as(dup, ({ q }) => q(`update public.profiles set username = 'ALICE' where id = $1`, [dup])));
  await denied(as(dup, ({ q }) => q(`update public.profiles set username = 'support' where id = $1`, [dup])));
});

test("profiles: public read without email; only the owner edits; id cannot change", async () => {
  const rows = await as(null, ({ q }) => q(`select * from public.profiles`));
  assert.ok(rows.length >= 3);
  assert.ok(!("email" in rows[0]));
  await as(bob, ({ q }) => q(`update public.profiles set bio = 'hacked' where id = $1`, [alice]));
  assert.equal((await admin(`select bio from public.profiles where id = $1`, [alice]))[0].bio, "");
  await denied(as(bob, ({ q }) => q(`update public.profiles set id = $1 where id = $2`, [alice, bob])));
  await denied(as(null, ({ q }) => q(`update public.profiles set bio = 'x'`)));
  await denied(as(bob, ({ q }) => q(`insert into public.profiles (id, username) values (gen_random_uuid(), 'ghost')`)));
});

let pub, draft;
test("projects: publish, drafts stay private, ownership cannot be reassigned", async () => {
  pub = await save(alice, hardware({ kg: 2.5, weight_basis: "Measured" }), [], [{ url: "https://x.supabase.co/storage/v1/object/public/project-images/" + alice + "/a.jpg", path: alice + "/a.jpg" }]);
  draft = await save(alice, hardware({ title: "Secret draft", visibility: "draft" }));
  const anonSees = await as(null, ({ q }) => q(`select id, title, tags from public.projects`));
  assert.deepEqual(anonSees.map((r) => r.id), [pub]);
  assert.deepEqual(anonSees[0].tags, ["Laptop fan", "Wood"]);
  assert.equal((await as(bob, ({ q }) => q(`select id from public.projects where id = $1`, [draft]))).length, 0, "another user cannot read a draft");
  assert.equal((await as(alice, ({ q }) => q(`select id from public.projects where id = $1`, [draft]))).length, 1);
  // Feeds never include drafts, even for their owner.
  const feed = await as(alice, ({ q }) => q(`select id from public.feed(null, false, 'New')`));
  assert.deepEqual(feed.map((r) => r.id), [pub]);
  // Bob cannot edit or delete Alice's project.
  await denied(save(bob, { ...hardware({ title: "Mine now" }), id: pub }));
  await as(bob, ({ q }) => q(`delete from public.projects where id = $1`, [pub]));
  assert.equal((await admin(`select title from public.projects where id = $1`, [pub]))[0].title, "Fan cooler");
  // Alice cannot hand her project to Bob, inflate counters or set a maintainer.
  await denied(as(alice, ({ q }) => q(`update public.projects set owner_id = $1 where id = $2`, [bob, pub])));
  await denied(as(alice, ({ q }) => q(`update public.projects set vote_count = 999 where id = $1`, [pub])));
  await denied(as(alice, ({ q }) => q(`update public.projects set maintainer_id = $1 where id = $2`, [bob, pub])));
  await denied(as(alice, ({ q }) => q(`update public.projects set community = 'software' where id = $1`, [pub])));
  // Impersonation: creating a project for someone else is rejected.
  await denied(as(bob, ({ q }) => q(`insert into public.projects (owner_id, community, title, summary) values ($1, 'hardware', 't', 's')`, [alice])));
  await denied(as(null, ({ q }) => q(`insert into public.projects (owner_id, community, title, summary) values ($1, 'hardware', 't', 's')`, [alice])));
  // Editing records history; images are replaced in order.
  await save(alice, { ...hardware({ title: "Fan cooler v2" }), id: pub }, [], []);
  const hist = await as(null, ({ q }) => q(`select body from public.project_history where project_id = $1`, [pub]));
  assert.equal(hist.length, 1);
  assert.equal((await admin(`select count(*)::int n from public.project_images where project_id = $1`, [pub]))[0].n, 0);
});

test("images must point into the uploader's own storage folder", async () => {
  await denied(save(bob, hardware(), [], [{ url: "https://x/y.jpg", path: alice + "/stolen.jpg" }]));
  await denied(save(bob, hardware(), [], [{ url: "javascript:alert(1)" }]));
});

test("votes: one per user, counts by trigger, cannot vote as someone else", async () => {
  await as(bob, ({ q }) => q(`insert into public.project_votes (project_id) values ($1)`, [pub]));
  await denied(as(bob, ({ q }) => q(`insert into public.project_votes (project_id) values ($1)`, [pub])));
  await denied(as(bob, ({ q }) => q(`insert into public.project_votes (project_id, user_id) values ($1, $2)`, [pub, carol])));
  await denied(as(bob, ({ q }) => q(`insert into public.project_votes (project_id) values ($1)`, [draft])));
  await as(carol, ({ q }) => q(`delete from public.project_votes where project_id = $1 and user_id = $2`, [pub, bob]));
  assert.equal((await admin(`select vote_count from public.projects where id = $1`, [pub]))[0].vote_count, 1);
  const n = await admin(`select type, body from public.notifications where recipient_id = $1`, [alice]);
  assert.deepEqual(n, [{ type: "upvoted", body: "upvoted Fan cooler v2" }]);
  await as(bob, ({ q }) => q(`delete from public.project_votes where project_id = $1`, [pub]));
  assert.equal((await admin(`select vote_count from public.projects where id = $1`, [pub]))[0].vote_count, 0);
});

test("bookmarks and inventory are private", async () => {
  await as(bob, ({ q }) => q(`insert into public.bookmarks (project_id) values ($1)`, [pub]));
  await as(bob, ({ q }) => q(`insert into public.inventory_items (name, quantity) values ('Two laptop fans', 2)`));
  for (const who of [alice, null]) {
    const rows = (sql) => as(who, ({ q }) => q(sql)).catch(() => []);
    assert.equal((await rows(`select * from public.bookmarks`)).length, 0);
    assert.equal((await rows(`select * from public.inventory_items`)).length, 0);
    assert.equal((await rows(`select * from public.inventory_uses`)).length, 0);
  }
  assert.equal((await as(bob, ({ q }) => q(`select * from public.bookmarks`))).length, 1);
  await denied(as(alice, ({ q }) => q(`insert into public.bookmarks (user_id, project_id) values ($1, $2)`, [bob, pub])));
});

let comment;
test("comments: threads stay within a project; authors edit; deletion is soft; accepted answer by creator only", async () => {
  comment = (await as(bob, ({ one }) => one(`insert into public.comments (project_id, body) values ($1, 'Nice! @Alice @carol-gh') returning id`, [pub]))).id;
  const other = await save(carol, hardware({ title: "Carol build" }));
  await denied(as(alice, ({ q }) => q(`insert into public.comments (project_id, parent_id, body) values ($1, $2, 'cross')`, [other, comment])));
  const reply = (await as(alice, ({ one }) => one(`insert into public.comments (project_id, parent_id, body) values ($1, $2, 'Thanks') returning id`, [pub, comment]))).id;
  await denied(as(alice, ({ q }) => q(`insert into public.comments (project_id, author_id, body) values ($1, $2, 'as bob')`, [pub, bob])));
  await denied(as(null, ({ q }) => q(`insert into public.comments (project_id, body) values ($1, 'anon')`, [pub])));
  await denied(as(bob, ({ q }) => q(`insert into public.comments (project_id, body) values ($1, 'on draft')`, [draft])));
  await as(alice, ({ q }) => q(`update public.comments set body = 'edited by alice' where id = $1`, [comment]));
  assert.equal((await admin(`select body from public.comments where id = $1`, [comment]))[0].body, "Nice! @Alice @carol-gh");
  await as(alice, ({ q }) => q(`update public.comments set deleted_at = now() where id = $1`, [reply]));
  const [r] = await admin(`select body, deleted_at from public.comments where id = $1`, [reply]);
  assert.equal(r.body, "");
  assert.ok(r.deleted_at);
  await as(bob, ({ q }) => q(`update public.projects set accepted_comment_id = $1 where id = $2`, [comment, pub]));
  assert.equal((await admin(`select accepted_comment_id from public.projects where id = $1`, [pub]))[0].accepted_comment_id, null, "RLS hides the row from non-editors");
  await as(alice, ({ q }) => q(`update public.projects set accepted_comment_id = $1 where id = $2`, [comment, pub]));
  const kinds = (await admin(`select recipient_id, type from public.notifications order by created_at`)).map((n) => n.type + ":" + (n.recipient_id === alice ? "alice" : n.recipient_id === bob ? "bob" : "carol"));
  assert.ok(kinds.includes("commented:alice"));
  assert.ok(kinds.includes("mentioned:carol"));
  assert.ok(!kinds.includes("mentioned:alice"), "the creator is told once, not also as a mention");
  assert.ok(kinds.includes("replied:bob"), "the parent comment author is told about replies");
  assert.ok(kinds.includes("accepted:bob"));
  // Comment votes
  await as(carol, ({ q }) => q(`insert into public.comment_votes (comment_id) values ($1)`, [comment]));
  assert.equal((await admin(`select vote_count from public.comments where id = $1`, [comment]))[0].vote_count, 1);
});

test("notifications cannot be forged or read by others", async () => {
  await denied(as(bob, ({ q }) => q(`insert into public.notifications (recipient_id, actor_id, type, body) values ($1, $2, 'followed', 'x')`, [alice, bob])));
  await denied(as(bob, ({ q }) => q(`select public.notify($1, $2, 'followed', 'x', '/')`, [alice, bob])));
  assert.equal((await as(bob, ({ q }) => q(`select * from public.notifications where recipient_id = $1`, [alice]))).length, 0);
  await as(bob, ({ q }) => q(`update public.notifications set read_at = now() where recipient_id = $1`, [alice]));
  assert.equal((await admin(`select count(*)::int n from public.notifications where recipient_id = $1 and read_at is not null`, [alice]))[0].n, 0);
  await as(alice, ({ q }) => q(`update public.notifications set read_at = now()`));
  assert.equal((await admin(`select count(*)::int n from public.notifications where recipient_id = $1 and read_at is null`, [alice]))[0].n, 0);
});

test("preferences and blocks silence notifications", async () => {
  await as(alice, ({ q }) => q(`update public.user_preferences set muted_notification_types = '{followed}' where user_id = $1`, [alice]));
    await as(bob, ({ q }) => q(`insert into public.follows (follower_id, followee_id) values ($1, $2)`, [bob, alice]));
  assert.equal((await admin(`select count(*)::int n from public.notifications where recipient_id = $1 and type = 'followed'`, [alice]))[0].n, 0);
  await denied(as(bob, ({ q }) => q(`insert into public.follows (follower_id, followee_id) values ($1, $1)`, [bob])));
  await denied(as(bob, ({ q }) => q(`insert into public.follows (follower_id, followee_id) values ($1, $2)`, [carol, alice])));
  assert.equal((await as(null, ({ q }) => q(`select * from public.follows`))).length, 1, "follows are public");
});

test("lineage: remakes need permission, no self or cycles, family query", async () => {
  const remake = await save(bob, hardware({ title: "Twin fan", relationship: "Remade from" }), [pub]);
  const combo = await save(carol, hardware({ title: "Combo" }), [pub, remake]);
  assert.equal((await admin(`select kind from public.project_relationships where child_id = $1 order by position`, [combo])).map((r) => r.kind).join(), "combined_from,combined_from");
  await denied(as(alice, ({ q }) => q(`insert into public.project_relationships (child_id, parent_id, kind) values ($1, $2, 'inspired_by')`, [pub, combo])));
  await denied(as(alice, ({ q }) => q(`insert into public.project_relationships (child_id, parent_id, kind) values ($1, $1, 'inspired_by')`, [pub])));
  await denied(as(bob, ({ q }) => q(`insert into public.project_relationships (child_id, parent_id, kind) values ($1, $2, 'inspired_by')`, [pub, remake])), "only the creator records sources");
  const closed = await save(alice, hardware({ title: "Closed", license: "No remakes" }));
  await denied(save(bob, hardware({ title: "Copy" }), [closed]));
  await denied(save(bob, hardware({ title: "From draft" }), [draft]));
  const fam = await as(null, ({ q }) => q(`select id from public.project_family($1)`, [combo]));
  assert.equal(fam.length, 3);
  const [{ n }] = await as(null, ({ q }) => q(`select public.remake_count($1)::int n`, [pub]));
  assert.equal(n, 2);
  assert.ok((await admin(`select body from public.notifications where recipient_id = $1 and type = 'remade'`, [alice])).length >= 1);
});

test("messages: members only, no duplicate conversations, blocks respected", async () => {
  const c1 = (await as(bob, ({ one }) => one(`select public.start_direct_conversation($1) id`, [alice]))).id;
  const c2 = (await as(alice, ({ one }) => one(`select public.start_direct_conversation($1) id`, [bob]))).id;
  assert.equal(c1, c2);
  await as(bob, ({ q }) => q(`insert into public.messages (conversation_id, body, project_id) values ($1, 'Hi Alice', $2)`, [c1, pub]));
  assert.equal((await as(carol, ({ q }) => q(`select * from public.messages`))).length, 0);
  assert.equal((await as(carol, ({ q }) => q(`select * from public.conversations`))).length, 0);
  await denied(as(null, ({ q }) => q(`select * from public.messages`)));
  await denied(as(carol, ({ q }) => q(`insert into public.messages (conversation_id, body) values ($1, 'intrude')`, [c1])));
  await denied(as(carol, ({ q }) => q(`insert into public.messages (conversation_id, sender_id, body) values ($1, $2, 'spoof')`, [c1, bob])));
  assert.equal((await as(alice, ({ q }) => q(`select body from public.messages`))).length, 1);
  await as(alice, ({ q }) => q(`insert into public.user_blocks (user_id, target_id) values ($1, $2)`, [alice, bob]));
  await denied(as(bob, ({ q }) => q(`insert into public.messages (conversation_id, body) values ($1, 'still there?')`, [c1])));
  await denied(as(bob, ({ q }) => q(`select public.start_direct_conversation($1)`, [alice])));
  assert.equal((await as(bob, ({ q }) => q(`select * from public.user_blocks`))).length, 0, "block lists are private");
  await as(alice, ({ q }) => q(`delete from public.user_blocks where target_id = $1`, [bob]));
});

test("adoption: request, decide by creator only, resume by maintainer", async () => {
  const sw = await save(alice, { community: "software", title: "Old CLI", summary: "Abandoned tool", reuse: "A parser and test suite to reuse.", status: "Open for Adoption", license: "MIT", tasks: "Write docs\nFix CI" });
  await denied(as(alice, ({ q }) => q(`insert into public.adoption_requests (project_id, body) values ($1, 'I would like to adopt my own')`, [sw])));
  const req = (await as(bob, ({ one }) => one(`insert into public.adoption_requests (project_id, body) values ($1, 'I maintain similar tools and can help') returning id`, [sw]))).id;
  await denied(as(bob, ({ q }) => q(`insert into public.adoption_requests (project_id, body) values ($1, 'second pending request here')`, [sw])));
  assert.equal((await as(carol, ({ q }) => q(`select * from public.adoption_requests`))).length, 0);
  await denied(as(bob, ({ q }) => q(`select public.decide_adoption($1, true)`, [req])));
  await as(alice, ({ q }) => q(`select public.decide_adoption($1, true)`, [req]));
  const [p] = await admin(`select maintainer_id, status from public.projects where id = $1`, [sw]);
  assert.equal(p.maintainer_id, bob);
  assert.equal(p.status, "Work in Progress");
  await denied(as(carol, ({ q }) => q(`select public.resume_adoption($1)`, [sw])));
  await as(bob, ({ q }) => q(`select public.resume_adoption($1)`, [sw]));
  assert.equal((await admin(`select status from public.projects where id = $1`, [sw]))[0].status, "Revived");
  // The maintainer can edit documentation but not take ownership.
  await save(bob, { community: "software", title: "Old CLI", summary: "Maintained again", reuse: "A parser and test suite to reuse.", status: "Revived", license: "MIT", tasks: "Write docs\nFix CI", id: sw });
  await denied(as(bob, ({ q }) => q(`update public.projects set owner_id = $1 where id = $2`, [bob, sw])));
  // Task interest validates the task and notifies the creator.
  await denied(as(carol, ({ q }) => q(`insert into public.task_interests (project_id, task) values ($1, 'Not a task')`, [sw])));
  await as(carol, ({ q }) => q(`insert into public.task_interests (project_id, task) values ($1, 'Fix CI')`, [sw]));
});

test("inventory uses only against own completed hardware, within quantity", async () => {
  const item = (await as(bob, ({ one }) => one(`select id from public.inventory_items limit 1`))).id;
  const build = await save(bob, hardware({ title: "Bob build" }));
  await as(bob, ({ q }) => q(`insert into public.inventory_uses (item_id, project_id, quantity) values ($1, $2, 2)`, [item, build]));
  const other = await save(bob, hardware({ title: "Bob build 2" }));
  await denied(as(bob, ({ q }) => q(`insert into public.inventory_uses (item_id, project_id, quantity) values ($1, $2, 1)`, [item, other])));
  await denied(as(bob, ({ q }) => q(`insert into public.inventory_uses (item_id, project_id, quantity) values ($1, $2, 1)`, [item, pub])));
  await denied(as(alice, ({ q }) => q(`insert into public.inventory_uses (item_id, project_id, quantity) values ($1, $2, 1)`, [item, pub])));
});

test("storage: members write only inside their own folder", async () => {
  await as(bob, ({ q }) => q(`insert into storage.objects (bucket_id, name) values ('project-images', $1)`, [bob + "/ok.jpg"]));
  await denied(as(bob, ({ q }) => q(`insert into storage.objects (bucket_id, name) values ('project-images', $1)`, [alice + "/evil.jpg"])));
  await denied(as(bob, ({ q }) => q(`insert into storage.objects (bucket_id, name) values ('avatars', 'evil.jpg')`)));
  await denied(as(null, ({ q }) => q(`insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [alice + "/a.jpg"])));
  await as(alice, ({ q }) => q(`delete from storage.objects where name = $1`, [bob + "/ok.jpg"]));
  assert.equal((await admin(`select count(*)::int n from storage.objects`))[0].n, 1);
});

test("moderation: reports are private, moderators are server-managed", async () => {
  await as(bob, ({ q }) => q(`insert into public.reports (target_type, target_id, reason) values ('project', $1, 'Spam')`, [pub]));
  await denied(as(bob, ({ q }) => q(`insert into public.reports (target_type, target_id, reason) values ('project', $1, 'Because')`, [pub])));
  assert.equal((await as(alice, ({ q }) => q(`select * from public.reports`))).length, 0);
  await denied(as(alice, ({ q }) => q(`insert into public.moderators (user_id) values ($1)`, [alice])));
  await admin(`insert into public.moderators (user_id) values ($1)`, [carol]);
  assert.equal((await as(carol, ({ q }) => q(`select * from public.reports`))).length, 1);
  await as(carol, ({ q }) => q(`update public.reports set status = 'resolved', resolved_at = now()`));
  await as(bob, ({ q }) => q(`update public.reports set status = 'dismissed'`));
  assert.equal((await admin(`select status from public.reports`))[0].status, "resolved");
});

test("feed: sorts, search, tags and needs-help", async () => {
  const q = (args) => as(null, ({ q }) => q(`select id, total from public.feed(${args})`));
  const all = await q(`null, false, 'Hot'`);
  assert.ok(all.length >= 5);
  assert.equal(Number(all[0].total), all.length);
  const search = await as(null, ({ q }) => q(`select p.title from public.feed(null, false, 'New', 0, null, 'combo') f join public.projects p using (id)`));
  assert.deepEqual(search.map((r) => r.title), ["Combo"]);
  const tagged = await q(`null, false, 'New', 0, null, null, 'wood'`);
  assert.ok(tagged.length >= 3);
  const sw = await q(`'software', true, 'Needs help'`);
  assert.equal(sw.length, 1);
  const tags = await as(null, ({ q }) => q(`select * from public.popular_tags('hardware', 3)`));
  assert.equal(tags[0].tag, "Laptop fan");
  const cand = await as(null, ({ q }) => q(`select id from public.match_candidates($1, 10)`, [pub]));
  assert.ok(cand.length >= 3 && !cand.some((r) => r.id === pub));
  // SQL wildcards in search are literal.
  assert.equal((await q(`null, false, 'New', 0, null, '%'`)).length, 0);
});

test("trending_topics: ranks published project tags per range, visible to visitors", async () => {
  const rows = await as(null, ({ q }) => q(`select days, tag, uses::int from public.trending_topics('hardware', 3)`));
  const ranges = [...new Set(rows.map((r) => r.days))].sort((a, b) => a - b);
  assert.deepEqual(ranges, [0, 1, 7, 30], "every range is returned in one call");
  const all = rows.filter((r) => r.days === 0);
  assert.ok(all.length <= 3);
  assert.equal(all[0].tag, "Laptop fan");
  for (let i = 1; i < all.length; i++) assert.ok(all[i - 1].uses >= all[i].uses, "ranked by uses");
  // Back-dating a project moves it out of the short ranges but keeps it in All time.
  const old = await save(alice, hardware({ title: "Old radio", materials: "Radio chassis" }));
  await admin(`update public.projects set published_at = now() - interval '40 days' where id = $1`, [old]);
  const tag = await as(null, ({ q }) => q(`select days from public.trending_topics(null, 50) where tag = 'Radio chassis'`));
  assert.deepEqual(tag.map((r) => r.days), [0]);
  // Drafts never count.
  await save(alice, hardware({ title: "Draft lamp", materials: "Secret lamp", visibility: "draft" }));
  assert.equal((await as(null, ({ q }) => q(`select 1 from public.trending_topics(null, 50) where tag = 'Secret lamp'`))).length, 0);
});

test("server write paths: profile onboarding, preference update, analysis, maintainer image re-save", async () => {
  // Onboarding fields the /api profile action writes.
  await as(carol, ({ q }) => q(`update public.profiles set username = 'carol_makes', username_confirmed = true, onboarded = true, interests = '{Robotics}', communities = '{hardware}' where id = $1`, [carol]));
  const [c] = await admin(`select username, username_confirmed, onboarded from public.profiles where id = $1`, [carol]);
  assert.deepEqual(c, { username: "carol_makes", username_confirmed: true, onboarded: true });
  // Preferences are changed with UPDATE; an upsert that rewrites user_id is refused by the column grant.
  await as(carol, ({ q }) => q(`update public.user_preferences set muted_notification_types = '{upvoted}' where user_id = $1`, [carol]));
  await denied(as(carol, ({ q }) => q(`insert into public.user_preferences (user_id, muted_notification_types) values ($1, '{}') on conflict (user_id) do update set user_id = excluded.user_id`, [carol])));
  // Analysis: creator inserts, then updates without touching project_id; others cannot.
  const id = await save(carol, hardware({ title: "Robot arm" }));
  await as(carol, ({ q }) => q(`insert into public.project_analysis (project_id, analysis, model) values ($1, '{"a":"b"}', 'm')`, [id]));
  await as(carol, ({ q }) => q(`update public.project_analysis set analysis = '{"a":"c"}', updated_at = now() where project_id = $1`, [id]));
  const other = await save(carol, hardware({ title: "Robot gripper" }));
  await denied(as(bob, ({ q }) => q(`insert into public.project_analysis (project_id, analysis, model) values ($1, '{}', 'm')`, [other])));
  const changed = await as(bob, ({ q }) => q(`update public.project_analysis set analysis = '{}' where project_id = $1 returning 1`, [id]));
  assert.equal(changed.length, 0, "other members cannot overwrite analysis");
});

test("review fixes: creator-only terms, draft remake notice, hidden sources, moderator limits", async () => {
  // An adopted maintainer edits documentation but cannot unpublish, re-license or change permission.
  const sw = await save(alice, { community: "software", title: "Tiny DB", summary: "Old key-value store", reuse: "Storage engine and tests to reuse.", status: "Open for Adoption", license: "MIT" });
  const req = (await as(bob, ({ one }) => one(`insert into public.adoption_requests (project_id, body) values ($1, 'I can maintain this store for you') returning id`, [sw]))).id;
  await as(alice, ({ q }) => q(`select public.decide_adoption($1, true)`, [req]));
  await as(bob, ({ q }) => q(`update public.projects set summary = 'Maintained' where id = $1`, [sw]));
  for (const change of [`visibility = 'draft'`, `license = 'No remakes'`, `permission = 'Ask first'`])
    await denied(as(bob, ({ q }) => q(`update public.projects set ${change} where id = $1`, [sw])));
  const [after] = await admin(`select visibility, license, permission, summary from public.projects where id = $1`, [sw]);
  assert.deepEqual(after, { visibility: "published", license: "MIT", permission: "Allowed", summary: "Maintained" });
  await as(alice, ({ q }) => q(`update public.projects set license = 'Apache-2.0' where id = $1`, [sw]));

  // A remake saved as a draft notifies the source's creator once it is published.
  const parent = await save(alice, hardware({ title: "Lamp base" }));
  const before = (await admin(`select count(*)::int n from public.notifications where recipient_id = $1 and type = 'remade'`, [alice]))[0].n;
  const remake = await save(bob, hardware({ title: "Lamp remix", visibility: "draft" }), [parent]);
  assert.equal((await admin(`select count(*)::int n from public.notifications where recipient_id = $1 and type = 'remade'`, [alice]))[0].n, before, "drafts notify nobody");
  await save(bob, hardware({ title: "Lamp remix", visibility: "published", id: remake }));
  const notes = await admin(`select body, link from public.notifications where recipient_id = $1 and type = 'remade' and link = $2`, [alice, "/build/" + remake]);
  assert.equal(notes.length, 1);
  assert.equal(notes[0].body, "remade Lamp base");
  // Toggling back to draft and republishing does not notify again.
  for (let i = 0; i < 2; i++) {
    await as(bob, ({ q }) => q(`update public.projects set visibility = 'draft' where id = $1`, [remake]));
    await as(bob, ({ q }) => q(`update public.projects set visibility = 'published' where id = $1`, [remake]));
  }
  assert.equal((await admin(`select count(*)::int n from public.notifications where recipient_id = $1 and type = 'remade' and link = $2`, [alice, "/build/" + remake]))[0].n, 1);
  // A remake published straight away notifies exactly once.
  const direct = await save(bob, hardware({ title: "Lamp direct" }), [parent]);
  assert.equal((await admin(`select count(*)::int n from public.notifications where recipient_id = $1 and type = 'remade' and link = $2`, [alice, "/build/" + direct]))[0].n, 1);

  // A source that is unpublished is hidden from lineage rows, even by id.
  await admin(`update public.projects set visibility = 'draft' where id = $1`, [parent]);
  assert.equal((await as(null, ({ q }) => q(`select parent_id from public.project_relationships where child_id = $1`, [remake]))).length, 0);
  assert.equal((await as(alice, ({ q }) => q(`select parent_id from public.project_relationships where child_id = $1`, [remake]))).length, 1, "the source's creator still sees it");

  // Moderators (carol) may remove a comment but not rewrite it.
  const c = (await as(bob, ({ one }) => one(`insert into public.comments (project_id, author_id, body) values ($1, $2, 'Original words') returning id`, [sw, bob]))).id;
  await denied(as(carol, ({ q }) => q(`update public.comments set body = 'Rewritten' where id = $1`, [c])));
  assert.equal((await admin(`select body from public.comments where id = $1`, [c]))[0].body, "Original words");
  await as(bob, ({ q }) => q(`update public.comments set body = 'Edited words' where id = $1`, [c]));
  assert.equal((await admin(`select body from public.comments where id = $1`, [c]))[0].body, "Edited words", "the author can edit");
  await as(carol, ({ q }) => q(`update public.comments set deleted_at = now() where id = $1`, [c]));
  assert.equal((await admin(`select body from public.comments where id = $1`, [c]))[0].body, "");
});

test("grants: anon cannot write anything; RLS is on for every public table", async () => {
  const off = await admin(`select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`);
  assert.deepEqual(off.map((r) => r.relname), []);
  const writes = await admin(`select table_name, privilege_type from information_schema.role_table_grants
    where grantee = 'anon' and table_schema = 'public' and privilege_type <> 'SELECT'`);
  assert.deepEqual(writes, []);
  const definerCallable = await admin(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')`);
  assert.deepEqual(definerCallable, []);
  // Signed-in members cannot create notifications directly either.
  for (const fn of ["public.notify(uuid,uuid,text,text,text,text,uuid)", "public.notify_remade(public.projects,uuid,text)"]) {
    const [{ ok }] = await admin(`select has_function_privilege('authenticated', $1::regprocedure, 'execute') ok`, [fn]);
    assert.equal(ok, false, fn);
  }
});

test("soft-deleting an accepted answer reopens the question and preserves replies", async () => {
  const id = await save(alice, hardware({ kind: "discussion", status: "Question" }));
  const answer = (await as(bob, ({ one }) => one("insert into public.comments (project_id, body) values ($1,'Answer') returning id", [id]))).id;
  await as(alice, async ({ q }) => {
    await q("insert into public.comments (project_id, parent_id, body) values ($1,$2,'Thanks')", [id, answer]);
    await q("update public.projects set accepted_comment_id = $2 where id = $1", [id, answer]);
  });
  await as(bob, ({ q }) => q("update public.comments set deleted_at = now() where id = $1", [answer]));
  await as(null, async ({ one }) => {
    assert.equal((await one("select accepted_comment_id from public.projects where id = $1", [id])).accepted_comment_id, null);
    assert.equal((await one("select body from public.comments where parent_id = $1", [answer])).body, "Thanks");
  });
  await denied(as(alice, ({ q }) => q("update public.projects set accepted_comment_id = $2 where id = $1", [id, answer])));
});

test("saved post deletion clears saved state, vote, thread, and dangling notifications", async () => {
  const id = await save(alice, hardware());
  await as(bob, async ({ q }) => {
    for (const table of ["bookmarks", "project_votes"]) await q("insert into public." + table + " (project_id) values ($1)", [id]);
    await q("insert into public.comments (project_id, body) values ($1,'Helpful')", [id]);
  });
  const notices = () => as(alice, ({ q }) => q("select id from public.notifications where public.thread_key(link)=$1", ["/build/" + id]));
  assert.equal((await notices()).length, 2);
  await as(alice, ({ q }) => q("delete from public.projects where id = $1", [id]));
  for (const table of ["bookmarks", "project_votes", "comments"]) assert.deepEqual(await admin("select * from public." + table + " where project_id = $1", [id]), []);
  assert.deepEqual(await notices(), []);
});

test("another member's private step progress only survives unchanged steps", async () => {
  const id = await save(alice, hardware({ steps: "Clean\nPaint" }));
  await as(bob, ({ q }) => q("insert into public.step_progress (project_id, step) values ($1,0), ($1,1)", [id]));
  const read = (u) => as(u, ({ q }) => q("select step from public.step_progress where project_id = $1 order by step", [id]));
  assert.deepEqual(await read(alice), []);
  await save(alice, hardware({ id, steps: "Clean\nSolder" }));
  assert.deepEqual(await read(bob), [{ step: 0 }]);
  await denied(as(bob, ({ q }) => q("insert into public.step_progress (project_id, step) values ($1,2)", [id])));
});

test("poll vote changes, withdrawals and option edits cannot resurrect stale votes", async () => {
  const poll = hardware({ kind: "discussion", status: "Poll", tasks: "Red\nBlue" });
  const id = await save(alice, poll);
  const vote = () => as(bob, ({ q }) => q("insert into public.poll_votes (project_id, option) values ($1,'Blue')", [id]));
  await vote();
  await denied(vote());
  await as(bob, ({ q }) => q("update public.poll_votes set option = 'Red' where project_id = $1", [id]));
  await as(alice, ({ q }) => q("delete from public.poll_votes where project_id = $1", [id]));
  const results = () => as(null, ({ q }) => q("select option from public.poll_votes where project_id=$1", [id]));
  assert.deepEqual(await results(), [{ option: "Red" }]);
  await as(bob, ({ q }) => q("delete from public.poll_votes where project_id = $1", [id]));
  await vote();
  await save(alice, { ...poll, id, tasks: "Red\nGreen" });
  await save(alice, { ...poll, id });
  assert.deepEqual(await results(), []);
});

test("changed software invalidates obsolete analysis and only removed task interests", async () => {
  const sw = { community: "software", title: "Old CLI", summary: "Parser", tasks: "Docs\nCI" };
  const id = await save(alice, sw);
  await as(bob, ({ q }) => q("insert into public.task_interests (project_id, task) values ($1,'Docs'), ($1,'CI')", [id]));
  await as(alice, ({ q }) => q("insert into public.project_analysis (project_id, analysis) values ($1,'{\"function\":\"parser\"}')", [id]));
  await as(bob, ({ q }) => q("insert into public.project_votes (project_id) values ($1)", [id]));
  const analysis = () => admin("select project_id from public.project_analysis where project_id=$1", [id]);
  assert.equal((await analysis()).length, 1);
  await save(alice, { ...sw, id, tasks: "Docs\nReview" });
  assert.deepEqual(await analysis(), []);
  assert.deepEqual(await admin("select task from public.task_interests where project_id=$1", [id]), [{ task: "Docs" }]);
});

test("inventory cannot be reduced below committed uses", async () => {
  const id = await save(alice, hardware());
  await as(alice, async ({ one, q }) => {
    const { id: item } = await one("insert into public.inventory_items (name, quantity) values ('New fans', 3) returning id");
    await q("insert into public.inventory_uses (item_id, project_id, quantity) values ($1,$2,2)", [item, id]);
    await q("update public.inventory_items set quantity=2 where id=$1", [item]);
  });
  await denied(as(alice, ({ q }) => q("update public.inventory_items set quantity=1 where name='New fans'")));
});

test("renaming a member preserves links, DM thread mutes and message privacy", async () => {
  const peer = await signUp("peer@example.com", { username: "PeerOne" });
  const id = (await as(peer, ({ one }) => one("select public.start_direct_conversation($1) id", [alice]))).id;
  const send = () => as(peer, ({ q }) => q("insert into public.messages (conversation_id, body) values ($1, 'Hi')", [id]));
  await send();
  await as(alice, ({ q }) => q("insert into public.muted_threads (user_id,thread_key) values (auth.uid(),'/messages/PeerOne')"));
  await as(peer, ({ q }) => q("update public.profiles set username='PeerTwo' where id=$1", [peer]));
  await send();
  assert.deepEqual(await as(alice, ({ q }) => q("select thread_key from public.muted_threads where thread_key like '/messages/Peer%'")), [{ thread_key: "/messages/PeerTwo" }]);
  assert.deepEqual(await as(alice, ({ q }) => q("select link from public.notifications where actor_id=$1", [peer])), [{ link: "/messages/PeerTwo" }]);
  assert.deepEqual(await as(carol, ({ q }) => q("select * from public.messages where conversation_id=$1", [id])), []);
});

test("adoption requires a meaningful message", async () => {
  const id = await save(alice, { community: "software", title: "CLI", summary: "Parser", status: "Open for Adoption" });
  const request = (who, body) => as(who, ({ one }) => one("insert into public.adoption_requests (project_id,body) values ($1,$2) returning id", [id, body]));
  await denied(request(bob, " ".repeat(20)));
});

test("adoption resolves competing applications", async () => {
  const id = await save(alice, { community: "software", title: "CLI", summary: "Parser", status: "Open for Adoption" });
  const request = (who, body) => as(who, ({ one }) => one("insert into public.adoption_requests (project_id,body) values ($1,$2) returning id", [id, body]));
  const { id: accepted } = await request(bob, "I can fix the parser for you");
  const { id: declined } = await request(carol, "I have maintained this parser");
  await as(alice, ({ q }) => q("select public.decide_adoption($1,true)", [accepted]));
  assert.equal((await as(carol, ({ one }) => one("select status from public.adoption_requests where id=$1", [declined]))).status, "declined");
  await denied(as(alice, ({ q }) => q("select public.decide_adoption($1,true)", [declined])));
});

// Built-in samples have no row in public.projects (012_sample_links.sql).
const SAMPLE = "dec0de00-e0f3-8ded-882f-93b46f600d7f", OTHER = "dec0de00-3114-89c6-8b9e-3da5d52a1edc";
const remake = (who, p, sources, credit = null) =>
  as(who, ({ one }) => one("select public.save_remake($1, $2::uuid[], 'remade_from', '[]', '', $3) id", [p, sources, credit])).then((r) => r.id);
const links = (who, id) => as(who, ({ q }) => q("select sample_id, kind, position from public.sample_links where child_id = $1 order by position", [id]));

test("a member's remake of a sample is their own project with a lasting link to its source", async () => {
  const id = await remake(alice, hardware({ title: "Sample remake" }), [SAMPLE]);
  assert.deepEqual(await admin("select owner_id, visibility from public.projects where id=$1", [id]), [{ owner_id: alice, visibility: "published" }]);
  assert.deepEqual(await links(null, id), [{ sample_id: SAMPLE, kind: "remade_from", position: 0 }]);
  await save(alice, { ...hardware({ title: "Renamed" }), id });
  assert.equal((await links(bob, id)).length, 1, "editing keeps the source");
  const next = await save(bob, hardware({ title: "Second generation" }), [id]);
  const family = async (root) => (await as(null, ({ q }) => q("select id from public.lineage_family($1::uuid[])", [[root]]))).map((r) => r.id);
  for (const x of [SAMPLE, id, next]) assert.ok((await family(SAMPLE)).includes(x));
  assert.ok((await family(next)).includes(SAMPLE));
  await as(alice, ({ q }) => q("delete from public.projects where id=$1", [id]));
  assert.equal((await admin("select * from public.sample_links where child_id=$1", [id])).length, 0);
});

test("a combination keeps the order of real and sample sources", async () => {
  const real = await save(bob, hardware({ title: "Real source" }));
  const id = await remake(alice, hardware({ title: "Mixed" }), [OTHER, real, SAMPLE]);
  assert.deepEqual((await links(alice, id)).map((r) => [r.sample_id, r.kind, r.position]), [[OTHER, "combined_from", 0], [SAMPLE, "combined_from", 2]]);
  assert.deepEqual(await admin("select parent_id, position from public.project_relationships where child_id=$1", [id]), [{ parent_id: real, position: 1 }]);
});

test("sample links are written only by the project's creator and never changed", async () => {
  const id = await save(alice, hardware({ title: "Mine alone" }));
  const add = (who, sample = SAMPLE) => as(who, ({ q }) => q("insert into public.sample_links (child_id, sample_id, kind) values ($1,$2,'remade_from')", [id, sample]));
  await denied(add(bob));
  await denied(add(null));
  await denied(add(alice, "11111111-1111-4111-8111-111111111111"));
  await add(alice);
  await denied(as(alice, ({ q }) => q("update public.sample_links set kind='credit' where child_id=$1", [id])));
  await denied(as(alice, ({ q }) => q("delete from public.sample_links where child_id=$1", [id])));
  await denied(remake(null, hardware(), [SAMPLE]));
  // A failed link leaves no half-made project behind.
  const count = async () => (await admin("select count(*)::int n from public.projects"))[0].n;
  const before = await count();
  await denied(remake(alice, hardware({ title: "Bad" }), [SAMPLE, "22222222-2222-4222-8222-222222222222"]));
  await denied(remake(alice, hardware({ title: "Too many" }), Array.from({ length: 11 }, (_, i) => SAMPLE.slice(0, -2) + (i + 10))));
  assert.equal(await count(), before);
});

test("a draft remake of a sample stays private, and a sample discussion can be credited", async () => {
  const draft = await remake(alice, hardware({ title: "Quiet", visibility: "draft" }), [SAMPLE]);
  assert.equal((await links(bob, draft)).length, 0);
  assert.equal((await links(alice, draft)).length, 1);
  assert.ok(!(await as(bob, ({ q }) => q("select id from public.lineage_family($1::uuid[])", [[SAMPLE]]))).some((r) => r.id === draft));
  const id = await remake(alice, hardware({ title: "From a discussion" }), [], OTHER);
  assert.deepEqual(await links(null, id), [{ sample_id: OTHER, kind: "credit", position: 0 }]);
});

test("saved samples are private to each member", async () => {
  await as(alice, ({ q }) => q("insert into public.sample_bookmarks (sample_id) values ($1)", [SAMPLE]));
  assert.equal((await as(alice, ({ q }) => q("select * from public.sample_bookmarks"))).length, 1);
  assert.equal((await as(bob, ({ q }) => q("select * from public.sample_bookmarks"))).length, 0);
  await denied(as(null, ({ q }) => q("select * from public.sample_bookmarks")));
  await denied(as(bob, ({ q }) => q("insert into public.sample_bookmarks (user_id, sample_id) values ($1,$2)", [alice, OTHER])));
  await as(bob, ({ q }) => q("delete from public.sample_bookmarks"));
  assert.equal((await admin("select * from public.sample_bookmarks")).length, 1);
  await as(alice, ({ q }) => q("delete from public.sample_bookmarks where sample_id=$1", [SAMPLE]));
  assert.equal((await admin("select * from public.sample_bookmarks")).length, 0);
});

test("new accounts cannot take a sample maker's name", async () => {
  const { people } = await import("../demo/content/people.mjs");
  const [{ prosrc }] = await admin("select prosrc from pg_proc where proname = 'is_sample_username'");
  const listed = [...prosrc.matchAll(/'([a-z0-9_.-]+)'/g)].map((m) => m[1]);
  assert.deepEqual(listed.sort(), Object.keys(people).map((n) => n.toLowerCase()).sort());
  assert.equal((await as(null, ({ one }) => one("select public.username_available('Priya.Builds') ok"))).ok, false);
  const id = await signUp("nettle@example.com", { username: "nettle" });
  assert.match((await admin("select username from public.profiles where id=$1", [id]))[0].username, /^maker_/);
});

test("a member cannot rename to a sample maker, but one who had the name keeps it", async () => {
  const rename = (name) => as(bob, ({ q }) => q("update public.profiles set username = $1 where id = $2", [name, bob]));
  const [{ username }] = await admin("select username from public.profiles where id = $1", [bob]);
  await denied(rename("nettle"));
  await denied(rename("Priya.Builds"));
  await admin("update public.profiles set username = 'nettle' where id = $1", [bob]);
  await as(bob, ({ q }) => q("update public.profiles set username = 'Nettle', bio = 'Still me' where id = $1", [bob]));
  await rename(username);
  await denied(rename("nettle"));
});
