// Exercise the real editor, project pages and SQLite state. Use only a disposable seeded demo.
import { chromium } from "playwright";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { postTypes } from "../app/model.ts";

const url = new URL(process.env.TEST_URL);
assert.equal(url.protocol, "http:");
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname));
const browser = await chromium.launch({ executablePath: process.env.CHROME });
after(() => browser.close());
const errors = [];
const page = async () => {
  const p = await browser.newPage({ baseURL: url.origin });
  p.setDefaultTimeout(7500);
  p.on("pageerror", (error) => errors.push(error.message));
  return p;
};
const [creator, maker, guest] = await Promise.all([page(), page(), page()]);
const api = async (p, data = {}) =>
  (await p.request.post("/api", { data, maxRedirects: 0 })).json();
assert.equal((await api(guest)).demo, true, "Local demo required");
const signup = async (p) => {
  const name = "p" + randomUUID().slice(0, 8);
  const user = await api(p, {
    action: "signup",
    name,
    email: name + "@example.com",
    password: randomUUID(),
  });
  assert.equal(user.me, name);
  return name;
};
const owner = await signup(creator),
  other = await signup(maker);
const btn = (p, name) => p.getByRole("button", { name, exact: true });
const text = (p, name) => p.getByText(name, { exact: true });
const field = (p, name) => p.locator("form.editor").getByLabel(name);
const fill = async (p, fields) => {
  for (const [label, value] of Object.entries(fields))
    await field(p, label).fill(value);
};
const submit = (p) => btn(p, "Publish").click();
const error = (p, pattern) =>
  p.locator(".editor .formmsg").filter({ hasText: pattern }).waitFor();
const matches = async (p) => {
  await p.locator(".published").waitFor();
  const id = new URL(p.url()).pathname.split("/").at(-1);
  await p.locator(".published h1 a").click();
  await p.locator("article.detail").waitFor();
  return id;
};
const read = async (id) => (await api(guest)).items.find((x) => x.id === id);
const hw = {
  "Source and condition": "Salvaged scrap",
  "Original purpose": "Cooling",
  "New purpose": "Ventilation",
};
let project, app, poll;

test("Guest sees matches and compare, no edit action", async () => {
  await guest.goto("/build/s0#matches");
  await guest.locator("article.detail .more").click();
  assert.equal(await guest.getByRole("menuitem", { name: "Edit" }).count(), 0);
  await guest.keyboard.press("Escape");
  const match = guest
    .locator("#matches article")
    .filter({ hasText: "Discarded Android Phone Camera" })
    .first();
  await match.getByText("Compare", { exact: true }).click();
  await guest.locator(".explain").first().waitFor();
  assert.equal(await guest.getByLabel("Compare with").inputValue(), "h0");
  await guest.getByLabel("Compare with").selectOption("h1");
  await guest.waitForURL("**/compare/s0?q=h1");
});

test("Corrupt local draft recovers, direct Save & exit and reopen restore Unicode", async () => {
  await creator.goto("/create");
  await field(creator, "Title").waitFor();
  await creator.evaluate(
    (key) => localStorage.setItem(key, "{"),
    owner + "/create",
  );
  await creator.reload();
  await fill(creator, {
    Title: owner + " δοκιμή 🛠",
    Description: "A salvaged fan",
  });
  await btn(creator, "Save & exit").click();
  await creator.waitForURL("**/hardware");
  await creator.goto("/create");
  assert.equal(await field(creator, "Title").inputValue(), owner + " δοκιμή 🛠");
});

test("Every selectable community and post type survives selection", async () => {
  for (const community of ["software", "hardware"]) {
    await field(creator, "Community").selectOption(community);
    const types = field(creator, "Post type");
    assert.deepEqual(
      await types.locator("option").allTextContents(),
      postTypes(community),
    );
    for (const type of postTypes(community)) {
      await types.selectOption(type);
      assert.equal(await types.inputValue(), type);
    }
  }
  await field(creator, "Post type").selectOption("Project");
});

