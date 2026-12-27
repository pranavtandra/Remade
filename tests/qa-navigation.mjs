import { chromium } from "playwright";
import assert from "node:assert/strict";
import { test, after } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { blank, lines } from "../app/model.ts";

const baseURL = process.env.TEST_URL;
assert.equal(new URL(baseURL).hostname, "127.0.0.1");
const browser = await chromium.launch({ executablePath: process.env.CHROME });
after(() => browser.close());
const errors = [];
async function session(options = {}) {
  const p = await (await browser.newContext({ baseURL, ...options })).newPage();
  p.setDefaultTimeout(7000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (
      m.type() === "error" &&
      !/Failed to load resource|net::ERR/.test(m.text())
    )
      errors.push(m.text().slice(0, 250));
  });
  return p;
}
const guest = await session(),
  p = await session({ viewport: { width: 1440, height: 900 } });
async function api(page, data = {}) {
  return (await page.request.post("/api", { data, maxRedirects: 0 })).json();
}
assert.equal((await api(guest)).demo, true);
const name = "nav" + Date.now();
assert.equal(
  (
    await api(p, {
      action: "signup",
      name,
      email: name + "@example.com",
      password: "demo-test-only",
    })
  ).me,
  name,
);
const go = async (page, path) => {
  await page.goto(path);
  await page.waitForSelector("#main");
};
const click = async (page, selector) => {
  await Promise.all([
    page.waitForEvent("framenavigated", {
      predicate: (frame) => frame === page.mainFrame(),
    }),
    page.locator(selector).first().click(),
  ]);
  await page.waitForSelector("#main");
};
const event = (kind, target, body = "", ref = "") => ({
  action: "event",
  kind,
  target,
  body,
  ref,
});
const btn = (page, name) => page.getByRole("button", { name, exact: true });

