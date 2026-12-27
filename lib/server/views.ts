/**
 * Builds the `Data` object each page of the existing UI renders, from normalized Supabase tables.
 * Every query runs with the caller's session, so Row Level Security decides what is visible. Each view
 * loads only what its page shows (bounded queries), never whole tables.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { bestEffort } from "../errors";
import { randomUUID } from "node:crypto";
import { FILTER_FIELDS, PERIODS, SORTS, type Lookup } from "../../app/board-data";
import { asCommunity, safeDecode, split, USERNAME_PATTERN, type BoardMeta, type Data, type EventRow, type IndexItem, type Item, type NoticeType, type Question, type Viewer, TREND_RANGES } from "../../app/model";
import { creditSamples, lineageFamily, remadeFromSamples, sampleLinks, savedSamples } from "./samples";
import { CARD_SELECT, FULL_SELECT, isUuid, toItem, type ProjectRow } from "./mapping";

export type Ctx = { sb: SupabaseClient; viewer: Viewer | null };

const BOARD_PAGES = ["", "software", "hardware", "explore", "search", "topics"];
const chunk = <T,>(list: T[], size = 100) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));
const uniq = <T,>(list: T[]) => [...new Set(list)];
const like = (v: string) => v.replace(/[\\%_]/g, (c) => "\\" + c);

/** Accumulates items, events and counts for one response. */
class View {
  items = new Map<string, Item>();
  order: string[] = [];
  events: EventRow[] = [];
  counts: Record<string, number> = {};
  users = new Set<string>();
  /** Stored sources of the projects whose sample sources are still to be looked up. */
  private uncredited = new Map<string, NonNullable<ProjectRow["sources"]>>();
  constructor(readonly ctx: Ctx) {}
  get me() {
    return this.ctx.viewer?.username || "";
  }
  get sb() {
    return this.ctx.sb;
  }
  add(rows: ProjectRow[] | null | undefined, front = false) {
    for (const r of rows || []) {
      const item = toItem(r);
      if (!this.items.has(item.id)) (front ? this.order.unshift(item.id) : this.order.push(item.id));
      this.items.set(item.id, { ...this.items.get(item.id), ...item });
      if (!item.topic) this.uncredited.set(item.id, r.sources || []);
      this.counts["vote:" + r.id] = r.vote_count;
      this.counts["comment:" + r.id] = r.comment_count;
      this.users.add(item.user);
    }
  }
  /** Adds the sample sources of the projects loaded so far. */
  async credit() {
    const sources = this.uncredited;
    const links = Map.groupBy(await sampleLinks(this.sb, [...sources.keys()]), (l) => l.child_id);
    // Only now, so that a failed lookup can be tried again.
    this.uncredited = new Map();
    for (const [id, list] of links) creditSamples(this.items.get(id)!, sources.get(id)!, list);
  }
  /** Loads members' remakes of samples, which the samples' cards count. An extra: the page works without them. */
  sampleRemakes() {
    return optionalList("remakes of samples", async () => {
      const ids = await remadeFromSamples(this.sb);
      await this.load(ids);
      await this.credit();
      return ids;
    }, []);
  }
  event(kind: string, user: string, target: string, body = "", ref = "", date = 0, id: string = randomUUID()) {
    this.events.push({ id, kind, user, target, body, ref, date });
    if (user) this.users.add(user);
  }
  /** Load projects by id (skipping ones already loaded), keeping RLS visibility. */
  async load(ids: string[], select = CARD_SELECT) {
    const missing = uniq(ids.filter((id) => isUuid(id) && !this.items.has(id)));
    for (const part of chunk(missing)) {
      const { data } = await this.sb.from("projects").select(select).in("id", part).throwOnError();
      this.add(data as unknown as ProjectRow[]);
    }
  }
  /** The viewer's votes, saves and follows for what is on the page. */
  async reactions(projectIds: string[], commentIds: string[] = [], usernames: string[] = []) {
    const v = this.ctx.viewer;
    if (!v) return;
    const pids = uniq(projectIds.filter(isUuid)), cids = uniq(commentIds.filter(isUuid)), names = uniq(usernames.filter(Boolean));
    const jobs: PromiseLike<unknown>[] = [];
    for (const part of chunk(pids)) {
      jobs.push(this.sb.from("project_votes").select("project_id").eq("user_id", v.id).in("project_id", part)
        .throwOnError().then(({ data }) => data?.forEach((r) => this.event("vote", v.username, r.project_id))));
      jobs.push(this.sb.from("bookmarks").select("project_id").eq("user_id", v.id).in("project_id", part)
        .throwOnError().then(({ data }) => data?.forEach((r) => this.event("save", v.username, r.project_id))));
    }
    for (const part of chunk(cids))
      jobs.push(this.sb.from("comment_votes").select("comment_id").eq("user_id", v.id).in("comment_id", part)
        .throwOnError().then(({ data }) => data?.forEach((r) => this.event("vote", v.username, r.comment_id))));
    if (names.length)
      jobs.push(this.sb.from("follows").select("followee:profiles!follows_followee_id_fkey!inner(username)").eq("follower_id", v.id)
        .in("followee.username", names.slice(0, 200))
        .throwOnError().then(({ data }) => (data as unknown as { followee: { username: string } }[] | null)?.forEach((r) => this.event("follow", v.username, r.followee.username))));
    await Promise.all(jobs);
  }
  list(ids = this.order) {
    return ids.map((id) => this.items.get(id)).filter((x): x is Item => !!x);
  }
}

