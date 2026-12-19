import { chromium } from "playwright";
let browser = await chromium.launch({ executablePath: process.env.CHROME });
for (let width of [1440, 390]) {
  let p = await browser.newPage({ viewport: { width, height: 960 } });
  p.on("pageerror", console.error);
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text());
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
    await p.goto("http://127.0.0.1:3000" + route);
    await p.waitForSelector(".topbar .finder input", { timeout: 4000 });
    console.log(
      width,
      route,
      await p.evaluate(() => document.body.scrollWidth),
    );
    if (route === "/")
      await p.screenshot({ path: "/tmp/home" + width + ".png" });
  }
}
await browser.close();
