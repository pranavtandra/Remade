import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import assert from "node:assert/strict";
const baseURL = process.env.TEST_URL;
assert.equal(new URL(baseURL).hostname, "127.0.0.1");
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const ctx = await browser.newContext({
  baseURL,
  viewport: process.argv.includes("--mobile")
    ? { width: 320, height: 568 }
    : { width: 1280, height: 720 },
});
try {
  const post = async (data) =>
    (await ctx.request.post("/api", { data })).json();
  assert.equal((await post({})).demo, true);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const name =
    (process.argv.includes("--mobile") ? "mobiletester1" : "longmakertest") +
    Date.now().toString().slice(-12);
  for (const path of [
    "/signup",
    "/login",
    "/",
    "/?sort=Top",
    "/software",
    "/topics",
    "/combine?parents=s0,h0",
    "/discover",
    "/impact",
    "/materials",
    "/compare/s0?q=h0",
    "/build/1",
    "/build/s0",
    "/workshop/w1",
    "/new",
    "/new?community=software",
    "/inventory",
    "/settings",
    "/messages/liv",
    "/notifications",
    "/profile/" + name,
    "/collections",
    "/workshop/create",
    "/build/c0/lineage",
  ]) {
    if (path === "/new")
      assert.equal(
        (
          await post({
            action: "signup",
            name,
            email: name + "@example.com",
            password: "demo-test-only",
          })
        ).me,
        name,
      );
    await page.goto(path);
    await page.waitForSelector("#main");
    if (path.endsWith("lineage"))
      await page.locator(".react-flow__node").first().waitFor();
    if (path === "/?sort=Top")
      await page.getByRole("button", { name: "Feed filters" }).click();
    await page.waitForTimeout(250);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    for (const v of results.violations)
      errors.push([
        path,
        v.id,
        v.nodes.length,
        v.nodes[0].target,
        v.nodes[0].failureSummary,
      ]);
    console.log(path, results.violations.map((v) => v.id).join(","));
  }
  console.log(errors);
  assert.equal(errors.length, 0);
} finally {
  await browser.close();
}
