export type Item = {
  analysis?: Record<string, string>;
  vector?: number[];
  community: string;
  extra: string;
  cross: string;
  repo: string;
  readme: string;
  stack: string;
  requirements: string;
  skills: string;
  tasks: string;
  history: string;
  reuse: string;
  demoUrl: string;
  specs: string;
  disposal: string;
  devices: string;
  permission: string;
  completion: string;
  activity: string;
  hardware: string;
  maintainer: string;
  relationship: string;
  credit: string;

  id: string;
  user: string;
  title: string;
  summary: string;
  materials: string;
  source: string;
  original: string;
  use: string;
  kg: string;
  basis: string;
  status: string;
  tools: string;
  steps: string;
  hours: string;
  cost: string;
  level: string;
  category: string;
  notes: string;
  parent: string;
  change: string;
  photos: string[];
  date: number;
  topic: boolean;
  license: string;
  purchased: string;
  /** A private, unpublished post (Supabase mode only). */
  draft?: boolean;
};
export const blank: Item = {
  community: "hardware",
  extra: "",
  cross: "",
  repo: "",
  readme: "",
  stack: "",
  requirements: "",
  skills: "",
  tasks: "",
  history: "",
  reuse: "",
  demoUrl: "",
  specs: "",
  disposal: "",
  devices: "",
  permission: "Allowed",
  completion: "",
  activity: "",
  hardware: "",
  maintainer: "",
  relationship: "Remade from",
  credit: "",

  id: "",
  user: "",
  title: "",
  summary: "",
  materials: "",
  source: "",
  original: "",
  use: "",
  kg: "",
  basis: "Estimated",
  status: "Completed",
  tools: "",
  steps: "",
  hours: "1",
  cost: "0",
  level: "Beginner",
  category: "Home",
  notes: "",
  parent: "",
  change: "",
  photos: [],
  date: 0,
  topic: false,
  license: "Attribution",
  purchased: "",
};
export type Community = "software" | "hardware";
export const asCommunity = (v: string | null | undefined): Community | undefined =>
  v === "software" || v === "hardware" ? v : undefined;

/** Discussion categories per community. The first is the default. */
export const topicCategories: Record<Community, string[]> = {
  software: ["Technical Questions", "Project Ideas", "Abandoned Projects", "Looking for Contributors", "Code Review", "Debugging Help", "Open Source", "Project Adoption", "Hardware Integration"],
  hardware: ["Project Ideas", "What Can I Make?", "Material Identification", "Repair Help", "Electronics", "Robotics", "Design Feedback", "Component Sourcing", "Software Integration"],
};
/** Project statuses per community. The first is the default for a new project. */
export const projectStatuses: Record<Community, string[]> = {
  software: ["Abandoned", "Open for Adoption", "Looking for Contributors", "Work in Progress", "Seeking Maintainer", "Revived", "Completed", "Archived"],
  hardware: ["Completed", "Work in progress", "Prototype", "Need help"],
};
/** Post types that publish a project. A type other than "Project" is also the project's status. */
const projectTypes: Record<Community, string[]> = {
  software: ["Project", "Open for Adoption", "Looking for Contributors"],
  hardware: ["Project"],
};
const topicTypes: Record<Community, string[]> = {
  software: ["Discussion", "Question", "Looking for Contributors", "Project idea", "Collaboration request", "Help request", "Poll", "Progress update", "Project showcase", "Repository showcase"],
  hardware: ["Discussion", "Question", "Looking for Contributors", "Project idea", "Collaboration request", "Help request", "Poll", "Progress update", "Project showcase", "What can I make?", "Repair assistance", "Material showcase"],
};
/** Post types offered in the editor. A project type and a topic type may share a name; projects win. */
export const postTypes = (c: Community) => [...new Set([...projectTypes[c], ...topicTypes[c]])];
export const isProjectType = (c: Community, type: string) => projectTypes[c].includes(type);
export const isTopicType = (c: Community, type: string) => topicTypes[c].includes(type);
/** The post type a draft currently represents. */
export function postType(x: Pick<Item, "community" | "topic" | "status">) {
  const c = asCommunity(x.community) ?? "hardware";
  if (x.topic) return x.status;
  return isProjectType(c, x.status) ? x.status : "Project";
}

