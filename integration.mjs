import { request, chromium } from "playwright";
import assert from "node:assert/strict";
import { blank } from "./app/model.ts";
let browser = await chromium.launch({ executablePath: process.env.CHROME });
let baseURL = process.env.TEST_URL || "http://127.0.0.1:3000";
let a = await browser.newContext({ baseURL }),
  b = await request.newContext({ baseURL }),
  guest = await request.newContext({ baseURL });
let post = async (c, p = {}) => (await c.post("/api", { data: p })).json();
let signup = async (c, name) =>
  post(c, {
    action: "signup",
    name,
    email: name + "@example.com",
    password: "test123456",
  });
let one = "a" + Date.now(),
  two = "b" + Date.now(),
  client = a.request;
assert.equal(new URL(baseURL).hostname,"127.0.0.1");
assert.equal((await post(guest)).demo,true);
assert.equal((await signup(client, one)).me, one);
assert.equal((await signup(b, two)).me, two);
let event = (kind, target, body = "test", ref = "") => ({
  action: "event",
  kind,
  target,
  body,
  ref,
});
await post(client, event("message", two));
assert.ok(
  (await post(b)).events.some((e) => e.user === one && e.kind === "message"),
);
assert.ok(!(await post(guest)).events.some((e) => e.kind === "message"));
await post(client, event("inventory", "wood", "wood", "2"));
assert.ok(!(await post(b)).events.some((e) => e.kind === "inventory"));
for (let n of [1, 0, 1])
  assert.equal(
    (await post(client, event("vote", "1"))).events.filter(
      (e) => e.kind === "vote" && e.target === "1" && e.user === one,
    ).length,
    n,
  );
let p = await a.newPage();
p.setDefaultTimeout(5000);
p.on("pageerror", console.error);
await p.goto("/create");
let fill = async (label, v) => p.getByLabel(label).fill(v);


await fill("Title", "Reclaimed Laptop Fan Desk Cooler");
await fill("Description", "Airflow from a broken laptop");

await p.locator("summary").filter({hasText:"Attach images"}).click();await p.locator("input[type=file]").setInputFiles("public/0.webp");
await p.getByText("Make cover").waitFor();

await fill("Recovered materials", "Laptop fan, USB cable, wood");
await fill("Source and condition", "E-waste");
await fill("Original purpose", "Cooling");
await fill("New purpose", "Ventilation");
await p.getByText("Environmental impact and cost of materials").click();await fill("Total recovered", "1");



await p.getByLabel("I confirm").check();
await p.getByText("Publish", { exact: true }).click();
await p
  .getByText("Temperature-Controlled Desk Fan", { exact: true })
  .first()
  .waitFor();
await p.reload();
await p.getByText("Build published").waitFor();
let x = (await post(client)).items[0];
assert.ok(x.photos[0].startsWith("data:"));
assert.ok((await post(b, { action: "publish", item: x })).error);
let child = (
  await post(b, {
    action: "publish",
    item: { ...x, id: "", photos: [], parent: x.id, change: "Added sensor" },
  })
).items[0];
assert.equal(child.parent, x.id);
await p.goto("/build/" + child.id + "/lineage");
await p.locator(".react-flow__node").first().waitFor();
assert.equal(await p.locator(".react-flow__node").count(), 2);
await post(client, event("use", "wood", "1", x.id));
assert.ok((await post(client, event("use", "wood", "1", x.id))).error);
await post(client, event("comment", "w1", "workshop test"));
assert.ok((await post(b)).events.some((e) => e.body === "workshop test"));
console.log("Integration passed");
await p.goto("/software");
await p.locator(".newpost").click();
await p.getByText("Post details and visibility").click();
await fill("Title", "Test device app");
await fill("Description", "Reuse offline recognition models");
await p.getByLabel("Status").selectOption("Open for Adoption");

await p.getByText("Technical details and instructions").click();await fill("Minimum system requirements", "Android, Camera");

await p.getByText("Project history and challenges").click();await fill("Where I left off", "Need a camera for tests");

await p.getByText("Collaboration and licensing").click();await fill("License *", "MIT");
await fill("How you can help", "Camera support");

await fill("Reusable work", "Reuse this camera recognition pipeline");

await p.getByText("Publish", { exact: true }).click();
await p.getByText("Build published").waitFor();
let app = (await post(client)).items[0];
assert.equal(app.community, "software");
let apply = {
  action: "adopt",
  target: app.id,
  body: "I have experience testing Android models. I will maintain this.",
};
await post(b, apply);
let application = (await post(client)).events.find(
  (e) => e.kind === "application",
);
assert.ok(application);
assert.ok(!(await post(guest)).events.some((e) => e.kind === "application"));
let decision = {
  action: "decision",
  target: app.id,
  ref: application.id,
  body: "Accept",
};
assert.ok((await post(b, decision)).error);
assert.equal((await post(client, decision)).items[0].maintainer, two);
let revived = (await post(b, { action: "resume", target: app.id })).items[0];
assert.equal(revived.status, "Revived");
assert.equal(revived.user, one);
await p.goto("/build/s0");
await p
  .locator("#matches article")
  .first()
  .getByText("Discarded Android Phone Camera", { exact: true })
  .waitFor();
