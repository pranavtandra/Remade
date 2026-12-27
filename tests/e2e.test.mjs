// Browser journeys on the hosted (Supabase) code path: the real app in a real browser, with the real
// migrations, policies and triggers on a throwaway local database (local-supabase.mjs). Nothing here can
// reach the production project: the address and key are fixed below. Stop other dev servers in this folder first.
// Run: npm run test:e2e
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { closeSync, mkdtempSync, openSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";
import { KEY, startLocalSupabase } from "./local-supabase.mjs";
import { dataset } from "../demo/dataset.mjs";

const samples = dataset().posts;
const sample = (key) => samples.find((p) => p.key === key).item;
const NAS = sample("nas");
const remakeable = samples.map((p) => p.item).filter((x) => !x.topic && x.permission === "Allowed" && x.license !== "No remakes");
const hardwareSample = remakeable.find((x) => x.community === "hardware");
const softwareSample = remakeable.find((x) => x.community === "software");
const shots = mkdtempSync(join(tmpdir(), "remade-e2e-"));
let local, server, browser, base;

before(async () => {
  local = await startLocalSupabase();
  const socket = createServer().listen(0, "127.0.0.1");
  await once(socket, "listening");
  const { port } = socket.address();
  socket.close();
  // Not 127.0.0.1: next dev calls itself localhost in redirects, and cookies do not cross the two.
  base = "http://localhost:" + port;
  const log = openSync(join(shots, "server.log"), "w");
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-H", "127.0.0.1", "-p", String(port)], {
    stdio: ["ignore", log, log],
    env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: local.url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: KEY, NEXT_PUBLIC_SUPABASE_ANON_KEY: "", ENABLE_DEMO_MODE: "", OPENAI_API_KEY: "", GITHUB_TOKEN: "" },
  });
  closeSync(log);
  console.log("Screenshots and server log:", shots);
  for (let i = 0; ; i++) {
    if (server.exitCode !== null || i > 200) throw Error("Next did not start. Stop any other dev server here and see server.log.");
    const ready = await fetch(base + "/api", { method: "POST", body: '{"path":"/"}', headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(30000) }).then((r) => r.ok, () => false);
    if (ready) break;
    await delay(200);
  }
  browser = await chromium.launch();
}, { timeout: 90000 });
after(async () => {
  await browser?.close();
  if (server?.exitCode === null) { server.kill(); await once(server, "exit"); }
  await local?.close();
});

/** A fresh browser session, signed in when a member name is given. Unexpected browser errors fail the test. */
async function open(t, who, viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ baseURL: base, viewport, reducedMotion: "reduce" });
  const page = await context.newPage(), problems = [];
  page.setDefaultTimeout(8000);
  // The stand-in has no Realtime; the app falls back to polling.
  page.on("console", (m) => m.type() === "error" && !/WebSocket|Failed to load resource/.test(m.text()) && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(String(e)));
  page.on("response", (r) => r.status() >= 500 && problems.push(r.status() + " " + r.url()));
  t.after(async () => {
    if (!t.passed) await page.screenshot({ path: join(shots, t.name.replace(/\W+/g, "-").slice(0, 60) + "-" + (who || "visitor") + ".png") }).catch(() => {});
    await context.close();
    assert.deepEqual(problems, [], "browser errors");
  });
  if (who) {
    await local.member(who);
    await page.goto("/login");
    await signIn(page, who);
    await page.waitForURL(base + "/");
    await signedIn(page);
  }
  return page;
}
async function signIn(page, who) {
  await page.locator("main [type=email]").fill(who + "@example.test");
  await page.locator("main [type=password]").fill("Password123");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}
