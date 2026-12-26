import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { tuning, held } from "./matching-data.mjs";
registerHooks({
  resolve(name, ctx, next) {
    return next(
      name.startsWith(".") &&
        ctx.parentURL?.endsWith(".ts") &&
        !name.endsWith(".ts")
        ? name + ".ts"
        : name,
      ctx,
    );
  },
});
const { corpus } = await import("../lib/matching/cache.ts");
const { rank } = await import("../lib/matching/rank.ts");
const { thresholds } = await import("../lib/matching/config.ts");
const { fields } = await import("../lib/matching/entities.ts");

const { tokens } = await import("../lib/matching/text.ts");
const { dataset } = await import("../demo/dataset.mjs");
const { seed } = await import("../app/seed.ts");
const { upgrade } = await import("../app/communities.ts");
const pool = (rows) =>
  corpus(rows.map((x, i) => ({ id: String(i), user: "maker" + i, ...x })));
const pair = (a, b) => rank(pool([b]), a);
for (const [title, yes, no] of tuning)
  test(title, () => {
    const out = rank(pool([{ title: yes }, { title: no }]), { title });
    assert.deepEqual(
      out.map((r) => r.id),
      ["0"],
    );
  });
test("technical names", () =>
  assert.deepEqual(
    tokens(
      "C++ C# Node.js Next.js ESP32 Raspberry Pi 3D printing GPT-4 computer vision",
    ),
    [
      "c++",
      "c#",
      "node.js",
      "next.js",
      "esp32",
      "raspberry pi",
      "3d printing",
      "gpt-4",
      "computer vision",
    ],
  ));
test("spelling", () =>
  assert.ok(
    pair(
      { title: "garden irrigation controller" },
      { title: "garden irrigation controler" },
    ).length,
  ));
test("duplicates and family diversity", () =>
  assert.equal(
    rank(
      pool(
        ["a", "a", "b", "c"].map((user, i) => ({
          title: "garden irrigation",
          user,
          parent: String(i % 2),
        })),
      ),
      { title: "garden irrigation" },
    ).length,
    1,
  ));
test("visibility", () =>
  assert.equal(
    rank(
      pool(
        [
          { draft: true },
          { deleted: true },
          { private: true },
          { visibility: "private" },
          { topic: true },
          { id: "self" },
        ].map((x) => ({ ...x, title: "garden irrigation" })),
      ),
      { title: "garden irrigation", id: "self" },
    ).length,
    0,
  ));
test("stuffing", () =>
  assert.deepEqual(tokens("water ".repeat(400)), ["water"]));
test("empty", () => assert.deepEqual(pair({}, {}), []));
test("single language", () =>
  assert.deepEqual(pair({ stack: "Python" }, { stack: "Python" }), []));
test("same hardware alone is a parts result", () =>
  assert.equal(
    pair(
      { materials: "ESP32", title: "Doorbell" },
      { community: "hardware", materials: "ESP32", title: "Boat" },
    )[0]?.kind,
    "Components",
  ));
test("different title words", () =>
  assert.ok(
    pair(
      { title: "Sprout", summary: "garden irrigation timer" },
      { title: "Drip", summary: "garden watering timer" },
    ).length,
  ));
test("skills come from builds", () =>
  assert.equal(
    rank(
      pool([{ user: "me", stack: "React" }, { tasks: "Improve React" }]),
      undefined,
      { me: "me" },
    )[0]?.kind,
    "Collaborate",
  ));
test("cache refresh", () => {
  pool([{ title: "robot" }]);
  assert.equal(pool([{ title: "drum" }])[0].x.title, "drum");
  assert.equal(pool([]).length, 0);
});
test("inventory", () =>
  assert.equal(
    rank(pool([{ community: "hardware", materials: "ESP32" }]), undefined, {
      inventory: ["ESP32"],
    })[0]?.kind,
    "Components",
  ));
test("reuse", () =>
  assert.equal(
    pair(
      { stack: "React", summary: "student dashboard" },
      {
        stack: "React, JS",
        summary: "student dashboard",
        reuse: "student dashboard",
        permission: "Allowed",
      },
    )[0]?.kind,
    "Build upon",
  ));
