import test from "node:test";
import assert from "node:assert/strict";
import {
  blank,
  coverage,
  impact,
  remaining,
  score,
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
