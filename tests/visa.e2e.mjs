// "From ... to ... with a ... passport": the visa question on the real page, in Chrome, with
// made-up official pages. The travellers are invented.
//   node tools/build.mjs && node tests/visa.e2e.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { readCountries, ROOT } from "../tools/build.mjs";
import { at, screen, stand } from "./stand.mjs";

const AXE = await readFile(path.join(ROOT, "tests/axe/axe.min.js"), "utf8");
const asked = [];
const books = (await readCountries()).filter(({ entry }) => entry);
/** A desk and a passport with this answer, taken from the rules, so new rules need no new test. */
function pick(verdict, test = () => true) {
  for (const { desk, entry } of books) for (const [passport, key] of Object.entries(entry.passports)) if (entry.rules[key].verdict === verdict && test({ desk, entry, rule: entry.rules[key] })) return { desk, passport };
  throw new Error(`No desk has ${verdict}`);
}
const { open, problems, stop, sites } = await stand({ onRequest: (pathname) => asked.push(pathname) });
async function run(name, check) { asked.length = 0; await check(); console.log(`PASS ${name}`); }
const ready = async (page) => { await page.waitFor(`document.querySelector("#trip [name=to]").options.length > 5`, "the line"); page.set = (name, value) => page.evaluate(`(() => { const box = document.querySelector("[name=${name}]"); box.value = "${value}"; box.dispatchEvent(new Event("change", { bubbles: true })); })()`); return page; };
const words = (page) => page.evaluate(`document.querySelector("#sent").innerText.trim()`);
const passes = async (page, name) => {
  if (await page.evaluate("typeof axe") !== "object") await page.evaluate(`${AXE};0`);
  const found = await page.evaluate(`axe.run(document, { resultTypes: ["violations"] }).then((all) => all.violations.map((one) => one.id + ": " + one.nodes.slice(0, 3).map((node) => node.target.join(" ")).join(" / ")))`);
  assert.deepEqual(found, [], name);
};
/** Nothing about the traveller in an address, a request to any server, or anything the browser stores. */
async function nothingLeft(page, codes) {
  const kept = await page.evaluate(`JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href, document.cookie, history.length])`);
  const sent = page.requests.map(({ url, postData }) => `${url} ${postData}`).join("\n");
  for (const word of codes) for (const [where, text] of [["the browser's storage or address", kept], ["a request", sent]]) assert.ok(!text.includes(word), `${word} is in ${where}`);
}