const community = corpus(upgrade(seed()).items);
test("complementary device", () =>
  assert.ok(
    rank(community, community.find((d) => d.x.id === "s0").x).some(
      (r) => r.id === "h0",
    ),
  ));
function evaluate(label, docs, queries) {
  let hits = 0,
    rr = 0,
    top = 0,
    returned = 0,
    total = 0;
  const start = performance.now();
  for (const [x, expected] of queries) {
    const out = rank(docs, x);
    const i = out.findIndex((r) => expected.includes(r.id));
    top += Number(i === 0);
    rr += i < 0 ? 0 : 1 / (i + 1);
    hits += out.filter((r) => expected.includes(r.id)).length;
    returned += out.length;
    total += expected.length;
    if (process.env.SHOW)
      console.log(
        x.title,
        out.map((r) => [r.title, r.kind, r.value, r.why]),
      );
  }
  const n = queries.length;
  console.log(label, {
    n,
    documents: docs.length,
    hits,
    returned,
    precision5: hits / (5 * n),
    recall5: hits / total,
    mrr: rr / n,
    top1: top / n,
    ms: (performance.now() - start) / n,
  });
  return hits;
}
const run = (label, data) =>
  evaluate(
    label,
    pool(data.flatMap(([, a, b]) => [{ title: a }, { title: b }])),
    data.map(([title], i) => [{ title }, [String(2 * i)]]),
  );
run("tuning", tuning);
if (!process.env.TUNE) {
  test("held out", () => assert.ok(run("held", held) >= 8));
  const paired = Array.from({ length: 5 }, (_, i) => [
    community.find((d) => d.x.id === "s" + i).x,
    ["h" + i, "c" + i],
  ]);
  evaluate("community", community, paired);
  const posts = dataset().posts;
  const items = posts.map((p) => ({
    ...p.item,
    id: p.key,
    parent: posts.find((q) => q.item.id === p.item.parent)?.key,
  }));
  const groups = [
    ["nas", "nas-photos", "nas-ai", "nas-power"],
    ["water", "water-esp", "water-solar", "weather"],
    ["campus", "campus-i18n", "campus-offline", "campus-mobile"],
  ];
  const docs = corpus(items);
  evaluate(
    "demo",
    docs,
    groups.flatMap((g) =>
      g.map((id) => [
        docs.find((d) => d.x.id === id).x,
        g.filter((k) => k !== id),
      ]),
    ),
  );
}
// Demo projects, with everything suggested on each one's page.
const demo = dataset().posts.filter((p) => !p.item.topic);
const demoDocs = corpus(demo.map((p) => p.item));
const suggested = (key) => {
  const { id } = demo.find((p) => p.key === key).item;
  return rank(demoDocs, demoDocs.find((d) => d.x.id === id).x).map((r) => ({
    ...r,
    key: demo.find((p) => p.item.id === r.id).key,
  }));
};
for (const [key, expected] of [
  ["rover", "arm"],
  ["arm", "cnc"],
  ["cnc", "rover"],
  ["uniext", "campus"],
  ["reader", "uniext"],
  ["aac", "reader"],
  ["localai", "nas-ai"],
  ["transit", "campus"],
  ["saas", "surplus"],
  ["monitor", "tablet"],
])
  test("same topic: " + key + " suggests " + expected, () =>
    assert.ok(
      suggested(key).some((r) => r.key === expected && r.kind === "Same topic"),
    ),
  );
for (const [key, unrelated] of [
  ["transit", "nas-photos"],
  ["transit", "cnc"],
  ["olddash", "aac"],
  ["surplus", "reader"],
  ["abandoned", "transit"],
])
  test("a passing mention is not a topic: " + key + ", " + unrelated, () =>
    assert.ok(!suggested(key).some((r) => r.key === unrelated)),
  );