test("Corrupt upload, same-file retry, cover control, reordering and six-image limit", async () => {
  await creator.getByText("Attach images").click();
  const photos = field(creator, "Photos"),
    previews = creator.locator(".editor img");
  await photos.setInputFiles({
    name: "bad.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("bad"),
  });
  await error(creator, "Unreadable");
  await photos.setInputFiles("public/0.webp");
  await btn(creator, "Remove").click();
  await photos.setInputFiles("public/0.webp");
  await previews.first().waitFor();
  assert.equal(await creator.locator(".editor .formmsg").count(), 0);
  const cover = await previews.first().getAttribute("src");
  await photos.setInputFiles("public/1.webp");
  await btn(creator, "Move earlier").click();
  assert.notEqual(await previews.first().getAttribute("src"), cover);
  await btn(creator, "Make cover").last().click();
  assert.equal(await previews.first().getAttribute("src"), cover);
  await photos.setInputFiles(
    ["2", "3", "4", "5", "6"].map((i) => "public/" + i + ".webp"),
  );
  await error(creator, "six images");
  assert.equal(await previews.count(), 2);
});

test("Hardware required fields, preview, oversized title, failed publish and retry", async () => {
  await submit(creator);
  assert.ok(await creator.locator(".editor :invalid").count());
  await fill(creator, {
    "Recovered materials": "Fan, Cable",
    ...hw,
    Title: "x".repeat(201),
  });
  await text(creator, "Technical details and instructions").click();
  await fill(creator, { "Instructions and safety": "Clean\nMount" });
  await field(creator, "I confirm").check();
  await submit(creator);
  await error(creator, "200 characters");
  await fill(creator, { Title: "Fan " + owner });
  await btn(creator, "Preview").click();
  assert.equal(
    await creator.locator(".previewPanel h2").innerText(),
    "Fan " + owner,
  );
  await btn(creator, "Hide preview").click();
  await creator.route(
    "**/api",
    (r) => r.fulfill({ status: 503, json: { error: "Retry QA" } }),
    { times: 1 },
  );
  await submit(creator);
  await error(creator, "Not published");
  await creator.reload();
  assert.equal(await field(creator, "Title").inputValue(), "Fan " + owner);
  await field(creator, "I confirm").check();
  await submit(creator);
  project = await matches(creator);
  assert.equal((await read(project)).photos.length, 2);
  assert.equal(
    await creator.evaluate(
      (key) => localStorage.getItem(key),
      owner + "/create",
    ),
    null,
  );
});

test("Photo gallery, before/after range and independent instruction completion", async () => {
  await btn(creator, "Show photo 2").click();
  assert.equal(
    await creator.locator(".gallery-view > img").getAttribute("src"),
    (await read(project)).photos[1],
  );
  await text(creator, "Compare before and after").click();
  await creator.getByRole("slider").press("End");
  assert.equal(await creator.getByRole("slider").inputValue(), "100");
  await creator.locator("summary").filter({ hasText: "Instructions" }).click();
  await creator.locator(".steps input").first().click();
  await creator.locator(".steps input:checked").waitFor();
  await creator.reload();
  await creator.locator("summary").filter({ hasText: "Instructions" }).click();
  assert.ok(await creator.locator(".steps input").first().isChecked());
  assert.ok(
    !(await api(maker)).events.some(
      (e) => e.kind === "done" && e.target === project + "0",
    ),
  );
});

test("Opening an untouched edit does not shadow later edits, then owner republishes", async () => {
  await creator.locator("article.detail .more").click();
  await creator.getByRole("menuitem", { name: "Edit" }).click();
  await field(creator, "Title").waitFor();
  const item = await read(project);
  const latest = "Updated " + owner;
  assert.ok(
    !(
      await api(creator, {
        action: "publish",
        item: { ...item, title: latest },
      })
    ).error,
  );
  await creator.reload();
  assert.equal(await field(creator, "Title").inputValue(), latest);
  assert.ok(await field(creator, "Community").isDisabled());
  await fill(creator, { Description: "Improved design" });
  await field(creator, "I confirm").check();
  await submit(creator);
  await creator.waitForURL("**/build/" + project);
  assert.equal((await read(project)).summary, "Improved design");
});

