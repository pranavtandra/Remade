// Run with TEST_URL set to a disposable, seeded local demo. Never use hosted accounts.
import { chromium } from "playwright";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { blank } from "../app/model.ts";

const url = new URL(process.env.TEST_URL);
assert.equal(url.protocol, "http:");
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname));
const baseURL = url.origin;
const browser = await chromium.launch(
  process.env.CHROME ? { executablePath: process.env.CHROME } : {},
);
after(() => browser.close());
const pageErrors = [];
async function session() {
  const page = await browser.newPage({
    baseURL,
    permissions: ["clipboard-read", "clipboard-write"],
  });
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => pageErrors.push(e.message));
  return page;
}
const [a, b, guest] = await Promise.all([session(), session(), session()]);
const api = async (page, data = {}) =>
  (await page.request.post("/api", { data, maxRedirects: 0 })).json();
assert.equal((await api(guest)).demo, true, "Disposable demo required");
const alice = "qa" + randomUUID().slice(0, 8),
  bob = "qa" + randomUUID().slice(0, 8),
  password = randomUUID();
const button = (p, name) => p.getByRole("button", { name, exact: true });
const go = async (p, path) => {
  await p.goto(path);
  await p.locator("#main").waitFor();
};
const toggle = async (p, selector, on) => {
  await p.locator(selector).click();
  await p.locator(selector + '[aria-pressed="' + on + '"]:enabled').waitFor();
};
async function credentials(page, user, pass = password) {
  if (new URL(page.url()).pathname === "/signup")
    await page.locator("[name=name]").fill(user);
  await page.locator("[name=email]").fill(user + "@example.com");
  await page.locator("[name=password]").fill(pass);
  await page.locator("form.auth .primary").click();
}
async function register(p, user) {
  await go(p, "/signup");
  await credentials(p, user);
  await p.waitForURL("**/onboarding");
  await p.locator("[name=bio]").fill("Maker 🌐 " + user);
  await button(p, "Save").click();
  await p.waitForURL(baseURL + "/");
  await p.reload();
  await button(p, "Account menu for " + user).waitFor();
  assert.equal((await api(p)).me, user);
}
let post, root, child;
const discussion = () => "/workshop/" + post;
test("Two independent signups, onboarding, reload, public bio and private credentials", async () => {
  await register(a, alice);
  await register(b, bob);
  const snapshot = await api(guest);
  assert.ok(!JSON.stringify(snapshot).includes(alice + "@example.com"));
  assert.ok(
    snapshot.events.some(
      (e) => e.kind === "bio" && e.body.includes("🌐 " + alice),
    ),
  );
  const publish = await api(a, {
    action: "publish",
    item: {
      ...blank,
      community: "software",
      title: "Workshop " + alice,
      summary: "QA question",
      topic: true,
      status: "Discussion",
    },
  });
  post = publish.items[0].id;
});
test("Invalid password, duplicate account and guest reaction redirect", async () => {
  await go(guest, "/signup");
  await credentials(guest, alice);
  await guest
    .getByRole("alert")
    .getByText(/another username|email/i)
    .or(guest.getByRole("alert").filter({ hasText: /another username|email/i }))
    .first()
    .waitFor();
  await go(guest, discussion());
  await guest.locator(".interact .vote").click();
  await guest.waitForURL("**/login?next=*");
  assert.equal(new URL(guest.url()).searchParams.get("next"), discussion());
  await credentials(guest, bob, "wrongpassword");
  await guest
    .getByRole("alert")
    .filter({ hasText: /Incorrect credentials/ })
    .waitFor();
  assert.equal((await api(guest)).me, "");
});
test("Follow, counts, profile tabs, collection privacy and unfollow", async () => {
  await go(b, "/profile/" + alice);
  await toggle(b, "button.follow", true);
  await b.getByText(/1 followers?/).waitFor();
  const nav = b.getByRole("navigation", {name:"Profile", exact:true});
  await button(nav,"Projects").click();
  for (const name of ["Software","Hardware"])
    await button(b.getByRole("group",{name:"Project type"}),name).click();
  for (const name of ["Discussions","Remakes","Overview"])
    await button(nav,name).click();
  for (const name of ["Collaborations","Impact","Collections"]) {
    await nav.getByRole("button",{name:/^More/}).click();
    await b.getByRole("menuitemradio",{name,exact:true}).click();
  }
  await b.getByText("Private collection").waitFor();
  await toggle(b, "button.follow", false);
  await b.getByText(/0 followers?/).waitFor();
});
test("Exhaust all save × vote combinations across refresh and verify API, then fail and roll back", async () => {
  await go(b, discussion());
  for (const [kind, vote, save] of [
    ["vote", true, false],
    ["save", true, true],
    ["vote", false, true],
    ["save", false, false],
  ]) {
    await toggle(b, ".interact ." + kind, kind === "vote" ? vote : save);
    await b.reload();
    for (const [k, v] of Object.entries({ vote, save })) {
      await b
        .locator(".interact ." + k + '[aria-pressed="' + v + '"]')
        .waitFor();
      assert.equal(
        (await api(b)).events.filter(
          (e) => e.user === bob && e.target === post && e.kind === k,
        ).length,
        Number(v),
      );
    }
    if (save)
      assert.ok(
        !(await api(a)).events.some(
          (e) => e.kind === "save" && e.target === post,
        ),
      );
  }
  await b.route("**/api", (r) =>
    r.request().postDataJSON().kind === "save"
      ? r.fulfill({ status: 503, json: { error: "QA outage" } })
      : r.continue(),
  );
  await toggle(b, ".interact .save", false);
  await b.getByRole("alert").filter({ hasText: "QA outage" }).waitFor();
  await b.unrouteAll();
});
test("Menu keyboard, clipboard, report dialog, escape, focus return, report privacy", async () => {
  await go(b, discussion());
  const trigger = b.locator("article .more");
  await trigger.click();
  await b.locator("[role=menuitem]:focus").waitFor();
  await b.keyboard.press("ArrowDown");
  await b.keyboard.press("Enter");
  await b.getByText("Link copied").waitFor();
  assert.equal(
    await b.evaluate(() => navigator.clipboard.readText()),
    baseURL + discussion(),
  );
  for (let i = 0; i < 2; i++) {
    await trigger.click();
    await b.getByRole("menuitem", { name: /Report or mute/ }).click();
    await b.getByRole("dialog").waitFor();
    if (!i) {
      await b.keyboard.press("Escape");
      await b.locator("article .more:focus").waitFor();
    }
  }
  await b.getByLabel("Report reason").selectOption("Other");
  await button(b, "Report").click();
  await b.getByText("Report recorded").waitFor();
  assert.ok(
    !(await api(a)).events.some(
      (e) => e.kind === "report" && e.target === post,
    ),
  );
  await button(b, "Close").click();
});
test("Comment validation, draft reload, markdown preview + code copy, post, sort", async () => {
  await go(b, discussion());
  const body = b.locator(".replybox textarea");
  await body.fill("   ");
  assert.ok(await button(b, "Post reply").isDisabled());
  await body.fill("Hello");
  await body.selectText();
  await button(b, "Bold").click();
  await b.reload();
  await body.waitFor();
  assert.equal(await body.inputValue(), "**Hello**");
  await body.fill("**Hello** @" + alice + " 🌐\n```js\n1 + 1\n```");
  await button(b, "Preview").click();
  await button(b, "Copy code").click();
  await button(b, "Copied").waitFor();
  assert.equal(
    await b.locator(".reply").count(),
    0,
    "Copy should not submit the reply",
  );
  await button(b, "Post reply").click();
  await b.locator(".reply").waitFor();
  root = await b.locator(".reply").getAttribute("id");
  assert.equal(await b.locator(".reply").getByText("Message").count(), 0);
  for (const sort of ["Oldest", "Top", "Newest", "Best"]) {
    await button(b.locator(".tabs"), sort).click();
    assert.equal(
      await button(b.locator(".tabs"), sort).getAttribute("aria-pressed"),
      "true",
    );
  }
});
test("Nested reply, vote, accept, collapse, unmark, notifications", async () => {
  await go(a, discussion());
  await a.locator(".reply").waitFor();
  root = await a.locator(".reply").getAttribute("id");
  await toggle(a, ".reply .vote", true);
  await button(a, "Accept answer").click();
  await button(a, "Unmark solution").waitFor();
  await button(a, "Reply").click();
  await a.locator(".replybox textarea").fill("Nested reply");
  await button(a, "Post reply").click();
  await a.locator(".reply .reply").waitFor();
  child = await a.locator(".reply .reply").getAttribute("id");
  await button(a, "Collapse").click();
  assert.equal(await a.locator(".reply .reply").count(), 0);
  await button(a, "Show 1 reply").click();
  await button(a, "Unmark solution").click();
  await a.locator("a.solution").waitFor({ state: "detached" });
  await go(b, "/notifications");
  await b.getByText(/accepted your answer/).waitFor();
  await b.getByText(/replied to you/).waitFor();
});
test("Conversation lookup, project share, whitespace, simultaneous keyboard submissions while pending", async () => {
  await go(a, "/messages");
  const search = a.locator(".threads input");
  await search.fill("no-such-maker-" + bob);
  await a.getByText("No matching maker.").waitFor();
  await search.fill(bob);
  await a.locator(".thread").click();
  await a.locator(".composer textarea").fill("  ");
  assert.ok(await button(a, "Send").isDisabled());
  await a.getByLabel("Share a project").selectOption("s0");
  let requests = 0;
  await a.route("**/api", async (r) => {
    if (r.request().postDataJSON().kind === "message") {
      requests++;
      await sleep(350);
    }
    await r.continue();
  });
  const msg = a.locator(".composer textarea");
  await msg.fill("Hello " + bob);
  await msg.press("Control+Enter");
  await msg.press("Control+Enter");
  if (await msg.isEditable()) await msg.fill("Next draft");
  await a.locator('.bubble.self a[href="/build/s0"]').first().waitFor();
  await a.unrouteAll({ behavior: "wait" });
  assert.equal(requests, 1);
  assert.ok(["", "Next draft"].includes(await msg.inputValue()));
  await go(b, "/messages/" + alice);
  await b.locator('.bubble a[href="/build/s0"]').waitFor();
  assert.ok(!(await api(guest)).events.some((e) => e.kind === "message"));
});
test("Conversation mute, unmute, block, failed send, retry, inbox history scroll", async () => {
  await go(b, "/messages/" + alice);
  await button(b, "Options").click();
  for (const name of [
    "Mute conversation",
    "Unmute conversation",
    "Block @" + alice,
  ])
    await button(b, name).click();
  await button(b, "Unblock @" + alice).waitFor();
  await go(a, "/messages/" + bob);
  const msg = a.locator(".composer textarea");
  await msg.fill("Reply after block");
  await button(a, "Send").click();
  await a.getByText(/Message not sent/).waitFor();
  assert.equal(await msg.inputValue(), "Reply after block");
  await button(b, "Unblock @" + alice).click();
  await button(b, "Block @" + alice).waitFor();
  await button(a, "Send").click();
  await a.locator(".bubble").getByText("Reply after block").waitFor();
  for (let i = 0; i < 9; i++)
    await api(b, {
      action: "event",
      kind: "message",
      target: alice,
      body: "QA " + i,
      ref: "",
    });
  await a.reload();
  await a.locator(".bubble").getByText("QA 8", { exact: true }).waitFor();
  assert.ok(
    await a.locator(".history").evaluate((el) => {
      const end = el.scrollHeight - el.clientHeight - el.scrollTop;
      el.scrollTop = 0;
      return (
        end < 3 &&
        el.firstElementChild.getBoundingClientRect().top >=
          el.getBoundingClientRect().top
      );
    }),
  );
});
test("Notification preference round trip, mute, cancellation then clear", async () => {
  await go(b, "/notifications");
  await b.locator("summary").click();
  const check = b.getByLabel("New followers");
  for (const checked of [false, true]) {
    await check.click();
    await b
      .locator("details input" + (checked ? ":checked" : ":not(:checked)"))
      .first()
      .waitFor();
    await b.waitForFunction(
      (expected) =>
        document.querySelectorAll("details input:checked").length === expected,
      checked ? 10 : 9,
    );
  }
  await button(b, "Mute this discussion").first().click();
  await button(b, "Unmute this discussion").first().click();
  await button(b, "Unmute this discussion")
    .first()
    .waitFor({ state: "hidden" });
  for (const confirm of [false, true]) {
    b.once("dialog", (dialog) =>
      confirm ? dialog.accept() : dialog.dismiss(),
    );
    await button(b, "Clear all").click();
  }
  await b.getByText(/all caught up/).waitFor();
});
test("Sign out, sign in and return to saved collection", async () => {
  await go(b, discussion());
  await toggle(b, ".interact .save", true);
  await button(b, "Account menu for " + bob).click();
  await b.getByRole("menuitem", { name: "Sign out" }).click();
  await b.waitForURL(baseURL + "/");
  assert.equal((await api(b)).me, "");
  await go(b, "/login?next=%2Fcollections");
  await credentials(b, bob);
  await b.waitForURL("**/collections");
  await b
    .getByText("Workshop " + alice, { exact: true })
    .first()
    .waitFor();
  await a.goto("/collections");
  await a.locator("#main").waitFor();
  assert.equal(
    await a.getByText("Workshop " + alice, { exact: true }).count(),
    0,
  );
});
test("Non-JSON draft storage does not crash discussion", async () => {
  await b.evaluate(
    (key) => localStorage.setItem(key, "not json"),
    "reply:" + bob + ":" + post,
  );
  await go(b, discussion());
  await b.locator(".replybox").waitFor();
});
test("Search history is account scoped, stale results disappear and a menu resize is safe", async () => {
  await go(a, "/");
  await button(a, "Account menu for " + alice).click();
  await a.locator("[role=menuitem]:focus").waitFor();
  await a.setViewportSize({ width: 1080, height: 720 });
  await a.getByRole("menu").waitFor({ state: "detached" });
  await a.keyboard.press("/");
  const input = a.getByRole("combobox", { name: "Search Remade" });
  await input.fill(bob);
  await a.getByRole("option", { name: bob }).waitFor();
  await input.fill("private-" + alice);
  assert.equal(await a.getByRole("option").count(), 0);
  await input.press("Enter");
  await a.waitForURL("**/search?q=*");
  await go(a, "/");
  await input.focus();
  await a.getByRole("option", { name: "private-" + alice }).waitFor();
  await a.keyboard.press("Escape");
  await button(a, "Account menu for " + alice).click();
  await a.getByRole("menuitem", { name: "Sign out" }).click();
  await a.locator(".signed-out").waitFor();
  await go(a, "/");
  await input.focus();
  await a.getByRole("option").first().waitFor();
  assert.equal(
    await a.getByRole("option", { name: "private-" + alice }).count(),
    0,
  );
});