/** Account-level state every page needs: preferences, mutes, blocks and unread notifications. */
async function base(view: View, allNotices: boolean) {
  const v = view.ctx.viewer;
  if (!v) return;
  const me = v.username, sb = view.sb;
  const [joins, mutes, quiet, blocks, threads, prefs, notices, saved] = await checkedAll([
    sb.from("community_memberships").select("community").eq("user_id", v.id),
    sb.from("community_mutes").select("community").eq("user_id", v.id),
    sb.from("user_mutes").select("target:profiles!user_mutes_target_id_fkey(username)").eq("user_id", v.id),
    sb.from("user_blocks").select("target:profiles!user_blocks_target_id_fkey(username)").eq("user_id", v.id),
    sb.from("muted_threads").select("thread_key").eq("user_id", v.id),
    sb.from("user_preferences").select("muted_notification_types").eq("user_id", v.id).maybeSingle(),
    (() => {
      let q = sb.from("notifications").select("id,type,body,link,read_at,created_at,actor:profiles!notifications_actor_id_fkey(username)")
        .eq("recipient_id", v.id).order("created_at", { ascending: false }).limit(allNotices ? 100 : 50);
      if (!allNotices) q = q.is("read_at", null);
      return q;
    })(),
    savedSamples(sb, v.id),
  ]);
  saved.forEach((id) => view.event("save", me, id));
  v.communities = (joins.data || []).map((r) => r.community);
  joins.data?.forEach((r) => view.event("join", me, r.community));
  mutes.data?.forEach((r) => view.event("mute", me, r.community));
  (quiet.data as unknown as { target: { username: string } }[] | null)?.forEach((r) => view.event("quiet", me, r.target.username));
  (blocks.data as unknown as { target: { username: string } }[] | null)?.forEach((r) => view.event("block", me, r.target.username));
  threads.data?.forEach((r) => view.event("silence", me, r.thread_key));
  ((prefs.data?.muted_notification_types as string[] | undefined) || []).forEach((t) => view.event("preference", me, t));
  for (const n of (notices.data as unknown as { id: string; type: NoticeType; body: string; link: string; read_at: string | null; created_at: string; actor: { username: string } | null }[] | null) || []) {
    view.events.push({ id: n.id, kind: "notice", user: n.actor?.username || "", target: me, body: n.body, ref: n.link, date: Date.parse(n.created_at), type: n.type, read: !!n.read_at });
    if (n.actor) view.users.add(n.actor.username);
  }
}