test("same topic suggestions come after every closer match", () => {
  for (const { key } of demo) {
    const results = suggested(key);
    const kinds = results.map((r) => r.kind === "Same topic");
    assert.deepEqual(kinds, kinds.toSorted());
    for (const r of results)
      assert.equal(r.kind === "Same topic", r.value < thresholds.minimum);
  }
});
// Kinds suggested on the first project's page when only these two projects exist.
const kinds = (a, b) => {
  const docs = pool([a, b]);
  return rank(docs, docs[0].x).map((r) => r.kind);
};
test("catch-all and default categories are not topics", () => {
  const kindsFor = (category) =>
    kinds(
      { category, title: "wall shelf" },
      { category, title: "pallet table" },
    );
  for (const category of [
    "Electronics",
    "Home",
    "Developer Tools",
    "DIY",
    "Misc.",
    "none",
    "N/A",
    "Developer-Tools",
    "Uncategorized",
    "Apps",
    "Web app",
    "DIY Projects",
    "Other / misc",
    "Tools & Hardware",
    "2024",
    "+",
    "-",
    "",
  ])
    assert.deepEqual(kindsFor(category), [], category);
  for (const category of ["Furniture", "C++", "Building", "हिन्दी"])
    assert.deepEqual(kindsFor(category), ["Same topic"], category);
});
for (const [a, b] of [
  ["3D-printing", "3D printing"],
  ["Robotics!", "robotics"],
  ["Arts & Crafts", "arts and crafts"],
])
  test("same category: " + a + ", " + b, () =>
    assert.deepEqual(
      kinds(
        { category: a, title: "wall shelf" },
        { category: b, title: "pallet table" },
      ),
      ["Same topic"],
    ),
  );
test("a title can share a topic with a category", () =>
  assert.deepEqual(
    kinds(
      { title: "Smart home hub" },
      { title: "pallet table", category: "Home-Automation" },
    ),
    ["Same topic"],
  ));
for (const [title, other] of [
  ["Automatic window blinds", "Braille label maker"],
  ["Weatherproof box", "Air quality logger"],
  ["Beginner tutorial: solder a lamp", "Classroom quiz app"],
  ["Render farm", "Greenhouse vents"],
  ["Revived my grandfather's radio", "Abandoned bus tracker"],
  ["Gardenia soap", "Garden planner"],
  ["Greenhouse gas calculator", "Garden planner"],
  ["Step by step free guide to soldering", "Braille label maker"],
  ["Light pollution map", "Air quality logger"],
])
  test("not a shared topic: " + title + ", " + other, () =>
    assert.deepEqual(
      kinds({ title, summary: "oak" }, { title: other, summary: "oak" }),
      [],
    ),
  );
// Nothing else in common, not even a word.
for (const [title, other] of [
  ["Wheelchair ramp", "Braille labels"],
  ["Seedlings on a shelf", "Hydroponic lettuce tower"],
  ["Pollution logger", "Weather station"],
  ["Line-following robot", "Delivery drones"],
  ["Object detection for birds", "Image classification of leaves"],
  ["Text to speech reader", "Dictation with speech recognition"],
  ["Sales dashboard", "Data visualization of rainfall"],
  ["Classroom quiz", "Homework planner"],
  ["Volunteer rota", "Food bank stock list"],
  ["Laptop NAS", "Backup server in a shoebox"],
  ["Offline maps", "Bus tracking"],
  ["Wayfinding signs", "Step-free routes"],
  ["Wayfinder", "Offline mapping"],
  ["Step-free routing", "Bus tracker"],
  ["Step-free station access", "Braille labels"],
  ["Step-free paths", "Wheelchair ramp"],
  ["Greenhouse gasket", "Hydroponic lettuce tower"],
  ["Local AI helper", "Local LLM on a phone"],
])
  test("shared topic: " + title + ", " + other, () =>
    assert.deepEqual(kinds({ title }, { title: other }), ["Same topic"]),
  );
test("topic words do not affect closer matches", () =>
  assert.deepEqual(
    kinds(
      {
        title: "Invoice parser",
        summary: "Parse invoice files for a food bank",
        stack: "Python",
      },
      {
        title: "Invoice parser tool",
        summary: "Parse invoice files, abandoned in 2019",
        stack: "Python",
      },
    ),
    ["Similar"],
  ));
test("the home feed only gets close matches", () => {
  const docs = pool([
    { category: "Furniture", title: "wall shelf" },
    { category: "Furniture", title: "pallet table" },
  ]);
  assert.deepEqual(rank(docs, undefined, { me: "viewer", saved: ["0"] }), []);
});
test("drafts only get close matches", () => {
  const row = { category: "Furniture", title: "wall shelf" };
  assert.deepEqual(pair(row, { ...row, title: "pallet table" }), []);
});
test("CV in hiring context", () =>
  assert.deepEqual(tokens("CV job resume"), ["resume", "job"]));