try {
  await run("the visa question with the keyboard alone, and nothing kept or sent beyond the words on the card", async () => {
    const { desk, passport } = pick("visa", ({ entry, rule }) => entry.parts[entry.window]?.days === 15 && !rule.list && !rule.possible);
    const page = await ready(await open());
    await page.tabTo(/^From$/);
    await page.press("Tab");
    assert.match(await page.focused(), /^To$/i);
    await page.set("to", desk);
    await page.press("Tab");
    assert.equal(await page.focused(), "Passport");
    await page.set("passport", passport);
    await passes(page, "the line");
    assert.equal(await page.evaluate(`document.body.dataset.screen`), "question", "a choice in a list moves nothing");
    await page.press("Tab");
    assert.match(await page.focused(), /^I live in/);
    await page.set("home", "IE");
    await page.tabTo(/^Check visa$/, 3);
    await page.press("Enter");
    await page.waitFor(screen("consent"), "the question");
    assert.equal(await words(page), `Entering the country: passport ${passport}?`);
    assert.match(await page.text(), new RegExp(`${passport} is .+`));
    assert.doesNotMatch(await page.text(), /living in IE|IE is Ireland|Not your name or passport/);
    assert.ok((await page.text(".disclosure")).includes(`passport ${passport}`));
    assert.ok(!page.requests.some(({ url }) => url.startsWith(sites[desk])), "nothing is sent before yes");
    await passes(page, "the consent card");
    await page.click(at("yes"));
    await page.waitFor(screen("result"), "the answer");
    assert.match(await page.focused(), /: visa needed$/);
    const text = await page.text();
    assert.match(text, /A residence permit from Ireland/);
    assert.match(text, /For tourism, with an ordinary passport\.[\s\S]*Where to apply[\s\S]*Slots are only shown on the official booking page\.[\s\S]*The border officer decides who comes in\./);
    assert.ok(!/ban found|not allowed|allowed/i.test(text), "no word about a bag that was not packed");
    await page.set("arrival", "2099-08-31");
    assert.match(await page.text(), /You can apply from 28 February 2099\. The last day is 16 August 2099\./);
    await page.set("arrival", new Date(Date.now() + 86400000).toISOString().slice(0, 10));
    assert.match(await page.text(), /The last day to apply was/);
    await passes(page, "the answer");
    await nothingLeft(page, [`passport ${passport}`, "living in", "2099-08-31"]);
    await page.evaluate(`document.querySelector("#check .buttons .plain").click()`);
    await page.waitFor(`document.body.dataset.screen === "opening" && document.querySelector("#trip [name=to]")?.options.length > 5 && !document.querySelector("[name=passport]").value && !!document.querySelector("#ns-msgs")`, "a page that forgot");
    assert.equal(await page.evaluate(`document.querySelector("[name=home]").value + document.querySelector("#ns-msgs").innerText.includes("passport")`), "false");
  });

  await run("the bag and the passport in one question, and a transit desk that is never told", async () => {
    const { desk, passport } = pick("visa");
    const other = books.find((book) => book.desk !== desk).desk;
    const page = await ready(await open());
    await page.set("to", desk);
    await page.set("passport", passport);
    await page.evaluate(`document.querySelector("#where").click()`);
    await page.click(at("own-trip"));
    await page.set("stop", other); await page.set("control", "transit");
    await page.click('[value="paracetamol"]');
    await page.click(at("check"));
    await page.waitFor(screen("consent"), "the first question");
    assert.equal(await words(page), "Only in the airport: paracetamol?");
    await page.click(at("yes"));
    await page.waitFor(`document.querySelector("#sent")?.innerText.includes("Entering")`, "the second question");
    assert.equal(await words(page), `Entering the country: passport ${passport}, paracetamol?`);
    await page.click(at("yes"));
    await page.waitFor(screen("result"), "the result");
    assert.equal(await page.evaluate(`document.querySelectorAll("#check .visa").length`), 1);
    assert.ok(await page.evaluate(`document.querySelector(".visa").compareDocumentPosition(document.querySelector("#check .route, #check > h2")) & 4`), "the visa answer is above the bag");
    await page.click(at("save"));
    await page.waitFor(`location.pathname.endsWith("saved.html") && !!document.querySelector("#check h1")`, "the saved page");
    assert.ok(!/visa|passport/i.test(await page.text("#check")));
    assert.ok(!new RegExp(`passport|"${passport}"`).test(await page.evaluate(`localStorage["bag-result-1"]`)), "the saved copy holds no passport");
  });

  await run("a night in the city asks that country about the passport too", async () => {
    const [first, second] = books;
    const page = await ready(await open());
    await page.set("to", second.desk);
    await page.set("passport", "FJ");
    await page.evaluate(`document.querySelector("#where").click()`);
    await page.click(at("own-trip"));
    await page.set("stop", first.desk); await page.set("control", "transit");
    await page.click('[value="paracetamol"]');
    await page.click(at("check"));
    await page.click(at("yes"));
    await page.waitFor(`document.querySelector("#sent")?.innerText.includes("Entering")`, "the second question");
    await page.click(at("yes"));
    await page.click(at("cancelled"));
    await page.waitFor(screen("consent"), "the stop is asked again");
    assert.equal(await words(page), "Entering the country: passport FJ, paracetamol?");
  });

  await run("without a passport nothing about a visa is asked or said, and the example never takes it", async () => {
    const page = await ready(await open());
    await page.set("passport", "BR");
    await page.click(at("pick-paracetamol"));
    await page.waitFor(screen("consent"), "the example's question");
    assert.ok(!/passport|BR/.test(await words(page)));
    await page.evaluate(`location.reload()`);
    await new Promise((resolve) => setTimeout(resolve, 500));
    await page.waitFor(`document.querySelector("#assistant-status")?.textContent === "Scripted"`, "the page");
    await page.click(".explore"); await page.click('[data-testid="game"]');
    await ready(page);
    await page.evaluate(`document.querySelector("#where").click()`);
    await page.click(at("own-trip"));
    await page.set("to", "japan");
    await page.click('[value="paracetamol"]');
    await page.click(at("check"));
    await page.waitFor(screen("consent"), "the question");
    assert.equal(await words(page), "Entering the country: paracetamol?");
    await page.click(at("yes"));
    await page.waitFor(screen("result"), "the result");
    assert.ok(!/visa|passport/i.test(await page.text()));
  });

  await run("no visa and an unknown passport: no green, no “you can enter”, and never a guess", async () => {
    const { desk, passport } = pick("free", ({ rule }) => !rule.onlyIf && !rule.list && !rule.until);
    const page = await ready(await open({ width: 390, height: 844 }));
    const answer = async (code, to = desk) => { await page.set("to", to); await page.set("passport", code); await page.click(at("visa")); await page.click(at("yes")); await page.waitFor(`${screen("result")} && document.querySelector(".visa .who").textContent.includes(document.querySelector("[name=passport]").selectedOptions[0].textContent)`, code); return page.text(); };
    const text = await answer(passport);
    assert.match(text, /no visa for a short visit/);
    assert.ok(!/Where to apply|Slots|can enter|welcome/i.test(text));
    assert.equal(await page.evaluate(`document.documentElement.scrollWidth <= innerWidth`), true);
    const ask = pick("ask");
    assert.match(await answer(ask.passport, ask.desk), /: not confirmed, so ask[\s\S]*What to ask[\s\S]*Does an ordinary passport from [\s\S]*Ask here/);
  });

  const only = (name, test, check, verdict = "free") => run(name, async () => {
    const found = pick(verdict, test);
    const page = await ready(await open({ width: 390, height: 844 }));
    await page.set("to", found.desk);
    await page.set("passport", found.passport);
    await page.click(at("visa"));
    await page.click(at("yes"));
    await page.waitFor(screen("result"), "the answer");
    assert.equal(await page.evaluate(`document.documentElement.scrollWidth <= innerWidth`), true);
    await passes(page, name);
    await check(page, await page.text(), found);
  });
  await only("a condition stands above the sentence", ({ rule }) => rule.onlyIf && rule.condition, async (page, text) => assert.match(text, /, on one condition[\s\S]*The condition[\s\S]*If not: visa needed\.[\s\S]*(We last checked|Saved check)/i));
  await only("a passport on no list is sent to the authority, not told “no visa”", ({ rule }) => rule.list, async (page, text) => {
    assert.match(text, /Not on .+'s .*list[\s\S]*Check with them before you fly\.[\s\S]*Check here/i);
    assert.ok(!/no visa for a short visit/i.test(text));
  });
  await only("a rule with a last day looks at the day of arrival, on this device", ({ rule }) => rule.until && !rule.onlyIf, async (page) => {
    await page.set("arrival", "2099-01-01");
    assert.match(await page.text(), /You arrive after it ends, so do not use this answer\. Ask first\./);
    await nothingLeft(page, ["2099-01-01"]);
  });
  await only("an online permission has its name and its official address", ({ rule }) => !rule.onlyIf, async (page, text) => assert.match(text, /: online permission needed[\s\S]*It is called [\s\S]*Where to ask for it/), "online");

  await run("a visa question typed in the search field", async () => {
    const page = await ready(await open());
    const type = async (text) => { await page.evaluate(`(() => { const box = document.querySelector("#where"); box.focus(); box.value = ${JSON.stringify(text)}; box.dispatchEvent(new Event("input", { bubbles: true })); })()`); await page.waitFor(`document.querySelectorAll("#matches li").length > 0`, text); return page.evaluate(`document.querySelector("#matches li").innerText.replace(/\\s+/g, " ")`); };
    assert.equal(await type("Do I need a visa for Japan?"), "Do I need a visa for Japan? Choose your passport");
    await page.press("Enter");
    assert.equal(await page.focused(), "Passport");
    assert.equal(await page.evaluate(`document.querySelector("[name=to]").value`), "japan");
    assert.equal(await type("visa for Italy, Ghana passport, I live in Ireland"), "Do I need a visa for Italy? Ghana passport");
    await page.press("Enter");
    await page.waitFor(screen("consent"), "the question");
    assert.equal(await words(page), "Entering the country: passport GH?");
  });

  assert.deepEqual(problems, []);
  console.log("PASS all visa checks");
} catch (error) {
  console.log("FAIL", error, problems);
  process.exitCode = 1;
} finally {
  await stop();
}
process.exit();
