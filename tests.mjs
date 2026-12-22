import test from "node:test";
import assert from "node:assert/strict";
import { safeNext, authNext } from "./lib/redirect.ts";
import {
  blank,
  coverage,
  githubRepo,
  isGithubRepo,
  draftDefaults,
  switchCommunity,
  retype,
  typesFor,
  kindLocked,
  normalizeDraft,
  projectStatuses,
  topicCategories,
  lineage,
  postType,
  threadKey,
  impact,
  remaining,
  score,
  trendingTopics,
  openQuestions,
  TREND_RANGES,
  trend,
  validParent,
  visible,
} from "./app/model.ts";
const fan = {
  ...blank,
  id: "a",
  title: "USB Desk Cooler",
  materials: "Laptop fan, Wood, USB cable",
  kg: "2",
};
test("GitHub repository links", () => {
  assert.deepEqual(githubRepo("https://github.com/owner/repo"), ["owner", "repo"]);
  assert.deepEqual(githubRepo("https://github.com/owner/my.repo/"), ["owner", "my.repo"]);
  assert.deepEqual(githubRepo("https://github.com/.github/repo."), [".github", "repo."]);
  assert.deepEqual(githubRepo("https://github.com/my_org/my-repo"), ["my_org", "my-repo"]);
  assert.equal(isGithubRepo("https://github.com/owner/repo"), true);
  for (const bad of [
    "https://github.com/owner/..", "https://github.com/../repo", "https://github.com/owner/.",
    "https://github.com/owner/...", "https://github.com/owner/../", "https://GitHub.com/owner/repo",
    " https://github.com/owner/repo",
    "http://github.com/owner/repo", "https://github.com/owner", "https://gitlab.com/owner/repo",
    "https://github.com/owner/repo/tree/main", "https://github.com/owner/repo?x=1", "https://github.com/owner/repo#readme",
    "https://github.com/owner/repo//", "https://github.com@evil.example/owner/repo",
  ])
    assert.equal(isGithubRepo(bad), false, bad);
});

test("Material aliases and coverage", () => {
  assert.equal(
    coverage("computer cooling fan, scrap wood, old USB cable", fan).score,
    100,
  );
  assert.equal(
    coverage("PET bottles", { materials: "Plastic beverage bottles" }).score,
    100,
  );
});
test("Relevance", () =>
  assert.ok(
    score(fan, { ...fan, title: "Temperature-controlled fan" }) >
      score(fan, { ...blank, title: "Tote" }),
  ));
test("Impact excludes unfinished projects and revisions", () =>
  assert.equal(
    impact([fan, fan, { ...fan, id: "b", status: "Prototype" }], "Estimated"),
    "2.00",
  ));
test("Reject cyclic or missing ancestors", () => {
  assert.ok(validParent([fan], "b", "a"));
  assert.ok(!validParent([fan], "a", "a"));
  assert.ok(!validParent([], "b", "a"));
});
test("Decay", () =>
  assert.ok(trend(5, 10000000, 10000000) > trend(5, 1, 10000000)));
test("Inventory transaction uniqueness", () =>
  assert.equal(
    remaining(5, [
      { body: 2, ref: "a" },
      { body: 2, ref: "a" },
    ]),
    3,
  ));
test("Message privacy", () =>
  assert.ok(!visible({ kind: "message", user: "a", target: "b" }, "c")));
import { match, parents, migrate } from "./app/model.ts";
test("Migration preserves identity and events", () => {
  let d = {
    items: [{ id: "before", photos: ["cover"] }],
    events: [{ target: "before" }],
  };
  assert.equal(migrate(d).items[0].community, "hardware");
  assert.deepEqual(migrate(d).items[0].photos, ["cover"]);
  assert.equal(d.items[0].id, d.events[0].target);
});
test("DAG checks second parent and shared ancestors", () => {
  let nodes = [
    fan,
    { ...fan, id: "b", parent: "a" },
    { ...fan, id: "c", parent: "a", extra: "b" },
  ];
  assert.deepEqual(parents(nodes[2]), ["a", "b"]);
  assert.equal(validParent(nodes, "d", "c"), true);
  assert.equal(validParent(nodes, "b", "c"), false);
});
test("Software cannot contribute mass and explicit device conflicts override semantic overlap", () => {
  let app = {
    ...fan,
    community: "software",
    requirements: "Android only, Camera, 4 GB RAM",
  };
  assert.equal(impact([app], "Estimated"), "0.00");
  assert.equal(
    match(app, { ...fan, specs: "Linux, Camera, 8 GB RAM" }).value,
    0,
  );
  assert.equal(
    match(app, { ...fan, specs: "Android, Camera, 2 GB RAM" }).value,
    0,
  );
  assert.ok(
    match(app, { ...fan, specs: "Android, Camera, 8 GB RAM" }).value > 0,
  );
});

