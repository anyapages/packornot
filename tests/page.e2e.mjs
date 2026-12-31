// The page in headless Chrome, with every site on its own local address and nothing else
// reachable.  node tools/build.mjs && node tests/page.e2e.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { readSites, ROOT } from "../tools/build.mjs";
import { serveAll } from "../tools/serve.mjs";
import { handleDemoRouter } from "../traveller/js/demo-router.js";
import { Browser } from "./cdp.mjs";
import { madeUpPages } from "./pages.mjs";

const sites = await readSites();
const asked = [];
const { countries, site, liquids } = await madeUpPages();
const live = { now: () => Date.now() };
/** Changes what the scripted model says, to stand in for a model that makes mistakes. */
let bend = (reply) => reply;
/** What reached a desk's own agent, word for word. */
const heardByDesk = [];
const listen = ({ bodyText }) => { try { const { tools, messages } = JSON.parse(bodyText); if (tools.some((tool) => tool.function.name === "website_check_items")) heardByDesk.push(messages.findLast(({ role }) => role === "user").content); } catch { /* another kind of request */ } };
/** The published page answers with its script in the browser, see tests/disclosure.e2e.mjs. Here a server stands in for a connected model, so its mistakes can be tried. */
const model = { "/js/steady-model.js": "export const keepAnswering = () => {};" };
const singaporeFiles = { ...model };
const start = () => serveAll(sites, { instead: name => name === "singapore" ? singaporeFiles : model, router: (request) => { listen(request); const reply = handleDemoRouter(request); return { ...reply, body: bend(reply.body) }; }, onRequest: (pathname) => asked.push(pathname), countries, liveOptions: { liquids, fetch: site.fetch, now: live.now } });
let stop = await start();
/** Start the desks' servers again with nothing kept, so the next check opens the pages again. */
const later = async () => { await stop(); stop = await start(); };
const browser = await Browser.start({ offline: true });
if (!browser) { console.log("SKIPPED: no Chrome on this computer"); stop(); process.exit(0); }
const problems = [];
browser.on((message) => { if (message.method === "Runtime.exceptionThrown") problems.push(message.params.exceptionDetails.exception?.description); });
const at = (name) => `[data-testid="${name}"]`;
const screen = (name) => `document.body.dataset.screen === "${name}"`;

