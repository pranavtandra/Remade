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
let next = () => p.getByText("Continue", { exact: true }).click();
await fill("Title", "Reclaimed Laptop Fan Desk Cooler");
await fill("Description", "Airflow from a broken laptop");
await next();
await p.locator("input[type=file]").setInputFiles("public/0.webp");
await p.getByText("Make cover").waitFor();
await next();
await fill("Recovered materials", "Laptop fan, USB cable, wood");
await fill("Source", "E-waste");
await fill("Original purpose", "Cooling");
await fill("New purpose", "Ventilation");
await fill("Total recovered", "1");
await next();
await next();
await next();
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
await p.locator("button.create").click();
await p.getByText("Software Project", { exact: true }).click();
await fill("Title", "Test device app");
await fill("Description", "Reuse offline recognition models");
await p.getByLabel("Status").selectOption("Open for Adoption");
await next();
await fill("Minimum system requirements", "Android, Camera");
await next();
await fill("Where I left off", "Need a camera for tests");
await next();
await fill("License *", "MIT");
await fill("How you can help", "Camera support");
await next();
await fill("Reusable work", "Reuse this camera recognition pipeline");
await next();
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
await next();
await next();
await fill("Recovered materials", "Android smartphone");
await fill("Source", "Old phone");
await fill("Original purpose", "Calls");
await fill("New purpose", "Recycling");
await next();
await next();
await next();
await p.getByLabel("I have checked").check();
await p.getByLabel("I confirm").check();
await p.getByText("Publish", { exact: true }).click();
await p.getByText("Build published").waitFor();
let combined = (await post(client)).items[0];
assert.equal(combined.extra, "h0");
for (let c of ["hardware", "software"]) {
  await p.goto("/" + c);
  await p.getByText(combined.title, { exact: true }).first().waitFor();
  assert.equal(
    await p.locator("article h3").getByText(combined.title).count(),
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
await browser.close();
await b.dispose();
await guest.dispose();
console.log("Community workflows passed");