test("Guest direct entry, protected URLs and unavailable pages", async () => {
  for (const path of [
    "/collections",
    "/inventory",
    "/messages",
    "/notifications",
    "/settings",
    "/onboarding",
    "/new",
    "/workshop/create",
    "/build/1/remake",
    "/build/1/edit",
    "/profile",
  ]) {
    await guest.goto(path);
    await guest.waitForURL("**/login?next=*");
    assert.equal(new URL(guest.url()).searchParams.get("next"), path);
  }
  for (const path of [
    "/no-such-page",
    "/build/missing",
    "/build/missing/edit",
    "/build/missing/remake",
    "/build/1/edit",
    "/workshop/nope",
    "/profile/missing-user",
    "/messages/missing-user",
    "/build/s0/not-real",
    "/software/other",
    "/create/nope",
  ]) {
    await go(p, path);
    // An unknown recipient is explained inside the inbox, so the member can pick someone else.
    await p.getByText(path.startsWith("/messages/") ? /doesn’t exist/ : /page is unavailable/).first().waitFor();
  }
});
test("Primary navigation, logo, more links, theme selection and system change", async () => {
  await go(p, "/");
  for (const path of [
    "/software",
    "/hardware",
    "/collections",
    "/inventory",
    "/messages",
    "/notifications",
    "/",
  ]) {
    await click(p, '.sidebar nav a[href="' + path + '"]');
    assert.equal(
      await p.locator(".sidebar nav [aria-current]").getAttribute("href"),
      path,
    );
  }
  await click(p, ".sidebar .wordmark");
  await p.click(".account-button");
  for (const [theme, light] of [
    ["Light", true],
    ["Dark", false],
    ["Match system", true],
  ]) {
    await p.emulateMedia({ colorScheme: "light" });
    await p.getByRole("menuitemradio", { name: theme }).click();
    assert.equal(
      await p.locator("body").evaluate((el) => el.classList.contains("light")),
      light,
    );
  }
  await p.emulateMedia({ colorScheme: "dark" });
  await p.waitForSelector("body:not(.light)");
  await p.keyboard.press("Escape");
  for (const path of [
    "/explore",
    "/workshop",
    "/materials",
    "/discover",
    "/impact",
    "/settings",
    "/profile/" + name + "?tab=Drafts",
    "/?show=Following",
  ]) {
    await p.click(".account-button");
    await click(p, '.dropdown a[href="' + path + '"]');
    assert.equal(p.url(), baseURL + path);
  }
});
test("Touch drawer and keyboard wrap, nested Escape, discovery and resize", async () => {
  const mobile = await session({
    hasTouch: true,
    viewport: { width: 320, height: 568 },
    reducedMotion: "reduce",
  });
  await go(mobile, "/?sort=Top");
  assert.ok(
    await mobile
      .locator(".sorts")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  );
  await mobile.tap(".drawer-open");
  await mobile.keyboard.press("Shift+Tab");
  await mobile.keyboard.press("Shift+Tab");
  assert.equal(await mobile.locator(".sidebar :focus").count(), 1);
  await mobile.keyboard.press("Enter");
  await mobile.waitForSelector(".dropdown");
  await mobile.keyboard.press("Escape");
  await mobile.waitForSelector("[data-drawer]");
  await mobile.keyboard.press("Escape");
  await mobile.waitForSelector(".drawer-open:focus");
  await mobile.tap(".discover-toggle");
  await mobile.locator("dialog .trending select").selectOption("30");
  assert.equal(
    await mobile
      .locator("[id]")
      .evaluateAll((els) => new Set(els.map((e) => e.id)).size === els.length),
    true,
  );
  await mobile.keyboard.press("Escape");
  await mobile.tap(".drawer-open");
  await mobile.setViewportSize({ width: 1024, height: 768 });
  await mobile.waitForSelector(".workspace:not([inert])");
  await mobile.setViewportSize({ width: 375, height: 812 });
  await mobile.tap(".drawer-open");
  await click(mobile, '.sidebar a[href="/hardware"]');
  await mobile.locator(".feed-head").waitFor();
  await mobile.close();
});
test("Search, filter, sort, remove chip, empty results, reset, history and grid persistence", async () => {
  await go(p, "/");
  await p.keyboard.press("Control+k");
  await p.keyboard.type("fan");
  await p.locator(".suggestions [role=option]").first().waitFor();
  await p.keyboard.press("Escape");
  await p.keyboard.press("Enter");
  await p.waitForURL("**/search?q=fan");
  await click(p, '.sorts a:text-is("Top")');
  await p.locator(".toolbar select").selectOption("1");
  await p.waitForURL(/days=1/);
  await btn(p, "Feed filters").click();
  await p.selectOption("dialog [name=sort]", "New");
  await p.selectOption("dialog [name=community]", "hardware");
  await p.fill("dialog [name=materials]", "fan");
  await click(p, "dialog .primary");
  assert.equal(new URL(p.url()).searchParams.has("days"), false);
  await p.locator(".post-title").first().waitFor();
  const url = p.url();
  await click(p, ".post-title a");
  await p.goBack();
  await p.waitForSelector(".feed");
  assert.equal(p.url(), url);
  await p.goForward();
  await p.waitForSelector(".project");
  await p.goBack();
  await click(p, '[aria-label^="Remove filter materials"]');
  await btn(p, "Grid view").click();
  await p.reload();
  await p.waitForSelector(".posts.grid");
  await btn(p, "List view").click();
  await go(
    p,
    "/search?q=" + encodeURIComponent("空 🪴 & ? " + "Z".repeat(1200)),
  );
  await p.getByText("No projects match this view.").waitFor();
  await click(p, ".blank a");
  await p.waitForSelector(".post");
});
test("Trending ranges, directory, question links and reply sign-in fragment", async () => {
  await go(guest, "/");
  for (const value of ["1", "7", "30", ""])
    await guest.selectOption(".trending select", value);
  await click(guest, ".trending .see-all");
  await guest.fill(".topic-filter", "ZZZnohits");
  await guest.waitForSelector(".blank");
  await guest.fill(".topic-filter", "");
  await click(guest, ".directory a");
  await guest.waitForSelector(".post");
  await click(guest, ".needs-help .see-all");
  assert.equal(
    await guest.locator('.post-title a[href^="/build/"]').count(),
    0,
  );
  await click(guest, ".q-reply");
  const dest = new URL(guest.url()).searchParams.get("next");
  assert.match(dest, /reply=1#discussion$/);
  await click(guest, ".auth button[type=button]");
  await guest.waitForURL(baseURL + dest);
  await guest.waitForSelector(".replybox textarea");
});
test("Join, following, mute and unmute with refresh", async () => {
  await go(p, "/software");
  for (const [label, next] of [
    ["Join", "Joined"],
    ["Mute", "Unmute"],
  ]) {
    await btn(p, label).click();
    await btn(p, next).waitFor();
  }
  await go(p, "/?show=Following");
  await p.waitForSelector(".blank");
  await go(p, "/software");
  await btn(p, "Unmute").click();
  await btn(p, "Mute").waitFor();
  await go(p, "/?show=Following");
  await p.waitForSelector(".post");
  await go(p, "/software");
  await btn(p, "Joined").click();
  await btn(p, "Join").waitFor();
});
test("Inventory boundaries, double submit, completed build use, overdraw, remove, materials and workshop", async () => {
  const item = {
    ...blank,
    title: "QA hardware " + name,
    summary: "Reuse",
    materials: "Scrap wood",
    source: "Discarded",
    original: "Seat",
    use: "Desk",
  };
  const id = (await api(p, { action: "publish", item })).items[0].id;
  await go(p, "/inventory");
  const add = btn(p, "Add to My Materials");
  await p.fill(".panel textarea", "  ");
  assert.equal(await add.isDisabled(), true);
  await p.fill(".panel textarea", "Scrap wood, USB cable");
  for (const n of ["", "0", "1.5", "100001"]) {
    await p.fill("input[type=number]", n);
    assert.equal(await add.isDisabled(), true);
  }
  await p.fill("input[type=number]", "2");
  await add.dblclick();
  await p.getByText(/2 × Scrap wood/).waitFor();
  assert.equal(
    (await api(p)).events.filter((e) => e.kind === "inventory").length,
    1,
  );
  await p.reload();
  await p.selectOption(".panel select", id);
  p.once("dialog", (d) => d.accept("3"));
  await btn(p, "Record use").click();
  await p.getByRole("alert").waitFor();
  await btn(p, "Dismiss").click();
  p.once("dialog", (d) => d.accept("1"));
  await btn(p, "Record use").click();
  await p.getByText(/1 × Scrap wood/).waitFor();
  await btn(p, "Remove").click();
  await p.locator(".panel select").waitFor({ state: "detached" });
  await go(p, "/materials");
  await click(p, '.grid a[href="/materials/Scrap%20wood"]');
  await p.getByText(item.title, { exact: true }).waitFor();
  await go(p, "/discover");
  await p.fill(".panel textarea", "scrap wood");
  await click(p, ".panel a");
  assert.match(await p.getByLabel("Title").inputValue(), /scrap wood/);
});
test("API validation for missing references, stale identity, URL, poll and task boundaries", async () => {
  for (const data of [
    event("comment", "missing", "reply"),
    event("vote", "none"),
    event("message", name, "self"),
    event("message", "liv", "text", "missing"),
    event("inventory", "bad", " ", "1"),
    event("follow", "not-a-user"),
    event("comment", "1", "reply", "missing"),
    { ...event("save", "1"), expectedViewer: "another" },
  ])
    assert.ok((await api(p, data)).error, JSON.stringify(data));
  const poll = {
    ...blank,
    topic: true,
    status: "Poll",
    tasks: " a \n b ",
    title: "Pick one",
    summary: "Which one?",
  };
  for (const invalid of [
    { tasks: "a\na" },
    { demoUrl: "https://" },
    { repo: "https://github.com/../a" },
    { title: " ".repeat(22) },
  ])
    assert.ok(
      (await api(p, { action: "publish", item: { ...poll, ...invalid } }))
        .error,
    );
  const id = (await api(p, { action: "publish", item: poll })).items[0].id;
  for (const option of lines(poll.tasks))
    assert.ok(
      (await api(p, event("poll", id, option))).events.some(
        (e) => e.target === id && e.kind === "poll" && e.body === option,
      ),
    );
});
test("Serial snapshot writes, slow vote plus save, retry after offline, and two tabs", async () => {
  await go(p, "/build/1");
  const second = await p.context().newPage();
  await go(second, "/build/1");
  const vote = p.locator(".actions .vote"),
    save = p.locator(".actions .save");
  await p.route("**/api", async (route) => {
    const response = await route.fetch();
    if (route.request().postDataJSON().kind === "vote") await delay(450);
    await route.fulfill({ response });
  });
  await vote.click();
  await save.click();
  await p.waitForSelector(".actions .vote[aria-pressed=true]:enabled");
  await p.waitForSelector(".actions .save[aria-pressed=true]:enabled");
  await p.unrouteAll({ behavior: "wait" });
  // A second stale tab still sees 'Upvote'. It should not undo a vote.
  await second.click(".actions .vote");
  await second.waitForSelector(".actions .vote:enabled");
  assert.equal(
    await second.locator(".actions .vote").getAttribute("aria-pressed"),
    "true",
  );
  await second.reload();
  await second.waitForSelector(".actions .vote[aria-pressed=true]");
  await second.click(".actions .vote");
  await second.waitForSelector(".actions .vote[aria-pressed=false]:enabled");
  await p.reload();
  await p.waitForSelector(".actions .vote[aria-pressed=false]");
  await p.context().setOffline(true);
  try {
    await save.click();
    await p
      .getByRole("alert")
      .filter({ hasText: "Connection failed" })
      .waitFor();
    await p.waitForSelector(".actions .save:enabled");
    assert.equal(await save.getAttribute("aria-pressed"), "true");
  } finally {
    await p.context().setOffline(false);
  }
  await save.click();
  await p.waitForSelector(".actions .save[aria-pressed=false]:enabled");
  await second.close();
});
test("First load 503, timeout, retry and account change across open tabs", async () => {
  const other = await session();
  for (const failure of ["503", "timeout"]) {
    await other.route(
      "**/api",
      (r) =>
        failure === "503"
          ? r.fulfill({ status: 503, json: { error: "Unavailable" } })
          : r.abort("timedout"),
      { times: 1 },
    );
    await other.goto("/");
    await btn(other, "Retry").click();
    await other.waitForSelector(".post");
  }
  await go(other, "/login?next=%2Fcollections");
  await click(other, ".auth button[type=button]");
  await other.waitForSelector(".account-button");
  const tab = await other.context().newPage();
  await go(tab, "/");
  await tab.click(".account-button");
  await tab.getByText("Sign out", { exact: true }).click();
  await other.waitForURL("**/login?next=*");
  await tab.close();
  await other.close();
});
test("No uncaught errors or React diagnostics", () =>
  assert.deepEqual(errors, []));

test("Photo recognition with mocked key, pending, failure and same-file retry", async () => {
  const photo = await session();
  let attempts = 0;
  await photo.route("**/api", async (r) => {
    if (r.request().postDataJSON().action === "identify") {
      attempts++;
      await delay(250);
      return r.fulfill({
        json:
          attempts === 1
            ? { error: "Try another photo" }
            : { names: "Wood, USB cable" },
      });
    }
    const data = await api(p, {});
    return r.fulfill({ json: { ...data, vision: true } });
  });
  await go(photo, "/discover");
  const upload = photo.locator("input[type=file]");
  await upload.setInputFiles("public/0.webp");
  await photo.getByText("Identifying materials…").waitFor();
  assert.equal(await upload.isDisabled(), true);
  await photo.getByText("Try another photo", { exact: false }).waitFor();
  await upload.setInputFiles("public/0.webp");
  await photo.getByText("Compatible builds").waitFor();
  assert.equal(
    await photo.locator(".panel textarea").inputValue(),
    "Wood, USB cable",
  );
  await photo.close();
});
// The home feed of a new visitor, whose "For you" box loads late, above the posts.
async function suggestedFeed({ width, height, anchoring }) {
  const tab = await session({ viewport: { width, height } });
  // Some browsers don't hold the page still when content loads above it.
  if (!anchoring)
    await tab.addInitScript(() => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync("* { overflow-anchor: none }");
      document.adoptedStyleSheets = [sheet];
    });
  const name = "back" + width + (anchoring ? "a" : "b") + Date.now();
  await api(tab, {
    action: "signup",
    name,
    email: name + "@example.com",
    password: "demo-test-only",
  });
  const suggestion = tab.locator(".feed > .recommended article").nth(1);
  const loaded = async () => {
    await suggestion.waitFor();
    await delay(300);
  };
  return {
    tab,
    suggestion,
    loaded,
    post: tab.locator(".feed .post").nth(4),
    save: async () => {
      for (const id of ["1", "s0"]) await api(tab, event("save", id));
    },
    scrolled: () =>
      tab.evaluate(() =>
        Math.max(document.querySelector(".feed").scrollTop, scrollY),
      ),
    async staysPut(target) {
      const top = async () => (await target.boundingBox()).y;
      await target.evaluate((el) => el.scrollIntoView({ block: "start" }));
      const before = await top();
      for (let i = 1; i <= 3; i++) {
        await go(tab, "/build/1");
        await tab.goBack();
        await loaded();
        const moved = Math.abs((await top()) - before);
        assert.ok(moved < 8, "moved " + moved + "px on Back " + i);
      }
    },
  };
}
for (const [width, height, anchoring] of [
  [1440, 900, true],
  [390, 844, true],
  [1440, 900, false],
  [390, 844, false],
]) {
  const setup = `at ${width}, scroll anchoring ${anchoring}`;
  test("Back keeps the feed in place under For you " + setup, async () => {
    const feed = await suggestedFeed({ width, height, anchoring });
    const { tab, suggestion } = feed;
    // Leaving from the top before there are suggestions, so they first load after Back.
    await go(tab, "/");
    await go(tab, "/build/1");
    await feed.save();
    await tab.goBack();
    await feed.loaded();
    assert.ok((await suggestion.boundingBox()).y > 0, "suggestions hidden");
    await feed.staysPut(suggestion);
    await feed.staysPut(feed.post);
    await tab.context().close();
  });
  test(
    "Back keeps the feed in place while loading slowly " + setup,
    async () => {
      const feed = await suggestedFeed({ width, height, anchoring });
      const { tab, suggestion } = feed;
      // Suggestions arrive last, and a slow image makes the browser restore its own position after the feed's.
      await tab.route("**/api", async (r) => {
        if (r.request().postData()?.includes("recommend")) await delay(1500);
        await r.continue();
      });
      await tab.route("**/slow.webp", async (r) => {
        await delay(700);
        await r.fulfill({ path: "public/0.webp" });
      });
      await tab.addInitScript(() => (new Image().src = "/slow.webp"));
      await feed.save();
      await go(tab, "/");
      await feed.loaded();
      await feed.staysPut(feed.post);
      // On phones the browser also keeps the position on reload. On desktop the feed starts at the top.
      if (width < 1024) {
        await tab.reload();
        await feed.loaded();
        assert.ok((await feed.scrolled()) > 0, "reload loses the position");
        await feed.post.evaluate((el) => el.scrollIntoView({ block: "start" }));
      }
      // A visitor who scrolls to the top before the suggestions load is not pulled back.
      await go(tab, "/build/1");
      await tab.goBack();
      await feed.post.waitFor();
      await tab.evaluate(() => {
        document.querySelector(".feed").scrollTo(0, 0);
        scrollTo(0, 0);
      });
      assert.equal(await suggestion.count(), 0);
      await feed.loaded();
      assert.equal(await feed.scrolled(), 0, "visitor pulled back");
      await tab.context().close();
    },
  );
}
test("Scroll depth after a project and Back, failed pagination, retry, and expired session", async () => {
  const tab = await session();
  const name = "expire" + Date.now();
  assert.equal(
    (
      await api(tab, {
        action: "signup",
        name,
        email: name + "@example.com",
        password: "demo-test-only",
      })
    ).me,
    name,
  );
  await go(tab, "/");
  await tab.locator(".feed").evaluate((el) => (el.scrollTop = 690));
  const before = await tab.locator(".feed").evaluate((el) => el.scrollTop);
  const visible = tab.locator(".feed .post-title a").nth(4);
  await visible.click();
  await tab.waitForSelector(".project");
  await tab.goBack();
  await tab.waitForSelector(".feed");
  await tab.waitForFunction(
    (y) => Math.abs(document.querySelector(".feed").scrollTop - y) < 4,
    before,
  );
  await tab.route(
    "**/api",
    (r) => r.fulfill({ status: 503, json: { error: "Page failed" } }),
    { times: 1 },
  );
  await tab.locator(".load").scrollIntoViewIfNeeded();
  await tab.locator(".error").waitFor();
  assert.equal(new URL(tab.url()).searchParams.has("limit"), false);
  await tab.locator(".load").click();
  await tab.locator(".feed .post").nth(12).waitFor();
  await go(tab, "/settings");
  await tab.context().clearCookies();
  await tab.fill("[name=bio]", "stale");
  await btn(tab, "Save").click();
  await tab.waitForURL("**/login?next=*");
  assert.equal((await api(tab)).me, "");
  await tab.close();
});

