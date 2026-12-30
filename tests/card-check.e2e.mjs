// Ava's old sentence, from the hotel answer to Singapore's own site: two addresses, one link.
//   node tools/build.mjs && node tests/card-check.e2e.mjs
// SHOTS=<folder> also keeps a picture of each step.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { ROOT } from "../tools/build.mjs";
import { handleDemoRouter } from "../traveller/js/demo-router.js";
import { at, screen, stand } from "./stand.mjs";

const AXE = await readFile(path.join(ROOT, "tests/axe/axe.min.js"), "utf8");
const SHOTS = process.env.SHOTS;
if (SHOTS) await mkdir(SHOTS, { recursive: true });
const heard = [];
let models = 0;
const router = (request) => {
  models += 1;
  try {
    const { tools, messages } = JSON.parse(request.bodyText);
    if (tools.some((tool) => tool.function.name === "website_check_items")) heard.push(messages.findLast(({ role }) => role === "user").content);
  } catch { /* another kind of request */ }
  return handleDemoRouter(request);
};
// A server stands in for a connected model, so what reaches a desk can be read here.
const { sites, browser, open, problems, stop } = await stand({ router, instead: { "/js/steady-model.js": "export const keepAnswering = () => {};" } });
const desk = `${sites.singapore}/`;
const [through, stays, unsure] = [1, 2, 3].map((n) => `#card-check .buttons button:nth-child(${n})`);
const result = "#card-check .card-result";

async function axe(page, name) {
  await page.evaluate(`${AXE};0`);
  const found = await page.evaluate(`axe.run(document, { resultTypes: ["violations"] }).then(({ violations }) => violations.map((one) => one.id + ": " + one.nodes.map((node) => node.target.join(" ")).join(" / ")))`);
  assert.deepEqual(found, [], name);
}
const wide = async (page) => assert.ok(await page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "no sideways scrolling");
const settle = (page) => page.evaluate(`document.fonts.ready.then(() => new Promise((done) => setTimeout(done, 700)))`);
const shot = async (page, name) => { if (SHOTS) { await settle(page); await page.shot(path.join(SHOTS, `${name}.png`)); } };
const still = (page) => page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
const box = (page, selector) => page.evaluate(`document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect().toJSON()`);
/** Open a desk with a card, as the link does. */
const card = async (link, size, setup = async () => {}) => {
  const page = await open({ ...size, setup: async (one) => { await still(one); await setup(one); }, address: "/privacy.html" });
  page.requests.length = 0;
  await page.goto(link);
  await page.waitFor(`!!document.querySelector("#card-check") && !document.querySelector("#card-check").hidden`, "the card");
  return page;
};
const link = (request, words, origin = desk) => `${origin}#card=${encodeURIComponent(JSON.stringify({ request, words }))}`;
async function run(name, check) { await check(); console.log(`PASS ${name}`); }