const defaultProjectCategory: Record<Community, string> = { software: "Developer Tools", hardware: "Home" };
const defaultLicense: Record<Community, string> = { software: "Unknown", hardware: "Attribution" };

/**
 * Fields that follow from a draft's post type. Without `current` (a new draft) every field gets its
 * community default. With `current` (switching type on an existing draft) the author's own choices are
 * kept where still valid: license always, category if it fits the new kind, status if it is an
 * ordinary project status.
 */
export function draftDefaults(community: Community, type: string, current?: Pick<Item, "category" | "topic" | "status" | "license">, pinTopic?: boolean) {
  // `pinTopic` fixes project vs discussion when a type name exists as both ("Looking for Contributors" in m/software).
  const topic = pinTopic ?? (postTypes(community).includes(type) && !isProjectType(community, type));
  let status: string;
  if (topic) status = type;
  else if (type !== "Project" && isProjectType(community, type)) status = type;
  else if (current && !current.topic && projectStatuses[community].includes(current.status) && !isProjectType(community, current.status)) status = current.status;
  else status = projectStatuses[community][0];
  let category: string;
  if (current?.category && (topic ? topicCategories[community].includes(current.category) : !current.topic)) category = current.category;
  else category = topic ? topicCategories[community][0] : defaultProjectCategory[community];
  return { topic, status, category, license: current ? current.license : defaultLicense[community] };
}

/** A published post or a remake keeps its community and its kind (project or discussion). */
export const kindLocked = (draft: Pick<Item, "id" | "parent">) => !!(draft.id || draft.parent);

/** Post types the editor offers for this draft: all of them for a new post, only its own kind once locked. */
export function typesFor(draft: Pick<Item, "id" | "parent" | "community" | "topic">) {
  const c = asCommunity(draft.community) ?? "hardware";
  const all = postTypes(c);
  if (!kindLocked(draft)) return all;
  return all.filter((t) => (draft.topic ? isTopicType(c, t) : isProjectType(c, t)));
}

/** Change a draft's post type. A locked draft keeps its kind; a type of the other kind leaves it unchanged. */
export function retype(draft: Pick<Item, "id" | "parent" | "community" | "category" | "topic" | "status" | "license">, type: string) {
  const c = asCommunity(draft.community) ?? "hardware";
  if (!kindLocked(draft)) return draftDefaults(c, type, draft);
  if (!typesFor(draft).includes(type)) return { topic: draft.topic, status: draft.status, category: draft.category, license: draft.license };
  return draftDefaults(c, type, draft, draft.topic);
}

/** Move a draft to another community, keeping it a project or a discussion and keeping its type when that type exists there. */
export function switchCommunity(draft: Pick<Item, "community" | "topic" | "status">, community: Community) {
  const from = asCommunity(draft.community) ?? "hardware", type = postType(draft);
  const same = postTypes(community).includes(type) && isProjectType(community, type) === isProjectType(from, type);
  return { community, ...draftDefaults(community, same ? type : draft.topic ? "Discussion" : "Project") };
}

/** Bring a stored post's type-dependent fields into line with what the editor offers (old seed data, old drafts). */
export function normalizeDraft<T extends Item>(x: T): T {
  // Only discussions are corrected: an unlisted project status may be a legacy value the author chose, so it is kept.
  if (!x.topic) return x;
  const c = asCommunity(x.community) ?? "hardware";
  const statusOk = isTopicType(c, x.status), categoryOk = topicCategories[c].includes(x.category);
  if (statusOk && categoryOk) return x;
  return { ...x, status: statusOk ? x.status : "Discussion", category: categoryOk ? x.category : topicCategories[c][0] };
}