test("The project sidebar never covers the project and holds related projects", async () => {
  const page = await session();
  for (const width of [767, 768, 1024, 1199, 1200, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await go(page, "/build/1");
    const project = await page.locator(".project .pane-inner").boundingBox();
    const side = await page.locator(".project .side-rail").boundingBox();
    const below = side.y >= project.y + project.height - 1;
    const beside = side.x >= project.x + project.width - 1;
    assert.ok(width < 1200 ? below : beside, width + "px");
    const related = await page.locator("#matches").boundingBox();
    assert.ok(
      related.x >= side.x &&
        related.x + related.width <= side.x + side.width &&
        related.y > side.y,
      width + "px related projects",
    );
  }
  await page.close();
});

test("320px boundary text and 200% reflow in a 1280×720 desktop viewport", async () => {
  const long = await session({ viewport: { width: 320, height: 568 } });
  await long.route("**/api", async (r) => {
    const data = await (await r.fetch()).json();
    for (const x of data.items ?? [])
      if (x.id === "1") {
        x.summary = "x".repeat(6000);
        x.title = "z".repeat(200);
        x.user = "M".repeat(25);
      }
    await r.fulfill({ json: data });
  });
  for (const [width, height] of [
    [320, 568],
    [640, 360],
  ]) {
    await long.setViewportSize({ width, height });
    for (const route of [
      "/search?q=" + "Z".repeat(200),
      "/build/1",
      "/compare/1?q=h0",
      "/combine?parents=1,h0",
      "/impact",
      "/",
    ]) {
      await go(long, route);
      assert.equal(
        await long.evaluate(() => document.documentElement.scrollWidth),
        width,
        route,
      );
    }
    await btn(long, "Feed filters").click();
    const box = await long.locator("dialog").boundingBox();
    assert.ok(box.y >= 0 && box.y + box.height <= height + 1);
    await long.keyboard.press("Escape");
  }
  await long.close();
  assert.deepEqual(errors, []);
});