test("conflicting devices", () =>
  assert.deepEqual(
    pair(
      {
        community: "software",
        requirements: "Linux only, Camera",
        title: "garden irrigation",
      },
      {
        community: "hardware",
        specs: "Android, Camera",
        title: "garden irrigation",
      },
    ),
    [],
  ));
test("units alone are not capabilities", () =>
  assert.deepEqual(
    pair(
      {
        community: "software",
        requirements: "Linux, 4 GB RAM",
        title: "piano",
      },
      {
        community: "hardware",
        specs: "Linux, 8 GB RAM",
        title: "warehouse",
        permission: "Allowed",
      },
    ),
    [],
  ));
test("saved projects personalize without implying skills", () => {
  const docs = pool([
    { title: "Arduino irrigation", stack: "React" },
    { title: "Raspberry Pi automated gardening" },
    { tasks: "Help with React" },
  ]);
  assert.deepEqual(
    rank(docs, undefined, { me: "viewer", saved: ["0"] }).map((r) => r.id),
    ["1"],
  );
});
test("interest and creator diversity", () => {
  const docs = pool([
    { title: "Arduino irrigation", user: "alex" },
    { title: "Arduino radio", user: "alex" },
    { title: "Arduino lamp" },
  ]);
  assert.equal(
    rank(docs, undefined, { me: "viewer", interests: ["Arduino"] }).length,
    2,
  );
});
test("large corpus retrieves uncommon terms", () => {
  const rows = Array.from({ length: 250 }, (_, i) => ({
    title: "desk lamp " + i,
  }));
  rows.push({ title: "solar panels optimization" });
  assert.equal(
    rank(pool(rows), { title: "solar panel optimization" })[0].id,
    "250",
  );
});
// Before the fix each of these blocked the server for a second or more; now they take a few milliseconds.
for (const [name, unit] of [
  ["cv", "cv "],
  ["digits", "1"],
])
  test("text at the length limit stays fast: " + name, () => {
    const text = unit.repeat(6000 / unit.length);
    const crafted = Object.fromEntries(fields.map((k) => [k, text]));
    const docs = pool(
      Array.from({ length: 60 }, (_, i) => ({
        title: "Desk lamp " + i,
        community: "software",
        requirements: "8 GB RAM",
      })),
    );
    const start = performance.now();
    rank(docs, { ...crafted, community: "hardware" });
    assert.ok(performance.now() - start < 500);
  });
// Long lists of made-up words that differ between projects, so no pair can be ruled out by an exact match.
for (const [name, prefix] of [
  ["short", "qwerty"],
  ["long", "q".repeat(58)],
])
  test(
    "many crafted projects do not stall the home feed: " + name + " words",
    () => {
      const letters = "abcdefghijklmnopqrstuvwxyz";
      const code = (n) => letters[n % 26] + letters[Math.floor(n / 26)];
      const words = (count, prefix, project) =>
        Array.from(
          { length: count },
          (_, word) => prefix + code(word) + code(project),
        ).join(" ");
      const docs = pool(
        Array.from({ length: 80 }, (_, project) => ({
          title: "Soil moisture irrigation pump " + project,
          community: "software",
          permission: "Allowed",
          stack: "Python Linux " + words(110, "zz", project),
          steps: "Soil moisture irrigation " + words(150, prefix, project),
        })),
      );
      const saved = docs.slice(0, 24).map((d) => d.x.id);
      const start = performance.now();
      rank(docs, undefined, { me: "viewer", saved });
      assert.ok(performance.now() - start < 1500);
    },
  );
test("memory needs are still compared", () => {
  const needs = {
    title: "Local model runner",
    community: "software",
    requirements: "Linux, Webcam, 16 GB RAM",
  };
  const has = (memory) => ({
    title: "Salvaged workstation",
    community: "hardware",
    materials: "Linux, Webcam",
    permission: "Allowed",
    specs: memory,
  });
  assert.equal(pair(needs, has("32 GB RAM"))[0]?.kind, "Build upon");
  assert.deepEqual(pair(needs, has("8 GB RAM")), []);
});
