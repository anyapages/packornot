// Run after tools/build.mjs. Intercept every request locally, including the font.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { findChrome } from "./cdp.mjs";
import { siteServer } from "../tools/serve.mjs";
import { profiles } from "../tools/operator.mjs";
import { ROOT } from "../tools/build.mjs";

const require = createRequire(import.meta.url);
function playwright() {
  if (process.env.PLAYWRIGHT_CORE) return require(process.env.PLAYWRIGHT_CORE);
  let driver;
  try { driver = require.resolve("playwright-core"); }
  catch {
    // Python Playwright also ships the Node driver used by tools/offline-caller.mjs.
    driver = execFileSync("python3", ["-c", 'import pathlib,playwright;print(pathlib.Path(playwright.__file__).parent/"driver/package")'], { encoding: "utf8" }).trim();
  }
  return require(driver);
}
const executablePath = process.env.CHROME || findChrome() || undefined;
const browser = await playwright().chromium.launch({ executablePath, args: ["--single-process"] });
try {
  const server = siteServer(ROOT + "/dist/traveller");
  const page = await browser.newPage({ viewport: { width: 320, height: 640 } });
  let offline = false;
  await page.context().route("**/*", route => {
    const url = new URL(route.request().url());
    if (offline || url.hostname !== "127.0.0.1") return route.abort();
    server.emit("request", { url: url.pathname, method: "GET" }, {
      writeHead(status, headers) { return { end: body => route.fulfill({ status, headers, body }) }; },
    });
  });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  for (const colorScheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme });
    await page.goto("http://127.0.0.1:4900/privacy.html");
    await page.evaluate(async () => {
      await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
    });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    offline = true;
    for (const file of ["terms","sources","privacy"]) {
      await page.goto("http://127.0.0.1:4900/" + file + ".html");
      await page.evaluate(() => document.querySelectorAll("details").forEach(d => d.open = true));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), file);
      assert.equal(await page.locator("footer a").count(), 3);
    }
    await page.evaluate(async () => {
      for (const key of ["bag-result-1","airport-card-1","nsweb-byok-profiles-v1","nsdeploy-link-v1::a::b::c","nsweb-railw","nsweb-dev"]) localStorage.setItem(key, "fixture");
      for (const key of ["nsweb-byok-key","nsweb-byok-router","nsweb-byok-model","nsweb-byok-tab-key","nsweb-otari-pending","nsweb-openrouter-pending"]) sessionStorage.setItem(key, "fixture");
      document.cookie = "nsweb_byok_profiles_v1=fixture; Path=/";
      if (!(await caches.has("bag-10"))) throw Error("offline cache missing");
    });
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.id), "erase");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelector("#status").textContent.startsWith("Deleted"));
    assert.deepEqual(await page.evaluate(async () => [localStorage.length, sessionStorage.length, document.cookie, await caches.keys()]), [0,0,"",[]]);
    assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
    offline = false;
    console.log("PASS", colorScheme, "320px, keyboard deletion");
  }
  const home = "http://127.0.0.1:4900/";
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(home);
  await page.waitForSelector(".explore");
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [[320,568], [360,740], [390,700], [430,932], [844,390], [568,320], [390,844]]) {
    await page.setViewportSize({ width, height });
    await page.waitForSelector(".stage .guide");
    const size = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]);
    assert.deepEqual(size, [width, height]);
  }
  await page.locator(".guide > details > summary").click();
  const signature = page.locator(".signature");
  await signature.scrollIntoViewIfNeeded();
  const anchors = signature.locator(".profiles a");
  assert.deepEqual(await anchors.allTextContents(), profiles.map(([label]) => label));
  if (profiles.length === 3) for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => document.fonts.ready);
    const boxes = await anchors.evaluateAll(links => links.map(link => {
      const range = document.createRange();
      range.selectNodeContents(link);
      const { left, right, top } = range.getBoundingClientRect();
      const { width, height } = link.getBoundingClientRect();
      return { left, right, top, width, height };
    }));
    assert.ok(boxes.every(box => box.width >= 44 && box.height >= 44 && box.top === boxes[0].top));
    const gaps = [boxes[1].left - boxes[0].right, boxes[2].left - boxes[1].right];
    assert.ok(gaps[0] > 0 && Math.abs(gaps[0] - gaps[1]) <= 2, JSON.stringify(boxes));
    console.log(width, "px profile gaps", gaps);
  }
  assert.equal(await signature.evaluate(el => el.getAnimations({subtree:true}).length), 0);
  console.log("PASS phone layouts, profile links and reduced motion");
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
