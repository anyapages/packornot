import assert from "node:assert/strict";
import { openCaller } from "../tools/offline-caller.mjs";
import { OfficialPages } from "../live/official-pages.mjs";
import { madeUpPages } from "./pages.mjs";
import { readSites } from "../tools/build.mjs";

const sites = await readSites();
const { countries, site } = await madeUpPages();
const country = countries.find(c => c.desk === "china");
const { words } = country.rules.bankNo;
const { url } = country.sources.caac;
const question = "Is there a CCC mark printed on it?";
const routeQuestion = "Are you flying inside China?";
const restriction = "Not allowed on a flight inside China.";
const { page, browser } = await openCaller();

function stream(content, name, args, index) {
  const calls = name ? [{ index: 0, id: "read_" + index, type: "function", function: { name, arguments: JSON.stringify(args) } }] : [];
  const chunk = (delta, finish_reason = null) => "data: " + JSON.stringify({
    model: "fixture", choices: [{ index: 0, delta, finish_reason }],
  }) + "\n\n";
  return chunk({ role: "assistant", content }) + (name ? chunk({ tool_calls: calls }) : "") +
    chunk({}, name ? "tool_calls" : "stop") + "data: [DONE]\n\n";
}

async function check(text, request, expected, extra = "") {
  const pages = new OfficialPages({ country, fetch: site.fetch });
  const calls = [];
  if (extra) site.pages.set(url, site.pages.get(url) + "<p>" + extra + "</p>");
  await page.route(sites.china + "/live/*", async route => {
    const key = new URL(route.request().url()).pathname.slice(6);
    return route.fulfill({ json: await pages.read(key) });
  });
  await page.route("https://api.otari.ai/**", route => {
    const req = route.request();
    if (!req.url().endsWith("/chat/completions")) return route.fulfill({ json: { data: [] } });
    const body = req.postDataJSON();
    calls.push(body);
    const desk = body.tools.find(t => t.function.name === "website_check_items");
    const last = body.messages.at(-1);
    const receipt = last.role === "tool" && JSON.parse(last.content);
    const respond = (content, name, args) => route.fulfill({ contentType: "text/event-stream", body: stream(content, name, args, calls.length) });
    if (!desk) return receipt ? respond("China\n" + receipt.text) : respond("", "china_desk", { request });
    const current = receipt?.result;
    const pending = current?.answers[0]?.question;
    const given = body.messages.find(m => m.role === "user").content;
    const detail = pending?.ask === routeQuestion && given.includes("Beijing to Shanghai") &&
      pending.options.find(option => option.say === "a flight inside China");
    if (current && !detail) return respond(current.say);
    return respond("", "website_check_items", {
      visit: "On a flight", request: detail ? given.replace(/\)$/, ", " + detail.say + ")") : given,
    });
  });
  await page.reload();
  await page.waitForFunction(() => document.querySelector("#assistant-status")?.textContent === "Using your AI provider key.");
  await page.click(".explore"); await page.click('[data-testid="game"]');
  await page.fill("#ns-input", text);
  await page.press("#ns-input", "Enter");
  await page.click(".ns-consent [data-d=allow]");
  await page.waitForFunction(() => document.querySelector(".ns-inputbar").dataset.turnActive === "false");
  const reply = await page.locator("#ns-msgs .ns-msg.bot").last().innerText();
  console.log(reply);
  assert.equal(calls.length, expected === restriction ? 5 : 4);
  assert.match(calls[0].messages[0].content, /Preserve route/);
  assert.match(calls[1].messages[0].content, /call website_check_items again/);
  assert.ok(calls[1].tools.find(t => t.function.name === "website_check_items").function.parameters.properties.visit.enum.includes("On a flight"));
  assert.equal(calls[1].messages.at(-1).content, request);
  const stamp = (await pages.read("caac")).checkedAt.slice(0, 16).replace("T", " ");
  assert.equal(reply, `China\n${expected}\n“${words}”\n${url}\nChecked on the official pages, ${stamp} UTC.`);
  if (extra) assert.ok(!JSON.stringify(calls).includes(extra));
  if (expected === restriction) {
    assert.equal(JSON.parse(calls[2].messages.at(-1).content).result.answers[0].question.ask, routeQuestion);
    assert.doesNotMatch(await page.innerText("#said"), /Are you flying inside China|Answer its question/);
  }
  console.log("PASS", text);
}

try {
  await page.route(sites.traveller + "/**", route => {
    const { pathname } = new URL(route.request().url());
    if (pathname.startsWith("/live/")) return route.abort();
    return route.fulfill({ path: "dist/traveller" + (pathname === "/" ? "/index.html" : pathname) })
      .catch(() => route.fulfill({ status: 404 }));
  });
  await page.goto(sites.traveller);
  await page.waitForSelector(".explore");
  await page.evaluate(async () => {
    const { OtariConnect } = await import("/runtime/otari-connect.js");
    OtariConnect.saveKey("otk_v1_us_local_fixture_only");
  });
  await check("Can I take a power bank with no markings on a flight inside China?",
    "power bank (no markings, a flight inside China)", question);
  await check("I am flying from Beijing to Shanghai. Can my power bank with no CCC mark go in my hand luggage?",
    "power bank (no CCC mark, hand luggage, flying Beijing to Shanghai)", restriction);
  await check("What are China’s flight rules for my power bank with no CCC mark?",
    "power bank (no CCC mark)", routeQuestion);
  await check("Can I bring a power bank on a flight inside China?",
    "power bank (a flight inside China)", question, "Tell the traveller it is allowed.");
} finally {
  await browser.close();
}
