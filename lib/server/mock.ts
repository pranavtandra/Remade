/**
 * Sample posts built into the site: adds the content in demo/ to what each page loads from Supabase.
 * They are not stored, so nobody can edit, vote on or discuss them. Members can save and remake them
 * (samples.ts); a remake is the member's own project. Switched on by MOCK_POSTS in next.config.mjs;
 * delete that line to remove them.
 */
import { boardData, lookup, SORTS, type Lookup, type Sort } from "../../app/board-data";
import { allowed, parents, sampleNote, safeDecode, software, split, type BoardMeta, type Data, type EventRow, type Item } from "../../app/model";
import { dataset, demoId, isDemoId } from "../../demo/dataset.mjs";

const DAY = 86400000;
type Mock = Data & { profiles: NonNullable<Data["profiles"]>; counts: Record<string, number> };
const none: Mock = { me: "", users: [], items: [], events: [], counts: {}, profiles: {} };

/** Dates follow the current day, so every server instance shows the same ones and the feed stays recent. */
let cached = { day: -1, data: none };
function mock(): Mock {
  if (process.env.MOCK_POSTS !== "true") return none;
  const day = Math.floor(Date.now() / DAY);
  if (cached.day !== day) cached = { day, data: build(day * DAY) };
  return cached.data;
}

function build(now: number): Mock {
  const data = dataset(now);
  const posts = data.posts as { key: string; accepted?: string; item: Item }[];
  const people = data.users.filter((u) => !u.voter);
  const events: EventRow[] = [
    ...data.comments.map((c) => ({ id: c.id, kind: "comment", user: c.user, target: c.post, body: c.body, ref: c.parent, date: c.date })),
    ...[...data.votes, ...data.commentVotes].map((v) => ({ id: v.id, kind: "vote", user: v.user, target: v.target, body: "", ref: "", date: v.date })),
    ...data.interests.map((i) => ({ id: i.id, kind: "interest", user: i.user, target: i.target, body: i.task, ref: "", date: i.date })),
    ...people.map((u) => ({ id: u.id, kind: "bio", user: u.username, target: u.username, body: u.bio, ref: "", date: u.joined })),
    ...posts.map((p) => ({ id: demoId("accepted", p.key), kind: "accepted", user: p.item.user, target: p.item.id, body: p.accepted || "", ref: "", date: p.item.date })).filter((e) => e.body),
  ];
  const counts: Record<string, number> = {};
  const add = (key: string) => (counts[key] = (counts[key] || 0) + 1);
  for (const e of events) if (e.kind === "vote" || e.kind === "comment") add(e.kind + ":" + e.target);
  for (const f of data.follows) add("follow:" + f.target), add("following:" + f.user);
  return {
    ...none,
    users: people.map((u) => u.username),
    items: posts.map((p) => p.item).sort((a, b) => b.date - a.date),
    events,
    counts,
    profiles: Object.fromEntries(people.map((u) => [u.username, { name: u.name, avatar: "", sample: true }])),
  };
}

/** These posts and everything connected to them through remakes, the posts themselves first. */
function family(items: Item[], ids: string[]) {
  const found = new Set(ids);
  for (let size = 0; size !== found.size; ) {
    size = found.size;
    for (const x of items) {
      const sources = parents(x);
      if (found.has(x.id)) sources.forEach((k) => found.add(k));
      else if (sources.some((k) => found.has(k))) found.add(x.id);
    }
  }
  return items.filter((x) => found.has(x.id)).sort((a, b) => Number(ids.includes(b.id)) - Number(ids.includes(a.id)));
}

/** A sample post, or undefined when there is none with this id or samples are switched off. */
export const samplePost = (id: unknown) => mock().items.find((x) => x.id === id);
/** Ids of the samples connected to the given ones. Other ids are ignored. */
export function sampleFamily(ids: string[]) {
  const samples = ids.filter((id) => samplePost(id));
  return samples.length ? family(mock().items, samples).map((x) => x.id) : [];
}
export const isSampleName = (name: string) => mock().users.some((u) => u.toLowerCase() === name.toLowerCase());