// Local API fixtures for hosted-only screens. These never contact Supabase.
async function hosted(page, data, apply = () => {}) {
  await page.route("**/*", async (r) => {
    const url = new URL(r.request().url());
    if (url.origin !== baseURL) return r.abort();
    if (url.pathname !== "/api") return r.continue();
    const payload = r.request().postDataJSON();
    apply(payload);
    return r.fulfill({ json: data });
  });
}
function fixture(signedIn) {
  const viewer = signedIn
    ? {
        id: "",
        username: bob,
        usernameConfirmed: true,
        displayName: "Demo",
        email: bob + "@example.com",
        providers: [],
        bio: "",
        website: "",
        github: "",
        location: "",
        avatar: "",
        interests: [],
        communities: [],
      }
    : undefined;
  return {
    auth: { mode: "supabase", viewer, providers: ["github", "google"] },
    me: signedIn ? bob : "",
    items: [],
    users: [alice, bob],
    events: [],
  };
}
test("Mocked hosted signed-out pages, OAuth options, password visibility, expired reset, protected redirects", async () => {
  const p = await session();
  await hosted(p, fixture(false));
  await go(p, "/login?error=expired");
  await p
    .getByRole("alert")
    .filter({ hasText: /expired/ })
    .waitFor();
  await button(p, "Continue with GitHub").waitFor();
  await button(p, "Continue with Google").waitFor();
  await button(p, "Show password").click();
  await p.locator("input[autocomplete=current-password][type=text]").waitFor();
  await button(p, "Hide password").click();
  await p.getByText("Forgot password?").click();
  await button(p, "Send reset link").waitFor();
  await go(p, "/reset-password");
  await p.getByText("Request a new link").click();
  await button(p, "Send reset link").waitFor();
  await go(p, "/signup");
  await p.locator("[autocomplete=username]").fill("!");
  await p.locator("#username-help").filter({ hasText: /2–25/ }).waitFor();
  for (const path of [
    "/messages",
    "/notifications",
    "/settings",
    "/inventory",
    "/new",
    "/collections",
  ]) {
    await p.goto(path);
    await p.waitForURL("**/login?next=*");
    assert.equal(new URL(p.url()).searchParams.get("next"), path);
  }
  await p.close();
});
test("Mocked hosted profile, local avatar preview and failed image validation, settings and reset validation", async () => {
  const p = await session(),
    data = fixture(true);
  let profile;
  await hosted(p, data, (body) => {
    if (body.action === "profile") profile = body.profile;
  });
  await go(p, "/settings");
  await p.getByLabel("Display name").fill("A new maker");
  await button(p, "Python").click();
  await p
    .getByLabel("Other interests, comma separated")
    .fill("Birds, Birds, Plants");
  await p.getByLabel("m/hardware", { exact: true }).check();
  await button(p, "Save profile").click();
  await p.getByText("Profile saved.").waitFor();
  assert.deepEqual(profile.interests, ["Python", "Birds", "Plants"]);
  assert.deepEqual(profile.communities, ["hardware"]);
  const upload = p.locator("[type=file]");
  await upload.setInputFiles({
    name: "bad.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from("test"),
  });
  await p.getByRole("alert").filter({ hasText: /JPEG/ }).waitFor();
  await upload.setInputFiles("public/0.webp");
  await p.locator('img[alt="Your profile picture"]').waitFor();
  await button(p, "Remove").click();
  await p
    .locator('img[alt="Your profile picture"]')
    .waitFor({ state: "detached" });
  await p.locator("[autocomplete=new-password]").fill("123");
  await button(p, "Change password").click();
  await p
    .getByRole("alert")
    .filter({ hasText: /at least 8/ })
    .waitFor();
  await go(p, "/reset-password");
  const pass = p.locator("[autocomplete=new-password]");
  await pass.first().fill("ABC12345");
  await pass.last().fill("ABC12346");
  await button(p, "Update password").click();
  await p
    .getByRole("alert")
    .filter({ hasText: /do not match/ })
    .waitFor();
  await p.close();
});
test("Mocked hosted comment edit, delete parent with replies, deleted actions and nested hash", async () => {
  const p = await session(),
    data = fixture(true);
  data.items = [
    {
      ...blank,
      id: post,
      user: bob,
      title: "Fixture",
      topic: true,
      summary: "Discussion",
      date: Date.now(),
    },
  ];
  data.events = [root, child, "grand", "deep"].map((id, i) => ({
    id,
    user: i ? alice : bob,
    kind: "comment",
    ref: ["", root, child, "grand"][i],
    body: "Thread " + i,
    date: Date.now(),
    target: post,
  }));
  await hosted(p, data, (body) => {
    if (body.action === "editComment") {
      data.events[0].body = body.body;
      data.events[0].edited = true;
    }
    if (body.action === "deleteComment") {
      data.events[0].body = "";
      data.events[0].deleted = true;
    }
  });
  await go(p, discussion());
  await button(p, "Edit").click();
  await p.getByLabel("Edit reply").fill("Revised reply");
  await button(p.locator(".reply"), "Save").click();
  await p.getByText("Revised reply").waitFor();
  p.once("dialog", (d) => d.accept());
  await button(p, "Delete").click();
  await p.getByText("Comment deleted").waitFor();
  await p.getByText("Thread 1").waitFor();
  assert.equal(await p.locator(".discussion > .reply > .row .vote").count(), 0);
  await go(p, discussion() + "?comments=1#deep");
  await p.getByText("Thread 3").waitFor();
  await p.close();
});
test("Mocked hosted grouped notice collects all unread IDs before navigating", async () => {
  const p = await session(),
    data = fixture(true);
  const ref = "/profile/" + alice;
  data.events = [true, false, false].map((read, i) => ({
    read,
    kind: "notice",
    type: "upvoted",
    ref,
    id: String(i),
    body: "upvoted a project",
    target: bob,
    user: alice,
    date: Date.now(),
  }));
  let read;
  await hosted(p, data, (body) => {
    if (body.action === "read") read = body.target;
  });
  await go(p, "/notifications");
  await p.locator(".notice.unread a").click();
  await p.waitForURL("**" + ref);
  assert.deepEqual(read, ["1", "2"]);
  await p.close();
});
test("No uncaught exceptions in social sessions", () =>
  assert.deepEqual(pageErrors, []));

