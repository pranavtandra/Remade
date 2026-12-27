// The mock posts built into the site (lib/server/mock.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { blank, isSample } from "../app/model.ts";
import { dataset } from "../demo/dataset.mjs";

registerHooks({
  resolve: (name, ctx, next) =>
    next(name.startsWith(".") && ctx.parentURL?.endsWith(".ts") && !/\.(ts|mjs)$/.test(name) ? name + ".ts" : name, ctx),
});
const { withMockPosts, withMockSuggestions, mockProjects, mockReplies, sampleRefusal, sampleFamily } = await import("../lib/server/mock.ts");

const noBoard = () => ({ metrics: {}, total: 0, index: [], popular: [], makers: [], trending: { 1: [], 7: [], 30: [], "": [] }, questions: [] });
const view = (extra) => ({ me: "", users: [], items: [], events: [], counts: {}, profiles: {}, demo: false, ...extra });
const feed = (path, extra) => withMockPosts(view({ board: noBoard(), ...extra }), path);
const data = dataset();
const post = (key) => data.posts.find((p) => p.key === key).item;
const on = (work) => () => {
  process.env.MOCK_POSTS = "true";
  try { return work(); } finally { delete process.env.MOCK_POSTS; }
};

test("nothing is added unless the switch is on", () => {
  const empty = view({ board: noBoard() });
  assert.equal(withMockPosts(empty, "/"), empty);
  assert.deepEqual(withMockSuggestions([], "nas"), []);
  assert.equal(mockProjects(new Set(), "home").length, 0);
  assert.equal(sampleRefusal({ target: post("nas").id }), undefined);
});

test("feeds list, count, filter and page the mock posts", on(() => {
  const home = feed("/");
  assert.equal(home.items.length, 12);
  assert.equal(home.board.total, 40);
  assert.equal(home.demo, false);
  for (const x of home.items) assert.equal(home.board.metrics[x.id].votes, data.posts.find((p) => p.item.id === x.id).votes);
  assert.equal(feed("/?limit=60").items.length, 40);
  assert.ok(feed("/hardware").items.every((x) => x.community === "hardware" || x.cross === "Yes"));
  assert.ok(feed("/?sort=toString").items.length);
  assert.equal(feed("/search?q=zzzz").board.total, 0);
  const muted = feed("/?limit=60", { me: "owner", events: [{ id: "1", kind: "mute", user: "owner", target: "hardware", body: "", ref: "", date: 0 }] });
  assert.ok(muted.items.every((x) => x.community === "software"));
}));

test("a real post is ranked with the mock posts and keeps its own numbers", on(() => {
  const mine = { ...blank, id: "real", title: "Mine", user: "owner", community: "hardware", date: Date.now(), photos: [] };
  const board = { ...noBoard(), metrics: { real: { votes: 1, replies: 0, remakes: 0 } }, total: 1 };
  const out = withMockPosts(view({ items: [mine], board }), "/?sort=New");
  assert.equal(out.items[0], mine);
  assert.equal(out.items.length, 12);
  assert.equal(out.board.total, 41);
  assert.equal(out.board.metrics.real.votes, 1);
}));

test("a post page has its thread, counts, answer and remake family", on(() => {
  const nas = post("nas"), thread = data.comments.filter((c) => c.post === nas.id);
  const page = withMockPosts(view(), "/build/" + nas.id);
  assert.equal(page.items[0].id, nas.id);
  assert.deepEqual(page.events.filter((e) => e.kind === "comment").map((e) => e.id).sort(), thread.map((c) => c.id).sort());
  assert.equal(page.counts["vote:" + nas.id], data.posts.find((p) => p.key === "nas").votes);
  assert.equal(page.counts["comment:" + nas.id], thread.length);
  assert.equal(mockReplies(nas.id), thread.length);
  for (const e of page.events) assert.ok(page.users.includes(e.user));
  for (const { item } of data.posts.filter((p) => p.item.parent)) {
    const ids = withMockPosts(view(), "/build/" + item.id).items.map((x) => x.id);
    for (const source of [item.parent, ...item.extra.split(",").filter(Boolean)]) assert.ok(ids.includes(source));
  }
  const answered = data.posts.find((p) => p.accepted);
  assert.equal(withMockPosts(view(), "/workshop/" + answered.item.id).events.find((e) => e.kind === "accepted").body, answered.accepted);
}));

