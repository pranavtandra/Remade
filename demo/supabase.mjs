// Seeds and cleans a dedicated Supabase demo project over a direct Postgres connection. The app itself never
// uses this path: it holds no privileged key, and nothing here changes a policy, grant, trigger or function.
import { readFileSync, existsSync } from "node:fs";
import { parseEnv } from "node:util";
import { contentHash, dataset, EMAIL_DOMAIN, PREFIX } from "./dataset.mjs";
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

/** Checks against the database itself: only an empty project, or one this script marked before, is accepted.
 *  Returns how many real people have an account. */
async function checkDatabase(query, { appRefs = [], ref }) {
  const [{ ready }] = await query("select to_regclass('public.project_relationships') is not null and to_regclass('public.task_interests') is not null as ready");
  if (!ready) throw Error("Apply supabase/migrations to this project first.");
  const [{ marked }] = await query(MARKER);
  if (!marked && ref && appRefs.includes(ref))
    throw Error("This is the project the app is configured to use. Create a separate project for the demo.");
  // Sign-ups, and probably sign-ins, wait until this run ends, so nobody can join between this count and what depends on it.
  await query("lock table auth.users in share row exclusive mode");
  const [{ joined }] = await query("select count(*)::int as joined from auth.users where not (id::text like $1 and email like $2)", DEMO_ACCOUNTS);
  if (!marked && joined) throw Error(`This project already has ${joined} account(s). The demo can only be added to an empty project.`);
  return joined;
}

const DEMO_ACCOUNTS = [PREFIX + "%", "%@" + EMAIL_DOMAIN];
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
async function insert(query, table, rows) {
  if (!rows.length) return;
  const columns = Object.keys(rows[0]).join(", ");
  for (let i = 0; i < rows.length; i += 500)
    await query(
      `insert into ${table} (${columns}) select ${columns} from jsonb_populate_recordset(null::${table}, $1::text::jsonb)`,
      [JSON.stringify(rows.slice(i, i + 500))]);
}

async function transaction(query, work) {
  await query("begin");
  try {
    // Give up rather than queue, because sign-ins would queue behind this run.
    await query("set local lock_timeout = '5s'");
    await query("select pg_advisory_xact_lock(hashtext('remade_demo'))");
    const result = await work();
    await query("commit");
    return result;
  } catch (error) {
    await query("rollback");
    if (error.code === "55P03") throw Error("The database is busy. Nothing was changed. Try again in a moment.");
    throw error;
  }
}

/** Deletes the demo posts and accounts, and through cascades everything attached to them. */
async function removeDemo(query) {
  const posts = await query("delete from public.projects p using auth.users u where p.owner_id = u.id and p.id::text like $1 and u.id::text like $1 and u.email like $2 returning p.id", DEMO_ACCOUNTS);
  const users = await query("delete from auth.users where id::text like $1 and email like $2 returning id", DEMO_ACCOUNTS);
  return { posts: posts.length, users: users.length };
}

/** Moves every demo date forward by the time since the last run. Nothing else changes, so members lose nothing. */
async function refreshDates(query, now) {
  const [{ content, seeded_at }] = await query("select to_jsonb(e) ->> 'content' as content, seeded_at from remade_demo.environment e");
  // Null when the marker was written before this script recorded the content.
  if (!content)
    throw Error("People have joined this demo, which an older version of this script seeded, so its content cannot be compared. " +
      "Nothing was changed. The demo keeps working as it is; to refresh it, seed a new project.");
  if (content !== contentHash())
    throw Error("People have joined this demo, and demo/content has changed since it was seeded. Nothing was changed. " +
      "Restore the original content, or seed a new demo project.");
  const tables = {
    profiles: "id", community_memberships: "user_id", follows: "follower_id", projects: "id", project_images: "project_id",
    project_relationships: "child_id", comments: "id", project_votes: "user_id", comment_votes: "user_id", task_interests: "user_id",
  };
  for (const [table, id] of Object.entries(tables))
    await query(`update public.${table} set created_at = created_at + $2::interval${table === "projects" ? ", published_at = published_at + $2::interval" : ""}
      where ${id}::text like $1`, [PREFIX + "%", `${now - new Date(seeded_at)} milliseconds`]);
  await query("update remade_demo.environment set seeded_at = $1", [iso(now)]);
}

/** Fills the demo project. `query(sql, params)` resolves to an array of rows. Everything happens in one transaction.
 *  Until someone joins, each run starts over from the content. After that the content is locked and only dates move. */