test("Second maker remakes, navigates lineage filters, collapses and expands", async () => {
  await maker.goto("/build/" + project);
  await text(maker, "Remake this build").click();
  assert.ok(await field(maker, "Community").isDisabled());
  await fill(maker, {
    Title: "Remake " + other,
    Description: "Reuse fan",
    ...hw,
    "What inspired": "   ",
  });
  await field(maker, "I confirm").check();
  await submit(maker);
  await error(maker, "inspired");
  await fill(maker, { "What inspired": "Added a new mount" });
  await submit(maker);
  const remake = await matches(maker);
  assert.equal((await read(remake)).parent, project);
  await maker.goto("/build/" + remake + "/lineage");
  const nodes = maker.locator(".react-flow__node");
  await nodes.nth(1).waitFor();
  assert.ok(
    (await maker.locator("#lineage").boundingBox()).y <
      maker.viewportSize().height,
  );
  const filter = maker.getByRole("group", { name: "Filter lineage" });
  await btn(filter, "m/software").click();
  assert.equal(await nodes.count(), 0);
  await btn(filter, "m/hardware").click();
  await nodes.nth(1).waitFor();
  await btn(filter, "All").click();
  const parent = maker.locator('.react-flow__node[data-id="' + project + '"]');
  await btn(parent, "Collapse").click();
  await btn(parent, "Expand").waitFor();
  assert.equal(await nodes.count(), 1);
  await btn(parent, "Expand").click();
  await nodes.nth(1).waitFor();
  await parent.locator("strong").click();
  await maker
    .locator(".nodepreview")
    .getByText(/Compare with/)
    .click();
  await maker.waitForURL("**/compare/" + remake + "?q=" + project);
});

test("Combined project still appears with one unavailable source (mocked missing record)", async () => {
  const snapshot = await api(guest);
  snapshot.items = snapshot.items.filter((x) => x.id !== "s0");
  await guest.route("**/api", (r) => r.fulfill({ json: snapshot }), {
    times: 1,
  });
  await guest.goto("/build/c0/lineage");
  await guest.locator('.react-flow__node[data-id="c0"]').waitFor();
});

test("GitHub error, retry with delayed metadata, concurrent edits and invalid links", async () => {
  await creator.goto("/create/software");
  await text(creator, "Import from GitHub").click();
  await fill(creator, { "Public GitHub": "invalid" });
  await btn(creator, "Import public repository").click();
  await error(creator, "github.com");
  await fill(creator, { "Public GitHub": "https://github.com/owner/repo" });
  await text(creator, "Connect GitHub for this import").click();
  await field(creator, "GitHub token").fill("fixture-token");
  const gate = Promise.withResolvers();
  await creator.route(
    "**/api",
    async (r) => {
      await gate.promise;
      await r.fulfill({
        json: { project: { title: "Import", summary: "Remote", stack: "Go" } },
      });
    },
    { times: 1 },
  );
  await btn(creator, "Import public repository").click();
  try {
    assert.equal(await field(creator, "GitHub token").inputValue(), "");
    assert.ok(await btn(creator, "Publish").isDisabled());
    await fill(creator, { Description: "Keep my changes" });
  } finally {
    gate.resolve();
  }
  await error(creator, "Imported public");
  assert.equal(
    await field(creator, "Description").inputValue(),
    "Keep my changes",
  );
  assert.equal(await field(creator, "Title").inputValue(), "Import");
  await fill(creator, {
    "Live demo": "https://",
    "Reusable work": "This reusable project has many functions.",
  });
  await submit(creator);
  await error(creator, "valid HTTPS");
  assert.ok(
    !JSON.stringify(
      await creator.evaluate(() => ({ ...localStorage })),
    ).includes("fixture-token"),
  );
});

test("Switching project to poll clears hidden data, forbids duplicates, trims options and changes vote", async () => {
  await field(creator, "Post type").selectOption("Poll");
  await fill(creator, { "Options, one": " a \n b \na" });
  await submit(creator);
  await error(creator, "duplicate poll");
  await fill(creator, { "Options, one": " a \n b " });
  await submit(creator);
  await creator.locator(".poll button").first().waitFor();
  poll = new URL(creator.url()).pathname.split("/").at(-1);
  const item = await read(poll);
  for (const key of ["repo", "demoUrl", "reuse"]) assert.equal(item[key], "");
  const buttons = creator.locator(".poll button");
  for (const index of [0, 1]) {
    await buttons.nth(index).click();
    await creator
      .locator(".poll button[aria-pressed=true]")
      .filter({ hasText: index ? "b" : "a" })
      .waitFor();
  }
  assert.equal(
    (await api(creator)).events.filter(
      (e) => e.user === owner && e.target === poll && e.kind === "poll",
    ).length,
    1,
  );
});

