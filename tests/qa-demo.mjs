// Run with TEST_URL set to a disposable local demo that holds the seeded community. Never use hosted accounts.
import { chromium } from "playwright";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dataset } from "../demo/dataset.mjs";

const url = new URL(process.env.TEST_URL);
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname));
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
after(() => browser.close());

test("seeded posts are real records in the local demo, so members can take part in them", async () => {
  const page = await browser.newPage({ baseURL: url.origin });
  page.setDefaultTimeout(6000);
  const api = async (data = {}) => (await page.request.post("/api", { data })).json();
  assert.equal((await api()).demo, true, "Disposable demo required");
  const name = "qa" + randomUUID().slice(0, 8);
  await page.goto("/signup");
  await page.locator("[name=name]").fill(name);
  await page.locator("[name=email]").fill(name + "@example.com");
  await page.locator("[name=password]").fill(randomUUID());
  await page.locator("form.auth .primary").click();
  await page.waitForURL("**/onboarding");
  await page.locator("[name=bio]").fill("Maker");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.waitForURL(url.origin + "/");

  const posts = dataset().posts.map((p) => p.item);
  const project = posts.find((x) => !x.topic && x.community === "software" && x.status === "Open for Adoption" && x.tasks);
  const mine = async (kind, target) => (await api({ path: "/build/" + project.id })).events.some((e) => e.kind === kind && e.user === name && e.target === target);
  await page.goto("/build/" + project.id);
  const vote = page.getByRole("button", { name: "Upvote", exact: true }).first();
  await vote.click();
  await page.locator('.reaction.vote[aria-pressed="true"]').first().waitFor();
  await page.getByRole("button", { name: "Follow", exact: true }).first().click();
  await page.getByRole("button", { name: "Follow", exact: true, pressed: true }).first().waitFor();
  await page.locator('textarea[name="body"]').fill("A demo reply");
  await page.getByRole("button", { name: "Post reply", exact: true }).click();
  await page.locator(".reply", { hasText: "A demo reply" }).waitFor();
  assert.ok(await mine("vote", project.id));
  assert.ok(await mine("follow", project.user));
  assert.ok(await mine("comment", project.id));

  // Nothing on the page is switched off, including adoption and tasks.
  assert.equal(await page.locator("#main [aria-disabled=true]").count(), 0);
  await page.goto("/build/" + project.id + "#adoption");
  await page.locator("#adoption").waitFor();
  assert.equal(await page.locator("#adoption [aria-disabled=true]").count(), 0);
});
