// Run after node tools/build.mjs. All requests stay in the local browser fixture.
import assert from "node:assert/strict";
import { handleDemoRouter } from "../traveller/js/demo-router.js";
import { openCaller } from "../tools/offline-caller.mjs";

const question = "Can I take a power bank with no markings on a flight inside China?";
const { page, browser, catalog } = await openCaller();

try {
  const home = new URL("/", catalog).href;
  await page.route(home + "**", route => {
    const { pathname } = new URL(route.request().url());
    if (pathname.startsWith("/live/")) return route.abort();
    return route.fulfill({ path: "dist/traveller" + (pathname === "/" ? "/index.html" : pathname) })
      .catch(() => route.fulfill({ status: 404 }));
  });
  await page.route("https://api.otari.ai/**", route => {
    const request = route.request();
    if (!request.url().endsWith("/chat/completions")) return route.fulfill({ json: { data: [] } });
    const body = request.postData();

    const reply = handleDemoRouter({ method: "POST", bodyText: body });
    return route.fulfill({ contentType: "text/event-stream", body: reply.body });
  });
  await page.goto(home);
  await page.waitForSelector(".explore");
  await page.evaluate(async () => {
    const { OtariConnect } = await import("/runtime/otari-connect.js");
    OtariConnect.saveKey("otk_v1_us_local_fixture_only");
  });
  await page.reload();
  await page.waitForFunction(() => document.querySelector("#assistant-status")?.textContent === "Using your AI provider key.");
  await page.click(".explore"); await page.click('[data-testid="game"]');
  await page.fill("#ns-input", question);
  const pending = page.waitForRequest("https://api.otari.ai/api/v1/chat/completions");
  await page.press("#ns-input", "Enter");
  const body = (await pending).postData();
  const first = JSON.parse(body);
  assert.equal(first.messages.at(-1).content, question);
  assert.ok(first.tools.some(tool => tool.function.name === "china_desk"));
  const size = Array.from(body).length;
  assert.ok(size <= 32_768, `First request contains ${size} characters`);
  console.log(`PASS First request contains ${size} characters including tool definitions`);
} finally {
  await browser.close();
}
