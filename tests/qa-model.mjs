import { registerHooks } from "node:module";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { blank } from "../app/model.ts";
registerHooks({
  resolve(name, ctx, next) {
    return next(
      name === "./model" && ctx.parentURL?.endsWith("/board-data.ts")
        ? "./model.ts"
        : name,
      ctx,
    );
  },
});
const { boardData, SORTS, VIEW_OPTIONS, PERIODS, FILTER_FIELDS } =
  await import("../app/board-data.ts");
const baseURL = process.env.TEST_URL;
assert.equal(new URL(baseURL).hostname, "127.0.0.1");
const browser = await chromium.launch({ executablePath: process.env.CHROME });
after(() => browser.close());
const page = await browser.newPage({ baseURL });
page.setDefaultTimeout(8000);
const errors = [];
page.on("pageerror", (err) => errors.push(err.message));
const api = async (data) =>
  (await page.request.post("/api", { data, maxRedirects: 0 })).json();
const snapshot = await api({});
assert.equal(snapshot.demo, true);
test("Synthetic large, empty, boundary and exhausted pages", () => {
  const items = Array.from({ length: 801 }, (_, i) => ({
    ...blank,
    id: String(i),
    user: "maker",
    title: "Item " + i,
    date: Date.now() - i * 1000,
  }));
  const data = { items, me: "", events: [], users: ["maker"] };
  for (const [limit, n] of [
    ["", 12],
    ["-5", 12],
    ["50.9", 50],
    ["10000", 500],
    ["xyz", 12],
  ]) {
    const result = boardData(data, "/?sort=New&limit=" + limit);
    assert.equal(result.items.length, n);
    assert.equal(result.board.total, 801);
    assert.equal(result.items.at(-1).id, String(n - 1));
  }
  assert.equal(boardData({ ...data, items: [] }, "/").board.total, 0);
  for (const field of FILTER_FIELDS) {
    const path = "/?" + field + "=abc";
    assert.equal(
      boardData({ ...data, items: [{ ...blank, [field]: "ABC" }] }, path).board
        .total,
      1,
    );
    assert.equal(boardData({ ...data, items: [blank] }, path).board.total, 0);
  }
});
test("Feed API three-way matrix of community, ranking and show, plus every Top period", async () => {
  let n = 0;
  for (const scope of ["", "hardware", "software"])
    for (const sort of Object.keys(SORTS))
      for (const show of ["", ...VIEW_OPTIONS]) {
        const board = "/" + scope + "?" + new URLSearchParams({ sort, show });
        const { items, board: meta } = await api({ board });
        n++;
        assert.ok(items.length <= 12 && items.length <= meta.total, board);
        assert.equal(new Set(items.map((x) => x.id)).size, items.length);
        for (const [i, item] of items.entries()) {
          assert.ok(!scope || item.community === scope || item.cross === "Yes");
          if (show === "Projects") assert.equal(item.topic, false);
          if (show === "Discussions") assert.equal(item.topic, true);
          if (
            [
              "Revived",
              "Open for Adoption",
              "Looking for Contributors",
            ].includes(show)
          )
            assert.equal(item.status, show);
          if (show === "Following") assert.fail("Guest followed someone");
          if (show === "Devices") assert.ok(item.devices || item.specs);
          if (i && sort === "New") assert.ok(items[i - 1].date >= item.date);
          if (i && sort === "Top")
            assert.ok(
              meta.metrics[items[i - 1].id].votes >=
                meta.metrics[item.id].votes,
            );
        }
      }
  assert.equal(n, 162);
  for (const [, days] of PERIODS) {
    const { items } = await api({ board: "/?sort=Top&days=" + days });
    assert.ok(
      items.every(
        (i) => !days || Date.now() - i.date <= Number(days) * 86400000 + 3000,
      ),
    );
  }
});
for (const seed of [17, 8401, 72931])
  test("Browser state machine, seed " + seed, async () => {
    let state = seed;
    const random = (n) => {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state % n;
    };
    const name = "seed" + seed + Date.now();
    assert.equal(
      (
        await api({
          action: "signup",
          name,
          email: name + "@example.com",
          password: "demo-test-only",
        })
      ).me,
      name,
    );
    const selected = new Set();
    await page.goto("/build/1");
    const transition = [
      "vote",
      "save",
      "reload",
      "lineage",
      "more",
      "follow",
      "collection",
    ];
    const path = [];
    for (let i = 0; i < 28; i++) {
      const op = transition[random(transition.length)];
      path.push(op);
      if (op === "reload") await page.reload();
      else if (op === "collection") {
        await page.goto("/collections");
        await page.waitForSelector("#main");
        assert.equal(
          await page.locator('.post-title a[href="/build/1"]').count(),
          Number(selected.has("save")),
        );
        await page.goBack();
      } else if (op === "lineage") {
        await page.click("article.detail .remake");
        await page.locator("dialog").waitFor();
        await page.keyboard.press("Escape");
        await page.locator("dialog").waitFor({ state: "detached" });
      } else if (op === "more") {
        await page.click("article.detail .more");
        await page.waitForSelector(".dropdown");
        await page.mouse.click(2, 2);
        await page.locator(".dropdown").waitFor({ state: "detached" });
      } else {
        await page.click("article.detail ." + op);
        if (selected.has(op)) selected.delete(op);
        else selected.add(op);
        await page.waitForSelector("article.detail ." + op + ":enabled");
      }
      await page.waitForSelector("article.detail");
      const current = await api({});
      for (const kind of ["vote", "save", "follow"]) {
        const target =
          kind === "follow"
            ? current.items.find((x) => x.id === "1").user
            : "1";
        const expected = selected.has(kind);
        assert.equal(
          current.events.filter(
            (e) => e.user === name && e.kind === kind && e.target === target,
          ).length,
          Number(expected),
          path.join(","),
        );
        assert.equal(
          await page
            .locator("article.detail ." + kind)
            .getAttribute("aria-pressed"),
          String(expected),
          path.join(","),
        );
      }
    }
    console.log(seed, path.join(","));
    assert.deepEqual(errors, []);
    await api({ action: "logout" });
  });
