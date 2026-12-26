// Seeds and cleans the local SQLite demo store that app/local.ts reads (one JSON document of items and events).
import { DatabaseSync } from "node:sqlite";
import { dataset, demoId, demoUsernames, isDemoId } from "./dataset.mjs";
import { split } from "../app/model.ts";

export const DEFAULT_FILE = "demo.sqlite";

/** Runs `change` on the stored document inside one transaction. Nothing is written if it throws. */
function update(file, change) {
  const db = new DatabaseSync(file);
  try {
    // The same tables app/local.ts creates on first use.
    db.exec(
      "PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS state(id INTEGER PRIMARY KEY,data TEXT); CREATE TABLE IF NOT EXISTS accounts(name TEXT PRIMARY KEY,email TEXT UNIQUE,hash TEXT); CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,name TEXT)",
    );
    db.exec("BEGIN IMMEDIATE");
    try {
      const row = db.prepare("select data from state where id=1").get();
      const state = row ? JSON.parse(String(row.data)) : { version: 3, demo: true, me: "", users: [], items: [], events: [] };
      if ((state.version || 0) < 3) throw Error("This database predates the current format. Open it once in the app, then retry.");
      const accounts = new Set(db.prepare("select name from accounts").all().map((a) => String(a.name)));
      const result = change(state, accounts);
      db.prepare("replace into state values(1,?)").run(JSON.stringify(state));
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  } finally {
    db.close();
  }
}

const names = new Set(demoUsernames);
const lowerNames = new Set(demoUsernames.map((n) => n.toLowerCase()));

export function seedLocal(file = DEFAULT_FILE, now = Date.now()) {
  const data = dataset(now);
  return update(file, (state, accounts) => {
    const seeded = state.items.some((x) => isDemoId(x.id));
    const taken = [...accounts, ...(seeded ? [] : state.users)].filter((u) => lowerNames.has(u.toLowerCase()));
    if (taken.length) throw Error("These usernames belong to existing accounts: " + [...new Set(taken)].join(", "));

    const people = data.users.filter((u) => !u.voter);
    const event = (kind, e, target, body = "", ref = "") => ({ id: e.id, user: e.user, target, kind, body, ref, date: e.date });
    const events = [
      ...data.comments.map((c) => event("comment", c, c.post, c.body, c.parent)),
      ...data.votes.map((v) => event("vote", v, v.target)),
      ...data.commentVotes.map((v) => event("vote", v, v.target)),
      ...data.follows.map((f) => event("follow", f, f.target)),
      ...data.interests.map((i) => event("interest", i, i.target, i.task)),
      ...people.map((u) => event("bio", { id: u.id, user: u.username, date: u.joined }, u.username, u.bio)),
      ...data.posts.filter((p) => p.accepted).map((p) =>
        event("accepted", { id: demoId("accepted", p.key), user: p.item.user, date: data.comments.find((c) => c.id === p.accepted).date }, p.item.id, p.accepted)),
    ].sort((a, b) => b.date - a.date);
    // Replace earlier demo records by id and keep everything else.
    state.items = [...data.posts.map((p) => p.item), ...state.items.filter((x) => !isDemoId(x.id))].sort((a, b) => b.date - a.date);
    state.events = [...events, ...state.events.filter((e) => !isDemoId(e.id))];
    state.users = [...state.users.filter((u) => !names.has(u)), ...names];
    state.profiles = {
      ...state.profiles,
      ...Object.fromEntries(people.map((u) => [u.username, { name: u.name, avatar: `/avatars/${u.username}.webp` }])),
    };
    return { posts: data.posts.length, people: people.length, comments: data.comments.length, votes: data.votes.length };
  });
}

/** Removes demo records and anything that can only exist attached to them, such as a comment on a demo post. */
export function cleanLocal(file = DEFAULT_FILE) {
  return update(file, (state) => {
    const before = state.items.length;
    const gone = new Set([...state.items, ...state.events].map((x) => x.id).filter(isDemoId));
    if (![...gone].length) return { posts: 0 };
    // Votes and replies can hang off a visitor's comment on a demo post, so those comments go first.
    for (const e of state.events) if (e.kind === "comment" && gone.has(e.target)) gone.add(e.id);
    state.items = state.items.filter((x) => !gone.has(x.id)).map((x) => {
      const [parent = "", ...extra] = [x.parent, ...split(x.extra)].filter((id) => id && !gone.has(id));
      return { ...x, parent, extra: extra.join(","), credit: gone.has(x.credit) ? "" : x.credit, maintainer: names.has(x.maintainer) ? "" : x.maintainer };
    });
    const attached = (e) =>
      gone.has(e.id) || names.has(e.user) || gone.has(e.target) || names.has(e.target) ||
      gone.has(String(e.target).slice(0, 36)) || (e.kind === "accepted" && gone.has(e.body)) ||
      [...String(e.ref).matchAll(/[0-9a-f-]{36}/g)].some(([id]) => gone.has(id));
    // A private message belongs to the people in it: it only loses its link to a demo post.
    for (const e of state.events) if (e.kind === "message" && gone.has(e.ref)) e.ref = "";
    state.events = state.events.filter((e) => !attached(e));
    state.users = state.users.filter((u) => !names.has(u));
    for (const name of names) delete state.profiles?.[name];
    return { posts: before - state.items.length };
  });
}