// ------------------------------------------------------------------------------------------------
// Feeds
// ------------------------------------------------------------------------------------------------
async function board(view: View, path: string): Promise<BoardMeta> {
  const u = new URL(path, "https://remade.local"), p = u.searchParams, page = u.pathname.slice(1);
  const community = asCommunity(page) ?? null;
  const scope = community ?? asCommunity(p.get("community")) ?? null;
  const sortParam = p.get("sort") || "Hot";
  const sort = Object.hasOwn(SORTS, sortParam) ? sortParam : "Hot";
  const days = sort === "Top" && PERIODS.some(([, d]) => d === p.get("days")) ? Number(p.get("days")) : 0;
  const limit = Math.min(500, Math.max(12, Math.floor(Number(p.get("limit")) || 12)));
  const filters: Record<string, string> = {};
  for (const k of FILTER_FIELDS) if (p.get(k)) filters[k] = String(p.get(k)).slice(0, 200);
  const q = (p.get("q") || "").trim().slice(0, 200);
  const { data: ranked, error } = await view.sb.rpc("feed", {
    p_community: scope, p_scoped: !!community, p_sort: sort, p_days: days,
    p_view: p.get("show") || null, p_query: q || null, p_tag: p.get("tag") || null, p_filters: filters, p_limit: limit, p_offset: 0,
  });
  if (error) throw new Error("Feed unavailable. Please retry.", { cause: error });
  const rows = (ranked || []) as { id: string; total: number }[];
  const shown = rows.map((r) => r.id);
  await view.load(shown);
  view.order = shown.filter((id) => view.items.has(id));

  // Lineage around the shown posts (sources, remakes, siblings) for the remake panels.
  const rels = await relationsAround(view, shown);
  const remade = await view.sampleRemakes();
  const remakes: Record<string, number> = {};
  for (const r of rels) if (shown.includes(r.parent_id)) remakes[r.parent_id] = (remakes[r.parent_id] || 0) + 1;

  view.order = shown.filter((id) => view.items.has(id));

  const [popular, makers, trending, questions] = await Promise.all([
    optionalList("popular tags", () => popularTags(view, scope, page === "topics" ? 50 : 6), []),
    optionalList("matching makers", () => matchingMakers(view, q), []),
    optionalList("trending topics", () => trendingTopics(view, scope), noTrending()),
    optionalList("open questions", () => openQuestions(view, scope), []),
  ]);
  await view.reactions(shown);

  const indexIds = uniq([...shown, ...remade, ...rels.flatMap((r) => [r.parent_id, r.child_id])]);
  const index: IndexItem[] = view.list(indexIds).filter((x) => !x.topic).map((x) => ({
    id: x.id, title: x.title, user: x.user, parent: x.parent, extra: x.extra, community: x.community, status: x.status,
    license: x.license, permission: x.permission, repo: x.repo, original: x.original, topic: false, photos: x.photos.slice(0, 1),
  }));
  return {
    metrics: Object.fromEntries(shown.map((id) => [id, { votes: view.counts["vote:" + id] || 0, replies: view.counts["comment:" + id] || 0, remakes: remakes[id] || 0 }])),
    total: Number(rows[0]?.total || 0),
    index,
    popular,
    makers,
    trending,
    questions,
  };
}

const noTrending = (): BoardMeta["trending"] => Object.fromEntries(TREND_RANGES.map(([, days]) => [days, []]));

/**
 * A sidebar or search extra: on failure it is logged and shows `fallback` instead of failing the feed.
 * Optional lists also fail fast: their GET queries use .retry(false), so a database answering 503 does
 * not hold the page through the client's 1+2+4 s retries. (RPCs are POSTs, which the client never
 * retries.) Queries marked "optional-list use only" below follow this rule.
 */
const optionalList = <T,>(name: string, run: () => Promise<T>, fallback: T) =>
  bestEffort("Optional list unavailable: " + name, run, fallback);

/** Most-used tags in scope (see popular_tags). Throws on failure. Optional-list use only. */
async function popularTags(view: View, scope: string | null, limit: number): Promise<[string, number][]> {
  const { data } = await view.sb.rpc("popular_tags", { p_community: scope, p_limit: limit }).throwOnError();
  return ((data || []) as { tag: string; uses: number }[]).map((t) => [t.tag, Number(t.uses)]);
}

/** Usernames matching a search, for the "people" row of search results. Throws at once, without retries: optional-list use only. */
async function matchingMakers(view: View, q: string): Promise<string[]> {
  if (!q) return [];
  const { data } = await view.sb.from("profiles").select("username").ilike("username", "%" + like(q) + "%").limit(8).retry(false).throwOnError();
  return ((data || []) as { username: string }[]).map((m) => m.username);
}