export const seedSupabase = (query, { now = Date.now(), ...target } = {}) => transaction(query, async () => {
  const joined = await checkDatabase(query, target);
  if (joined) {
    await refreshDates(query, now);
    return { joined };
  }
  await removeDemo(query);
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
    // New accounts cannot take a sample maker's name, so the real one is set below.
    raw_user_meta_data: { username: "demo_" + u.id.slice(-12), display_name: u.name, demo: true },
    raw_app_meta_data: { provider: "email", providers: ["email"], demo: true }, created_at: iso(u.joined), updated_at: iso(u.joined),
  }).filter(([column]) => available.has(column)))));
  await query(`update public.profiles p set username = u.username, display_name = u.name, bio = u.bio, location = u.location, onboarded = true, created_at = u.joined,
      interests = array(select jsonb_array_elements_text(u.interests)), communities = array(select jsonb_array_elements_text(u.communities))
    from jsonb_to_recordset($1::text::jsonb) as u(id uuid, username text, name text, bio text, location text, joined timestamptz, interests jsonb, communities jsonb)
    where p.id = u.id`, [JSON.stringify(data.users.map((u) => ({ ...u, joined: iso(u.joined) })))]);
  // Demo accounts opt out of every notification, using the same preference a member would set.
  await query(`update public.user_preferences set muted_notification_types = array['upvoted','commented','replied','mentioned','message','followed','remade','adoption','accepted','interest']
    where user_id = any($1::uuid[])`, [[...ids.values()]]);
  await insert(query, "public.community_memberships", people.flatMap((u) => u.communities.map((community) => ({ user_id: u.id, community, created_at: iso(u.joined) }))));
  await insert(query, "public.follows", data.follows.map((f) => ({ follower_id: userId(f.user), followee_id: userId(f.target), created_at: iso(f.date) })));

  await insert(query, "public.projects", data.posts.map((p) => projectRow(p, userId)));
  await insert(query, "public.project_images", data.posts.flatMap(({ item }) => item.photos.map((url, position) => ({ id: item.id.slice(0, -1) + position, project_id: item.id, url, position, created_at: iso(item.date) }))));
  await insert(query, "public.project_relationships", data.posts.flatMap(({ item }) =>
    parents(item).map((parent_id, position, all) => ({ child_id: item.id, parent_id, position, kind: all.length > 1 ? "combined_from" : "remade_from", created_at: iso(item.date) }))));

  // The comment trigger stamps new rows with now() and allows ten per author a minute. Rather than bypass it,
  // write small batches and move each one to its real time before the next.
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
  for (const c of data.comments) {
    if ((count.get(c.user) || 0) >= 9) await flush();
    batch.push(c);
    count.set(c.user, (count.get(c.user) || 0) + 1);
  }
  await flush();
  await query(`update public.projects p set accepted_comment_id = d.answer from jsonb_to_recordset($1::text::jsonb) as d(id uuid, answer uuid)
    where p.id = d.id`, [JSON.stringify(data.posts.filter((p) => p.accepted).map((p) => ({ id: p.item.id, answer: p.accepted })))]);

  // Ordinary one-per-account votes; the existing triggers do the counting.
  await insert(query, "public.project_votes", data.votes.map((v) => ({ project_id: v.target, user_id: userId(v.user), created_at: iso(v.date) })));
  await insert(query, "public.comment_votes", data.commentVotes.map((v) => ({ comment_id: v.target, user_id: userId(v.user), created_at: iso(v.date) })));
  await insert(query, "public.task_interests", data.interests.map((i) => ({ project_id: i.target, user_id: userId(i.user), task: i.task, created_at: iso(i.date) })));

  // A private schema the Data API does not serve. It records that this project holds a demo.
  await query("create schema if not exists remade_demo");
  await query("revoke all on schema remade_demo from public");
  await query("drop table if exists remade_demo.environment");
  await query("create table remade_demo.environment (id boolean primary key default true check (id), seeded_at timestamptz not null, content text not null)");
  await query("insert into remade_demo.environment (seeded_at, content) values ($1, $2)", [iso(now), contentHash()]);
  return { posts: data.posts.length, people: people.length, comments: data.comments.length, votes: data.votes.length };
});

/** Removes the demo posts and accounts. Cascades take only rows attached to them. */
export const cleanSupabase = (query) => transaction(query, async () => {
  const [{ marked }] = await query(MARKER);
  if (!marked) throw Error("This project was not seeded by the demo script. Nothing was removed.");
  const removed = await removeDemo(query);
  await query("drop table remade_demo.environment");
  await query("drop schema remade_demo");
  return removed;
});