const signedIn = (page) => page.locator(".sidebar .account-button").waitFor();
async function describe(page, title) {
  await page.getByLabel("Title *").fill(title);
  await page.getByLabel("Description *").fill("A desk cooler made from a laptop fan and scrap oak.");
  const fields = { "Source and condition *": "Dead laptop", "Original purpose *": "Cooling a laptop", "New purpose *": "Cooling a desk",
    "Recovered materials, separated by commas *": "Laptop fan, Oak", "What inspired your changes? *": "Quieter and cheaper", "Reusable work and resources saved (20+ characters) *": "The parser and its tests carry over unchanged" };
  for (const [label, value] of Object.entries(fields)) if (await page.getByLabel(label).count()) await page.getByLabel(label).fill(value);
  for (const box of await page.locator("form.editor > label input[type=checkbox]").all()) await box.check();
}
async function publish(page, title) {
  await describe(page, title);
  await page.getByRole("button", { name: "Publish" }).click();
  await page.waitForURL(/\/matches\//);
  return page.url().split("/").pop();
}
/** Publishes a plain hardware project through the app's own API, for tests that are about something else. */
async function project(page, title, extra = {}) {
  const result = await page.evaluate(async ([title, extra]) => {
    const text = Object.fromEntries("community extra cross repo readme stack requirements skills tasks history reuse demoUrl specs disposal devices permission completion activity hardware maintainer relationship credit id user title summary materials source original use kg basis status tools steps hours cost level category notes parent change license purchased".split(" ").map((k) => [k, ""]));
    const item = { ...text, community: "hardware", permission: "Allowed", license: "Attribution", basis: "Estimated", status: "Completed", title, summary: "Test build", materials: "Laptop fan, Oak", source: "Old laptop", original: "Cooling", use: "Desk fan", photos: [], topic: false, ...extra };
    const r = await fetch("/api", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "publish", item }) });
    return r.json();
  }, [title, extra]);
  assert.ok(result.items, result.error);
  return result.items[0].id;
}
const count = async (query) => Number((await local.sql(query))[0].n);
/** Buttons that are off but explain why (aria-disabled) still take a click; Playwright waits for them unless forced. */
const press = async (button) => {
  assert.equal(await button.getAttribute("aria-disabled"), "true");
  await button.click({ force: true });
};
const toast = (page) => page.locator(".toast[data-open]");

