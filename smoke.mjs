import { chromium } from "playwright";
import assert from "node:assert/strict";
const errors=[];
let browser = await chromium.launch({ executablePath: process.env.CHROME });
for (let width of [1440, 390]) {
  let p = await browser.newPage({ viewport: { width, height: 960 } });
  p.on("pageerror", error=>errors.push(error.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  for (let route of [
    "/",
    "/build/1/lineage",
    "/software",
    "/hardware",
    "/build/s0",
    "/build/c0/lineage",
    "/combine?parents=s0,h0",
    "/discover",
    "/workshop",
    "/impact",
    "/compare/1?q=11",
  ]) {
    await p.goto((process.env.TEST_URL || "http://127.0.0.1:3000") + route);
    await p.waitForSelector(".topbar .finder input", { timeout: 4000 });
    assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth),route);
    console.log(
      width,
      route,
      await p.evaluate(() => document.body.scrollWidth),
    );
    if (route === "/")
      await p.screenshot({ path: (process.env.SHOTS || "/tmp")+"/home" + width + ".png" });
  }
}
await browser.close();
assert.deepEqual(errors,[]);