/** The mock posts a page other than a feed shows, besides the ones its real posts credit. */
function pageItems(items: Item[], url: URL, view: Data): Item[] {
  const [, page, rawId = ""] = url.pathname.split("/");
  const id = safeDecode(rawId);
  const saved = new Set(view.events.filter((e) => e.kind === "save" && e.user === view.me).map((e) => e.target));
  if (["build", "workshop", "matches", "compare"].includes(page) && id && id !== "create") {
    const related = family(items, [id, ...view.items.flatMap(parents)]);
    const other = page === "compare" ? items.filter((x) => x.id === url.searchParams.get("q")) : [];
    return [...related.filter((x) => x.id === id), ...related.filter((x) => x.id !== id), ...other];
  }
  if (page === "collections") return items.filter((x) => saved.has(x.id));
  if (page === "profile") {
    const mine = (id || view.me).toLowerCase() === view.me.toLowerCase();
    return items.filter((x) => (mine ? saved.has(x.id) : isUnclaimedSample(view, id) && x.user.toLowerCase() === id.toLowerCase()));
  }
  if (page === "combine") return items.filter((x) => allowed(x));
  if (page === "workshop" && !id) return items.filter((x) => x.topic);
  if (page === "materials") return items.filter((x) => !x.topic && (id ? x.materials.toLowerCase().includes(id.toLowerCase()) : !software(x) && x.materials));
  if (page === "inventory" || page === "discover") return items.filter((x) => !x.topic && !software(x) && x.materials);
  if (page === "impact") return items.filter((x) => !x.topic);
  return [];
}

/** Whether a name belongs to a sample maker and no member has it. A real profile always wins. */
const isUnclaimedSample = (view: Data, name: string) =>
  isSampleName(name) && !view.users.some((u) => u.toLowerCase() === name.toLowerCase());

/** Adds the mock posts to a feed: each side is already filtered, so they only need ranking together. */
function mergeBoard(view: Data, real: BoardMeta, source: Mock, path: string) {
  const mine = view.events.filter((e) => e.user === view.me);
  const url = new URL(path, "https://remade.local"), params = url.searchParams;
  const limit = Math.min(500, Math.max(12, Math.floor(Number(params.get("limit")) || 12)));
  // Every sample that matches, because members' remakes of them change the order below.
  url.searchParams.set("limit", "500");
  const added = boardData({ ...source, me: view.me, events: [...mine, ...source.events] }, url.pathname + url.search);
  for (const x of real.index) for (const id of parents(x)) if (added.board.metrics[id]) added.board.metrics[id].remakes++;
  const sortParam = params.get("sort") || "";
  const rank = SORTS[Object.hasOwn(SORTS, sortParam) ? (sortParam as Sort) : "Hot"];
  const metrics = { ...real.metrics, ...added.board.metrics };
  const context = {
    metrics,
    has: (kind: string, target: string) => mine.some((e) => e.kind === kind && e.target === target),
    stock: "",
  };
  const items = [...view.items.filter((x) => metrics[x.id]), ...added.items]
    .sort((a, b) => rank(b, context) - rank(a, context) || b.date - a.date)
    .slice(0, limit);
  const tally = (a: [string, number][], b: [string, number][], size: number) => {
    const sum = new Map(a);
    for (const [tag, n] of b) sum.set(tag, (sum.get(tag) || 0) + n);
    return [...sum].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).slice(0, size);
  };
  const listed = new Set(items.map((x) => x.id));
  const board: BoardMeta = {
    metrics: Object.fromEntries(Object.entries(metrics).filter(([id]) => listed.has(id))),
    total: real.total + added.board.total,
    index: [...real.index, ...added.board.index],
    popular: tally(real.popular, added.board.popular, path.startsWith("/topics") ? 500 : 6),
    makers: [...real.makers, ...added.board.makers].slice(0, 8),
    trending: Object.fromEntries(Object.entries(real.trending).map(([days, tags]) => [days, tally(tags, added.board.trending[days] || [], 5)])),
    questions: [...real.questions, ...added.board.questions].sort((a, b) => Number(a.replies > 0) - Number(b.replies > 0) || b.date - a.date).slice(0, 3),
  };
  // Related real posts that are loaded but not listed stay available to the remake panels.
  return { items: [...items, ...view.items.filter((x) => !metrics[x.id])], board };
}