/** Reasons offered when reporting a post, comment or member. Shared by every report form. */
export const reportReasons = ['Spam','Harassment','Scam or impersonation','Unsafe advice','Misattribution','Other'] as const
/** Notification categories. A notice stores its key in `type`; a `preference` event with that key as target turns the category off. */
export const noticeTypes = {upvoted:'Upvotes',commented:'Comments on your posts',replied:'Replies to you',mentioned:'Mentions',message:'Messages',followed:'New followers',remade:'Remakes and combinations',adoption:'Adoption requests',accepted:'Accepted answers',interest:'Task interest'} as const
export const isNoticeType = (v: string): v is NoticeType => Object.hasOwn(noticeTypes, v)
/** Best-effort type for notices stored before `type` existed, from their wording. */
function legacyNoticeType(body: string): NoticeType | undefined {
  const rules: [RegExp, NoticeType][] = [[/^upvoted /,'upvoted'],[/^commented on /,'commented'],[/^replied to you/,'replied'],[/^mentioned you/,'mentioned'],[/^sent a message/,'message'],[/^followed you/,'followed'],[/^(remade|combined) /,'remade'],[/adoption/,'adoption'],[/^accepted your answer/,'accepted'],[/^is interested in /,'interest']]
  return rules.find(([r]) => r.test(body))?.[1]
}
export type NoticeType = keyof typeof noticeTypes
export type EventRow = {
  id: string;
  user: string;
  target: string;
  kind: string;
  body: string;
  ref: string;
  date: number;
  /** Notification category, on `notice` events only. */
  type?: NoticeType;
  /** Whether a notice has been read (Supabase mode keeps read notices; the demo deletes them). */
  read?: boolean;
  /** Comment state (Supabase mode). */
  edited?: boolean;
  deleted?: boolean;
};
/** Per-project engagement counts computed on the server for the feed. */
export type Metrics = { votes: number; replies: number; remakes: number };
/** Lightweight project summary used for lineage, sidebars and remake panels on feed pages. */
export type IndexItem = Pick<Item, "id" | "title" | "user" | "parent" | "extra" | "community" | "status" | "license" | "permission" | "repo" | "original" | "photos" | "topic">;
export type BoardMeta = {
  metrics: Record<string, Metrics>;
  total: number;
  index: IndexItem[];
  popular: [string, number][];
  makers: string[];
  /** Most used topics (tags) among published posts, per time range. Keys are TREND_RANGES days ("" = all time). */
  trending: Record<string, [string, number][]>;
  /** Open community questions for the Needs help sidebar: unanswered first, then most recent. */
  questions: Question[];
};
/** One open question in the Needs help sidebar. */
export type Question = Pick<Item, "id" | "title" | "user" | "date" | "topic"> & { replies: number };
/** Trending-topic time ranges: label → days ("" = all time). */
export const TREND_RANGES: [string, string][] = [["Today", "1"], ["This week", "7"], ["This month", "30"], ["All time", ""]];
/** The signed-in member's own account, sent only to that member (Supabase mode). */
export type Viewer = {
  id: string;
  email: string;
  username: string;
  usernameConfirmed: boolean;
  onboarded: boolean;
  displayName: string;
  avatar: string;
  bio: string;
  website: string;
  github: string;
  location: string;
  interests: string[];
  communities: string[];
  providers: string[];
};
/** Present when real accounts are enabled. `providers` lists the OAuth logins configured for sign-in. */
export type AuthInfo = { mode: "supabase"; providers: string[]; viewer?: Viewer };
/** Public display details for members shown on a page. */
export type PublicProfile = { name: string; avatar: string; /** A fictional maker of the built-in samples, not a member. */ sample?: boolean };
export type Data = {board?:BoardMeta;
  auth?: AuthInfo;
  /** Server-computed counts keyed "kind:target" (e.g. "vote:<id>", "follow:<username>"). */
  counts?: Record<string, number>;
  profiles?: Record<string, PublicProfile>;
  version?: number;
  demo?: boolean;
  vision?: boolean;
  me: string;
  users: string[];
  items: Item[];
  events: EventRow[];
};
/** A count from the server when available, otherwise counted from events (demo mode). */
export function countOf(d: Pick<Data, "counts" | "events">, kind: string, target: string) {
  const known = d.counts?.[kind + ":" + target];
  return known !== undefined ? known : d.events.filter((e) => e.kind === kind && e.target === target).length;
}
export const split = (s: string) =>
  s
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean);
export function tokens(s: string) {
  return [
    ...new Set(
      s
        .toLowerCase()
        .replace(/plastic (?:beverage )?bottles?|pet bottles?/g, "bottle")
        .replace(/jeans/g, "denim")
        .replace(/cooler|cooling/g, "fan")
        .match(/[a-z]{3,}/g)
        ?.map((x) => x.replace(/s$/, ""))
        .filter(
          (x) =>
            ![
              "the",
              "and",
              "with",
              "for",
              "old",
              "two",
              "one",
              "scrap",
              "discarded",
              "reclaimed",
              "salvaged",
              "from",
              "computer",
              "laptop",
            ].includes(x),
        ),
    ),
  ];
}
function overlap(a: string, b: string) {
  let l = tokens(a),
    r = tokens(b);
  return (
    l.filter((t) => r.includes(t)).length / (new Set([...l, ...r]).size || 1)
  );
}
export function coverage(s: string, b: Item) {
  let all = split(b.materials),
    have = all.filter((m) => overlap(m, s) > 0);
  return {
    have,
    missing: all.filter((m) => !have.includes(m)),
    score: Math.round((100 * have.length) / (all.length || 1)),
  };
}
export function score(a: Item, b: Item) {
  return Math.round(
    35 * overlap(a.materials, b.materials) +
      30 * overlap(a.title + " " + a.summary, b.title + " " + b.summary) +
      15 * overlap(a.steps, b.steps) +
      10 * overlap(a.tools, b.tools) +
      10 * Number(a.category === b.category),
  );
}
export function impact(items: Item[], basis: string) {
  return [...new Map(items.map((i) => [i.id, i])).values()]
    .reduce(
      (sum, i) =>
        sum +
        (i.community === "hardware" &&
        !i.topic &&
        i.status === "Completed" &&
        i.basis === basis
          ? Number(i.kg)
          : 0),
      0,
    )
    .toFixed(2);
}
export function trend(points: number, date: number, now = Date.now()) {
  return points / (2 + Math.max(0, now - date) / 3600000) ** 1.35;
}
export function visible(e: EventRow, u: string) {
  return (
    [
      "vote",
      "follow",
      "comment",
      "bio",
      "interest",
      "accepted",
      "history",
      "poll",
    ].includes(e.kind) ||
    e.user === u ||
    (["message", "notice"].includes(e.kind) && e.target === u)
  );
}
export function remaining(quantity: number, uses: EventRow[]) {
  return (
    quantity -
    [...new Map(uses.map((e) => [e.ref, Number(e.body)])).values()].reduce(
      (a, b) => a + b,
      0,
    )
  );
}