await p
  .locator("#matches article")
  .first()
  .getByText("Combine", { exact: true })
  .click();
await p.getByText("Create combined draft", { exact: false }).click();
await fill("Title", "Integration recycling test");
await fill("Description", "A recycling camera");
await fill("What inspired", "Phone camera and classifier");


await fill("Recovered materials", "Android smartphone");
await fill("Source and condition", "Old phone");
await fill("Original purpose", "Calls");
await fill("New purpose", "Recycling");



await p.getByLabel("I have checked").check();
await p.getByLabel("I confirm").check();
await p.getByText("Publish", { exact: true }).click();
await p.getByText("Build published").waitFor();
let combined = (await post(client)).items[0];
assert.equal(combined.extra, "h0");
for (let c of ["hardware", "software"]) {
  await p.goto("/" + c+"?sort=New");
  await p.getByText(combined.title, { exact: true }).first().waitFor();
  assert.equal(
    await p.locator("article h2").getByText(combined.title).count(),
    1,
  );
}
await p.goto("/build/" + combined.id + "/lineage");
await p.locator(".react-flow__node").first().waitFor();
assert.ok((await p.locator(".react-flow__node").count()) >= 3);
let github = await post(client, {
  action: "github",
  url: "https://github.com/octocat/Hello-World",
});
console.log("Public GitHub import", github.project?.title || github.error);
// Regression: new drafts take their community's defaults, including category
await p.goto("/new?community=software");
await p.getByLabel("Title").waitFor();
assert.equal(await p.getByLabel("Status").inputValue(), "Abandoned");
assert.equal(await p.getByLabel("License *").inputValue(), "Unknown");
assert.equal(await p.getByLabel("Category").inputValue(), "Developer Tools");
await p.goto("/workshop/create?community=software");
await p.getByLabel("Title").waitFor();
assert.equal(await p.getByLabel("Post type").inputValue(), "Discussion");
assert.equal(await p.getByLabel("Category").inputValue(), "Technical Questions");
// Regression: choosing a showcase keeps it selected (it used to snap back to "Project")
await p.getByLabel("Post type").selectOption("Repository showcase");
assert.equal(await p.getByLabel("Post type").inputValue(), "Repository showcase");

// Regression: preferences match the stored notice type, never the notice wording
let noticesFor = async (c, user, type) => (await post(c)).events.filter((e) => e.kind === "notice" && e.target === user && e.type === type).length;
assert.ok((await post(b, event("preference", "not-a-type"))).error, "unknown preference keys are rejected");
let comment = async (by, text, ref = "") => { await post(by, event("comment", child.id, text, ref)); return (await post(by)).events.find((e) => e.kind === "comment" && e.body === text); };
let parentComment = await comment(client, "question for the maintainer " + one);
let repliesBefore = await noticesFor(client, one, "replied");
await comment(b, "first answer", parentComment.id);
assert.equal(await noticesFor(client, one, "replied"), repliesBefore + 1, "reply notices arrive and carry their type");
await post(client, event("preference", "replied"));
await comment(b, "second answer", parentComment.id);
assert.equal(await noticesFor(client, one, "replied"), repliesBefore + 1, "turning off replies suppresses reply notices");
let commentsBefore = await noticesFor(b, two, "commented");
await comment(client, "replies preference must not hide comment notices to others " + one);
assert.equal(await noticesFor(b, two, "commented"), commentsBefore + 1);
await post(client, event("preference", "replied")); // restore

// Regression: "Mute conversation" in the inbox silences that thread only, not the person
await p.goto("/messages/" + two);
await p.getByRole("button", { name: "Options" }).click();
await p.getByRole("button", { name: "Mute conversation" }).click();
await p.getByRole("button", { name: "Unmute conversation" }).waitFor();
let mine = (await post(client)).events.filter((e) => e.user === one);
assert.ok(mine.some((e) => e.kind === "silence" && e.target === "/messages/" + two), "mute writes a thread silence");
assert.ok(!mine.some((e) => (e.kind === "quiet" || e.kind === "block") && e.target === two), "mute does not mute or block the person");
let messagesBefore = await noticesFor(client, one, "message");
await post(b, event("message", one, "muted thread"));
assert.equal(await noticesFor(client, one, "message"), messagesBefore, "messages in a muted thread raise no notice");
let followsBefore = await noticesFor(client, one, "followed");
await post(b, event("follow", one));
assert.equal(await noticesFor(client, one, "followed"), followsBefore + 1, "other notices from the same person still arrive");
await p.getByRole("button", { name: "Unmute conversation" }).click(); // restore
await p.getByRole("button", { name: "Mute conversation" }).waitFor();
// Regression: inherited property names in feed parameters must not crash the server
for (const q of ["sort=__proto__", "sort=hasOwnProperty", "show=__proto__", "show=constructor"]) {
  const res = await client.post("/api", { data: { board: "/?" + q } });
  assert.equal(res.status(), 200, q);
  assert.ok(Array.isArray((await res.json()).items), q);
}
console.log("Regression checks passed");
await browser.close();
await b.dispose();
await guest.dispose();
console.log("Community workflows passed");