test("Draft defaults: one rule for new posts, community and post-type switches", () => {
  assert.deepEqual(draftDefaults("software", "Project"), { topic: false, status: "Abandoned", category: "Developer Tools", license: "Unknown" });
  assert.deepEqual(draftDefaults("hardware", "Project"), { topic: false, status: "Completed", category: "Home", license: "Attribution" });
  // Discussions never get a build category
  assert.equal(draftDefaults("software", "Discussion").category, "Technical Questions");
  assert.equal(draftDefaults("hardware", "Question", { category: "Kitchen", topic: false }).category, "Project Ideas");
  // A valid topic category survives a type switch; a project's free-text category survives project→project
  assert.equal(draftDefaults("software", "Poll", { category: "Code Review", topic: true }).category, "Code Review");
  assert.equal(draftDefaults("hardware", "Project", { category: "Kitchen", topic: false }).category, "Kitchen");
  // Showcases are discussions whose status is their type, so the editor can show them
  const showcase = draftDefaults("software", "Repository showcase");
  assert.equal(showcase.topic, true);
  assert.equal(postType({ community: "software", ...showcase }), "Repository showcase");
  // Project types that double as statuses
  assert.equal(postType({ community: "software", ...draftDefaults("software", "Open for Adoption") }), "Open for Adoption");
});

test("Lineage splits sources, remakes and siblings", () => {
  const n = (id, parent = "", extra = "") => ({ id, parent, extra });
  const items = [n("a"), n("b", "a"), n("c", "a"), n("d", "b"), n("e", "x", "a")];
  const { sources, remakes, related } = lineage(items[1], items);
  assert.deepEqual(sources.map((x) => x.id), ["a"]);
  assert.deepEqual(remakes.map((x) => x.id), ["d"]);
  assert.deepEqual(related.map((x) => x.id), ["c", "e"]);
});

test("Thread keys ignore query and hash", () => {
  assert.equal(threadKey("/build/1?comments=1#abc"), "/build/1");
  assert.equal(threadKey("/build/1#abc"), "/build/1");
  assert.equal(threadKey("/messages/sam"), "/messages/sam");
});

test("Migration types old notices and renames the old message preference", () => {
  const d = migrate({ me: "", users: [], items: [], events: [
    { id: "1", user: "a", target: "b", kind: "notice", body: "upvoted Lamp", ref: "/build/1", date: 1 },
    { id: "2", user: "a", target: "b", kind: "notice", body: "combined Lamp", ref: "/build/1", date: 1 },
    { id: "3", user: "b", target: "sent a message", kind: "preference", body: "", ref: "", date: 1 },
  ] });
  assert.deepEqual(d.events.map((e) => e.type ?? e.target), ["upvoted", "remade", "message"]);
});

test("Switching post type keeps the author's license and ordinary status", () => {
  const mit = { category: "Developer Tools", topic: false, status: "Work in Progress", license: "MIT" };
  const adopt = draftDefaults("software", "Open for Adoption", mit);
  assert.equal(adopt.license, "MIT");
  assert.equal(adopt.status, "Open for Adoption");
  const back = draftDefaults("software", "Project", { ...mit, status: "Revived" });
  assert.equal(back.status, "Revived");
  assert.equal(draftDefaults("hardware", "Question", { category: "Home", topic: false, status: "Completed", license: "No remakes" }).license, "No remakes");
});

