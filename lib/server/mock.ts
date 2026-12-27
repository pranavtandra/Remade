/**
 * Mock posts built into the site: adds the content in demo/ to what each page loads from Supabase.
 * Nothing is stored, so the posts are read-only and leave no trace. Switched on by MOCK_POSTS in
 * next.config.mjs; delete that line to remove them.
 */
import { boardData, lookup, SORTS, type Lookup, type Sort } from "../../app/board-data";
import { parents, safeDecode, software, split, type BoardMeta, type Data, type EventRow, type Item } from "../../app/model";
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
  for (const f of data.follows) add("follow:" + f.target);
  return {
    ...none,
    users: people.map((u) => u.username),
    items: posts.map((p) => p.item).sort((a, b) => b.date - a.date),
    events,
    counts,
    profiles: Object.fromEntries(people.map((u) => [u.username, { name: u.name, avatar: "" }])),
  };
}

/** The post and everything connected to it through remakes. */
function family(items: Item[], id: string) {
  const found = new Set([id]);
  for (let size = 0; size !== found.size; ) {
    size = found.size;
    for (const x of items) {
      const sources = parents(x);
      if (found.has(x.id)) sources.forEach((k) => found.add(k));
      else if (sources.some((k) => found.has(k))) found.add(x.id);
    }
  }
  return items.filter((x) => found.has(x.id)).sort((a, b) => Number(b.id === id) - Number(a.id === id));
}

/** The mock posts a page other than a feed shows. */
function pageItems(items: Item[], url: URL): Item[] {
  const [, page, rawId = ""] = url.pathname.split("/");
  const id = safeDecode(rawId);
  if (["build", "workshop", "matches", "compare"].includes(page) && isDemoId(id)) {
    const other = page === "compare" && items.find((x) => x.id === url.searchParams.get("q"));
    return [...new Set([...family(items, id), ...(other ? [other] : [])])];
  }
  if (page === "compare") return items.filter((x) => x.id === url.searchParams.get("q"));
  if (page === "profile") return items.filter((x) => x.user.toLowerCase() === id.toLowerCase());
  if (page === "workshop" && !id) return items.filter((x) => x.topic);
  if (page === "materials") return items.filter((x) => !x.topic && (id ? x.materials.toLowerCase().includes(id.toLowerCase()) : !software(x) && x.materials));
  if (page === "inventory" || page === "discover") return items.filter((x) => !x.topic && !software(x) && x.materials);
  if (page === "impact") return items.filter((x) => !x.topic);
  return [];
}

/** Adds the mock posts to a feed: each side is already filtered, so they only need ranking together. */
function mergeBoard(view: Data, real: BoardMeta, source: Mock, path: string) {
  const mine = view.events.filter((e) => e.user === view.me);
  const added = boardData({ ...source, me: view.me, events: [...mine, ...source.events] }, path);
  const params = new URL(path, "https://remade.local").searchParams;
  const sortParam = params.get("sort") || "";
  const rank = SORTS[Object.hasOwn(SORTS, sortParam) ? (sortParam as Sort) : "Hot"];
  const metrics = { ...real.metrics, ...added.board.metrics };
  const context = {
    metrics,
    has: (kind: string, target: string) => mine.some((e) => e.kind === kind && e.target === target),
    stock: "",
  };
  const limit = Math.min(500, Math.max(12, Math.floor(Number(params.get("limit")) || 12)));
  const items = [...view.items.filter((x) => metrics[x.id]), ...added.items]
    .sort((a, b) => rank(b, context) - rank(a, context) || b.date - a.date)
    .slice(0, limit);
  const tally = (a: [string, number][], b: [string, number][], size: number) => {
    const sum = new Map(a);
    for (const [tag, n] of b) sum.set(tag, (sum.get(tag) || 0) + n);
    return [...sum].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).slice(0, size);
  };
  const board: BoardMeta = {
    metrics,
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
  const extra = feed ? [] : pageItems(source.items, url);
  const items = feed ? feed.items : [...view.items, ...extra];
  const shown = new Set(items.map((x) => x.id));
  const [, page, rawName = ""] = url.pathname.split("/");
  const person = page === "profile" ? source.users.find((u) => u.toLowerCase() === safeDecode(rawName).toLowerCase()) : undefined;
  // Votes are sent as counts. Discussion is only sent with the post it belongs to.
  const events = source.events.filter((e) =>
    (e.kind === "bio" && e.user === person) ||
    (page === "impact" && e.kind === "interest") ||
    (["comment", "accepted", "interest"].includes(e.kind) && isDemoId(rawName) && e.target === rawName));
  const wanted = new Set([...shown, ...events.map((e) => e.id)]);
  const counts = Object.fromEntries(Object.entries(source.counts).filter(([key]) => wanted.has(key.slice(key.indexOf(":") + 1)) || key === "follow:" + person));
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
  const all = [...real, ...lookup(source, term.trim().slice(0, 100))];
  return [...new Set(all.map((x) => x.group))].flatMap((group) =>
    all.filter((x, i) => x.group === group && all.findIndex((o) => o.href === x.href) === i).slice(0, size));
}

export const mockReplies = (id: string): number | undefined => (isDemoId(id) ? mock().counts["comment:" + id] || 0 : undefined);

/** Whether an action is aimed at a mock post, comment or maker, none of which exist in the database. */
export function targetsMock(p: Record<string, unknown>) {
  const source = mock();
  if (!source.items.length) return false;
  const item = (p.item && typeof p.item === "object" ? p.item : {}) as Partial<Item>;
  const ids = [p.target, p.ref, item.id, item.parent, item.credit, ...split(String(item.extra || ""))];
  return ids.some((id) => typeof id === "string" && isDemoId(id)) ||
    (["follow", "message", "quiet", "block"].includes(String(p.kind)) && source.users.includes(String(p.target)));
}