async function open(setup = async () => {}, opening = false) {
  const page = await browser.page();
  await setup(page);
  await page.goto(`${sites.traveller}/`);
  await page.waitFor(`document.querySelector("#assistant-status")?.textContent === "Scripted"`, "assistant");
  page.click = async (selector) => { await page.waitFor(`!!document.querySelector('${selector}')`, selector); await page.evaluate(`document.querySelector('${selector}').click()`); };
  if (!opening) { await page.click(".explore"); await page.click('[data-testid="game"]'); }
  page.own = async () => { await page.evaluate(`document.querySelector("#where").click()`); await page.click(at("own-trip")); };
  page.text = () => page.evaluate(`document.querySelector("#check").innerText`);
  page.set = (name, value) => page.evaluate(`(() => { const box = document.querySelector("[name=${name}]"); box.value = "${value}"; box.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  page.fly = async (stop, to) => { await page.set("to", to); await page.set("stop", stop); if (stop) await page.set("control", "transit"); };
  /** The example to its end: a guess, a yes, and the one answer China’s desk still needs. */
  page.play = async (id) => {
    await page.click(at(`pick-${id}`));
    await page.click(at("yes"));
    await page.click('[data-say="no CCC mark"]');
    await page.waitFor(screen("answer"), "answer");
  };
  return page;
}

async function run(name, check) {
  asked.length = 0;
  await check();
  console.log(`PASS ${name}`);
}

try {
  // What Australia's desk says when its page cannot be read, before and after the hotel.
  const australiaUnread = async (change) => {
    const saved = new Map(site.pages);
    for (const address of saved.keys()) if (address.includes("odc.gov.au")) change(address);
    await later();
    try {
      const page = await open(undefined, true);
      await page.click("#check .quiet");
      for (const desk of ["Singapore", "Australia"]) {
        await page.waitFor(`document.querySelector("#check").innerText.includes("Shall I ask ${desk}?")`, desk);
        await page.click(at("yes"));
      }
      await page.waitFor(screen("answer"), "transit");
      await page.click("#check .primary");
      await page.waitFor(screen("consent"), "enter");
      await page.click(at("yes"));
      await page.waitFor(screen("answer"), "changed");
      await page.evaluate(`for (const one of document.querySelectorAll("#check details")) one.open = true`);
      return await page.text();
    } finally {
      for (const [url, body] of saved) site.pages.set(url, body);
      await later();
    }
  };

  await run("Australia's page cannot be read: its last saved check is shown with its date, and never as a live one", async () => {
    const text = await australiaUnread((address) => site.pages.delete(address));
    assert.match(text, /Singapore changed its answer/);
    assert.match(text, /Australia’s answer stayed the same, from our check of \d{1,2} December\./);
    assert.match(text, /Bring your prescription or letter from your doctor\. From our check of \d{1,2} December\./);
    assert.match(text, /Saved check\s+\d{1,2} December 2026[\s\S]*did not answer when we asked just now/);
    assert.match(text, /Open it before you fly/);
  });

  await run("Australia's sentence has gone: no saved check stands in for it", async () => {
    const text = await australiaUnread((address) => site.pages.set(address, "<html><body>We have moved.</body></html>"));
    assert.match(text, /Singapore changed its answer/);
    assert.match(text, /Check again before you fly/);
    assert.doesNotMatch(text, /unchanged|stayed the same|From our check of/);
  });

  await run("a desk frame failure leaves the traveller a reachable choice", async () => {
    singaporeFiles["/bridge/action-bridge.html"] = "<!doctype html><title>Unavailable</title>";
    const page = await open(undefined, true);
    await page.click("#check .quiet");
    await page.waitFor(screen("consent"), "Singapore");
    await page.click(at("yes"));
    const cancel = '.ns-action-window [data-d="cancel"]';
    await page.waitFor(`!!document.querySelector('${cancel}')`, "fallback");
    assert.ok(await page.evaluate(`!document.querySelector('${cancel}').closest("[inert]") && document.querySelector('#assistant').inert`));
    assert.ok(await page.evaluate(`document.querySelector('${cancel}').getClientRects().length > 0`));
    assert.ok(await page.evaluate(`document.activeElement === document.querySelector('${cancel}')`));
    await page.evaluate("window.open = () => null");
    await page.click('.ns-action-window [data-d="open"]');
    assert.match(await page.text(), /browser blocked the window/);
    delete singaporeFiles["/bridge/action-bridge.html"];
    await page.click(cancel);
    await page.waitFor(screen("consent"), "Next desk");
    assert.match(await page.text(), /Shall I ask Australia/);
    await page.click(at("yes"));
    await page.waitFor(screen("answer"), "Trip summary");
    assert.doesNotMatch(await page.text(), /No approval needed in transit/);
    assert.ok(await page.evaluate('!document.querySelector("#assistant").inert'));
  });

  await run("a traveller may open the desk after a frame timeout", async () => {
    singaporeFiles["/bridge/action-bridge.html"] = "<!doctype html><title>Unavailable</title>";
    const page = await open(undefined, true);
    await page.click("#check .quiet");
    await page.waitFor(screen("consent"), "Singapore");
    await page.click(at("yes"));
    const cancel = '.ns-action-window [data-d="cancel"]';
    await page.waitFor(`!!document.querySelector('${cancel}')`, "fallback");
    assert.ok(await page.evaluate(`!document.querySelector('${cancel}').closest("[inert]") && document.querySelector('#assistant').inert`));
    assert.ok(await page.evaluate(`document.querySelector('${cancel}').getClientRects().length > 0`));
    assert.ok(await page.evaluate(`document.activeElement === document.querySelector('${cancel}')`));
    delete singaporeFiles["/bridge/action-bridge.html"];
    const openDesk = '.ns-action-window [data-d="open"]';
    await page.evaluate(`document.querySelector('${openDesk}').focus()`);
    for (const type of ["keyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: type === "keyDown" ? "\r" : "" });
    await page.waitFor(screen("consent"), "Australia consent");
    assert.match(await page.text(), /Shall I ask Australia/);
    await page.click(at("yes"));
    await page.waitFor(screen("answer"), "Transit answer");
    assert.match(await page.text(), /No approval needed in transit/);
    assert.ok(await page.evaluate('!document.querySelector("#assistant").inert'));
  });

  await run("only Singapore is asked again for the hotel", async () => {
    const page = await open(undefined, true);
    assert.equal(await page.evaluate('document.querySelector("#where").getClientRects().length'), 0);
    await page.waitFor('!document.querySelector(".intro h1 [data-moving]")', "opening headline");
    assert.equal(await page.evaluate('document.querySelector(".intro h1").innerText.replace(/\\s+/g," ")'), "What can I pack for my trip?");
    assert.deepEqual(await page.evaluate('[...document.querySelectorAll("#check [role=group] button")].map(b => b.textContent)'), ["No", "Yes"]);
    await page.click("#check .quiet");
    for (const desk of ["Singapore", "Australia"]) {
      await page.waitFor(`document.querySelector("#check").innerText.includes("Shall I ask ${desk}?")`, desk);
      await page.click(at("yes"));
    }
    await page.waitFor(screen("answer"), "layover");
    assert.match(await page.text(), /You got it[\s\S]*do not need approval[\s\S]*transit zone/);
    await page.click("#check > details.journal summary");
    assert.match(await page.text(), /prescription or letter from your doctor.*regardless of its strength/);
    const calls = heardByDesk.length;
    await page.click("#check .primary");
    await page.waitFor(screen("consent"), "hotel");
    assert.match(await page.text(), /Shall I ask Singapore[\s\S]*Entering the country: codeine/);
    await page.click(at("yes"));
    await page.waitFor(screen("answer"), "hotel answer");
    assert.deepEqual([...new Set(heardByDesk.slice(calls))], ["Entering the country: codeine?"]);
    assert.match(await page.text(), /Singapore changed its answer[\s\S]*must apply for approval[\s\S]*at least 2 weeks before your arrival[\s\S]*Australia’s desk .unchanged./);
    await page.click(".explore"); await page.click('[data-testid="game"]');
    await page.waitFor(screen("question"), "full planner");
  });

  await run("a sample bag gives the traveller's own trip back", async () => {
    const page = await open(undefined, true);
    const own = () => page.evaluate(`JSON.stringify(["from", "to", "stop", "control"].map((name) => document.querySelector("[name=" + name + "]").value))`);
    const play = async () => { await page.click('[data-testid="game"]'); await page.waitFor(screen("question"), "the sample bag"); };
    const answer = async () => { await page.click(at("pick-paracetamol")); await page.click(at("yes")); await page.click('[data-say="no CCC mark"]'); await page.waitFor(screen("answer"), "the sample's answer"); };
    await page.click(".explore");
    await page.set("to", "japan");
    await page.set("from", "PEK");
    await page.set("stop", "singapore");
    assert.equal(await own(), JSON.stringify(["PEK", "japan", "singapore", ""]));
    await play(); await answer(); await page.click(at("own-bag"));
    assert.equal(await own(), JSON.stringify(["PEK", "japan", "singapore", ""]), "an open question stays open, and Beijing stays Beijing");
    await page.set("control", "enter");
    await play(); await answer(); await page.click(at("own-bag"));
    assert.equal(await own(), JSON.stringify(["PEK", "japan", "singapore", "enter"]));
    await play(); await answer();
    await page.set("to", "thailand");
    await page.click(at("another-bag"));
    await page.waitFor(screen("question"), "another sample bag");
    await page.evaluate(`[...document.querySelectorAll("#trip .buttons button")].find((one) => one.textContent === "Pack my bag").click()`);
    assert.equal(await own(), JSON.stringify(["PEK", "thailand", "", ""]), "a country chosen during the game is the trip");
  });

  await run("choosing the country a sample bag already shows counts", async () => {
    const page = await open(undefined, true);
    const to = `document.querySelector("#trip [name=to]")`;
    await page.click(".explore");
    await page.set("to", "japan");
    await page.click('[data-testid="game"]');
    await page.waitFor(screen("question"), "the sample bag");
    const [shown, place] = JSON.parse(await page.evaluate(`JSON.stringify([${to}.value, ${to}.selectedOptions[0].text])`));
    assert.notEqual(shown, "japan");
    await page.evaluate(`(() => { const box = ${to}.parentElement.querySelector("[role=combobox]"); box.focus(); box.value = ${JSON.stringify(place)}; box.dispatchEvent(new Event("input", { bubbles: true })); document.getElementById(box.getAttribute("aria-controls")).querySelector("[role=option]").click(); })()`);
    await page.evaluate(`[...document.querySelectorAll("#trip .buttons button")].find((one) => one.textContent === "Pack my bag").click()`);
    assert.equal(await page.evaluate(`${to}.value`), shown);
  });

  await run("a new country chosen during a sample bag is not airport only", async () => {
    const page = await open(undefined, true);
    const pack = () => page.evaluate(`[...document.querySelectorAll("#trip .buttons button")].find((one) => one.textContent === "Pack my bag").click()`);
    await page.click(".explore");
    await page.evaluate(`(() => { const box = document.querySelector("#where"); box.focus(); box.value = "in transit in Singapore staying in the airport"; box.dispatchEvent(new Event("input", { bubbles: true })); })()`);
    await page.waitFor(`document.querySelector("#matches").innerText.includes("Changing planes only")`, "the airport choice");
    await page.evaluate(`document.querySelector("#matches [role=option]").click()`);
    await page.waitFor(`document.querySelector("#check").innerText.includes("Changing planes only in Singapore")`, "the airport trip");
    await page.click('[data-testid="game"]');
    await page.waitFor(screen("question"), "the sample bag");
    await page.set("to", "thailand");
    await pack();
    assert.equal(await page.evaluate(`document.querySelector("#trip [name=to]").value`), "thailand");
    assert.doesNotMatch(await page.text(), /Changing planes only/);
  });

  await run("the question, then your own bag, then a cancelled flight", async () => {
    const page = await open();
    await page.click(at("pick-paracetamol"));
    await page.waitFor(screen("consent"), "question before contact");
    assert.ok(!page.requests.some(({ url }) => url.startsWith(sites.china)), "nothing is sent before yes");
    assert.match(await page.text(), /power bank \(a flight inside China\), zolpidem/, "the agent says what the page says about the trip, so one question is left");
    await page.click(at("yes"));
    await page.waitFor(screen("asks"), "China asks back");
    assert.match(await page.text(), /3 things are settled\.\s*Power bank: Is there a CCC mark printed on it\?[\s\S]*The one in this bag: 20000 mAh, 3\.7 V, 74 Wh\. No other mark/);
    await page.click('[data-say="no CCC mark"]');
    await page.waitFor(screen("answer"), "answer");
    const text = await page.text();
    assert.match(text, /^Not the paracetamol\.\s*The power bank\. Not allowed on a flight inside China\.\s*Say it aloud\s*We last checked\s*(just now|\d+ seconds ago), \d\d:\d\d\s*Page last updated\s*26 June 2025[\s\S]*Our translation: From 28 June passengers may not take a power bank with no 3C \(CCC\) mark/);
    assert.ok(!/arrested/i.test(text), "the first answer says nothing about arrest");
    await page.evaluate(`document.querySelector("#check > .journal").open = true`);
    await page.waitFor(`document.querySelector("#check").innerText.includes("The sentences are still there")`, "last step");
    assert.match(await page.text(), /Read www\.caac\.gov\.cn\s*\d+(\.\d)? m?s[\s\S]*The sentences are still there\s*Answer back\s*\d+(\.\d)? m?s/);
    await page.click(at("own-bag"));
    await page.fly("", "japan");
    for (const id of ["codeine", "amphetamine"]) await page.click(`[value="${id}"]`);
    // A new stop is not taken for a wait in the airport. The form asks, and does not go on without an answer.
    const control = (what) => page.evaluate(`document.querySelector("[name=control]").${what}`);
    assert.equal(await control("closest('label').checkVisibility()"), false);
    await page.set("stop", "singapore");
    assert.deepEqual([await control("closest('label').checkVisibility()"), await control("value"), await control("form.checkValidity()")], [true, "", false]);
    await page.set("control", "enter");
    await page.set("stop", "thailand");
    assert.equal(await control("value"), "", "another stop is asked about again");
    await page.fly("singapore", "japan");
    await page.click(at("check"));
    await page.click(at("yes"));
    await page.waitFor(`document.body.innerText.includes("Shall I ask Japan?")`, "second question");
    await page.click(at("yes"));
    await page.click('[data-say="more than 1%"]');
    await page.waitFor(screen("result"), "result");
    assert.match(await page.text(), /1 of your 2 is not allowed[\s\S]*Singapore, checked[\s\S]*Page last updated\s*23 October 2026\s*Japan, checked[\s\S]*Its pages give no date[\s\S]*11,210 km[\s\S]*Could you really be arrested/);
    assert.match(await page.text(), /Ask for it in time\s*Japan: at least 14 days before you fly\s*Codeine painkillers[\s\S]*Bring this to Japan\s*The import certificate/);
    await page.click(at("cancelled"));
    await page.click(at("yes"));
    await page.waitFor(`${screen("result")} && !document.querySelector('${at("cancelled")}')`, "cancelled");
    assert.match(await page.text(), /^Flight cancelled: 2 answers change[\s\S]*Ask the airline or the transfer desk[\s\S]*You need no approval if you go in without these medicines[\s\S]*Needs permission first\s*changed/);
    assert.match(await page.evaluate(`[...document.querySelectorAll("#check blockquote")].map((quote) => quote.lang + quote.textContent).join(" ")`), /ja許可後、日本語の/);
    assert.ok(page.requests.every(({ url }) => Object.values(sites).some((address) => url.startsWith(address)) || /^(data|blob):/.test(url)), "no other address was contacted");
  });

  await run("the last day to ask is counted back from the flight, on this device alone", async () => {
    const page = await open();
    await page.own();
    const flight = async (value) => page.evaluate(`(() => { const box = document.querySelector("[name=day]"); box.value = "${value}"; box.dispatchEvent(new Event("change", { bubbles: true })); })()`);
    await flight("2030-03-10");
    await page.fly("thailand", "japan");
    await page.click(`[value="codeine"]`);
    await page.click(at("check"));
    await page.click(at("yes"));
    await page.waitFor(`document.body.innerText.includes("Shall I ask Japan?")`, "Japan");
    await page.click(at("yes"));
    await page.click('[data-say="more than 1%"]');
    await page.waitFor(screen("result"), "result");
    assert.match(await page.text(), /Ask for it by\s*Japan: 24 February 2030/);
    assert.ok(!page.requests.some(({ url, postData = "" }) => /2030/.test(url + postData)), "the date is not sent anywhere");
    await page.evaluate(`[...document.querySelectorAll("#check button")].find((item) => item.textContent === "Change my bag").click()`);
    await flight(new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
    await page.click(at("check"));
    for (const place of ["Thailand", "Japan"]) { await page.waitFor(`document.querySelector("#check").innerText.includes("Shall I ask ${place}?")`, place); await page.click(at("yes")); }
    await page.click('[data-say="more than 1%"]');
    await page.waitFor(screen("result"), "result");
    assert.match(await page.text(), /Japan: the last day was .*Ask the authority before you pack it/);
  });

  await run("the right guess is told so", async () => {
    const page = await open();
    await page.play("power-bank");
    assert.match(await page.text(), /^You found it\.\s*The power bank\. Not allowed on a flight inside China/);
    await page.click(at("change"));
    await page.click('[data-say="a CCC mark I can read"]');
    await page.click('[data-say="100 Wh or less"]');
    await page.waitFor(`${screen("answer")} && document.querySelector("#check").innerText.includes("With those answers, nothing here is banned")`, "another answer, another result");
  });

  await run("the plane flies while the desk works, and the answer never waits for it", async () => {
    for (const [width, height] of [[390, 844], [390, 664], [1440, 900]]) {
      const page = await open((page) => page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }));
      await page.waitFor(`document.querySelectorAll("#places .place-tag").length > 1`, "the scene");
      await page.click(at("pick-paracetamol"));
      await page.waitFor(screen("consent"), "consent");
      const low = await page.evaluate(`Math.max(...[...document.querySelectorAll("#check .buttons button")].map((part) => part.getBoundingClientRect().bottom))`);
      assert.ok(low <= height, `${width} x ${height}: both choices are in sight, they end at ${low}`);
      await page.evaluate(`import("./js/check.js").then(({ check }) => {
        window.seen = { hear: 0, shown: 0, air: false };
        const { scene } = check, arrive = scene.arrive.bind(scene), goTo = scene.goTo.bind(scene);
        scene.goTo = (index) => { goTo(index); seen.air = Boolean(scene.flight); };
        scene.arrive = () => { seen.hear ||= performance.now(); arrive(); };
        new MutationObserver(() => { if (document.body.dataset.screen === "asks") seen.shown ||= performance.now(); }).observe(document.body, { attributes: true });
      })`);
      await page.click(at("yes"));
      await page.waitFor(screen("asks"), "the question");
      if (height === 844) {
        const ends = await page.evaluate(`[...document.querySelectorAll("#check .choices button")].slice(0, 2).map((part) => part.getBoundingClientRect().bottom)`);
        assert.ok(ends.length === 2 && Math.max(...ends) <= height, `the first two choices are in sight, they end at ${ends}`);
      }
      const { air, hear, shown } = await page.evaluate("seen");
      assert.ok(air, "it took off");
      assert.ok(shown && shown - hear < 100, `${shown - hear} ms after the answer`);
      await page.waitFor(`import("./js/check.js").then(({ check }) => !check.scene.flight)`, "it landed", 3000);
    }
  });

  await run("another bag to guess: Singapore says no to the nicotine gum", async () => {
    const page = await open();
    await page.click(at("pick-power-bank"));
    await page.click(at("yes"));
    await page.waitFor(screen("asks"), "China asks back");
    await page.click('[data-say="no CCC mark"]');
    await page.waitFor(screen("answer"), "answer");
    await page.click(at("another-bag"));
    await page.waitFor(screen("question"), "the other bag");
    assert.match(await page.evaluate("document.querySelector('.intro').innerText"), /It lands in Singapore/);
    await page.click(at("pick-codeine"));
    await page.waitFor(`document.body.innerText.includes("Shall I ask Singapore?")`, "Singapore");
    await page.click(at("yes"));
    await page.waitFor(screen("answer"), "answer");
    const text = await page.text();
    assert.match(text, /Not the painkillers\.\s+The nicotine gum\. Not allowed/);
    assert.match(text, /45 times out of 60/);
    assert.match(text, /nicotine chewing gums, lozenges, patches/);
    assert.ok(!/GPT|Gemini|Shanghai/.test(text), "no model is named, and nothing is left of the other bag");
  });

  await run("another route: Dublin to Dubai to Bangkok", async () => {
    const page = await open();
    await page.own();
    await page.fly("uae", "thailand");
    for (const id of ["pseudoephedrine", "vape", "amphetamine"]) await page.click(`[value="${id}"]`);
    await page.click(at("check"));
    await page.waitFor(`document.body.innerText.includes("Shall I ask the UAE?")`, "Dubai");
    await page.click(at("yes"));
    await page.waitFor(`document.body.innerText.includes("Shall I ask Thailand?")`, "Bangkok");
    await page.click(at("yes"));
    await page.waitFor(`document.body.innerText.includes("How many days will your supply last?")`, "Thailand asks back");
    await page.click('[data-say="30 days or less"]');
    await page.waitFor(screen("result"), "result");
    const text = await page.text();
    assert.match(text, /2 of your 3 are not allowed/);
    assert.match(text, /Bring your prescription/);
    assert.match(text, /UAE\s*No rule confirmed/);
  });

  await run("a page that changed is never shown as allowed", async () => {
    await later();
    const kept = new Map(site.pages);
    for (const [url] of kept) if (url.includes("caac.gov.cn")) site.pages.set(url, "<p>All new.</p>");
    const page = await open();
    await page.click(at("pick-power-bank"));
    await page.click(at("yes"));
    await page.waitFor(screen("answer"), "answer");
    const text = await page.text();
    assert.match(text, /^Check again before you fly/);
    assert.match(text, /no longer on the page/);
    assert.ok(!/Allowed within limits|No approval needed/.test(text));
    for (const [url, body] of kept) site.pages.set(url, body);
    await later();
  });

  await run("a page that is down keeps a ban, dated as a saved check", async () => {
    site.status = 503;
    const page = await open();
    await page.own();
    await page.fly("", "japan");
    await page.click(`[value="amphetamine"]`);
    await page.click(at("check"));
    await page.click(at("yes"));
    await page.waitFor(screen("result"), "result");
    const text = await page.text();
    assert.match(text, /couldn’t read the official page. Last checked \d+ \w+ \d{4}/);
    assert.match(text, /Amphetamine to Japan: not allowed/i);
    assert.match(text, /Saved check[\s\S]*did not answer when we asked just now[\s\S]*Open it before you fly/);
    site.status = 200;
    await later();
  });

  await run("the result is kept, and opens with the network off", async () => {
    const page = await open();
    await page.own();
    await page.fly("singapore", "japan");
    for (const id of ["codeine", "nicotine-patch"]) await page.click(`[value="${id}"]`);
    await page.click(at("check"));
    await page.click(at("yes"));
    await page.waitFor(`document.body.innerText.includes("Shall I ask Japan?")`, "second question");
    await page.click(at("yes"));
    await page.click('[data-say="1% or less"]');
    await page.waitFor(screen("result"), "result");
    await page.click(at("save"));
    await page.waitFor(`document.body.innerText.includes("opens without signal")`, "saved page");
    // Every site is really gone, for the page and for what it keeps in the background.
    stop();
    await page.send("Network.setCacheDisabled", { cacheDisabled: true });
    await assert.rejects(page.evaluate(`fetch("map/world.png?" + Date.now()).then((answer) => answer.status)`), "the network is really off");
    for (const address of ["saved.html", ""]) {
      await page.goto(`${sites.traveller}/${address}`);
      await page.waitFor(`document.readyState === "complete" && /1 of your 2 is not allowed/.test(document.body.innerText)`, `offline ${address || "front page"}`);
      const text = await page.text();
      assert.match(text, /Singapore, checked\s*\d+ \w+ \d{4}, \d\d:\d\d/);
      assert.match(text, /Page last updated\s*23 October 2026/);
      assert.ok(!/just now/.test(text), "an old check never says just now");
    }
    await page.evaluate(`(() => { const kept = JSON.parse(localStorage["bag-result-1"]); for (const { answer } of kept.stops) for (const item of answer.answers) item.checkedAt = "2026-01-01T00:00:00Z"; localStorage["bag-result-1"] = JSON.stringify(kept); })()`);
    await page.goto(`${sites.traveller}/saved.html`);
    await page.waitFor(`/must be checked again/.test(document.body.innerText)`, "old save");
    assert.ok(!/Allowed within limits|No approval needed/.test(await page.text()));
    stop = await start();
  });

  await run("every country can be found, and only checked ones offer a check", async () => {
    const page = await open();
    await page.own();
    await page.evaluate(`import("./js/check.js").then(({ check }) => check.world.show())`);
    await page.waitFor(screen("world"), "world");
    const table = await page.evaluate(`(() => { const box = document.querySelector(".atlas"); box.open = true; return [...box.querySelectorAll("tbody tr")].map((line) => line.innerText.replace(/\\s+/g, " ")); })()`);
    assert.equal(table.length, Object.keys(sites).length - 1);
    assert.match(table[0], /^Hong Kong Not allowed/);
    await page.evaluate(`document.querySelector(".atlas thead button").click()`);
    assert.match(await page.evaluate(`document.querySelector(".atlas tbody tr").innerText`), /^Australia/);
    const said = await page.evaluate(`import("./js/check.js").then(({ check }) => { const { world } = check; const all = world.countries.map((country, i) => { world.choose(i + 1); return { name: country.name, desk: country.desk || "", text: world.card.innerText, action: world.card.querySelector("button[data-testid=go]")?.innerText, links: [...world.card.querySelectorAll("a")].map((link) => link.href) }; }); return all; })`);
    assert.ok(said.length > 240);
    for (const { name, desk, text, action, links } of said) {
      assert.ok(text.startsWith(name));
      // Only a desk that found no sentence to check has no date, and then it says to ask first.
      if (desk) { assert.match(text, /Vape: ([\s\S]*From its last saved check, \d+ December 2026\.|no rule confirmed|check again)/i, name); assert.match(action, /^(Ask .+|Pack my bag)$/, name); continue; }
      assert.equal(action, undefined, name);
      assert.match(text, /No desk yet, so we hold no rule\. That does not mean it is allowed\.[\s\S]*Add this country/, name);
      assert.ok(links.length && links.every((url) => url.startsWith("https://") || url.endsWith("/run-a-desk.html")), name);
    }
  });

  await run("what a desk's agent leaves out is asked for again, and never passed over", async () => {
    for (const always of [false, true]) {
      let bent = 0;
      bend = (body) => (body.includes("website_check_items") && (always || !bent) ? (bent += 1, body.replace("vape, ", "").replace(/: vape\?/, ": something?")) : body);
      const page = await open();
      await page.own();
      await page.fly("", "thailand");
      for (const id of ["paracetamol", "vape"]) await page.click(`[value="${id}"]`);
      await page.click(at("check"));
      await page.click(at("yes"));
      await page.waitFor(`document.body.innerText.includes("Shall I ask Thailand again?")`, "asked again");
      assert.match(await page.text(), /Its agent left out vape\.[\s\S]*Entering the country: vape\?/);
      await page.click(at("yes"));
      await page.waitFor(screen("result"), "result");
      const text = await page.text();
      if (always) assert.match(text, /^Part of the answer is missing[\s\S]*Vape\s*Thailand\s*No answer/);
      else assert.ok(!/missing|No answer/.test(text), text);
    }
    bend = (body) => body;
  });

  await run("an answer for the wrong kind of visit, or no question at all, is caught", async () => {
    for (const mistake of [(body) => body.replace("Entering the country: ", "Only in the airport: "), (body) => (body.includes('"china_desk"') ? body.replace(/"delta":\{"tool_calls".*?"finish_reason":null/, '"delta":{},"finish_reason":null').replace('"finish_reason":"tool_calls"', '"finish_reason":"stop"') : body)]) {
      let bent = false;
      bend = (body) => { const reply = bent ? body : mistake(body); bent ||= reply !== body; return reply; };
      const page = await open();
      await page.click(at("pick-paracetamol"));
      const cards = [];
      while (!await page.evaluate(screen("asks"))) {
        await page.waitFor(`${screen("consent")} || ${screen("asks")}`, "a card");
        if (!await page.evaluate(screen("consent"))) break;
        cards.push(await page.text());
        await page.click(at("yes"));
        await page.waitFor(`document.querySelector("#check").innerText !== ${JSON.stringify(cards.at(-1))}`, "sent");
      }
      assert.ok(bent);
      assert.match(cards.at(-1), /Entering the country: power bank/);
      assert.match(await page.text(), /Is there a CCC mark printed on it/);
    }
    bend = (body) => body;
  });

  for (const [how, silence] of [["is switched off", (id) => ["Fetch.failRequest", { requestId: id, errorReason: "ConnectionRefused" }]], ["never replies", () => null]]) await run(`a desk that ${how} is named in plain words, and never counted as allowed`, async () => {
    // The whole site of the stop is gone: no page, no agent, no bridge.
    const page = await open(async (target) => {
      await target.send("Fetch.enable", { patterns: [{ urlPattern: `${sites.singapore}/*` }] });
      browser.on((message) => { if (message.sessionId === target.sessionId && message.method === "Fetch.requestPaused") { const reply = silence(message.params.requestId); if (reply) target.send(...reply); } });
    });
    await page.own();
    await page.fly("singapore", "thailand");
    for (const id of ["paracetamol", "vape"]) await page.click(`[value="${id}"]`);
    await page.click(at("check"));
    const began = Date.now();
    while (!await page.evaluate(screen("result"))) {
      assert.ok(Date.now() - began < 90000, await page.text());
      if (await page.evaluate(screen("consent"))) await page.click(at("yes"));
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    console.log(`     result after ${((Date.now() - began) / 1000).toFixed(1)} s, with ${await page.evaluate(`document.querySelectorAll("#ns-msgs dialog, .ns-popup").length`)} pop-ups asked for`);
    const text = await page.text();
    assert.match(text, /Singapore did not answer\. That does not mean anything is allowed there\./);
    assert.match(text, /Vape\s*Singapore\s*No answer\s*Thailand\s*Not allowed/);
    assert.ok(!/Singapore\s*Allowed/.test(text));
  });

  await run("the card shows every word that is sent, and a longer request is never made", async () => {
    const page = await open();
    await page.own();
    await page.fly("", "japan");
    heardByDesk.length = 0;
    // As many things as the page lets anyone pack.
    for (const id of await page.evaluate(`[...document.querySelectorAll("#check input[type=checkbox]")].map((box) => box.value)`)) await page.evaluate(`(() => { const box = document.querySelector('[value="${id}"]'); if (!box.disabled && !box.checked) box.click(); })()`);
    await page.click(at("check"));
    await page.waitFor(screen("consent"), "question");
    const shown = await page.evaluate(`document.querySelector("#sent").innerText.trim()`);
    assert.ok(shown.length > 60 && shown.length <= 140, `${shown.length} characters`);
    assert.ok(await page.evaluate(`(() => { const box = document.querySelector("#sent"); return box.scrollWidth <= box.clientWidth + 1 && box.scrollHeight <= box.clientHeight + 1; })()`), "no word is cut off");
    await page.click(at("yes"));
    await page.waitFor(`${screen("result")} || ${screen("asks")}`, "answer");
    assert.ok(heardByDesk.includes(shown), `the desk got: ${heardByDesk.join(" | ")}`);
    assert.ok(heardByDesk.every((words) => words.length <= 140));
  });

  await run("no means nothing is sent", async () => {
    const page = await open();
    await page.click(at("pick-paracetamol"));
    await page.waitFor(screen("consent"), "question");
    await page.evaluate(`[...document.querySelectorAll("#check button")].find((item) => item.textContent === "No").click()`);
    await page.waitFor(`document.body.innerText.includes("China was not asked")`, "no answer");
    assert.ok(!page.requests.some(({ url }) => url.startsWith(sites.china)));
  });

  await run("a typed question reaches the right desk", async () => {
    const page = await open();
    await page.evaluate(`(() => { const box = document.querySelector("#ns-input"); box.value = "Can I take Adderall to Japan?"; box.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector("#ns-send").click(); })()`);
    await page.waitFor('!!document.querySelector(".ns-consent [data-d=allow]")', "Japan consent");
    const consent = await page.evaluate('document.querySelector(".ns-consent").innerText');
    assert.match(consent, /Japan’s desk/);
    assert.doesNotMatch(consent, /localhost|127\.0\.0\.1/);
    await page.click(".ns-consent [data-d=allow]");
    await page.waitFor(`/ADHD medicine with amphetamine: Not allowed/.test(document.querySelector("#ns-msgs").innerText)`, "reply");
    assert.ok(!page.requests.some(({ url }) => url.startsWith(sites.singapore)), "only Japan was asked");
    await page.waitFor(`document.querySelector("#said").innerText.includes("cannot be imported into Japan")`, "the desk's own words under the chat");
    assert.match(await page.evaluate(`document.querySelector("#said").innerText`), /^What Japan's desk answered\s*ADHD medicine with amphetamine\s*Not allowed\s*We last checked/);
  });

  await run("calm visitors get still pictures, and the same answer", async () => {
    const page = await open((target) => target.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] }));
    await page.play("power-bank");
  });

  await run("without 3D the same list stands on its own", async () => {
    const page = await open((target) => target.send("Page.addScriptToEvaluateOnNewDocument", { source: "HTMLCanvasElement.prototype.getContext = () => null;" }));
    await page.waitFor(`document.body.dataset.flat === "true" && document.querySelectorAll("#bag button").length === 4`, "buttons");
    await page.play("power-bank");
    problems.length = 0;
  });

  await run("the search field finds a country, a thing or a whole question, and never guesses", async () => {
    const page = await open();
    const offers = async (text, expected) => {
      await page.evaluate(`(() => { const box = document.querySelector("#where"); box.focus(); box.value = ${JSON.stringify(text)}; box.dispatchEvent(new Event("input", { bubbles: true })); })()`);
      await page.waitFor(`(document.querySelector("#matches").innerText + document.querySelector("#found").textContent).includes(${JSON.stringify(expected)})`, `${text}: ${expected}`);
      return page.evaluate(`document.querySelector("#matches").innerText`);
    };
    const enter = () => page.evaluate(`document.querySelector(".top form").requestSubmit()`);
    assert.match(await offers("Peru", "Peru"), /Peru\s*No desk yet/);
    await enter();
    await page.waitFor(`${screen("world")} && document.querySelector("#check").innerText.includes("Peru")`, "Peru");
    assert.match(await offers("do I have to declare snacks", "Which country?"), /^Snacks to China\s*Ask its site/);
    await enter();
    await page.waitFor(`document.querySelector("#where").getAttribute("aria-activedescendant") === "match-0"`, "a country nobody named is only pointed at");
    assert.match(await offers("is this power bank allowed in China", "Ask its site"), /^Power bank to China/);
    assert.match(await offers("insulin", "Which airport"), /^Insulin at security/);
    assert.match(await offers("insulin to Japan", "Which airport"), /^Insulin at security/);
    assert.match(await offers("aderall", "Did you mean"), /^Did you mean ADHD medicine with amphetamine\?/);
    await enter();
    await page.waitFor(`document.querySelector("#where").getAttribute("aria-activedescendant") === "match-0"`, "a close spelling is only pointed at");
    assert.equal(await page.evaluate(`document.body.dataset.screen`), "world");
    await offers("Can I take Adderall to Japan?", "Ask its site");
    await enter();
    await page.waitFor(screen("consent"), "question");
    assert.match(await page.text(), /Shall I ask Japan\?[\s\S]*Entering the country: amphetamine\?/);
    await page.click(at("yes"));
    await page.waitFor(screen("result"), "result");
    assert.match(await page.text(), /^Amphetamine to Japan: not allowed/);
  });

  await run("what was typed is not asked again, and a desk without a rule says so", async () => {
    const page = await open();
    const ask = (text) => page.evaluate(`(() => { const box = document.querySelector("#where"); box.focus(); box.value = ${JSON.stringify(text)}; box.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector(".top form").requestSubmit(); })()`);
    await ask("beef sandwich into the US");
    await page.click(at("yes"));
    // The first question named only the sandwich, so "meat" needs a yes of its own.
    await page.waitFor(`document.querySelector("#check h2")?.innerText.includes("meat")`, "the second question");
    assert.match(await page.text(), /^Shall I tell the US “meat”\?[\s\S]*Entering the country: sandwich \(meat\)\?/);
    await page.click(at("yes"));
    await page.waitFor(screen("result"), "result");
    assert.match(await page.text(), /^Sandwich to the US: [\s\S]*Your agent told it “meat” and nothing else/);
    await ask("satellite phone to Ireland");
    await page.click(at("yes"));
    await page.waitFor(`${screen("result")} && document.querySelector("#check").innerText.startsWith("Satellite phone to Ireland")`, "Ireland");
    assert.match(await page.text(), /^Satellite phone to Ireland: no rule here, so ask[\s\S]*That does not mean it is allowed/);
  });

  await run("three power banks show the March limit with the operator guidance", async () => {
    const page = await open();
    await page.evaluate(`(() => { const box = document.querySelector("#where"); box.focus(); box.value = "three power banks to Ireland"; box.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector(".top form").requestSubmit(); })()`);
    await page.click(at("yes"));
    await page.waitFor(screen("result"), "result");
    assert.match(await page.text(), /more than two: the airline rule says no[\s\S]*From 27 March 2026/i);
    assert.match(await page.evaluate(`document.querySelector('[data-testid="change-note"] .source a').href`), /guidance-to-operators---power-banks.pdf$/);
    assert.match(await page.evaluate(`document.querySelector('[data-testid="change-note"] blockquote').textContent`), /no more than two power banks may be carried per person/);
  });

  await run("a rule changes on 1 January: the day of the flight picks the answer, and the day is never sent", async () => {
    const page = await open();
    const ask = (text) => page.evaluate(`(() => { const box = document.querySelector("#where"); box.focus(); box.value = ${JSON.stringify(text)}; box.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector(".top form").requestSubmit(); })()`);
    await ask("120 Wh power bank to Ireland");
    await page.waitFor(`Boolean(document.querySelector("#sent"))`, "consent");
    const sent = await page.evaluate(`document.querySelector("#sent").innerText`);
    assert.match(sent, /power bank \(120 Wh\)/);
    await page.click(at("yes"));
    await page.waitFor(screen("result"), "result");
    assert.match(await page.text(), /^Power bank to Ireland: ask your airline first[\s\S]*1 January\s*The rule changes[\s\S]*Airline rule \(IATA\), not a country’s law: 100 Wh at most/);
    assert.match(await page.text(), /Until 31 December 2026, ask your airline for approval over 100 Wh and up to 160 Wh/);
    const fly = (day) => page.evaluate(`(() => { const box = document.querySelector("[name=flying]"); box.value = "${day}"; box.dispatchEvent(new Event("change", { bubbles: true })); })()`);
    await fly("2027-02-03");
    assert.match(await page.text(), /^Power bank to Ireland: over 100 Wh: the airline rule says no[\s\S]*You fly on 3 February 2027, so the new rule counts/);
    await fly("2026-12-31");
    assert.match(await page.text(), /^Power bank to Ireland: ask your airline first[\s\S]*before it starts/);
    assert.match(await page.text(), /Earlier desk replies, before applying your flight date/);
    assert.doesNotMatch(await page.evaluate(`document.querySelector("#check > .journal")?.textContent || ""`), /2027|February/);
    assert.match(await page.text(), /Now, until 31 December 2026\s+Ask your airline first\s+From 1 January 2027\s+Airline rule/i);

    // The reminder: a file made here, three days before, with nothing about the bag in it.
    await fly("2027-02-03");
    await page.evaluate(`(() => { const make = URL.createObjectURL.bind(URL); window.files = []; URL.createObjectURL = (blob) => { window.files.push(blob); return make(blob); }; HTMLAnchorElement.prototype.click = function () { window.saved = this.download; }; })()`);
    await page.click(at("remind"));
    const file = await page.evaluate(`window.files[0].text()`);
    assert.equal(await page.evaluate("window.saved"), "check-your-bag-again.ics");
    assert.match(file, /DTSTART;VALUE=DATE:20270131/);
    assert.match(file.replaceAll("\r\n ", ""), /You fly to Ireland on 3 February 2027/);
    assert.doesNotMatch(file, /power|bank|120|Wh/i);
    await fly(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
    assert.match(await page.text(), /That is soon\. Ask again on the day you pack\./);
    assert.equal(await page.evaluate(`Boolean(document.querySelector('[data-testid="remind"]'))`), false);
  });

  await run("a rule that has just changed shows what held before, what holds now, and the official page", async () => {
    const page = await open();
    const ask = async (text, start) => {
      await page.evaluate(`(() => { const box = document.querySelector("#where"); box.focus(); box.value = ${JSON.stringify(text)}; box.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector(".top form").requestSubmit(); })()`);
      await page.waitFor(`Boolean(document.querySelector("#sent"))`, "consent");
      await page.click(at("yes"));
      await page.waitFor(`${screen("result")} && document.querySelector("#check").innerText.includes(${JSON.stringify(start)})`, start);
    };
    const link = () => page.evaluate(`document.querySelector('[data-testid="change-note"] .source a').href`);
    await ask("tax free shopping in Japan", "The rule has changed");
    assert.match(await page.text(), /1 November\s*The rule has changed\s+Until 31 October 2026\s+Tourists paid no consumption tax in the shop\s+From 1 November 2026\s+You pay the tax in the shop/);
    assert.match(await link(), /^https:\/\/[^/]+\.go\.jp\//);
    await ask("vape to the UK", "vaping liquid");
    assert.match(await page.text(), /1 October\s*The rule has changed\s+From 1 October 2026\s+Up to 50 ml of vaping liquid without paying duty/);
    assert.match(await link(), /^https:\/\/www\.gov\.uk\//);
  });

  await run("a desk asks back, the agent passes on that one answer, and the answer changes", async () => {
    const page = await open();
    const sent = [];
    const ask = (text) => page.evaluate(`(() => { const box = document.querySelector("#where"); box.focus(); box.value = ${JSON.stringify(text)}; box.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector(".top form").requestSubmit(); })()`);
    const lines = async () => sent.push(await page.evaluate(`[...document.querySelectorAll("#check .talk li")].map((line) => line.innerText.replace(/\\s+/g, " ")).join(" | ")`));
    await ask("codeine to Japan");
    await page.waitFor(screen("consent"), "question");
    await page.click(at("yes"));
    await page.waitFor(screen("asks"), "Japan asks back");
    assert.match(await page.text(), /^Japan's desk asks back[\s\S]*Entering the country: codeine\?[\s\S]*What share of the medicine is codeine\?[\s\S]*containing 1% or less of codeine or its salt are excluded/);
    assert.ok(!/no permit|allowed/i.test(await page.text()), "no answer before it knows");
    await page.click('[data-say="1% or less"]');
    await page.waitFor(screen("result"), "result");
    await lines();
    assert.equal(sent.at(-1), "Your AI agent Entering the country: codeine? | Japan's desk How strong is it? What share of the medicine is codeine? | Your AI agent Entering the country: codeine (1% or less)? | Japan's desk No permit needed at 1% or less");
    assert.match(await page.text(), /^Codeine to Japan: no permit needed at 1% or less/);
    await page.click(at("change"));
    await page.waitFor(screen("asks"), "asked again");
    await page.click('[data-say="more than 1%"]');
    await page.waitFor(screen("result"), "changed");
    assert.match(await page.text(), /^Codeine to Japan: needs permission first[\s\S]*Before that, its answer was: no permit needed at 1% or less[\s\S]*at least 14 days before you fly/);
  });

  await run("a detail taken from the typed words is shown before it is sent, and can be refused", async () => {
    const page = await open();
    const ask = async (text) => {
      await page.evaluate(`(() => { const box = document.querySelector("#where"); box.focus(); box.value = ${JSON.stringify(text)}; box.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector(".top form").requestSubmit(); })()`);
      await page.waitFor(`document.querySelector("#check h2")?.innerText === "Shall I ask Japan?"`, "the first question");
      assert.doesNotMatch(await page.evaluate(`document.querySelector("#sent").innerText`), /%/);
      await page.click(at("yes"));
      await page.waitFor(`document.querySelector("#check h2")?.innerText.startsWith("Shall I tell Japan")`, "the second question");
    };
    const lines = () => page.evaluate(`document.querySelectorAll("#assistant")[0].innerText`);
    await ask("Codeine 1.1% to Japan");
    assert.match(await page.text(), /^Shall I tell Japan “more than 1%”\?[\s\S]*Entering the country: codeine \(more than 1%\)\?/);
    assert.doesNotMatch(await lines(), /\(more than 1%\)/, "the model and the desk have not been told");
    await page.click(at("choose"));
    await page.waitFor(screen("asks"), "the choices");
    assert.match(await page.text(), /One press sends “Entering the country: codeine \(your answer\)\?”/);
    assert.doesNotMatch(await lines(), /\(more than 1%\)/);
    await page.click('[data-say="1% or less"]');
    await page.waitFor(screen("result"), "result");
    assert.match(await page.text(), /Your agent told it “1% or less” and nothing else/);
    await ask("Codeine 1.1% to Japan");
    await page.click(at("yes"));
    await page.waitFor(screen("result"), "result");
    assert.match(await page.text(), /^Codeine to Japan: needs permission first[\s\S]*“more than 1%” and nothing else/);
    await page.click(at("change"));
    await page.waitFor(screen("asks"), "a changed answer is theirs to pick, not taken from the typed words again");
  });

  await run("Chinese, Japanese and Thai: a question in one's own writing, a half-known word, and pictures", async () => {
    const page = await open((one) => one.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: false }));
    const type = (text) => page.evaluate(`(() => { const box = document.querySelector("#where"); box.focus(); box.value = ${JSON.stringify(text)}; box.dispatchEvent(new Event("input", { bubbles: true })); })()`);
    const enter = () => page.evaluate(`document.querySelector(".top form").requestSubmit()`);
    const menu = () => page.evaluate(`document.querySelector("#matches").innerText`);
    const told = () => page.evaluate(`document.querySelector("#found").textContent`);
    for (const [text, first, sent] of [
      ["充电宝没有3C标识，从北京飞上海可以带吗？", /^Power bank to China/, "power bank"], ["日本にコデインを持ち込めますか？", /^Codeine painkillers to Japan/, "codeine"],
      ["นำบุหรี่ไฟฟ้าเข้าสิงคโปร์ได้หรือไม่", /^Vape to Singapore/, "vape"],
    ]) {
      await type(text);
      await page.waitFor(`document.querySelector("#matches").innerText.includes("Ask its site")`, text);
      assert.match(await menu(), first);
      await enter();
      await page.waitFor(screen("consent"), text);
      assert.match(await page.evaluate(`document.querySelector("#sent").innerText`), new RegExp(`Entering the country: ${sent}\\?`));
      await page.evaluate(`[...document.querySelectorAll("#check button")].at(-1).click()`);
      await page.waitFor(screen("result"), "left alone");
    }
    // Mango juice is no mango. It is asked about, and Enter only points at the question.
    await type("芒果汁到中国");
    await page.waitFor(`document.querySelector("#matches").innerText.includes("Did you mean")`, "a question");
    assert.match(await menu(), /^Did you mean Fresh fruit or vegetables to China\?/);
    assert.match(await told(), /We found no rule about 芒果汁\./);
    await enter();
    await page.waitFor(`document.querySelector("#where").getAttribute("aria-activedescendant") === "match-0"`, "only pointed at");
    // Nothing matches: the writing comes back whole, and there are pictures.
    await type("โคมไฟลาวา");
    await page.waitFor(`!!document.querySelector('${at("pictures")}')`, "pictures");
    assert.match(await told(), /We found no rule about โคมไฟลาวา/);
    assert.doesNotMatch(await told(), /ingredient/);
    await type("ไปญี่ปุ่น โคมไฟ");
    await page.waitFor(`document.querySelector("#matches").innerText.includes("For Japan")`, "pictures for Japan");
    await page.click(at("pictures"));
    await page.waitFor(screen("photo"), "the pictures");
    assert.match(await page.text(), /^What are you taking to Japan\?[\s\S]*“โคมไฟ”[\s\S]*พาวเวอร์แบงก์\s*Power bank/);
    assert.equal(await page.evaluate(`document.querySelector("#trip [name=to]").value`), "japan", "the trip line says the same country");
    assert.ok(await page.evaluate("document.documentElement.scrollWidth <= innerWidth"));
    await page.click("[data-pick=power-bank]");
    await page.waitFor(screen("consent"), "a picture leads to the question");
    assert.match(await page.evaluate(`document.querySelector("#sent").innerText`), /Entering the country: power bank\?/);
  });

  await run("a full-size tube of toothpaste gets the airport's 100 ml rule with its sentence", async () => {
    const page = await open();
    await page.evaluate('document.querySelector("[data-bag=cabin]").click()');
    for (const text of ["full size toothpaste tube to Japan", "牙膏去日本"]) {
      await page.evaluate(`(() => { const box = document.querySelector("#where"); box.focus(); box.value = ${JSON.stringify(text)}; box.dispatchEvent(new Event("input", { bubbles: true })); })()`);
      await page.waitFor(`document.querySelector("#matches").innerText.startsWith("Toothpaste at security")`, text);
      assert.match(await page.evaluate(`document.querySelector("#found").textContent`), /How many ml.*which airport/);
      await page.evaluate(`document.querySelector(".top form").requestSubmit()`);
      await page.waitFor(`document.querySelector(".paste")`, "the rule");
      const card = await page.evaluate(`document.querySelector(".liquids").innerText`);
      assert.match(card, /Home from Tokyo\s*100 ml each[\s\S]*no current rule for Tokyo airport[\s\S]*Examples from other countries/);
      assert.doesNotMatch(card, /pastes, including toothpaste/);
      await page.evaluate(`document.querySelector(".paste summary").click()`);
      assert.match(await page.evaluate(`document.querySelector(".paste").innerText`), /Toothpaste counts as a liquid[\s\S]*GOV\.UK[\s\S]*pastes, including toothpaste[\s\S]*This still applies if the container is only part full\./);
      assert.doesNotMatch(await page.text(), /We hold nothing/);
    }
  });

  await run("peanut butter, a snow globe and breast milk: what official pages say about security", async () => {
    const page = await open((one) => one.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: false }));
    await page.evaluate('document.querySelector("[data-bag=cabin]").click()');
    const enter = async (text, first) => {
      await page.evaluate(`(() => { const box = document.querySelector("#where"); box.focus(); box.value = ${JSON.stringify(text)}; box.dispatchEvent(new Event("input", { bubbles: true })); })()`);
      await page.waitFor(`document.querySelector("#matches").innerText.startsWith(${JSON.stringify(first)})`, text);
      await page.evaluate(`document.querySelector(".top form").requestSubmit()`);
    };
    for (const [text, first, card] of [
      ["jar of peanut butter in my carry-on, flying out of Maui", "Peanut butter, jam or honey at security", /In the US: US airport security, peanut butter[\s\S]*Less than or equal to 3\.4oz\/100 ml allowed[\s\S]*Examples from other countries: the UK and Canada/],
      ["power bank 144Wh in my hand luggage or the hold?", "Power banks and spare batteries at security", /(?=[\s\S]*must be packed in carry-on bags\.)(?=[\s\S]*100-160 Wh with the approval of the operator)/],
      ["snow globe from Dublin", "Snow globe at security", /nothing on it says how much[\s\S]*Larger snow globes must be packed in checked baggage\./],
      ["pumped breast milk from Mexico to the US", "Breast milk at security", /For every other liquid:\s*From Mexico City[\s\S]*Breast milk[\s\S]*Ask the airport/],
    ]) {
      await enter(text, first);
      await page.waitFor(`document.querySelector(".paste")`, text);
      await page.evaluate(`document.querySelectorAll(".paste details").forEach(part => part.open = true)`);
      assert.match(await page.evaluate(`document.querySelector(".liquids").innerText`), card);
      assert.doesNotMatch(await page.text(), /We hold nothing/);
      assert.ok(await page.evaluate("document.documentElement.scrollWidth <= innerWidth"), text);
    }
    // A country's rule and security's rule are two answers. The first is asked for, the second stands under it.
    await enter("honey to New Zealand", "Food and drink to New Zealand");
    await page.waitFor(screen("consent"), "consent");
    await page.click(at("yes"));
    await page.waitFor(screen("result"), "result");
    await page.waitFor(`document.querySelector(".paste")`, "security sources");
    await page.evaluate(`document.querySelectorAll(".paste details").forEach(part => part.open = true)`);
    assert.match(await page.text(), /It is illegal to import most food products\.[\s\S]*Soft food counts as a liquid/);
  });

  await run("a vape with a change of planes on the way: both countries are asked, each about its own part", async () => {
    const page = await open();
    await page.evaluate(`(() => { const box = document.querySelector("#where"); box.focus(); box.value = "can i bring my vape to Japan with a transit in Doha?"; box.dispatchEvent(new Event("input", { bubbles: true })); })()`);
    await page.waitFor(`document.querySelector("#matches").innerText.startsWith("Vape to Japan, changing in Qatar")`, "the whole route");
    await page.evaluate(`document.querySelector(".top form").requestSubmit()`);
    for (const line of ["Only in the airport: vape?", "Entering the country: vape?"]) {
      await page.waitFor(`document.querySelector("#sent")?.innerText.includes(${JSON.stringify(line)})`, line);
      await page.click(at("yes"));
    }
    await page.waitFor(screen("asks"), "Japan asks about nicotine");
    await page.click('[data-say="it has nicotine"]');
    await page.waitFor(screen("result"), "result");
    assert.match(await page.text(), /You stay in the airport in Doha[\s\S]*Qatar\s*No rule confirmed/);
    // A power bank has to pass the airport it leaves from as well.
    await page.evaluate(`(() => { const box = document.querySelector("#where"); box.focus(); box.value = "two power banks from China to Tokyo"; box.dispatchEvent(new Event("input", { bubbles: true })); })()`);
    await page.waitFor(`document.querySelector("#matches").innerText.startsWith("Power bank to Japan")`, "from China");
    assert.match(await page.evaluate(`document.querySelector("#matches").innerText`), /Power bank, leaving China/);
  });

  await run("a stop that nobody explained is asked about, and never assumed", async () => {
    const page = await open();
    const found = async (text) => { await page.evaluate(`(() => { const box = document.querySelector("#where"); box.focus(); box.value = ${JSON.stringify(text)}; box.dispatchEvent(new Event("input", { bubbles: true })); })()`); await page.waitFor(`document.querySelector("#matches").innerText.includes("Singapore")`, text); return page.evaluate(`document.querySelector("#matches").innerText`); };
    for (const text of ["codeine to Australia via Singapore", "codeine to Australia via Singapore, I go through passport control"]) assert.match(await found(text), /changing in Singapore[\s\S]*entering Singapore/, text);
    await page.evaluate(`import("/js/check.js").then(({ check }) => check.ask({ items: ["codeine"], to: "australia", stop: "singapore" }))`);
    await page.waitFor(`!!document.querySelector("[name=control]")`, "the form");
    assert.deepEqual(await page.evaluate(`[document.querySelector("[name=stop]").value, document.querySelector("[name=control]").value, document.querySelector('[value="codeine"]').checked]`), ["singapore", "", true]);
  });

  await run("one medicine, two countries: what one desk asked is told to the next only when it asks too", async () => {
    const page = await open();
    await page.own();
    await page.fly("singapore", "japan");
    await page.click(`[value="cold-medicine"]`);
    await page.click(at("check"));
    await page.click(at("yes"));
    await page.waitFor(`document.querySelector("#check").innerText.includes("Shall I ask Japan?")`, "Japan");
    assert.match(await page.text(), /desk for Japan, not to the government/);
    assert.ok(!/codeine/.test(await page.evaluate(`document.querySelector("#sent").innerText`)));
    await page.click(at("yes"));
    await page.waitFor(screen("asks"), "Singapore asks");
    await page.click(at("tell"));
    assert.match(await page.text(), /Tick at least one first/);
    await page.click('[data-say="none of these"]');
    await page.click('[data-say="codeine"]');
    assert.match(await page.text(), /It will send: “Only in the airport: cold medicine \(codeine\)\?”/);
    await page.click(at("tell"));
    // Japan asks about codeine too. It was only said to Singapore, so it needs a yes for Japan. Then Japan needs the strength.
    await page.waitFor(`document.querySelector("#check h2")?.innerText.startsWith("Shall I tell Japan")`, "a yes for Japan");
    assert.match(await page.evaluate(`document.querySelector("#sent").innerText`), /Entering the country: cold medicine \(codeine or dihydrocodeine\)\?/);
    await page.click(at("yes"));
    await page.waitFor(`document.querySelector("#check").innerText.includes("What share of the medicine is codeine?") && ${screen("asks")}`, "strength");
    await page.click('[data-say="not sure"]');
    await page.waitFor(screen("result"), "result");
    assert.match(await page.text(), /Singapore\s*No approval needed in transit\s*Japan\s*Ask before you fly/);
  });

  assert.deepEqual(problems, []);
  console.log("PASS all page checks");
} catch (error) {
  console.log(`FAIL ${error.stack}`, problems);
  process.exitCode = 1;
} finally {
  await browser.stop();
  stop();
}
process.exit();