test("Switching community keeps a project a project and a discussion a discussion", () => {
  const lfc = switchCommunity({ community: "software", topic: false, status: "Looking for Contributors" }, "hardware");
  assert.equal(lfc.topic, false);
  assert.equal(lfc.status, projectStatuses.hardware[0]);
  const ask = switchCommunity({ community: "hardware", topic: true, status: "Looking for Contributors" }, "software");
  assert.equal(ask.topic, true);
  assert.equal(switchCommunity({ community: "hardware", topic: true, status: "Poll" }, "software").status, "Poll");
});

test("Editing old posts shows and saves valid type fields", () => {
  const seedTopic = normalizeDraft({ ...blank, community: "hardware", topic: true, status: "Completed", category: "Home" });
  assert.equal(seedTopic.status, "Discussion");
  assert.equal(seedTopic.category, topicCategories.hardware[0]);
  const lfcTopic = { ...blank, community: "software", topic: true, status: "Looking for Contributors", category: "Code Review" };
  assert.equal(normalizeDraft(lfcTopic), lfcTopic, "valid posts are untouched");
});

test("Migration is idempotent and merges old per-comment silences into one thread switch", () => {
  const ev = (id, kind, target) => ({ id, user: "u", target, kind, body: "", ref: "", date: 1 });
  const d = { me: "", users: [], items: [], events: [ev("1", "silence", "/build/1?comments=1#a"), ev("2", "silence", "/build/1#b"), ev("3", "silence", "/messages/x"), ev("4", "vote", "1"), ev("5", "vote", "2")] };
  migrate(d);
  const once = JSON.stringify(d.events);
  migrate(d);
  assert.equal(JSON.stringify(d.events), once);
  assert.deepEqual(d.events.filter((e) => e.kind === "silence").map((e) => e.target), ["/build/1", "/messages/x"]);
  assert.equal(d.events.filter((e) => e.kind === "vote").length, 2);
});

test("Retyping a published discussion keeps it a discussion with a valid category", () => {
  const post = { ...blank, id: "t1", community: "software", topic: true, status: "Discussion", category: "Code Review" };
  const next = retype(post, "Looking for Contributors");
  assert.equal(next.topic, true);
  assert.equal(next.status, "Looking for Contributors");
  assert.equal(next.category, "Code Review");
  // A new (unlocked) draft with the same choice becomes a project
  const draft = { ...post, id: "" };
  assert.equal(kindLocked(draft), false);
  assert.equal(retype(draft, "Looking for Contributors").topic, false);
  // A remake stays a project
  const remake = { ...blank, parent: "p", community: "software", topic: false, status: "Abandoned", category: "CLI", license: "MIT" };
  assert.deepEqual(retype(remake, "Open for Adoption"), { topic: false, status: "Open for Adoption", category: "CLI", license: "MIT" });
});

test("Opening the editor keeps an unlisted project status", () => {
  const legacy = { ...blank, community: "software", topic: false, status: "Seeking maintainer" };
  assert.equal(normalizeDraft(legacy).status, "Seeking maintainer");
});

test("Migration merges duplicate preferences per user, never across users", () => {
  const ev = (id, user, target) => ({ id, user, target, kind: "preference", body: "", ref: "", date: 1 });
  const d = migrate({ me: "", users: [], items: [], events: [ev("1", "u", "sent a message"), ev("2", "u", "message"), ev("3", "v", "message")] });
  assert.deepEqual(d.events.map((e) => e.user + ":" + e.target), ["u:message", "v:message"]);
});

test("A locked post is only offered, and only accepts, types of its own kind", () => {
  const discussion = { ...blank, id: "t1", community: "software", topic: true, status: "Discussion", category: "Code Review", license: "Attribution" };
  assert.ok(typesFor(discussion).includes("Looking for Contributors"));
  assert.ok(!typesFor(discussion).includes("Project"));
  assert.deepEqual(retype(discussion, "Project"), { topic: true, status: "Discussion", category: "Code Review", license: "Attribution" });
  const project = { ...blank, id: "p1", community: "software", topic: false, status: "Revived", category: "CLI", license: "MIT" };
  assert.ok(!typesFor(project).includes("Poll"));
  assert.equal(retype(project, "Poll").status, "Revived");
  // New drafts see every type
  assert.ok(typesFor({ ...project, id: "" }).includes("Poll"));
});