test("Mocked private draft, edit, cancelled delete, publish and confirmed delete", async () => {
  const p = await session(),
    data = fixture(true);
  const draftId = randomUUID(),
    writes = [];
  await hosted(p, data, (body) => {
    if (!body.action) return;
    writes.push(body.action);
    if (body.action === "draft" || body.action === "publish") {
      data.items = [
        {
          ...body.item,
          user: bob,
          id: draftId,
          draft: body.action === "draft",
          date: Date.now(),
        },
      ];
    }
    if (body.action === "delete") data.items = [];
  });
  await go(p, "/workshop/create");
  await button(p, "Save draft").click();
  await p.getByText(/Add a title and description/).waitFor();
  await p.locator(".editor").getByLabel("Title").fill("Workshop draft");
  await p.locator(".editor").getByLabel("Description").fill("A private note");
  await button(p, "Save draft").click();
  await p.waitForURL("**/profile/" + bob + "?tab=Drafts");
  await p.locator(".draft-badge").waitFor();
  assert.equal(await p.locator(".post .reaction").count(), 0);
  await p.getByText("Workshop draft", { exact: true }).click();
  await p.getByText(/Private draft/).waitFor();
  p.once("dialog", (d) => d.dismiss());
  await button(p, "Delete").click();
  assert.deepEqual(writes, ["draft"]);
  await button(p, "Publish").click();
  await p.waitForURL("**/workshop/" + draftId);
  await p.locator(".detail .more").click();
  p.once("dialog", (d) => d.accept());
  await p.getByRole("menuitem", { name: "Delete" }).click();
  await p.waitForURL("**/profile/" + bob);
  await p.getByRole("heading", {name:"No projects yet"}).waitFor();
  assert.deepEqual(writes, ["draft", "publish", "delete"]);
  assert.deepEqual(pageErrors, []);
  await p.close();
});