/** Trending topics for every sidebar range in one RPC (see 010_discovery.sql). Throws on failure. Optional-list use only. */
async function trendingTopics(view: View, scope: string | null): Promise<BoardMeta["trending"]> {
  const out = noTrending();
  const { data } = await view.sb.rpc("trending_topics", { p_community: scope, p_limit: 5 }).throwOnError();
  for (const r of (data || []) as { days: number; tag: string; uses: number }[]) out[r.days ? String(r.days) : ""]?.push([r.tag, Number(r.uses)]);
  return out;
}

/**
 * Open questions for the Needs help sidebar: published, unresolved discussions (no accepted answer),
 * unanswered first, then newest. Creators the viewer muted or blocked are skipped. Throws at once, without
 * retries: optional-list use only.
 */
async function openQuestions(view: View, scope: string | null): Promise<Question[]> {
  const select = "id,title,published_at,comment_count,owner:profiles!projects_owner_id_fkey(username)";
  const open = () => {
    let query = view.sb.from("projects").select(select).eq("visibility", "published").eq("kind", "discussion").is("accepted_comment_id", null).retry(false);
    if (scope) query = query.or("community.eq." + scope + ",cross_post.eq.true");
    return query;
  };
  const [unanswered, recent] = await checkedAll([
    open().eq("comment_count", 0).order("published_at", { ascending: false }).limit(10),
    open().order("published_at", { ascending: false }).limit(10),
  ]);
  const hidden = new Set(view.events.filter((e) => e.kind === "block" || e.kind === "quiet").map((e) => e.target));
  const rows = (([...(unanswered.data || []), ...(recent.data || [])]) as unknown as { id: string; title: string; published_at: string; comment_count: number; owner: { username: string } | null }[])
    .filter((r, i, all) => r.owner && !hidden.has(r.owner.username) && all.findIndex((o) => o.id === r.id) === i);
  const list = rows
    .map((r) => ({ id: r.id, title: r.title, user: r.owner!.username, date: Date.parse(r.published_at), topic: true, replies: r.comment_count }))
    .sort((a, b) => Number(a.replies > 0) - Number(b.replies > 0) || b.date - a.date)
    .slice(0, 3);
  for (const x of list) view.users.add(x.user);
  return list;
}

/** Relationships touching the given projects, plus their siblings; loads the related projects. */
async function relationsAround(view: View, ids: string[]) {
  const ok = ids.filter(isUuid);
  if (!ok.length) return [];
  const list = ok.join(",");
  const { data: first } = await view.sb.from("project_relationships").select("child_id,parent_id").or(`parent_id.in.(${list}),child_id.in.(${list})`).limit(1000).throwOnError();
  // Edges for a parent on the page already came back in the first query.
  const parents = uniq((first || []).filter((r) => !ok.includes(r.parent_id)).map((r) => r.parent_id));
  const { data: siblings } = parents.length
    ? await view.sb.from("project_relationships").select("child_id,parent_id").in("parent_id", parents.slice(0, 100)).limit(1000).throwOnError()
    : { data: [] as { child_id: string; parent_id: string }[] };
  const rels = [...(first || []), ...(siblings || []).filter((r) => !ok.includes(r.child_id))] as { child_id: string; parent_id: string }[];
  await view.load(rels.flatMap((r) => [r.parent_id, r.child_id]));
  // Only count edges whose projects are visible.
  const published = (id: string) => view.items.has(id) && !view.items.get(id)?.draft;
  return rels.filter((r) => published(r.parent_id) && published(r.child_id));
}