test("profiles, lists, search and recommendations include them", on(() => {
  const profile = withMockPosts(view(), "/profile/PRIYA.builds");
  assert.ok(profile.items.length && profile.items.every((x) => x.user === "priya.builds"));
  assert.equal(profile.profiles["priya.builds"].name, "Priya Raman");
  assert.ok(profile.events.some((e) => e.kind === "bio"));
  assert.equal(profile.counts["follow:priya.builds"], data.follows.filter((f) => f.target === "priya.builds").length);
  for (const path of ["/workshop", "/materials", "/discover", "/impact"]) assert.ok(withMockPosts(view(), path).items.length, path);
  for (const path of ["/messages", "/notifications", "/collections", "/profile/owner", "/new"]) assert.equal(withMockPosts(view(), path).items.length, 0, path);
  assert.ok(withMockSuggestions([], post("nas").title.slice(0, 8)).some((x) => x.href.includes(post("nas").id)));
  assert.ok(mockProjects(new Set(["hardware"]), "home").every((x) => x.community === "software"));
}));

test("samples can be saved and remade; other actions on them are explained", on(() => {
  const id = post("nas").id, comment = data.comments[0].id, member = "11111111-1111-4111-8111-111111111111";
  for (const kind of ["vote", "comment", "interest", "poll", "report"]) assert.match(sampleRefusal({ action: "event", kind, target: id }), /sample post/);
  assert.match(sampleRefusal({ action: "event", kind: "vote", target: comment }), /sample post/);
  assert.match(sampleRefusal({ action: "delete", target: id }), /sample post/);
  assert.match(sampleRefusal({ action: "event", kind: "message", target: "someone", ref: id }), /attached/);
  assert.equal(sampleRefusal({ action: "event", kind: "save", target: id }), undefined);
  assert.equal(sampleRefusal({ action: "publish", item: { parent: id } }), undefined);
  assert.equal(sampleRefusal({ action: "event", kind: "vote", target: member }), undefined);
}));

test("only sample ids and makers without an account are marked as samples", on(() => {
  for (const { item } of data.posts) assert.ok(isSample(item.id));
  for (let i = 0; i < 200; i++) assert.ok(!isSample(crypto.randomUUID()));
  assert.equal(withMockPosts(view(), "/profile/priya.builds").profiles["priya.builds"].sample, true);
  // A member with the same name keeps their own profile, posts and numbers.
  const real = { name: "Real Priya", avatar: "" };
  const page = withMockPosts(view({ users: ["Priya.Builds"], profiles: { "Priya.Builds": real }, counts: { "follow:Priya.Builds": 2 } }), "/profile/priya.builds");
  assert.deepEqual(page.profiles, { "Priya.Builds": real });
  assert.equal(page.items.length, 0);
  assert.equal(page.counts["follow:Priya.Builds"], 2);
  assert.equal(withMockPosts(view(), "/messages/priya.builds").profiles["priya.builds"].sample, true);
  assert.ok(withMockSuggestions([], "priya").every((x) => x.sample));
}));

test("a member's remake joins the sample's family, counts and the pages that credit it", on(() => {
  const source = post("nas");
  const mine = { ...blank, id: "11111111-1111-4111-8111-111111111111", title: "Mine", user: "owner", parent: source.id, community: "hardware", date: Date.now(), photos: [] };
  const fictional = data.posts.filter((p) => [p.item.parent, ...p.item.extra.split(",")].includes(source.id)).length;
  const board = { ...noBoard(), metrics: { [mine.id]: { votes: 0, replies: 0, remakes: 0 } }, total: 1, index: [mine] };
  const out = withMockPosts(view({ items: [mine], board }), "/?limit=60");
  assert.equal(out.board.metrics[source.id].remakes, fictional + 1);
  // The remake's own page has the whole tree; a page listing it still names its source.
  const ids = withMockPosts(view({ items: [mine] }), "/build/" + mine.id).items.map((x) => x.id);
  assert.equal(ids[0], mine.id);
  for (const id of sampleFamily([source.id])) assert.ok(ids.includes(id));
  assert.ok(withMockPosts(view({ items: [mine] }), "/profile/owner").items.some((x) => x.id === source.id));
  assert.ok(withMockPosts(view(), "/new?parents=" + source.id).items.some((x) => x.id === source.id));
}));

test("saved samples appear in the member's own collection only", on(() => {
  const saved = { me: "owner", users: ["owner"], events: [{ id: "1", kind: "save", user: "owner", target: post("nas").id, body: "", ref: "", date: 0 }] };
  assert.deepEqual(withMockPosts(view(saved), "/collections").items.map((x) => x.id), [post("nas").id]);
  assert.deepEqual(withMockPosts(view(saved), "/profile/owner").items.map((x) => x.id), [post("nas").id]);
  assert.equal(withMockPosts(view({ ...saved, users: ["other"] }), "/profile/other").items.length, 0);
}));

test("filler voter accounts never appear", on(() => {
  assert.doesNotMatch(JSON.stringify([feed("/?limit=60"), withMockPosts(view(), "/build/" + post("nas").id)]), /demo-voter|Automated demo/);
}));