test("Build from poll, software reuse boundary, tasks, README, no-key analysis failure", async () => {
  await text(creator, "Build from this discussion").click();
  await fill(creator, {
    Title: "Test app " + owner,
    Description: "Device testing",
    "Reusable work": "x".repeat(19),
  });
  await field(creator, "Post type").selectOption("Open for Adoption");
  await submit(creator);
  await error(creator, "20 characters");
  await fill(creator, { "Reusable work": "x".repeat(20) });
  await text(creator, "Collaboration and licensing").click();
  await fill(creator, {
    "License *": "MIT",
    "How you can help": " Add tests \nReview code",
  });
  await text(creator, "Technical details and instructions").click();
  await fill(creator, { README: "# Project" });
  await submit(creator);
  app = await matches(creator);
  assert.equal((await read(app)).credit, poll);
  await text(creator, "README").click();
  const download = creator.waitForEvent("download");
  await text(creator, "Download README").click();
  assert.equal((await download).suggestedFilename(), "README.md");
  if (!(await api(creator)).vision)
    assert.match(
      (await api(creator, { action: "analyze", target: app })).error,
      /unavailable/i,
    );
});

test("Task interest add/remove, adoption decline, resubmit, accept and resume", async () => {
  await maker.goto("/build/" + app);
  await btn(maker, "I'm interested").first().click();
  await btn(maker, "Withdraw interest").click();
  await btn(maker, "Withdraw interest").waitFor({ state: "detached" });
  for (const decision of ["Decline", "Accept"]) {
    await maker.reload();
    await btn(maker, "Request Adoption").click();
    const inputs = maker.locator("#adoption input");
    assert.equal(await inputs.count(), 6);
    for (const input of await inputs.all())
      await input.fill("I plan to maintain this project.");
    await btn(maker, "Submit request").click();
    await text(maker, "Adoption request pending").waitFor();
    assert.ok(
      !(await api(guest)).events.some(
        (e) => e.target === app && e.kind === "application",
      ),
    );
    await creator.reload();
    await btn(creator, decision).click();
    await btn(creator, decision).waitFor({ state: "detached" });
  }
  await maker.reload();
  await btn(maker, "Confirm development resumed").click();
  await maker.locator(".meta .status").filter({ hasText: "Revived" }).waitFor();
  const item = await read(app);
  assert.equal(item.maintainer, other);
  assert.equal(item.user, owner);
});

test("Add, remove and restore source, create cross-community combined draft", async () => {
  await maker.goto("/combine?parents=s0");
  const add = maker
    .locator("select")
    .filter({ hasText: "Add another project" })
    .first();
  await add.selectOption("h0");
  await maker.getByText("Create combined draft").waitFor();
  await btn(maker, "Remove").first().click();
  assert.equal(await maker.getByText("Create combined draft").count(), 0);
  await add.selectOption(
    (await add.locator('option[value="s0"]').count()) ? "s0" : "h0",
  );
  await maker.getByLabel("Primary community").selectOption("software");
  await maker.getByText("Create combined draft").click();
  await fill(maker, {
    Title: "Combination " + other,
    Description: "Offline camera",
    "What inspired": "Two source builds",
    "Reusable work": "Combine these two source projects",
  });
  await submit(maker);
  assert.equal(await field(maker, "I have checked").isChecked(), false);
  await field(maker, "I have checked").check();
  await submit(maker);
  const combined = await read(await matches(maker));
  assert.deepEqual([combined.parent, combined.extra].sort(), ["h0", "s0"]);
  assert.equal(combined.cross, "Yes");
});

test("Draft suggestions can be inspected and dismissed without changing the draft",async()=>{
  await creator.goto("/create/hardware?test=suggestions");
  const title="Discarded Android Phone Camera";
  const materials=field(creator,"Recovered materials, separated by commas"),top=async()=>(await materials.boundingBox()).y;
  const before=await top();
  await field(creator,"Title").fill(title);
  const box=creator.locator(".editor .recommended");
  const link=box.locator(".matchtitle").first();
  await link.waitFor();
  assert.equal(await top(),before,"suggestions move the fields");
  const publish=await btn(creator,"Publish").boundingBox();
  assert.ok((await box.boundingBox()).y>=publish.y+publish.height,"suggestions cover the form");
  await materials.fill("Camera");
  assert.equal(await box.count(),1,"suggestions disappear while typing");
  await creator.route("**/api",r=>r.fulfill({status:503,json:{}}),{times:1});
  await materials.fill("Camera, lens");
  await box.waitFor({state:"detached"});
  await materials.fill("Camera");
  await link.waitFor();
  const [preview]=await Promise.all([creator.waitForEvent("popup"),link.click()]);
  await preview.locator("article.detail").waitFor();
  await preview.close();
  await btn(box,"Dismiss").click();
  assert.equal(await field(creator,"Title").inputValue(),title);
  assert.equal(await box.count(),0);
});

test("No uncaught browser errors", () => assert.deepEqual(errors, []));