// ------------------------------------------------------------------------------------------------
// Project detail, edit, remake, lineage, matches and compare
// ------------------------------------------------------------------------------------------------
async function project(view: View, id: string, compareWith?: string) {
  if (!isUuid(id)) return;
  if (compareWith) await view.load([compareWith], FULL_SELECT);
  const { data: row } = await view.sb.from("projects").select(FULL_SELECT).eq("id", id).maybeSingle().throwOnError();
  // A sample post has no row, but members' remakes of it do.
  if (!row) return view.load(await lineageFamily(view.sb, id));
  const b = row as unknown as ProjectRow;
  view.add([b], true);
  const item = view.items.get(id)!;
  const sb = view.sb;

  const [family, comments, history, interests, polls, apps, analysis] = await checkedAll([
    b.kind === "project" ? lineageFamily(sb, id) : Promise.resolve([]),
    sb.from("comments").select("id,parent_id,body,vote_count,created_at,edited_at,deleted_at,author:profiles!comments_author_id_fkey(username)")
      .eq("project_id", id).order("created_at").limit(1000),
    sb.from("project_history").select("id,body,kind,created_at,actor:profiles!project_history_actor_id_fkey(username)").eq("project_id", id).order("created_at", { ascending: false }).limit(100),
    sb.from("task_interests").select("task,created_at,user:profiles!task_interests_user_id_fkey(username)").eq("project_id", id).limit(500),
    sb.from("poll_votes").select("option,created_at,user:profiles!poll_votes_user_id_fkey(username)").eq("project_id", id).limit(5000),
    view.ctx.viewer ? sb.from("adoption_requests").select("id,body,status,created_at,applicant:profiles!adoption_requests_applicant_id_fkey(username)").eq("project_id", id).order("created_at") : Promise.resolve({ data: [] }),
    sb.from("project_analysis").select("analysis").eq("project_id", id).maybeSingle(),
  ]);

  // load() skips existing ids, so fetch full fields before overlapping lineage cards.
  await view.load(family.slice(0,60), FULL_SELECT);
  await view.load(family.slice(60));
  if (item.credit) await view.load([item.credit]);

  const a = analysis.data as { analysis: Record<string, string> } | null;
  if (a) {
    // The database permits arbitrary JSON objects. React renders only text here.
    const entries = Object.entries(a.analysis || {}).filter(([, value]) => typeof value === "string");
    if (entries.length) item.analysis = Object.fromEntries(entries);
  }

  type C = { id: string; parent_id: string | null; body: string; vote_count: number; created_at: string; edited_at: string | null; deleted_at: string | null; author: { username: string } | null };
  for (const c of (comments.data || []) as unknown as C[]) {
    view.events.push({ id: c.id, kind: "comment", user: c.author?.username || "", target: id, body: c.deleted_at ? "*Comment deleted*" : c.body, ref: c.parent_id || "", date: Date.parse(c.created_at), edited: !!c.edited_at && !c.deleted_at, deleted: !!c.deleted_at });
    view.counts["vote:" + c.id] = c.vote_count;
    if (c.author) view.users.add(c.author.username);
  }
  if (b.accepted_comment_id) view.event("accepted", item.user, id, b.accepted_comment_id);
  for (const h of (history.data || []) as unknown as { id: string; body: string; created_at: string; actor: { username: string } | null }[])
    view.event("history", h.actor?.username || "", id, h.body, "", Date.parse(h.created_at), h.id);
  for (const t of (interests.data || []) as unknown as { task: string; created_at: string; user: { username: string } }[])
    view.event("interest", t.user.username, id, t.task, "", Date.parse(t.created_at));
  for (const p of (polls.data || []) as unknown as { option: string; created_at: string; user: { username: string } }[])
    view.event("poll", p.user.username, id, p.option, "", Date.parse(p.created_at));
  for (const r of (apps.data || []) as unknown as { id: string; body: string; status: string; created_at: string; applicant: { username: string } }[])
    view.event("application", r.applicant.username, id, r.body, r.status === "pending" ? "" : r.status === "accepted" ? "Accept" : "Decline", Date.parse(r.created_at), r.id);

  if (view.ctx.viewer) {
    const { data: steps } = await sb.from("step_progress").select("step").eq("project_id", id).eq("user_id", view.ctx.viewer.id).throwOnError();
    steps?.forEach((s) => view.event("done", view.me, id + s.step));
  }
  await view.reactions([id, ...view.order], view.events.filter((e) => e.kind === "comment").map((e) => e.id), [item.user]);
}