try {
  let href = "";
  for (const [width, height] of [[1280, 800], [390, 844], [320, 640]]) {
    await run(`from the hotel answer to “Right words, wrong trip”, at ${width}`, async () => {
      const page = await open({ width, height, setup: still, opening: true });
      await page.click("#check .quiet");
      for (const place of ["Singapore", "Australia"]) {
        await page.waitFor(`document.querySelector("#check").innerText.includes("Shall I ask ${place}?")`, place);
        await page.click(at("yes"));
      }
      await page.waitFor(screen("answer"), "transit answer");
      assert.equal(await page.evaluate(`document.querySelectorAll(".old-sentence").length`), 0, "no link beside the transit answer");
      heard.length = 0;
      const leave = `[...document.querySelectorAll("button")].find((one) => one.textContent === "Leave the airport")`;
      await page.evaluate(`${leave}.click()`);
      await page.waitFor(screen("consent"), "the hotel question");
      await page.click(at("yes"));
      await page.waitFor(`${screen("answer")} && !!document.querySelector(".old-sentence a")`, "hotel answer");
      assert.deepEqual([...new Set(heard)], ["Entering the country: codeine?"], "only Singapore is asked again");
      assert.match(await page.text(".old-sentence"), /Ava still has Singapore’s old sentence\.\s*Try it on Singapore’s site\s*Opens Singapore’s desk with codeine, “only in the airport” and that sentence\. Not her name, passport or route\./);
      assert.doesNotMatch(await page.evaluate("document.body.innerText"), /earlier sentence/);
      await wide(page);
      await axe(page, "hotel answer");
      await shot(page, `1-hotel-answer-${width}`);
      if (width === 1280) assert.ok((await box(page, ".old-sentence a")).bottom <= height, "the link is on the first screen");
      assert.ok((await box(page, ".old-sentence a")).height >= 44);
      href = await page.evaluate(`document.querySelector(".old-sentence a").href`);
      assert.equal(new URL(href).origin, new URL(desk).origin);
      assert.notEqual(new URL(href).origin, new URL(sites.traveller).origin);

      // A person presses Enter on the link. The desk opens in its own tab.
      const known = new Set((await browser.send("Target.getTargets")).targetInfos.map(({ targetId }) => targetId));
      await page.evaluate(`document.querySelector(".old-sentence a").focus()`);
      await page.press("Enter");
      let tab;
      for (let i = 0; i < 60 && !tab; i += 1) {
        await new Promise((done) => setTimeout(done, 100));
        tab = (await browser.send("Target.getTargets")).targetInfos.find(({ targetId, type, url }) => type === "page" && !known.has(targetId) && url.startsWith(desk));
      }
      assert.ok(tab, "a new tab with Singapore's own site");
      const opened = await browser.watch(tab.targetId);
      await opened.waitFor(`document.querySelector("h1")?.textContent === "Does this sentence fit your trip?"`, "the desk with the card");
      assert.equal(await opened.evaluate("location.href"), desk);
      assert.equal(await opened.evaluate("window.opener"), null);
      await browser.send("Target.closeTarget", { targetId: tab.targetId });
      await browser.send("Target.closeTarget", { targetId: page.targetId });

      const before = models;
      const own = await card(href, { width, height });
      own.press = page.press;
      assert.equal(await own.evaluate("location.href"), desk, "the card has left the address");
      assert.equal(await own.text(result), "", "no result before a choice");
      assert.match(await own.text("#card-check"), /^Codeine painkillers\s*You do not need approval[\s\S]*transit zone\)\s*Will you go through passport control in Singapore with this medicine\?\s*Say yes even if you only go through to collect a bag, see the city or sleep at a hotel\.\s*Yes\s*No, I stay before passport control\s*Not sure\s*Unofficial desk\. It checks the words and the trip, not the person or the bag\.\s*$/);
      assert.deepEqual(await own.evaluate(`[...document.querySelectorAll("#card-check button")].map((one) => one.getAttribute("aria-pressed"))`), ["false", "false", "false"]);
      assert.ok(await own.evaluate(`document.querySelector(".lead").hidden`));
      if (width >= 390) assert.ok((await box(own, unsure)).bottom <= height, "all three buttons are on the first screen");
      await wide(own);
      await axe(own, "card");
      await shot(own, `2-desk-before-choice-${width}`);

      await own.click(stays);
      await own.waitFor(`!!document.querySelector("${result} h2")`, "fits");
      assert.match(await own.text(result), /^Yes, this sentence fits\s*No approval needed in transit\s*Check again if a delay, a bag or a hotel takes you through passport control\.\s*Health Sciences Authority[\s\S]*Latest check of the official page: \d+ \w+ \d{4}, \d\d:\d\d UTC\s*Can you leave the medicine behind\?$/);
      await shot(own, `3-no-fits-${width}`);

      await own.click(through);
      await own.waitFor(`document.querySelector("${result} h2")?.textContent === "Right words, wrong trip"`, "wrong trip");
      assert.match(await own.text(result), /^Right words, wrong trip\s*This sentence is only for people who do not go through passport control\.\s*Through passport control: needs permission first\s*You must apply for approval[\s\S]*Submit your application at least 2 weeks before your arrival[\s\S]*Latest check of the official page: /);
      assert.equal(await own.focused(), "Right words, wrong trip");
      const sizes = await own.evaluate(`[...document.querySelectorAll("main *")].filter((one) => one.checkVisibility() && one.textContent.trim()).map((one) => [parseFloat(getComputedStyle(one).fontSize), one.tagName + one.textContent.trim().slice(0, 30)]).sort((a, b) => b[0] - a[0])`);
      assert.equal(sizes[0][1], "H2Right words, wrong trip", "the refusal is the largest text on the page");
      assert.ok(sizes[1][0] < sizes[0][0]);
      const heading = await box(own, `${result} h2`);
      assert.ok(heading.top >= 0 && heading.bottom <= height, "the refusal is on the screen");
      for (const one of [through, stays, unsure]) assert.ok((await box(own, one)).height >= 44);
      await wide(own);
      await axe(own, "wrong trip");
      await shot(own, `4-yes-wrong-trip-${width}`);

      await own.click(`${result} details.journal summary`);
      assert.match(await own.text(result), /You need no approval if you go in without these medicines[\s\S]*clearing immigration without the medications/);
      await own.click(unsure);
      await own.waitFor(`document.querySelector("${result} h2")?.textContent === "Ask your airline first"`, "not sure");
      await axe(own, "not sure");
      await wide(own);
      await shot(own, `5-not-sure-${width}`);

      // Nothing of the card is sent anywhere, and no model is asked more than when the desk opens without one.
      const sent = own.requests.map(({ url, postData }) => decodeURIComponent(`${url} ${postData}`)).join("\n");
      assert.doesNotMatch(sent, /codeine|only transiting|#card|card=/i);
      assert.equal(models, before, "no model request");
      assert.equal(await own.evaluate("Object.values({ ...localStorage, ...sessionStorage }).some((one) => /only transiting/.test(one))"), false);
      await own.send("Page.reload");
      await own.waitFor(`document.querySelector("h1")?.textContent === "What can you carry into Singapore?" && document.querySelector("#card-check").hidden`, "the normal desk after a reload");
    });
  }

  const words = JSON.parse(decodeURIComponent(new URL(href).hash.slice(6))).words;

  await run("with the keyboard alone", async () => {
    const page = await card(href, { width: 1280, height: 800 });
    await page.tabTo(/^Yes$/);
    await page.press("Enter");
    await page.waitFor(`document.activeElement.textContent === "Right words, wrong trip"`, "focus on the result");
    const back = () => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, modifiers: 8 });
    await back();
    assert.equal(await page.focused(), "Not sure");
    await back();
    await page.press(" ");
    await page.waitFor(`document.activeElement.textContent === "Yes, this sentence fits"`, "the other trip");
  });

  await run("a choice before the page is read waits for it", async () => {
    const page = await card(href, {}, async (one) => {
      await one.send("Page.addScriptToEvaluateOnNewDocument", { source: `const real = fetch; fetch = async (...all) => { if (String(all[0]).includes("/live/")) await new Promise((done) => setTimeout(done, 1500)); return real(...all); };` });
    });
    await page.click(through);
    assert.equal(await page.text(result), "Checking the official page");
    assert.deepEqual(await page.evaluate(`[...document.querySelectorAll("#card-check .buttons button")].map((one) => one.disabled)`), [true, true, true]);
    await page.waitFor(`document.querySelector("${result} h2")?.textContent === "Right words, wrong trip"`, "the result");
    assert.deepEqual(await page.evaluate(`[...document.querySelectorAll("#card-check .buttons button")].map((one) => one.disabled)`), [false, false, false]);
  });

  await run("no match when the official page can't be read", async () => {
    const page = await card(href, { width: 390, height: 844 }, (one) => one.send("Network.setBlockedURLs", { urls: ["*/live/*"] }));
    for (const one of [stays, through]) {
      await page.click(one);
      await page.waitFor(`document.querySelector("${result} h2")?.textContent === "We can’t tell right now"`, "no result");
      assert.doesNotMatch(await page.text(result), /this sentence fits|wrong trip|Latest check/i);
    }
    await shot(page, "6-page-not-read-390");
  });

  await run("another sentence, a hostile card and a second card in the same tab", async () => {
    const page = await card(link("Only in the airport: codeine?", words.replace("do not need", "need")), { width: 390, height: 844 });
    await page.click(stays);
    await page.waitFor(`document.querySelector("${result} h2")?.textContent === "Not this desk’s sentence"`, "not ours");
    await shot(page, "7-not-our-sentence-390");
    const hostile = `<img src=x onerror="window.hit = 1"><script>window.hit = 1</script> [a](https://example.com)`;
    await page.evaluate(`location.hash = ${JSON.stringify(new URL(link("codeine", hostile)).hash)}`);
    await page.waitFor(`document.querySelector("#card-check > blockquote").textContent.startsWith("<img")`, "the second card");
    assert.equal(await page.text(result), "", "the old result is gone");
    assert.equal(await page.evaluate("location.hash"), "");
    await page.click(through);
    await page.waitFor(`!!document.querySelector("${result} h2")`, "a result");
    assert.equal(await page.evaluate(`!window.hit && !document.querySelector("#card-check img, #card-check script, #card-check a[href*='example']")`), true);
    await wide(page);
    for (const bad of ["#card=%", `#card=${"a".repeat(9000)}`, new URL(link("codeine, paracetamol", words)).hash, new URL(link("zzyzx", words)).hash]) {
      await page.evaluate(`location.hash = ${JSON.stringify(bad)}`);
      await page.waitFor(`document.querySelector("#card-check").innerText === "We couldn’t read that card. Ask the desk below."`, bad.slice(0, 20));
      assert.equal(await page.text("h1"), "What can you carry into Singapore?");
      assert.equal(await page.evaluate(`document.querySelector(".lead").hidden`), false);
      assert.equal(await page.evaluate("location.hash"), "");
    }
    await shot(page, "8-unreadable-card-390");
  });

  await run("without a card the desk is as it was", async () => {
    const page = await open({ address: "/privacy.html" });
    page.requests.length = 0;
    await page.goto(desk);
    await page.waitFor(`document.querySelector("#assistant-status")?.textContent !== "Connecting the desk." && document.querySelectorAll("#rules details").length > 20`, "the desk");
    assert.equal(await page.text("h1"), "What can you carry into Singapore?");
    assert.equal(await page.evaluate(`document.querySelector("#card-check").hidden && document.querySelector("#card-check").children.length === 0 && !document.querySelector(".lead").hidden && !document.querySelector("main").hasAttribute("data-card")`), true);
    assert.ok(!page.requests.some(({ url }) => url.includes("card-check.js")), "the check is not even loaded");
  });

  assert.deepEqual(problems, []);
  console.log("PASS no errors on any page");
} finally {
  await stop();
}
