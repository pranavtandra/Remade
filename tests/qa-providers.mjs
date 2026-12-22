// The SDK uses a reserved .invalid origin. Intercept all outgoing provider traffic.
import { chromium } from "playwright";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
const baseURL = process.env.TEST_URL;
assert.equal(new URL(baseURL).hostname, "127.0.0.1");
const browser = await chromium.launch({ executablePath: process.env.CHROME });
after(() => browser.close());
const errors = [],
  requests = [];
const p = await browser.newPage({ baseURL });
p.setDefaultTimeout(5500);
p.on("pageerror", (err) => errors.push(err.message));
await p.route("**/*", async (r) => {
  const req = r.request(),
    url = new URL(req.url());
  if (url.origin === baseURL) {
    if (url.pathname !== "/api") return r.continue();
    return r.fulfill({
      json: {
        me: "",
        auth: { mode: "supabase", providers: ["google", "github"] },
        events: [],
        users: [],
        items: [],
      },
    });
  }
  if (url.origin !== "https://remade-test.invalid") return r.abort();
  const path = url.pathname;
  requests.push(url);
  if (path.endsWith("/authorize"))
    return r.fulfill({
      contentType: "text/html",
      body: "<p>Provider request captured</p>",
    });
  if (path.endsWith("/username_available")) {
    const { name } = req.postDataJSON();
    if (name === "taken") await delay(850);
    return r.fulfill({ json: name !== "taken" });
  }
  if (path.endsWith("/signup"))
    return r.fulfill({
      json: { id: "fixture", identities: [{ provider: "email" }] },
    });
  if (path.endsWith("/token"))
    return r.fulfill({
      status: 400,
      json: { message: "Invalid login credentials" },
    });
  if (path.endsWith("/recover")) return r.fulfill({ json: {} });
  return r.abort();
});
test("SDK signup with a slow, stale availability response and email confirmation state", async () => {
  await p.goto("/signup?next=/collections");
  const username = p.locator("[autocomplete=username]");
  await username.fill("taken");
  await p.waitForRequest("**/username_available");
  await username.fill("freeuser");
  await p.getByText("@freeuser is available.").waitFor();
  await delay(700);
  assert.equal(await username.getAttribute("aria-invalid"), "false");
  await p.fill("[autocomplete=name]", "Tester");
  await p.fill("[type=email]", "qa@example.com");
  for (const field of await p.locator("[type=password]").all())
    await field.fill("SomePassword9");
  await p.click("form .primary");
  await p.getByText("Check your email", { exact: true }).waitFor();
  assert.match(
    requests
      .find((u) => u.pathname.endsWith("/signup"))
      .searchParams.get("redirect_to"),
    /auth\/callback/,
  );
});
test("SDK invalid password and recovery link request", async () => {
  await p.goto("/login");
  await p.fill("[type=email]", "qa@example.com");
  await p.fill("[type=password]", "BadPassword1");
  await p.click("form .primary");
  await p.getByText("Incorrect email or password.").waitFor();
  await p.getByText("Forgot password?").click();
  await p.fill("[type=email]", "qa@example.com");
  await p.click("form .primary");
  await p.getByText(/a reset link is on its way/).waitFor();
  assert.match(
    requests
      .find((u) => u.pathname.endsWith("/recover"))
      .searchParams.get("redirect_to"),
    /type=recovery/,
  );
});
for (const provider of ["GitHub", "Google"])
  test(provider + " SDK OAuth handoff and return path", async () => {
    await p.goto("/login?next=/collections");
    await p.getByText("Continue with " + provider).click();
    await p.waitForURL("https://remade-test.invalid/auth/v1/authorize**");
    const params = new URL(p.url()).searchParams;
    assert.equal(params.get("provider"), provider.toLowerCase());
    assert.equal(
      new URL(params.get("redirect_to")).searchParams.get("next"),
      "/collections",
    );
    assert.deepEqual(errors, []);
  });