// ------------------------------------------------------------------------------------------------
// Members, inbox and personal pages
// ------------------------------------------------------------------------------------------------
async function profile(view: View, name: string) {
  const sb = view.sb;
  if (!USERNAME_PATTERN.test(name)) return;
  const { data: who } = await sb.from("profiles").select("id,username,bio").ilike("username", like(name)).maybeSingle().throwOnError();
  if (!who) return;
  view.users.add(who.username);
  if (who.bio) view.event("bio", who.username, who.username, who.bio);
  const [{ data: own }, { data: maintained }, { count }] = await checkedAll([
    sb.from("projects").select(CARD_SELECT).eq("owner_id", who.id).order("created_at", { ascending: false }).limit(200),
    sb.from("projects").select(CARD_SELECT).eq("maintainer_id", who.id).eq("visibility", "published").limit(100),
    sb.from("follows").select("follower_id", { count: "exact", head: true }).eq("followee_id", who.id),
  ]);
  view.add(own as unknown as ProjectRow[]);
  view.add(maintained as unknown as ProjectRow[]);
  view.counts["follow:" + who.username] = count || 0;
  if (view.ctx.viewer?.id === who.id) await bookmarks(view);
  await view.reactions(view.order, [], [who.username]);
}

async function bookmarks(view: View) {
  const v = view.ctx.viewer;
  if (!v) return;
  const { data } = await view.sb.from("bookmarks").select("project_id").eq("user_id", v.id).order("created_at", { ascending: false }).limit(300).throwOnError();
  await view.load((data || []).map((r) => r.project_id));
}

async function inbox(view: View, other: string, ref: string | null) {
  const v = view.ctx.viewer;
  if (!v) return;
  const sb = view.sb;
  const { data: mine } = await sb.from("conversation_members").select("conversation_id").eq("user_id", v.id).limit(500).throwOnError();
  const convIds = (mine || []).map((m) => m.conversation_id);
  const partner = new Map<string, string>();
  for (const part of chunk(convIds)) {
    const { data } = await sb.from("conversation_members").select("conversation_id,user:profiles!conversation_members_user_id_fkey(username)").in("conversation_id", part).neq("user_id", v.id).throwOnError();
    for (const m of (data || []) as unknown as { conversation_id: string; user: { username: string } }[]) partner.set(m.conversation_id, m.user.username), view.users.add(m.user.username);
  }
  // The address may spell the name differently, or name nobody.
  if (USERNAME_PATTERN.test(other)) {
    const { data } = await sb.from("profiles").select("username").ilike("username", like(other)).maybeSingle().throwOnError();
    if (data) view.users.add(data.username);
  }
  // Opening a conversation marks it read.
  const open = [...partner].find(([, u]) => u.toLowerCase() === other.toLowerCase())?.[0];
  if (open) {
    await checkedAll([
      sb.from("conversation_members").update({ last_read_at: new Date().toISOString() }).eq("conversation_id", open).eq("user_id", v.id),
      sb.from("notifications").update({ read_at: new Date().toISOString() }).eq("recipient_id", v.id).eq("type", "message").eq("link", "/messages/" + partner.get(open)).is("read_at", null),
    ]);
    // base() ran before the read receipts were written.
    for (const e of view.events)
      if (e.kind === "notice" && e.type === "message" && e.ref === "/messages/" + partner.get(open)) e.read = true;
  }
  const refs = new Set<string>();
  if (convIds.length) {
    const { data } = await sb.from("messages").select("id,conversation_id,body,project_id,created_at,sender:profiles!messages_sender_id_fkey(username)")
      .in("conversation_id", convIds.slice(0, 200)).order("created_at", { ascending: false }).limit(400).throwOnError();
    for (const m of (data || []) as unknown as { id: string; conversation_id: string; body: string; project_id: string | null; created_at: string; sender: { username: string } }[]) {
      const them = partner.get(m.conversation_id) || "";
      const fromMe = m.sender.username === v.username;
      view.event("message", m.sender.username, fromMe ? them : v.username, m.body, m.project_id || "", Date.parse(m.created_at), m.id);
      if (m.project_id) refs.add(m.project_id);
    }
  }
  const { data: own } = await sb.from("projects").select(CARD_SELECT).eq("owner_id", v.id).eq("visibility", "published").eq("kind", "project").order("published_at", { ascending: false }).limit(100).throwOnError();
  view.add(own as unknown as ProjectRow[]);
  await view.load([...refs, ...(ref ? [ref] : [])]);
}