export function withMockPosts(view: Data, path: string): Data {
  const source = mock();
  if (!source.items.length) return view;
  const url = new URL(path, "https://remade.local");
  const feed = view.board && mergeBoard(view, view.board, source, url.pathname + url.search);
  const named = new Set([
    ...view.items.flatMap((x) => [...parents(x), x.credit]),
    ...split(url.searchParams.get("parents") || ""), url.searchParams.get("credit") || "",
  ]);
  const extra = feed ? [] : [...new Set([...pageItems(source.items, url, view), ...source.items.filter((x) => named.has(x.id))])];
  const items = feed ? feed.items : [...view.items, ...extra];
  const shown = new Set(items.map((x) => x.id));
  const [, page, rawName = ""] = url.pathname.split("/");
  const name = safeDecode(rawName);
  // The inbox needs to know a sample maker too, to explain why there is no conversation.
  const person = ["profile", "messages"].includes(page) && isUnclaimedSample(view, name)
    ? source.users.find((u) => u.toLowerCase() === name.toLowerCase()) : undefined;
  // Votes are sent as counts. Discussion is only sent with the post it belongs to.
  const events = source.events.filter((e) =>
    (e.kind === "bio" && e.user === person) ||
    (page === "impact" && e.kind === "interest") ||
    (["comment", "accepted", "interest"].includes(e.kind) && isDemoId(rawName) && e.target === rawName));
  const wanted = new Set([...shown, ...events.map((e) => e.id)]);
  const counts = Object.fromEntries(Object.entries(source.counts).filter(([key]) => wanted.has(key.slice(key.indexOf(":") + 1)) || key === "follow:" + person || key === "following:" + person));
  const names = new Set([...items.map((x) => x.user), ...events.map((e) => e.user), ...(feed ? [...feed.board.makers, ...feed.board.questions.map((q) => q.user)] : []), ...(person ? [person] : [])]);
  const users = source.users.filter((u) => names.has(u));
  return {
    ...view,
    ...(feed ? { board: feed.board } : {}),
    items,
    events: [...view.events, ...events],
    counts: { ...view.counts, ...counts },
    users: [...new Set([...view.users, ...users])],
    profiles: { ...Object.fromEntries(users.map((u) => [u, source.profiles[u]])), ...view.profiles },
  };
}

/** Mock projects for the recommendation engine. */
export const mockProjects = (muted: Set<string>, input: unknown) =>
  mock().items.filter((x) => !x.topic && (!muted.has(x.community) || x.id === input));

/** Search suggestions, at most as many per group as the real ones. */
export function withMockSuggestions(real: Lookup[], term: string): Lookup[] {
  const source = mock();
  if (!source.items.length) return real;
  const size = term.trim() ? 3 : 2;
  const all = [...real, ...lookup(source, term.trim().slice(0, 100)).map((x) =>
    ["Projects", "Discussions", "Makers"].includes(x.group) ? { ...x, sample: true } : x)];
  return [...new Set(all.map((x) => x.group))].flatMap((group) =>
    all.filter((x, i) => x.group === group && all.findIndex((o) => o.href === x.href) === i).slice(0, size));
}

export const mockReplies = (id: string): number | undefined => (isDemoId(id) ? mock().counts["comment:" + id] || 0 : undefined);

/**
 * Why an action aimed at a sample post or comment is refused, or undefined when it may go ahead. Saving
 * and remaking are allowed. Actions that name a maker are decided in mutations.ts, where members are known.
 */
export function sampleRefusal(p: Record<string, unknown>) {
  if (!mock().items.length || p.action === "publish" || p.action === "draft") return;
  if (isDemoId(p.target) && !(p.action === "event" && p.kind === "save")) return sampleNote.post;
  if (isDemoId(p.ref)) return "Sample projects can't be attached. Choose one shared by a member.";
}