test("redirects stay on this site", () => {
  for (const bad of ["//evil.example", "/\\evil.example", "https://evil.example/x", "javascript:alert(1)", "/\tx", "",
    "/.//evil.example", "/..//evil.example", "/a/..//evil.example", "/%2e//evil.example", "/./\\evil.example"])
    assert.equal(safeNext(bad), "/");
  assert.equal(safeNext("/build/abc?comments=1#c"), "/build/abc?comments=1#c");
  const origin = "https://remade.test";
  assert.equal(authNext("https://remade.test/onboarding?next=/build/x", origin), "/onboarding?next=/build/x");
  assert.equal(authNext("https://remade.test/auth/callback?next=/onboarding?next=/build/x", origin), "/onboarding?next=/build/x");
  assert.equal(authNext("https://evil.example/onboarding", origin), "/");
  assert.equal(authNext("https://remade.test/auth/callback?next=//evil.example", origin), "/");
  assert.equal(authNext("/settings", origin), "/settings");
  assert.equal(authNext("https://remade.test/build/x?comments=1#c1", origin), "/build/x?comments=1#c1", "keeps the section anchor");
  assert.equal(safeNext("/search?q=a\\b"), "/search?q=a\\b", "a backslash in the query is allowed");
  assert.equal(authNext("https://remade.test/auth/callback?next=/.//evil.example", origin), "/");
  assert.equal(authNext("http://remade.test/settings", origin), "/", "scheme must match too");
  assert.equal(authNext("https://remade.test/auth/confirm?next=%2Fcompare%2F1%3Fq%3Da%26b%3Dc", origin), "/compare/1?q=a&b=c");
});

test("Trending topics rank published project tags per range", () => {
  const now = Date.parse("2026-12-18T12:00:00Z"), day = 86400000;
  const item = (id, materials, age, topic = false) => ({ ...blank, id, community: "hardware", materials, category: "", specs: "", topic, date: now - age * day });
  const t = trendingTopics([
    item("a", "Laptop fan, Wood", 0.5),
    item("b", "laptop fan", 3),
    item("c", "ESP32", 20),
    item("d", "ESP32", 200),
    item("e", "ESP32", 300),
    item("q", "Laptop fan", 0.1, true),
  ], now);
  assert.deepEqual(Object.keys(t).sort(), TREND_RANGES.map(([, d]) => d).sort());
  assert.deepEqual(t["1"], [["Laptop fan", 1], ["Wood", 1]], "today only counts the last 24 hours");
  assert.deepEqual(t["7"][0], ["Laptop fan", 2], "tags group case-insensitively and keep the first spelling");
  assert.deepEqual(t["30"].map(([x]) => x), ["Laptop fan", "ESP32", "Wood"]);
  assert.deepEqual(t[""][0], ["ESP32", 3], "all time counts everything");
  assert.ok(!t["1"].some(([, n]) => n > 1), "discussions are not counted");
  assert.ok(Object.values(t).every((r) => r.length <= 5));
});

test("Open questions: unresolved, unanswered first, hidden creators skipped", () => {
  const q = (id, user, date) => ({ ...blank, id, user, title: id, topic: true, date });
  const items = [q("old", "ann", 1), q("new", "bob", 5), q("answered", "cat", 9), q("solved", "dan", 10), q("muted", "eve", 11), { ...blank, id: "proj", user: "ann", date: 12 }];
  const metrics = { answered: { replies: 2 }, old: { replies: 0 } };
  const events = [{ kind: "accepted", target: "solved" }];
  const out = openQuestions(items, metrics, events, (u) => u === "eve");
  assert.deepEqual(out.map((x) => x.id), ["new", "old", "answered"]);
  assert.deepEqual(out.map((x) => x.replies), [0, 0, 2]);
  assert.equal(openQuestions(items, metrics, events, () => false, 1).length, 1);
});