export const parents = (x: Pick<Item, "parent" | "extra">) =>
  [x.parent, ...split(x.extra)].filter(Boolean);
/** Whether an id belongs to a sample post or comment. Members' ids are UUID version 4; only samples have this form (demo/dataset.mjs). */
export const isSample = (id: string) => /^dec0de00-[0-9a-f]{4}-8/.test(id);
/** Why something is unavailable on a sample. Shown by the interface and returned by the API. */
export const sampleNote = {
  post: "This is a sample post, so voting and commenting are off. You can still save it, and remake projects.",
  maker: "This is a demonstration profile, not a real member, so it can't be messaged or followed.",
};
export const software = (x: Pick<Item, "community">) => x.community === "software";
export const allowed = (x: Pick<Item, "topic" | "license" | "permission">) =>
  !x.topic && x.license !== "No remakes" && x.permission === "Allowed";
/** Non-empty trimmed lines, e.g. tasks, steps or poll options. */
export const lines = (s: string) => s.split("\n").map((t) => t.trim()).filter(Boolean);

/** Canonical URLs, shared by every view. */
export const link = (x: Pick<Item, "topic" | "id">) => (x.topic ? "/workshop/" : "/build/") + x.id;
/** Key used to silence one conversation. Notices about a message carry it as their ref. */
export const conversationRef = (user: string) => "/messages/" + user;
/** The thread a notice link belongs to (its path without query or hash), used for per-thread muting. */
export const threadKey = (ref: string) => ref.split(/[?#]/)[0];
export const messageHref = (user: string, ref = "", proposal = false) =>
  conversationRef(user) + (ref ? "?ref=" + ref + (proposal ? "&proposal=yes" : "") : "");

/** Sources, direct remakes and sibling iterations of a project. */
export function lineage<T extends Pick<Item, "id" | "parent" | "extra">>(x: Pick<Item, "id" | "parent" | "extra">, items: T[]) {
  const up = parents(x);
  const sources = items.filter((y) => up.includes(y.id));
  const remakes = items.filter((y) => parents(y).includes(x.id));
  const related = items.filter(
    (y) => y.id !== x.id && !remakes.includes(y) && !sources.includes(y) && parents(y).some((k) => up.includes(k)),
  );
  return { sources, remakes, related };
}

/** Best match suggestions for a project, within or across communities. Excludes direct lineage. */
export function rankMatches(x: Item, builds: Item[], cross: boolean, limit = 3) {
  return builds
    .filter((y) => y.id !== x.id && (x.community !== y.community) === cross && !parents(y).includes(x.id) && !parents(x).includes(y.id))
    .map((y) => ({ y, m: match(x, y) }))
    .filter(({ m }) => m.value > 0 && (!cross || m.shared.length > 0 || m.have.length > 0))
    .sort((p, q) => q.m.value - p.m.value)
    .slice(0, limit);
}
export type Ranked = ReturnType<typeof rankMatches>[number];

/** Index events once per render so views can count and look them up cheaply. */
export function tally(events: EventRow[]) {
  const groups = new Map<string, EventRow[]>();
  for (const e of events) {
    const key = e.kind + "\u0000" + e.target;
    const list = groups.get(key);
    if (list) list.push(e);
    else groups.set(key, [e]);
  }
  const by = (kind: string, target: string) => groups.get(kind + "\u0000" + target) || [];
  return { by, count: (kind: string, target: string) => by(kind, target).length };
}
export type Tally = ReturnType<typeof tally>;
export function validParent(items: Item[], id: string, parent: string) {
  const path = new Set([id]),
    done = new Set<string>();
  function visit(key: string): boolean {
    if (path.has(key)) return false;
    if (done.has(key)) return true;
    let x = items.find((i) => i.id === key && !i.topic);
    if (!x) return false;
    path.add(key);
    let valid = parents(x).every(visit);
    path.delete(key);
    done.add(key);
    return valid;
  }
  return !parent || visit(parent);
}
export const weights = {
  function: 30,
  requirements: 25,
  meaning: 20,
  complement: 15,
  availability: 10,
};
export function match(a: Item, b: Item) {
  const cross = a.community !== b.community,
    s = software(a) ? a : b,
    h = s === a ? b : a;
  const description = (x: Item) =>
    [
      x.title,
      x.summary,
      x.notes,
      x.reuse,
      x.history,
      x.tasks,
      x.readme,
      x.use,
    ].join(" ");
  const tech = (x: Item) =>
    [
      x.stack,
      x.tools,
      x.skills,
      x.requirements,
      x.specs,
      x.materials,
      x.hardware,
    ].join(" ");
  const req = split(
      cross ? s.requirements : software(a) ? a.stack : a.materials,
    ),
    supply = (
      cross ? [h.specs, h.materials, h.hardware].join(" ") : tech(b)
    ).toLowerCase();
  const ram = (v: string) => Number(v.match(/(\d+)\s*gb\s*ram/i)?.[1] || 0);
  const have = req.filter(
      (t) =>
        supply.includes(t.toLowerCase().replace(/ only$/, "")) ||
        (/^\d+\s*gb\s*ram$/i.test(t) && ram(supply) >= ram(t)),
    ),
    missing = req.filter((t) => !have.includes(t));
  const shared = tokens(tech(a)).filter((t) => tokens(tech(b)).includes(t));
  let hard = false;
  if (cross) {
    hard =
      (!!ram(supply) && ram(s.requirements) > ram(supply)) ||
      ["android", "linux", "windows", "ios"].some(
        (os) =>
          s.requirements.toLowerCase().includes(os + " only") &&
          !supply.includes(os) &&
          /android|linux|windows|ios/.test(supply),
      );
  }
  let common = overlap(description(a), description(b));
  const w = weights,
    va = a.vector,
    vb = b.vector;
  if (va?.length && vb?.length === va.length)
    common =
      0.5 * common +
      0.5 *
        Math.max(
          0,
          va.reduce((r, v, i) => r + v * vb[i], 0) /
            (Math.hypot(...va) * Math.hypot(...vb) || 1),
        );
  let value = cross
    ? Math.round(
        w.function *
          overlap(s.reuse + " " + s.summary, h.use + " " + h.summary) +
          (w.requirements * have.length) / (req.length || 1) +
          w.meaning * common +
          w.complement * Math.min(shared.length / 3, 1) +
          w.availability *
            Number(
              /collaborat|contributor|adoption/i.test(b.status + b.license),
            ),
      )
    : software(a)
      ? Math.round(
          45 * overlap(tech(a), tech(b)) +
            35 * common +
            10 * overlap(a.skills, b.skills) +
            10 * Number(a.category === b.category),
        )
      : Math.round(
          score(a, b) * 0.8 +
            20 * overlap(a.specs + " " + a.notes, b.specs + " " + b.notes),
        );
  return {
    value: hard ? 0 : Math.min(100, value),
    hard,
    have,
    missing,
    shared,
    cross,
    idea: cross
      ? "Try " + s.title + " on " + h.title + "."
      : "Compare " + (shared.join(", ") || "approaches") + " in both projects.",
  };
}
export function migrate(d: Data) {
  d.items = d.items.map((x) => ({ ...blank, ...x }));
  // Idempotent backfill for data saved before notices carried a type and before per-thread silences.
  // Runs on every load, so it must stay cheap and must never drop meaningful data.
  const seen = new Set<string>();
  d.events = d.events.filter((e) => {
    if (e.kind === "notice" && !e.type) e.type = legacyNoticeType(e.body);
    if (e.kind === "preference" && e.target === "sent a message") e.target = "message";
    if (e.kind === "silence") e.target = threadKey(e.target);
    if (e.kind !== "silence" && e.kind !== "preference") return true;
    // Two old entries can normalise to the same switch; keep one so toggling still works.
    const key = e.kind + "\u0000" + e.user + "\u0000" + e.target;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return d;
}

/** Usernames: 2–25 letters, numbers, dots, dashes or underscores (mirrors the database check). */
export const USERNAME_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9_.-]{1,24}$/;

/**
 * The owner and repository of a https://github.com/owner/repository link, or null for any other link.
 * Owner or repository names made only of dots (such as "." or "..") are refused.
 */
export function githubRepo(url: string): [owner: string, repo: string] | null {
  const parts = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/?$/.exec(url);
  if (!parts || /^\.+$/.test(parts[1]) || /^\.+$/.test(parts[2])) return null;
  return [parts[1], parts[2]];
}
export const isGithubRepo = (url: string) => githubRepo(url) !== null;

/** decodeURIComponent that returns "" for malformed input instead of throwing. */
export function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return "";
  }
}

/** Tags shown for an item: its stack or materials, category and notable platforms. */
export function tagsFor(x:Item){return [...new Set([...split(software(x)?x.stack:x.materials),...split(x.category),...split(x.specs).filter(t=>/^(linux|android|ios|windows|esp32)$/i.test(t))].filter(t=>t&&t!=='Home'))]}

/** Top five project topics (tags) per trending range, counted over published projects in that window. */
export function trendingTopics(items:Item[],now:number):Record<string,[string,number][]>{
  const out:Record<string,[string,number][]>={}
  for(const [,days] of TREND_RANGES){
    const counts=new Map<string,[string,number]>()
    for(const x of items)if(!x.topic&&(!days||now-x.date<=Number(days)*86400000))for(const t of tagsFor(x)){const k=t.toLowerCase(),c=counts.get(k);counts.set(k,[c?.[0]??t,(c?.[1]??0)+1])}
    out[days]=[...counts.values()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,5)}
  return out}

/** Up to three open questions: unresolved discussions, unanswered first, then newest. Hidden creators are skipped. */
export function openQuestions(items:Item[],metrics:Record<string,Metrics>,events:Data['events'],hidden:(user:string)=>boolean,limit=3):Question[]{
  const solved=new Set(events.filter(e=>e.kind==='accepted').map(e=>e.target))
  return items.filter(x=>x.topic&&!solved.has(x.id)&&!hidden(x.user))
    .map(x=>({id:x.id,title:x.title,user:x.user,date:x.date,topic:true,replies:metrics[x.id]?.replies??0}))
    .sort((a,b)=>Number(a.replies>0)-Number(b.replies>0)||b.date-a.date)
    .slice(0,limit)}