async function inventory(view: View) {
  const v = view.ctx.viewer;
  const sb = view.sb;
  if (v) {
    const { data: items } = await sb.from("inventory_items").select("id,name,quantity,created_at").order("created_at", { ascending: false }).limit(500).throwOnError();
    for (const i of items || []) view.event("inventory", v.username, i.id, i.name, String(i.quantity), Date.parse(i.created_at));
    const ids = (items || []).map((i) => i.id);
    for (const part of chunk(ids)) {
      const { data: uses } = await sb.from("inventory_uses").select("item_id,project_id,quantity,created_at").in("item_id", part).throwOnError();
      for (const u of uses || []) view.event("use", v.username, u.item_id, String(u.quantity), u.project_id, Date.parse(u.created_at));
    }
    const { data: own } = await sb.from("projects").select(CARD_SELECT).eq("owner_id", v.id).eq("community", "hardware").eq("kind", "project").eq("status", "Completed").limit(200).throwOnError();
    view.add(own as unknown as ProjectRow[]);
  }
  const { data: builds } = await sb.from("projects").select(CARD_SELECT).eq("visibility", "published").eq("community", "hardware").eq("kind", "project").neq("materials", "").order("vote_count", { ascending: false }).limit(300).throwOnError();
  view.add(builds as unknown as ProjectRow[]);
}

async function listing(view: View, page: string, id: string) {
  const sb = view.sb;
  const published = () => sb.from("projects").select(CARD_SELECT).eq("visibility", "published");
  if (page === "workshop") view.add((await published().eq("kind", "discussion").order("published_at", { ascending: false }).limit(60).throwOnError()).data as unknown as ProjectRow[]);
  else if (page === "materials" && !id) view.add((await published().eq("community", "hardware").eq("kind", "project").neq("materials", "").limit(500).throwOnError()).data as unknown as ProjectRow[]);
  else if (page === "materials") view.add((await published().eq("kind", "project").ilike("materials", "%" + like(safeDecode(id).slice(0, 100)) + "%").limit(60).throwOnError()).data as unknown as ProjectRow[]);
  else if (page === "impact") {
    view.add((await published().eq("kind", "project").order("published_at", { ascending: false }).limit(2000).throwOnError()).data as unknown as ProjectRow[]);
    const { data } = await sb.from("task_interests").select("project_id,user:profiles!task_interests_user_id_fkey(username)").limit(5000).throwOnError();
    for (const t of (data || []) as unknown as { project_id: string; user: { username: string } }[]) view.event("interest", t.user.username, t.project_id);
  }
  await view.reactions(view.order);
}

/** Sources for the editor (/new?parents=…) and the combine page. */
async function sources(view: View, params: URLSearchParams, combine: boolean) {
  const ids = split(params.get("parents") || "").filter(isUuid).slice(0, 10);
  await view.load(ids, FULL_SELECT);
  if (combine) {
    const { data } = await view.sb.from("projects").select(FULL_SELECT).eq("visibility", "published").eq("kind", "project").eq("permission", "Allowed").neq("license", "No remakes").order("vote_count", { ascending: false }).limit(60).throwOnError();
    view.add(data as unknown as ProjectRow[]);
  }
}