test("journeys", { concurrency: 4 }, async (t) => {
  const journey = (name, fn) => t.test(name, { timeout: 120000 }, fn);
  await Promise.all([

  journey("1. visitor finds a sample, signs in, remakes it once and it stays in the family tree", async (t) => {
    const page = await open(t);
    await local.member("remy");
    await page.goto("/build/" + hardwareSample.id);
    await page.locator(".next").getByRole("link", { name: "Remake this build" }).click();
    await page.waitForURL(/\/login\?next=/);
    await signIn(page, "remy");
    await page.waitForURL(base + "/build/" + hardwareSample.id + "/remake");
    await describe(page, "Remy's take");
    // Three clicks before the first reply.
    await page.getByRole("button", { name: "Publish" }).evaluate((b) => { b.click(); b.click(); b.click(); });
    await page.waitForURL(/\/matches\//);
    const id = page.url().split("/").pop();
    assert.equal(await count("select count(*) n from public.projects where title = 'Remy''s take'"), 1);

    await page.goto("/build/" + id + "/lineage");
    await page.locator(".origin").getByRole("link", { name: hardwareSample.title }).waitFor();
    await page.locator(`.react-flow__node[data-id="${id}"]`).waitFor();
    await page.locator(`.react-flow__node[data-id="${hardwareSample.id}"] .sample-badge`).waitFor();
    assert.equal(await page.locator(`.react-flow__node[data-id="${id}"] .sample-badge`).count(), 0, "a member's remake is not a sample");
    assert.equal(await page.locator(".detail .credit .sample-badge").count(), 0);

    // It survives signing out and in, and is public from the sample's side.
    await page.getByRole("button", { name: /Account menu/ }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await page.getByRole("link", { name: "Sign in" }).waitFor();
    await page.goto("/build/" + hardwareSample.id);
    await page.locator(".side-rail").getByRole("link", { name: /Remy's take/ }).waitFor();
    await page.goto("/login?next=/build/" + id);
    await signIn(page, "remy");
    await page.locator(".origin").getByRole("link", { name: hardwareSample.title }).waitFor();
    await page.goto("/profile/remy?tab=Remakes");
    await page.getByRole("link", { name: "Remy's take", exact: true }).waitFor();
  }),

  journey("2. live recommendations open beside the editor and the draft survives", async (t) => {
    const page = await open(t, "dana");
    await page.goto("/new?community=hardware");
    await page.getByLabel("Title *").fill("Soil moisture sensor for seedlings");
    await page.getByLabel("Description *").fill("ESP32 waters plants when the soil moisture probe reads dry");
    await page.getByLabel(/Recovered materials/).fill("ESP32, Pump, Soil moisture sensor");
    const card = page.locator(".recommended article").first();
    await card.waitFor();
    assert.ok((await card.locator(".why").innerText()).length > 10, "each suggestion says why");
    const [related] = await Promise.all([page.waitForEvent("popup"), card.locator(".matchtitle").click()]);
    await related.locator(".detail h1").waitFor();
    await related.close();
    assert.equal(await page.getByLabel("Title *").inputValue(), "Soil moisture sensor for seedlings");
    await page.reload();
    assert.equal(await page.getByLabel(/Recovered materials/).inputValue(), "ESP32, Pump, Soil moisture sensor");
    // Emptying the draft removes results; typing quickly settles on the final text.
    await page.getByLabel("Title *").pressSequentially(" with a very long description ".repeat(5), { delay: 1 });
    await page.locator(".recommended article").first().waitFor();
    for (const l of [/^Title/, /^Description/, /^Recovered materials/]) await page.getByLabel(l).first().fill("");
    await page.locator(".recommended").waitFor({ state: "detached" });
  }),

  journey("3. two members message each other, and only they can read it", async (t) => {
    const a = await open(t, "mira"), b = await open(t, "noel");
    await project(b, "Noel's lamp");
    await a.goto("/profile/noel");
    await a.locator("main").getByRole("link", { name: "Message" }).click();
    await a.getByLabel("Message", { exact: true }).fill("Is the lamp driver open?");
    // Twice before the first reply sends one message.
    await a.getByRole("button", { name: "Send" }).evaluate((x) => { x.click(); x.click(); });
    await a.locator(".bubble.self", { hasText: "lamp driver" }).waitFor();
    // Same conversation whichever way the name is spelled, and from the other side.
    await b.goto("/messages/MIRA");
    await b.locator(".bubble:not(.self)", { hasText: "lamp driver" }).waitFor();
    await b.getByLabel("Message", { exact: true }).fill("Yes, take a look");
    await b.getByRole("button", { name: "Send" }).click();
    await b.locator(".bubble.self", { hasText: "take a look" }).waitFor();
    for (const [page, other] of [[a, "noel"], [b, "mira"]]) {
      await page.goto("/messages");
      await page.locator(".thread", { hasText: other }).click();
      await page.reload();
      await page.locator(".bubble").nth(1).waitFor();
      assert.deepEqual(await page.locator(".bubble p").allInnerTexts(), ["Is the lamp driver open?", "Yes, take a look"]);
    }
    assert.equal(await count("select count(*) n from public.conversations"), 1);
    const outsider = await open(t, "otto");
    const seen = await outsider.evaluate(() => fetch("/api", { method: "POST", headers: { "content-type": "application/json" }, body: '{"path":"/messages/mira"}' }).then((r) => r.text()));
    assert.doesNotMatch(seen, /lamp driver/);
    // A maker who is not on the page yet can still be found.
    await outsider.goto("/messages");
    await outsider.getByRole("searchbox").fill("noe");
    await outsider.locator(".thread", { hasText: "noel" }).click();
    await outsider.getByLabel("Message", { exact: true }).waitFor();
  }),

  journey("4. voting, saving, commenting and following persist", async (t) => {
    const maker = await open(t, "pia"), page = await open(t, "quinn");
    const id = await project(maker, "Pia's bench");
    await page.goto("/build/" + id);
    await page.locator(".interact .vote").click();
    await page.locator(".interact .vote[aria-pressed=true]:not([disabled])").waitFor();
    await page.locator(".interact .save").click();
    await page.locator(".interact .save[aria-pressed=true]:not([disabled])").waitFor();
    await page.locator(".credit .follow").click();
    await page.locator(".credit .follow[aria-pressed=true]:not([disabled])").waitFor();
    await page.getByLabel("Reply", { exact: true }).fill("What finish did you use?");
    await page.getByRole("button", { name: "Post reply" }).evaluate((b) => { b.click(); b.click(); });
    await page.locator(".reply", { hasText: "What finish" }).waitFor();
    await maker.goto("/build/" + id);
    await maker.locator(".reply").getByRole("button", { name: "Reply", exact: true }).click();
    await maker.getByLabel("Reply", { exact: true }).fill("Linseed oil");
    await maker.getByRole("button", { name: "Post reply" }).click();
    await maker.locator(".reply .reply", { hasText: "Linseed" }).waitFor();
    await page.reload();
    await page.locator(".reply .reply", { hasText: "Linseed" }).waitFor();
    for (const kind of ["vote", "save"]) assert.equal(await page.locator(".interact ." + kind).getAttribute("aria-pressed"), "true", kind);
    assert.equal(await page.locator(".interact .vote").innerText(), "1");
    assert.equal(await page.locator(".credit .follow").innerText(), "Following");
    assert.equal(await count(`select count(*) n from public.comments where project_id = '${id}'`), 2);
    for (const k of ["Newest", "Oldest", "Top", "Best"]) await page.getByRole("button", { name: k, exact: true }).click();
    await page.goto("/collections");
    await page.getByRole("link", { name: "Pia's bench", exact: true }).waitFor();
    await maker.goto("/notifications");
    for (const body of [/upvoted/, /comment|repl/, /follow/]) await maker.locator(".notice", { hasText: body }).first().waitFor();
    // Each can be undone.
    await page.goto("/build/" + id);
    await page.locator(".interact .vote").click();
    await page.locator(".interact .vote[aria-pressed=false]:not([disabled])").waitFor();
    await page.reload();
    assert.equal(await page.locator(".interact .vote").innerText(), "0");
  }),

  journey("5. an original, a branch, a grandchild and a mixed combination share one tree", async (t) => {
    const a = await open(t, "rosa"), b = await open(t, "sven");
    const root = await project(a, "Root");
    const first = await project(b, "First", { parent: root, change: "One" });
    const second = await project(a, "Second", { parent: root, change: "Two" });
    const third = await project(a, "Third", { parent: first, change: "Three" });
    const mixed = await project(b, "Mixed", { parent: third, extra: NAS.id, change: "Four", relationship: "Combined with" });
    await b.goto("/build/" + second + "/lineage");
    for (const id of [root, first, second, third, mixed, NAS.id]) await b.locator(`.react-flow__node[data-id="${id}"]`).waitFor();
    const edges = await b.locator(".react-flow__edge").count();
    assert.ok(edges >= 5, edges + " edges");
    await b.locator(`.react-flow__node[data-id="${third}"]`).click();
    await b.locator(".nodepreview", { hasText: "Third" }).waitFor();
    await b.getByRole("button", { name: "Zoom In" }).click();
    await b.getByRole("button", { name: "m/software" }).click();
    await b.getByRole("button", { name: "All", exact: true }).click();
    await b.locator(`.react-flow__node[data-id="${mixed}"]`).waitFor();
    await b.goto("/build/" + mixed);
    const origin = await b.locator(".origin").innerText();
    assert.ok(origin.includes("Third") && origin.includes(NAS.title), origin);
    // The middle of the chain goes; what is left still opens.
    await a.goto("/build/" + third);
    a.once("dialog", (d) => d.accept());
    await a.locator(".detail > .credit .more").click();
    await a.getByRole("menuitem", { name: "Delete" }).click();
    await a.waitForURL(/\/profile\/rosa/);
    await b.goto("/build/" + mixed + "/lineage");
    await b.locator(`.react-flow__node[data-id="${NAS.id}"]`).waitFor();
    await b.goto("/build/" + third);
    await b.getByRole("heading", { name: "This page is unavailable" }).waitFor();
  }),

  journey("6. sample profiles explain what they cannot do, signed in or not", async (t) => {
    for (const page of [await open(t), await open(t, "tara")]) {
      await page.goto("/profile/priya.builds");
      await page.locator("header .sample-badge").waitFor();
      await press(page.locator("header").getByRole("button", { name: "Message" }));
      assert.match(await toast(page).innerText(), /demonstration profile/);
      await press(page.locator("header").getByRole("button", { name: "Follow" }));
      assert.match(page.url(), /\/profile\/priya\.builds$/, "no sign-in detour and no error page");
      await page.goto("/build/" + NAS.id);
      assert.equal(await page.locator(`main a[href*="/messages/"]`).count(), 0);
      await press(page.locator(".side-rail .btn", { hasText: "Message" }));
      assert.match(await toast(page).innerText(), /demonstration profile/);
      await press(page.locator(".interact .vote"));
      await page.locator(".toast[data-open]", { hasText: "voting and commenting are off" }).waitFor();
      await page.locator(".sample-note").waitFor();
      assert.equal(await page.locator(".replybox").count(), 0);
    }
    const page = await open(t, "uma");
    for (const [path, words] of [["/messages/priya.builds", /demonstration profile/], ["/messages/uma", /message yourself/], ["/messages/nobody-here", /doesn’t exist/], ["/messages/%F0%9F%8D%8C", /doesn’t exist/]]) {
      await page.goto(path);
      await page.locator(".empty-chat").getByText(words).waitFor();
    }
    // The API refuses too, whatever the interface shows.
    const send = (body) => page.evaluate((b) => fetch("/api", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => [r.status, (await r.json()).error]), { action: "event", body: "hi", ref: "", ...body });
    for (const kind of ["message", "follow"]) assert.match((await send({ kind, target: "priya.builds" }))[1], /demonstration profile/);
    assert.match((await send({ kind: "comment", target: NAS.id }))[1], /sample post/);
    assert.match((await send({ kind: "message", target: "uma" })).join(), /400/);
    assert.equal(await count("select count(*) n from public.conversation_members m join public.profiles p on p.id = m.user_id where p.username = 'uma'"), 0);
  }),

  journey("7. an edit shows everywhere, and only the owner can make it", async (t) => {
    const page = await open(t, "vera"), other = await open(t, "wade");
    await page.goto("/new?community=hardware");
    const id = await publish(page, "Vera's shelf");
    await page.goto("/build/" + id + "/edit");
    await page.getByLabel("Title *").fill("Vera's floating shelf");
    for (const box of await page.locator("form.editor > label input[type=checkbox]").all()) await box.check();
    await page.getByRole("button", { name: "Publish" }).click();
    await page.waitForURL(base + "/build/" + id);
    await page.getByRole("heading", { name: "Vera's floating shelf" }).waitFor();
    for (const path of ["/profile/vera?tab=Projects", "/?sort=New", "/search?q=floating"]) {
      await other.goto(path);
      await other.getByRole("link", { name: "Vera's floating shelf", exact: true }).waitFor();
      assert.equal(await other.getByRole("link", { name: "Vera's shelf", exact: true }).count(), 0);
    }
    await other.goto("/build/" + id + "/edit");
    await other.getByRole("heading", { name: "This page is unavailable" }).waitFor();
    const attempt = await other.evaluate((id) => fetch("/api", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "delete", target: id }) }).then((r) => r.status), id);
    assert.equal(attempt, 400);
    for (const path of ["/edit", "/remake"]) assert.ok((await other.goto("/build/" + NAS.id + path)).ok());
  }),

  journey("a new account confirms by email, resets its password and returns to where it started", async (t) => {
    const page = await open(t), next = "/build/" + softwareSample.id + "/remake";
    await page.goto("/signup?next=" + encodeURIComponent(next));
    await page.getByLabel("Display name").fill("Xan");
    await page.getByLabel("Username").fill("priya.builds");
    await page.getByText("That username is taken or reserved.").first().waitFor();
    await page.getByLabel("Username").fill("xan_makes");
    await page.getByText("@xan_makes is available.").waitFor();
    await page.getByLabel("Email").fill("xan@example.test");
    await page.getByLabel("Password", { exact: true }).fill("Password123");
    await page.getByLabel("Confirm password").fill("Password123");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.getByRole("heading", { name: "Check your email" }).waitFor();
    // Not confirmed yet.
    await page.goto("/login");
    await signIn(page, "xan");
    await page.getByRole("alert").first().waitFor();
    const mail = (type) => local.mail.filter((m) => m.to === "xan@example.test" && m.type === type).at(-1);
    const confirm = mail("signup") ?? mail("email");
    await page.goto(`/auth/confirm?token_hash=${confirm.token_hash}&type=${confirm.type}&next=${encodeURIComponent("/onboarding?next=" + encodeURIComponent(next))}`);
    await page.waitForURL(/\/onboarding/);
    await page.locator("main form .primary").last().click();
    await page.waitForURL(base + next);
    await page.getByLabel("Title *").waitFor();
    const id = await publish(page, "Xan's fork");
    await page.goto("/build/" + id);
    await page.locator(".origin").getByRole("link", { name: softwareSample.title }).waitFor();

    await page.context().clearCookies();
    await page.goto("/messages");
    await page.waitForURL(/\/login\?next=%2Fmessages/);
    await page.locator("main [type=email]").fill("xan@example.test");
    await page.locator("main [type=password]").fill("wrong-password1");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByRole("alert").first().waitFor();
    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill("xan@example.test");
    await page.getByRole("button", { name: "Send reset link" }).click();
    await page.getByRole("status").getByText(/reset link/).waitFor();
    await page.goto(`/auth/confirm?token_hash=${mail("recovery").token_hash}&type=recovery&next=/reset-password`);
    await page.getByLabel("New password", { exact: true }).fill("Different456");
    await page.getByLabel("Confirm new password").fill("Different456");
    await page.getByRole("button", { name: "Update password" }).click();
    await signedIn(page);
    await page.context().clearCookies();
    await page.goto("/auth/confirm?token_hash=used&type=signup");
    await page.locator("main").getByText(/expired|invalid/i).first().waitFor();
  }),

  journey("saved samples, drafts, combining and crediting a sample discussion", async (t) => {
    const page = await open(t, "yara");
    await page.goto("/build/" + NAS.id);
    await page.locator(".interact .save").click();
    await page.locator(".interact .save[aria-pressed=true]:not([disabled])").waitFor();
    await page.goto("/collections");
    await page.getByRole("link", { name: NAS.title, exact: true }).waitFor();
    await page.locator("article .save").click();
    await page.getByText("Nothing saved yet").waitFor();

    await page.goto("/combine?parents=" + hardwareSample.id + "," + softwareSample.id);
    await page.getByRole("link", { name: /Create combined draft/ }).click();
    await describe(page, "Yara's mix");
    await page.getByRole("button", { name: "Save draft" }).click();
    await page.waitForURL(/tab=Drafts/);
    await page.getByRole("link", { name: "Yara's mix", exact: true }).click();
    await page.waitForURL(/\/edit$/);
    await page.getByLabel("Title *").waitFor();
    for (const box of await page.locator("form.editor > label input[type=checkbox]").all()) await box.check();
    await page.getByRole("button", { name: "Publish" }).click();
    await page.waitForURL(/\/build\/[\w-]+$/);
    const origin = await page.locator(".origin").innerText();
    assert.ok(origin.includes(hardwareSample.title) && origin.includes(softwareSample.title), origin);

    const topic = samples.find((p) => p.item.topic && p.item.community === "hardware").item;
    await page.goto("/workshop/" + topic.id);
    await page.getByRole("link", { name: "Build from this discussion" }).click();
    const id = await publish(page, "Yara's answer");
    await page.goto("/build/" + id);
    await page.getByText("Inspired by the discussion").getByRole("link", { name: topic.title }).waitFor();
  }),

  journey("photos, adoption and tasks work between two members", async (t) => {
    const owner = await open(t, "abel"), helper = await open(t, "bea");
    await owner.goto("/new?community=hardware");
    await describe(owner, "Abel's photographed fan");
    await owner.locator("summary", { hasText: "Attach images" }).click();
    const file = (name) => ({ name, mimeType: "image/webp", buffer: readFileSync(new URL("../public/1.webp", import.meta.url)) });
    await owner.getByLabel("Photos").setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from("not a picture") });
    await owner.getByText("Unreadable image").waitFor();
    await owner.getByLabel("Photos").setInputFiles([file("a.webp"), file("b.webp")]);
    await owner.getByAltText("Preview").nth(1).waitFor();
    await owner.getByRole("button", { name: "Publish" }).click();
    await owner.waitForURL(/\/matches\//);
    await helper.goto("/build/" + owner.url().split("/").pop());
    await helper.waitForFunction(() => document.querySelector(".gallery-view img")?.naturalWidth > 0);
    assert.equal(await helper.locator(".thumbs img").count(), 2);

    const id = await project(owner, "Abel's old parser", { community: "software", status: "Open for Adoption", license: "MIT", reuse: "The parser and its tests carry over", tasks: "Fix tests\nWrite docs", history: "Half ported" });
    await helper.goto("/build/" + id);
    await helper.getByRole("button", { name: "I'm interested" }).first().click();
    await helper.getByRole("button", { name: "Withdraw interest" }).waitFor();
    await helper.getByRole("button", { name: "Request Adoption" }).click();
    for (const input of await helper.locator("#adoption input").all()) await input.fill("Some text");
    await helper.getByRole("button", { name: "Submit request" }).click();
    await helper.getByText("Adoption request pending").waitFor();
    await owner.goto("/build/" + id);
    await owner.getByRole("button", { name: "Accept" }).click();
    await owner.getByText("Maintained by").first().waitFor();
    await helper.reload();
    await helper.getByRole("button", { name: "Confirm development resumed" }).click();
    await helper.locator(".status", { hasText: "Revived" }).waitFor();
  }),

  journey("a question gets an accepted answer, and the lineage link lands on the tree", async (t) => {
    const asker = await open(t, "cyd"), helper = await open(t, "dov");
    const id = await project(asker, "Which glue holds oak?", { topic: true, status: "Question", source: "", original: "", use: "" });
    await helper.goto("/workshop/" + id + "?reply=1#discussion");
    await helper.getByLabel("Reply", { exact: true }).fill("Use **hide glue** <script>alert(1)</script>");
    await helper.getByRole("button", { name: "Post reply" }).click();
    await helper.locator(".reply strong", { hasText: "hide glue" }).waitFor();
    await asker.goto("/workshop/" + id);
    await asker.getByRole("button", { name: "Accept answer" }).click();
    await asker.locator(".reply .solution").waitFor();
    helper.on("dialog", (d) => d.accept());
    await helper.reload();
    await helper.locator(".reply .solution").waitFor();
    await helper.locator(".reply").getByRole("button", { name: "Delete" }).click();
    await helper.getByText("Comment deleted").waitFor();
    await helper.setViewportSize({ width: 1440, height: 900 });
    await helper.goto("/build/" + NAS.id + "/lineage");
    await helper.locator(".react-flow__node").first().waitFor();
    await helper.locator(".reply").first().waitFor();
    await helper.waitForFunction(() => Math.abs(document.querySelector("#lineage").getBoundingClientRect().top) < 150);
  }),

  journey("a retry opens the same post, but a changed one is never dropped", async (t) => {
    const page = await open(t, "ezra");
    const shot = (n) => "data:image/webp;base64," + readFileSync(new URL(`../public/${n}.webp`, import.meta.url)).toString("base64");
    const build = { parent: hardwareSample.id, change: "Quieter", photos: [shot(1)], hours: "1.5", steps: "Cut" };
    const first = await project(page, "Ezra's fan", build);
    assert.equal(await project(page, "Ezra's fan", build), first);
    const others = [{ steps: "Cut\nSand" }, { photos: [shot(10)] }, { photos: [] }, { license: "Feedback wanted" }, { hours: "2" }, { parent: NAS.id }, { parent: "", change: "Quieter" }];
    const ids = [first];
    for (const extra of others) ids.push(await project(page, "Ezra's fan", { ...build, ...extra }));
    assert.equal(new Set(ids).size, ids.length, "every change makes its own post");
    // Values the database adjusts: extra decimals, and the credit of a discussion started from another one.
    const fine = { hours: "1.234", cost: "9.999", kg: "0.12345" };
    const rounded = await project(page, "Fine", fine);
    assert.equal(await project(page, "Fine", fine), rounded);
    assert.notEqual(await project(page, "Fine", { ...fine, kg: "0.124" }), rounded);
    const topic = { topic: true, status: "Question", category: "Question" };
    const asked = await project(page, "First question", topic);
    const follow = await project(page, "Second question", { ...topic, credit: asked });
    assert.equal(await project(page, "Second question", { ...topic, credit: asked }), follow);
    // Longer than a request address allows.
    const long = { summary: "\u4fee\u7406".repeat(2900), change: "\u6539".repeat(5000), parent: NAS.id };
    const saved = await project(page, "Long", long);
    assert.equal(await project(page, "Long", long), saved);

    // The reply to a publish is lost; the member corrects the steps and publishes again.
    await page.goto("/new?community=hardware");
    await describe(page, "Ezra's lamp");
    let lost = 0;
    await page.route("**/api", async (route) => {
      if (lost || !/"action":"publish"/.test(route.request().postData() || "")) return route.continue();
      lost++;
      await route.fetch();
      await route.abort();
    });
    await page.getByRole("button", { name: "Publish" }).click();
    await page.getByText(/Not published/).waitFor();
    await page.getByLabel("Description *").fill("A corrected description.");
    await page.getByRole("button", { name: "Publish" }).click();
    await page.waitForURL(/\/matches\//);
    await page.goto("/build/" + page.url().split("/").pop());
    await page.locator(".body", { hasText: "A corrected description." }).waitFor();
  }),

  journey("a project started from a sample discussion can become a discussion", async (t) => {
    const page = await open(t, "faye");
    const topic = samples.find((p) => p.item.topic && p.item.community === "hardware").item;
    await page.goto("/create/hardware?credit=" + topic.id);
    await page.getByLabel("Title *").waitFor();
    await page.getByLabel("Post type").selectOption("Question");
    await page.getByLabel("Title *").fill("Faye's question");
    await page.getByLabel("Description *").fill("Would this work with cork?");
    await page.getByRole("button", { name: "Publish" }).click();
    await page.getByRole("heading", { name: "Faye's question" }).waitFor();
  }),

  journey("every page fits common screens without sideways scrolling", async (t) => {
    const page = await open(t, "zoe");
    const id = await project(page, "Zoe's unbreakablyLongProjectTitle" + "x".repeat(60), { parent: hardwareSample.id, change: "Longer" });
    const paths = ["/", "/software", "/search?q=server", "/topics", "/workshop", "/materials", "/impact", "/collections", "/inventory", "/discover", "/messages", "/messages/priya.builds",
      "/notifications", "/settings", "/profile/zoe", "/profile/priya.builds", "/build/" + id, "/build/" + NAS.id + "/lineage", "/build/" + NAS.id + "/remake", "/compare/" + NAS.id, "/combine?parents=" + NAS.id, "/nowhere"];
    for (const width of [375, 430, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of paths) {
        await page.goto(path);
        await page.locator("#main").waitFor();
        await page.waitForFunction(() => document.querySelector("#main")?.children.length);
        const wide = await page.evaluate(() => {
          const doc = document.scrollingElement, main = document.querySelector("#main");
          return Math.max(doc.scrollWidth - doc.clientWidth, main.scrollWidth - main.clientWidth);
        });
        assert.ok(wide <= 1, `${path} at ${width}px is ${wide}px too wide`);
      }
    }
  }),

  ]);
});
