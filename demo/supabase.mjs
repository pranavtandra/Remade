// Seeds and cleans a dedicated Supabase demo project over a direct Postgres connection. The app itself never
// uses this path: it holds no privileged key, and nothing here changes a policy, grant, trigger or function.
import { readFileSync, existsSync } from "node:fs";
import { parseEnv } from "node:util";
import { dataset, EMAIL_DOMAIN, PREFIX } from "./dataset.mjs";
import { parents } from "../app/model.ts";

/** The project a connection string points at: a Supabase project ref, "local", or "" when unrecognised. */
export function projectOf(connection) {
  if (!URL.canParse(connection)) return "";
  const url = new URL(connection);
  if (!/^postgres(ql)?:$/.test(url.protocol)) return "";
  if (["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) return "local";
  const direct = /^db\.([a-z0-9]{20})\.supabase\.co$/.exec(url.hostname);
  const pooled = /\.pooler\.supabase\.com$/.test(url.hostname) && /\.([a-z0-9]{20})$/.exec(decodeURIComponent(url.username));
  return (direct || pooled)?.[1] ?? "";
}

/** The Supabase project the app is configured for, from the environment or .env.local. */
export function appProject(env = process.env, file = ".env.local") {
  const saved = existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {};
  const urls = [env.NEXT_PUBLIC_SUPABASE_URL, saved.NEXT_PUBLIC_SUPABASE_URL].filter(Boolean);
  return urls.map((u) => /^https:\/\/([a-z0-9]{20})\.supabase\.co/.exec(u)?.[1]).filter(Boolean);
}

/** Checks that need no connection. Returns the project ref, or throws. */
export function checkTarget({ env, project }) {
  if (env.NODE_ENV === "production" || env.VERCEL || env.VERCEL_ENV) throw Error("Refusing to run in a production or Vercel environment.");
  if (!env.DEMO_DATABASE_URL) throw Error("Set DEMO_DATABASE_URL to the connection string of a dedicated demo project.");
  const ref = projectOf(env.DEMO_DATABASE_URL);
  if (!ref) throw Error("DEMO_DATABASE_URL is not a Supabase or local Postgres connection string.");
  if (project !== ref) throw Error(`Confirm the target by adding: --project ${ref}`);
  return ref;
}

const MARKER = "select to_regclass('remade_demo.environment') is not null as marked";

/** Checks against the database itself: only an empty project, or one this script marked before, is accepted. */
async function checkDatabase(query, { appRefs = [], ref }) {
  const [{ ready }] = await query("select to_regclass('public.project_relationships') is not null and to_regclass('public.task_interests') is not null as ready");
  if (!ready) throw Error("Apply supabase/migrations to this project first.");
  const [{ marked }] = await query(MARKER);
  if (marked) return;
  if (ref && appRefs.includes(ref))
    throw Error("This is the project the app is configured to use. Create a separate project for the demo.");
  const [{ people }] = await query("select count(*)::int as people from auth.users");
  if (people) throw Error(`This project already has ${people} account(s). The demo can only be added to an empty project.`);
}

const ZERO = "00000000-0000-0000-0000-000000000000";
const iso = (ms) => new Date(ms).toISOString();
const number = (v) => (String(v).trim() === "" ? null : Number(v));

/** Item → public.projects, matching toColumns() in lib/server/mapping.ts. */
const projectRow = ({ item: b }, userId) => ({
  id: b.id, owner_id: userId(b.user), community: b.community, kind: b.topic ? "discussion" : "project", visibility: "published",
  status: b.status, title: b.title, summary: b.summary, category: b.category, license: b.license, permission: b.permission,
  cross_post: b.cross === "Yes", repo_url: b.repo, demo_url: b.demoUrl, stack: b.stack, requirements: b.requirements,
  skills: b.skills, tasks: b.tasks, history: b.history, reuse: b.reuse, readme: b.readme, specs: b.specs, hardware: b.hardware,
  steps: b.steps, activity: b.activity, completion: number(b.completion), materials: b.materials, source: b.source,
  original_purpose: b.original, new_purpose: b.use, kg: number(b.kg), weight_basis: b.basis === "Measured" ? "Measured" : "Estimated",
  tools: b.tools, hours: number(b.hours), cost: number(b.cost), level: b.level, notes: b.notes, purchased: b.purchased,
  disposal: b.disposal, devices: number(b.devices), relationship: b.parent ? b.relationship : "", change_note: b.change,
  published_at: iso(b.date), created_at: iso(b.date),
});

/** Inserts rows using the table's own column types. */
async function insert(query, table, rows, conflict = "do nothing") {
  if (!rows.length) return;
  const columns = Object.keys(rows[0]).join(", ");
  for (let i = 0; i < rows.length; i += 500)
    await query(
      `insert into ${table} (${columns}) select ${columns} from jsonb_populate_recordset(null::${table}, $1::text::jsonb) on conflict ${conflict}`,
      [JSON.stringify(rows.slice(i, i + 500))]);
}

async function transaction(query, work) {
  await query("begin");
  try {
    await query("select pg_advisory_xact_lock(hashtext('remade_demo'))");
    const result = await work();
    await query("commit");
    return result;
  } catch (error) {
    await query("rollback");
    throw error;
  }
}

/** `query(sql, params)` resolves to an array of rows. Everything happens in one transaction. */
export const seedSupabase = (query, { now = Date.now(), ...target } = {}) => transaction(query, async () => {
  await checkDatabase(query, target);
  const data = dataset(now);
  const ids = new Map(data.users.map((u) => [u.username, u.id]));
  const userId = (name) => ids.get(name);
  const people = data.users.filter((u) => !u.voter);

  // Accounts without a password, on a domain that cannot receive mail, so nobody can sign in as them.
  // on_auth_user_created gives each one its profile and preferences.
  const available = new Set((await query("select column_name from information_schema.columns where table_schema = 'auth' and table_name = 'users'")).map((c) => c.column_name));
  await insert(query, "auth.users", data.users.map((u) => Object.fromEntries(Object.entries({
    id: u.id, instance_id: ZERO, aud: "authenticated", role: "authenticated", email: u.email, encrypted_password: "",
    email_confirmed_at: iso(u.joined), confirmation_token: "", recovery_token: "", email_change: "", email_change_token_new: "",
    raw_user_meta_data: { username: u.username, display_name: u.name, demo: true },
    raw_app_meta_data: { provider: "email", providers: ["email"], demo: true }, created_at: iso(u.joined), updated_at: iso(u.joined),
  }).filter(([column]) => available.has(column)))), "(id) do nothing");
  const got = new Map((await query("select id, username from public.profiles where id = any($1::uuid[])", [[...ids.values()]])).map((p) => [p.id, p.username]));
  const clash = data.users.filter((u) => got.get(u.id) !== u.username).map((u) => u.username);
  if (clash.length) throw Error("These usernames are already taken: " + clash.slice(0, 10).join(", "));

  await query(`update public.profiles p set display_name = u.name, bio = u.bio, location = u.location, onboarded = true, created_at = u.joined,
      interests = array(select jsonb_array_elements_text(u.interests)), communities = array(select jsonb_array_elements_text(u.communities))
    from jsonb_to_recordset($1::text::jsonb) as u(id uuid, name text, bio text, location text, joined timestamptz, interests jsonb, communities jsonb)
    where p.id = u.id`, [JSON.stringify(data.users.map((u) => ({ ...u, joined: iso(u.joined) })))]);
  // Demo accounts opt out of every notification, using the same preference a member would set.
  await query(`update public.user_preferences set muted_notification_types = array['upvoted','commented','replied','mentioned','message','followed','remade','adoption','accepted','interest']
    where user_id = any($1::uuid[])`, [[...ids.values()]]);
  await insert(query, "public.community_memberships", people.flatMap((u) => u.communities.map((community) => ({ user_id: u.id, community, created_at: iso(u.joined) }))));
  await insert(query, "public.follows", data.follows.map((f) => ({ follower_id: userId(f.user), followee_id: userId(f.target), created_at: iso(f.date) })));

  // Demo posts dropped from the content since the last run. No visitor can own one.
  const postIds = data.posts.map((p) => p.item.id);
  await query("delete from public.projects where id::text like $1 and not (id = any($2::uuid[]))", [PREFIX + "%", postIds]);
  const rows = data.posts.map((p) => projectRow(p, userId));
  await insert(query, "public.projects", rows, "(id) do update set " +
    Object.keys(rows[0]).filter((c) => !["id", "owner_id", "community", "kind"].includes(c)).map((c) => `${c} = excluded.${c}`).join(", "));
  await query("delete from public.project_images where project_id = any($1::uuid[])", [postIds]);
  await insert(query, "public.project_images", data.posts.flatMap(({ item }) => item.photos.map((url, position) => ({ id: item.id.slice(0, -1) + position, project_id: item.id, url, position, created_at: iso(item.date) }))));
  await insert(query, "public.project_relationships", data.posts.flatMap(({ item }) =>
    parents(item).map((parent_id, position, all) => ({ child_id: item.id, parent_id, position, kind: all.length > 1 ? "combined_from" : "remade_from", created_at: iso(item.date) }))));

  // The comment trigger stamps new rows with now() and allows ten per author a minute. Rather than bypass it,
  // write small batches and move each one to its real time before the next.
  const known = new Set((await query("select id from public.comments where id::text like $1", [PREFIX + "%"])).map((c) => c.id));
  const place = (list) => query(`update public.comments c set created_at = d.at from jsonb_to_recordset($1::text::jsonb) as d(id uuid, at timestamptz) where c.id = d.id`,
    [JSON.stringify(list.map((c) => ({ id: c.id, at: iso(Math.min(c.date, now - 120000)) })))]);
  let batch = [];
  let count = new Map();
  const flush = async () => {
    await insert(query, "public.comments", batch.map((c) => ({ id: c.id, project_id: c.post, author_id: userId(c.user), parent_id: c.parent || null, body: c.body, vote_count: 0, created_at: iso(c.date) })));
    await place(batch);
    batch = [];
    count = new Map();
  };
  for (const c of data.comments.filter((c) => !known.has(c.id))) {
    if ((count.get(c.user) || 0) >= 9) await flush();
    batch.push(c);
    count.set(c.user, (count.get(c.user) || 0) + 1);
  }
  await flush();
  await query("delete from public.comments where id::text like $1 and not (id = any($2::uuid[]))", [PREFIX + "%", data.comments.map((c) => c.id)]);
  await query(`update public.comments c set body = d.body from jsonb_to_recordset($1::text::jsonb) as d(id uuid, body text)
    where c.id = d.id and c.deleted_at is null and c.body <> d.body`, [JSON.stringify(data.comments.map(({ id, body }) => ({ id, body })))]);
  await query("update public.comments set edited_at = null where id::text like $1 and edited_at is not null", [PREFIX + "%"]);
  await place(data.comments);
  await query(`update public.projects p set accepted_comment_id = d.answer from jsonb_to_recordset($1::text::jsonb) as d(id uuid, answer uuid)
    where p.id = d.id and p.accepted_comment_id is distinct from d.answer`, [JSON.stringify(data.posts.filter((p) => p.accepted).map((p) => ({ id: p.item.id, answer: p.accepted })))]);

  // Ordinary one-per-account votes; the existing triggers do the counting.
  await insert(query, "public.project_votes", data.votes.map((v) => ({ project_id: v.target, user_id: userId(v.user), created_at: iso(v.date) })),
    "(project_id, user_id) do update set created_at = excluded.created_at");
  await insert(query, "public.comment_votes", data.commentVotes.map((v) => ({ comment_id: v.target, user_id: userId(v.user), created_at: iso(v.date) })));
  await query("delete from public.task_interests where user_id = any($1::uuid[])", [[...ids.values()]]);
  await insert(query, "public.task_interests", data.interests.map((i) => ({ project_id: i.target, user_id: userId(i.user), task: i.task, created_at: iso(i.date) })));

  // A private schema the Data API does not serve. It records that this project holds a demo.
  await query("create schema if not exists remade_demo");
  await query("revoke all on schema remade_demo from public");
  await query("create table if not exists remade_demo.environment (id boolean primary key default true check (id), seeded_at timestamptz not null)");
  await query("insert into remade_demo.environment (seeded_at) values (now()) on conflict (id) do update set seeded_at = excluded.seeded_at");
  return { posts: data.posts.length, people: people.length, comments: data.comments.length, votes: data.votes.length };
});

/** Removes the demo posts and accounts. Cascades take only rows attached to them. */
export const cleanSupabase = (query) => transaction(query, async () => {
  const [{ marked }] = await query(MARKER);
  if (!marked) throw Error("This project was not seeded by the demo script. Nothing was removed.");
  const posts = await query("delete from public.projects p using auth.users u where p.owner_id = u.id and p.id::text like $1 and u.id::text like $1 and u.email like $2 returning p.id", [PREFIX + "%", "%@" + EMAIL_DOMAIN]);
  const users = await query("delete from auth.users where id::text like $1 and email like $2 returning id", [PREFIX + "%", "%@" + EMAIL_DOMAIN]);
  await query("drop table remade_demo.environment");
  await query("drop schema remade_demo");
  return { posts: posts.length, users: users.length };
});