// ------------------------------------------------------------------------------------------------
// Entry points
// ------------------------------------------------------------------------------------------------
export async function buildView(ctx: Ctx, path: string): Promise<Data> {
  const url = new URL(path || "/", "https://remade.local");
  const [, page = "", id = "", mode = ""] = url.pathname.split("/");
  const view = new View(ctx);
  let meta: BoardMeta | undefined;
  await base(view, page === "notifications");
  if (BOARD_PAGES.includes(page)) meta = await board(view, url.pathname + url.search);
  else if ((page === "build" || page === "workshop") && id && id !== "create") await project(view, id);
  else if (page === "matches") await project(view, id);
  else if (page === "compare") await project(view, id, url.searchParams.get("q") || undefined);
  else if (page === "profile") await profile(view, safeDecode(id) || view.me);
  else if (page === "collections") {
    await bookmarks(view);
    await view.reactions(view.order);
  }
  else if (page === "messages") await inbox(view, safeDecode(id), url.searchParams.get("ref"));
  else if (page === "inventory" || page === "discover") await inventory(view);
  else if (page === "combine") await sources(view, url.searchParams, true);
  else if (page === "new" || page === "create" || (page === "workshop" && id === "create")) await sources(view, url.searchParams, false);
  else if (["workshop", "materials", "impact"].includes(page)) await listing(view, page, id);
  // Sample cards on these pages show how many members remade them. Feeds load the same in board().
  if (["profile", "collections", "inventory", "discover", "materials"].includes(page)) await view.sampleRemakes();
  // Lists can do without attribution for a moment; pages that open or edit a project must not leave it out.
  else if (!meta) await view.credit();

  const items = view.list();
  const usernames = uniq([...view.users, ...items.map((x) => x.maintainer)].filter(Boolean));
  const profiles: NonNullable<Data["profiles"]> = Object.create(null);
  for (const part of chunk(usernames)) {
    const { data } = await ctx.sb.from("profiles").select("username,display_name,avatar_url").in("username", part).throwOnError();
    for (const p of data || []) profiles[p.username] = { name: p.display_name, avatar: p.avatar_url };
  }
  return {
    me: view.me,
    users: Object.keys(profiles),
    items,
    events: view.events,
    counts: view.counts,
    profiles,
    demo: false,
    vision: !!process.env.OPENAI_API_KEY,
    ...(meta ? { board: meta } : {}),
  };
}

/** Grouped search suggestions for the header search box. */
export async function suggest(ctx: Ctx, term: string): Promise<Lookup[]> {
  const q = term.trim().slice(0, 100), sb = ctx.sb, pattern = "%" + like(q) + "%";
  const n = q ? 3 : 2;
  const titles = (kind: string) => sb.from("projects").select("id,title,kind").eq("visibility", "published").eq("kind", kind).ilike("title", pattern).order("vote_count", { ascending: false }).limit(n);
  const [projects, discussions, makers, tags, materials, repos] = await checkedAll([
    titles("project"),
    titles("discussion"),
    sb.from("profiles").select("username").ilike("username", pattern).limit(n),
    sb.rpc("popular_tags", { p_community: null, p_limit: 50 }),
    sb.from("projects").select("materials").eq("visibility", "published").ilike("materials", pattern).limit(20),
    sb.from("projects").select("id,repo_url").eq("visibility", "published").neq("repo_url", "").ilike("repo_url", pattern).limit(n),
  ]);
  const href = (x: { id: string; kind: string }) => (x.kind === "discussion" ? "/workshop/" : "/build/") + x.id;
  const lower = q.toLowerCase();
  const out: Lookup[] = [
    ...(projects.data || []).map((x) => ({ title: x.title, href: href(x), group: "Projects" })),
    ...(makers.data || []).map((m) => ({ title: m.username, href: "/profile/" + m.username, group: "Makers" })),
    ...((tags.data || []) as { tag: string }[]).filter((t) => t.tag.toLowerCase().includes(lower)).slice(0, n).map((t) => ({ title: t.tag, href: "/search?tag=" + encodeURIComponent(t.tag), group: "Tags" })),
    ...(discussions.data || []).map((x) => ({ title: x.title, href: href(x), group: "Discussions" })),
    ...uniq((materials.data || []).flatMap((m) => split(m.materials)).filter((m) => m.toLowerCase().includes(lower))).slice(0, n).map((m) => ({ title: m, href: "/materials/" + encodeURIComponent(m), group: "Materials" })),
    ...(repos.data || []).map((r) => ({ title: r.repo_url, href: "/build/" + r.id, group: "Repositories" })),
  ];
  return out;
}

// Supabase resolves failed PostgREST requests with an error field. Preserve
// optional empty results, but never render a partial batch as a successful view.
async function checkedAll<T extends readonly unknown[] | []>(queries: T) {
  const results = await Promise.all(queries);
  for (const result of results) {
    if (result && typeof result === "object" && "error" in result && result.error)
      throw new Error("Database query failed", { cause: result.error });
  }
  return results;
}
