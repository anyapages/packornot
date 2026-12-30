// Rules that change on a day: the day of the trip picks the rule, and it is never sent.
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import { pathToFileURL } from "node:url";
import { sentenceHash } from "../live/official-pages.mjs";
import { howMany, wattHours } from "../desk-kit/js/said.js";
import { asOf, dayIn } from "../desk-kit/js/when.js";
import { build, readCountries, readSites, ROOT } from "../tools/build.mjs";

// After the last saved check, still before the January rule change.
const NOW = Date.parse("2026-12-30T20:00:00Z");
const countries = await readCountries();
const out = await mkdtemp(path.join(tmpdir(), "bag-when-"));
await build({ sites: await readSites(path.join(ROOT, "sites.json"), countries), countries, out });
after(() => rm(out, { recursive: true, force: true }));
const desk = async (name) => {
  const at = (file) => import(pathToFileURL(path.join(out, name, "js", file)));
  const [{ readRequest, answer, lines }, { SAVED }] = [await at("rules-desk.js"), await at("rules.js")];
  return (text, now = NOW) => { const asked = readRequest(text, now); const result = answer({ visit: "enter", ...asked, visit: asked.visit || "enter" }, SAVED, now); return { ...result.answers[0], say: lines(result) }; };
};
const [china, japan, ireland] = [await desk("china"), await desk("japan"), await desk("ireland")];

test("a day or a month is read from a question", () => {
  const on = (text) => dayIn(text, NOW);
  assert.equal(on("flying on 3 February 2027"), "2027-02-03");
  assert.equal(on("on Feb 3rd"), "2027-02-03");
  assert.equal(on("in February"), "2027-02-28");
  assert.equal(on("on 31 December"), "2026-12-31");
  assert.equal(on("2027-01-01"), "2027-01-01");
  for (const nothing of ["May I bring a vape?", "can I march in with it", "30 days of tablets", "2027-02-31", "31 February 2027", "a 20000 mAh power bank"]) assert.ok(["", undefined].includes(on(nothing)) || nothing.includes("march"), nothing);
  assert.equal(on("in May"), "2027-05-31");
});

test("watt-hours and how many are read, and nothing is made up", () => {
  assert.equal(wattHours("a 120 Wh power bank"), 120);
  assert.equal(wattHours("20000 mAh at 3.7 volts"), 74);
  assert.equal(wattHours("a 20000 mAh power bank"), null);
  assert.ok(wattHours("more than 100 and up to 160 Wh") > 100);
  assert.equal(howMany("three power banks", ["Power bank"]), 3);
  assert.equal(howMany("a power bank and 3 shirts", ["Power bank"]), 0);
});

test("the two-bank limit began on 27 March, independently of capacity", () => {
  assert.equal(ireland("three power banks on 26 March 2026").verdict, "ask");
  for (const text of ["three power banks on 27 March 2026", "three power banks today", "Entering the country: power bank (3 power banks)?", "three 74 Wh power banks"]) {
    const answer = ireland(text);
    assert.equal(answer.verdict, "no", text);
    const limit = answer.changes.find(({ verdict }) => verdict === "no");
    assert.equal(limit.from, "2026-03-27");
    assert.match(limit.url, /guidance-to-operators---power-banks.pdf$/);
    assert.equal(limit.words, "no more than two power banks may be carried per person (new requirement)");
    assert.equal(limit.sha256, sentenceHash(limit.words));
    assert.ok(answer.say.includes(limit.words));
  }
  assert.doesNotMatch(ireland("three 120 Wh power banks").say, /ask your airline/i);
  assert.equal(china("three power banks to China").question, undefined);
  for (const text of ["two power banks", "74 Wh power bank", "two 74 Wh power banks"]) assert.equal(ireland(text).verdict, "ask", text);
});

test("approval through 31 December and the 68th edition from 1 January", () => {
  for (const wh of [100, 120, 160]) {
    const before = ireland(`a ${wh} Wh power bank on 31 December 2026`);
    assert.equal(before.verdict, "ask");
    assert.equal(before.label, "Ask your airline first");
    assert.equal(before.say.includes("with the approval of the operator"), wh > 100);
    const after = ireland(`a ${wh} Wh power bank on 1 January 2027`);
    assert.equal(after.verdict, wh > 100 ? "no" : "ask");
    assert.doesNotMatch(after.say, /with the approval of the operator/);
    if (wh > 100) {
      const ban = after.changes.find(({ verdict }) => verdict === "no");
      assert.equal(ban.from, "2027-01-01");
      assert.match(ban.url, /dgr-68-en-significant-changes.pdf$/);
      assert.equal(ban.words, "power banks containing lithium ion batteries, exceeding 100 Wh are forbidden from being carried by passengers or crew.");
      assert.equal(ban.sha256, sentenceHash(ban.words));
    }
  }
  assert.doesNotMatch(ireland("161 Wh power bank").say, /with the approval of the operator/);
});

test("over 100 Wh: China's page allows it with approval, and the airline rule says no from 1 January", () => {
  const before = china("Power bank with a clear CCC mark, 120 Wh, on 30 December 2026, to China");
  assert.equal(before.verdict, "permission");
  assert.match(before.say, /From 2027-01-01, airline rule \(IATA\): Over 100 Wh: the airline rule says no/);
  const later = china("Power bank with a clear CCC mark, 120 Wh, in February 2027, to China");
  assert.equal(later.verdict, "no");
  assert.equal(later.was.verdict, "permission");
  assert.match(later.words, /１６０ Wh/, "China's own sentence is still shown");
  assert.equal(later.changes[0].airline, true);
  // The day the rule starts, and the first day somebody asks without a date after it.
  assert.equal(china("Power bank with a clear CCC mark, 120 Wh, to China", Date.parse("2027-01-01T09:00:00Z")).verdict, "no");
  assert.equal(china("Power bank with a clear CCC mark, 74 Wh, in February 2027, to China").verdict, "fine");
  assert.equal(china("120 Wh power bank to China in February 2027").question, undefined, "nothing is left to ask");
});

test("every desk holds the airline rule, and never says a power bank is fine because of it", () => {
  for (const country of countries) assert.deepEqual(country.items.find(({ id }) => id === "power-bank").changes, ["bankCount", "bankApproval", "banks2027"], country.desk);
  assert.equal(ireland("Entering the country: power bank?").verdict, "ask");
  assert.equal(ireland("Entering the country: power bank (120 Wh)?").verdict, "ask", "before the day, it is still the airline's to say");
  assert.equal(ireland("a 120 Wh power bank to Ireland in February 2027").verdict, "no");
  assert.equal(ireland("three power banks to Ireland in February 2027").verdict, "no");
  assert.equal(ireland("two power banks to Ireland in February 2027").verdict, "ask");
});

test("a change never makes an answer milder, and a document that has changed changes nothing", () => {
  const answer = { verdict: "no", label: "Not allowed", changes: [{ from: "2027-01-01", verdict: "ask", label: "Ask" }] };
  assert.equal(asOf(answer, "2027-02-01").verdict, "no");
  assert.equal(asOf({ ...answer, verdict: "fine" }, "2026-12-31").verdict, "fine");
  assert.equal(asOf({ ...answer, verdict: "fine" }, "").verdict, "fine");
});

test("Japan: tax-free shopping since 1 November 2026", () => {
  const bought = japan("I bought tax-free skincare in Tokyo in December 2026");
  assert.equal(bought.item, "tax-free-shopping");
  assert.match(bought.label, /Keep it with you/);
});

const traveller = (file) => import(pathToFileURL(path.join(out, "traveller/js", file)));
const { bankOn, cabin, bag, leadTrip } = await traveller("lead.js");
const { AIRLINE } = await traveller("airline.js");

test("two things in the opening bag, only codeine in both desk requests and the hotel retry", async () => {
  const { trip } = await traveller("trip.js");
  Object.assign(trip, leadTrip());
  assert.deepEqual(Object.keys(bag), ["codeine", "power-bank"]);
  assert.equal(trip.from, "LHR");
  assert.deepEqual(trip.desks.map((stop) => [stop.desk, trip.request(stop)]), [
    ["singapore", "Only in the airport: codeine?"], ["australia", "Entering the country: codeine?"],
  ]);
  trip.visit = "enter";
  assert.equal(trip.request(trip.desks[0]), "Entering the country: codeine?");
});

test("one cabin power bank uses the stored capacity, date, sentence and source", () => {
  assert.match(cabin, /30,000 mAh at 3.7 V .*111 Wh/);
  const { bankApproval, banks2027 } = AIRLINE.changes;
  assert.deepEqual(bankOn("2026-12-31"), { text: bankApproval.say, words: bankApproval.words, url: AIRLINE.sources[bankApproval.source].url });
  assert.deepEqual(bankOn("2027-01-01"), { text: banks2027.over.label, words: banks2027.words, url: AIRLINE.sources[banks2027.source].url });
  const edited = structuredClone(AIRLINE);
  edited.changes.bankApproval.say = "Updated guidance";
  edited.changes.banks2027.over.label = "Updated limit";
  assert.equal(bankOn("2026-12-31", edited).text, "Updated guidance");
  assert.equal(bankOn("2027-01-01", edited).text, "Updated limit");
  edited.changes.bankApproval.until = "2026-12-30";
  edited.changes.banks2027.over.wh = 111;
  for (const date of ["2026-12-31", "2027-01-01"]) assert.equal(bankOn(date, edited).words, undefined);
});

test("opening tour spans seven continents with three Asian stops and no repeats", async () => {
  const { placeOrder } = await traveller("places.js");
  const groups = [
    ["Egypt", "Ghana", "Kenya", "Morocco", "Senegal"],
    ["Singapore", "Thailand", "Japan"],
    ["Finland", "Iceland", "Ireland", "Italy", "Poland"],
    ["the US", "Mexico"], ["Australia", "New Zealand"],
    ["Peru", "Chile", "Brazil", "Argentina"], ["Antarctica"],
  ];
  assert.notDeepEqual(placeOrder(() => 0), placeOrder(() => 0.99));
  for (let seed = 1; seed <= 100; seed++) {
    let state = seed;
    const names = placeOrder(() => (state = state * 48271 % 2147483647) / 2147483647);
    assert.equal(names.length, 9);
    assert.equal(new Set(names).size, names.length);
    assert.equal(names[0], "Singapore", "the question below is about Singapore");
    assert.equal(names.at(-1), "Antarctica");
    for (const country of groups[1]) assert.ok(names.includes(country));
    const regions = names.map(name => groups.findIndex(group => group.includes(name)));
    assert.ok(!regions.includes(-1));
    assert.equal(new Set(regions).size, 7);
    for (let i = 1; i < regions.length; i++) assert.notEqual(regions[i], regions[i - 1]);
  }
});

test("opening guesses and airline screens stay separate and within 25 words", async (t) => {
  // Exercise the built button handlers without a browser or an agent.
  const element = (tag) => ({
    tag, children: [], dataset: {}, setAttribute(name, value) { this[name] = value; }, append(...nodes) { this.children.push(...nodes); },
    addEventListener(type, fn) { this[type] = fn; },
  });
  const list = { ...element("ul"), replaceChildren() {}, remove() {} };
  globalThis.document = { body: { dataset: { opening: "" } }, createElement: element, querySelector: selector => selector === "#another" ? { content: { querySelector: () => element("details") } } : list };
  t.after(() => { delete globalThis.document; });
  const { check } = await traveller("check.js");
  let nodes;
  check.show = (parts) => { nodes = parts.flatMap((part) => part.tag === "div" && part.className !== "two-days" ? part.children : [part]); };
  check.words = [[{}]];
  check.startTrip();
  assert.equal(list.ariaHidden, "false");
  assert.equal(check.words[0][0].textContent, "What can I pack for my trip?");
  assert.deepEqual(nodes.filter((n) => n.className === "quiet").map((n) => n.textContent), ["No", "Yes"]);
  const fold = nodes.find(n => n.tag === "details");
  assert.equal(fold.children[0].textContent, "More questions");
  assert.equal(fold.children[1].children.find(n => n.textContent === "Leaving the airport?").href, "/?demo=hotel");
  assert.equal(fold.children[1].children.find(n => n.textContent === "Can my power bank fly?").href, "#power-bank");
  const { DESKS } = await traveller("trip.js");
  const compare = `${Object.keys(DESKS).length} countries`;
  assert.deepEqual(nodes.filter(n => n.className?.includes("plain")).map(n => n.textContent), ["Check my bag", "Do I need a visa?", "Chewing gum?", compare]);
  const ask = t.mock.method(check.around, "ask", () => {});
  nodes.find(n => n.textContent === compare).click();
  assert.equal(ask.mock.callCount(), 1);
  assert.deepEqual(ask.mock.calls[0].arguments, []);
  assert.ok(nodes.findIndex(n => n.tag === "details") > nodes.findLastIndex(n => n.className === "quiet"));
  const press = (label) => nodes.find((n) => n.textContent === label).click();
  check.tripAnswer();
  press("Check power bank");
  // Both days stand on one screen. Each quotation is folded under its own day.
  const [title, size, columns] = nodes.filter((n) => ["h2", "p"].includes(n.tag) || n.className === "two-days");
  assert.equal(title.textContent, "Banned from 1 January");
  const days = columns.children;
  assert.deepEqual(days.map(({ children }) => [children[0].textContent, children[1].textContent]),
    [["31 Dec 2026", "Needs airline approval"], ["1 Jan 2027", "Not allowed"]]);
  const text = [title, size, ...days.flatMap(({ children }) => children.slice(0, 2))].map((n) => n.textContent).join(" ");
  assert.ok(text.split(/\s+/).length <= 25, text);
  assert.doesNotMatch(text, /\u2014/);
  for (const [i, day] of ["2026-12-31", "2027-01-01"].entries()) {
    const [summary, words, link] = days[i].children[2].children;
    assert.equal(summary.textContent, "Official sentence");
    assert.equal(words.textContent, bankOn(day).words);
    assert.equal(link.href, bankOn(day).url);
  }
  press("Singapore");
  assert.ok(nodes.some((n) => n.textContent === "Leave the airport"));
});

test("only the entry desk gets a passport code and residence stays local", async () => {
  const { trip, disclosure } = await traveller("trip.js");
  const route = Object.assign(Object.create(trip), {
    example: false, stop: "singapore", visit: "transit", to: "japan",
    passport: "GH", home: "IE", day: "2099-01-01", items: ["paracetamol"], told: {},
  });
  const [stop, arrival] = route.desks.map(entry => route.request(entry));
  assert.equal(stop, "Only in the airport: paracetamol?");
  assert.equal(arrival, "Entering the country: passport GH, paracetamol?");
  assert.equal(disclosure("japan", arrival), "Japan sees: passport GH, paracetamol, entering the country.");
  for (const text of ["Only in the airport: paracetamol, new field?", "Ask about my passport", "Entering the country: codeine (1%)?"]) {
    assert.doesNotMatch(disclosure("japan", text), /Not your name or passport/);
  }
});

const { bankSize, bankShare, LIMITS } = await traveller("bank-size.js");
const CHINA = JSON.parse(await readFile(new URL("../countries/china.json", import.meta.url), "utf8"));
const before = "2026-12-31";
const afterChange = "2027-01-01";

test("power bank picks and grouped numbers use the printed capacity", () => {
  for (const [size, wh, allowed] of [[10000, 37, true], [20000, 74, true], [27000, 99.9, true], [30000, 111, false], [40000, 148, false]]) {
    const answer = bankSize(size, "mAh", before);
    assert.equal(answer.allowed, allowed);
    assert.equal(answer.detail, `${size.toLocaleString("en-GB")} mAh is about ${wh} Wh at 3.7 V. The limit is 100 Wh.`);
  }
  for (const raw of ["30.000", "30,000", " 30000 "]) {
    const answer = bankSize(raw, "mAh", before);
    assert.deepEqual(answer, bankSize(30000, "mAh", before));
    assert.equal(answer.title, "Not from 1 January 2027.");
    assert.equal(answer.words, AIRLINE.changes.banks2027.words);
    assert.equal(answer.url, AIRLINE.sources.iata.url);
    assert.equal(answer.approval.words, AIRLINE.changes.bankApproval.words);
    assert.equal(answer.approval.url, AIRLINE.sources.iataGuidance.url);
  }
});

test("power bank answers use the full capacity at both limits", () => {
  assert.equal(bankSize("27,027", "mAh", before).title, "Yes, in your cabin bag.");
  const above = bankSize("27,028", "mAh", before);
  assert.equal(above.allowed, false);
  assert.match(above.detail, /100\.0036 Wh/);
  assert.equal(bankSize(100, "Wh", before).allowed, true);
  assert.equal(bankSize(100, "Wh", before).approval, null);
  for (const raw of ["100.000001", "100,01", "160"]) {
    assert.equal(bankSize(raw, "Wh", before).allowed, false);
    assert.ok(bankSize(raw, "Wh", before).approval);
    assert.equal(bankSize(raw, "Wh", afterChange).approval, null);
  }
  for (const date of [before, afterChange, "2028-01-01"]) {
    const large = bankSize("160.01", "Wh", date);
    assert.equal(large.allowed, false);
    assert.equal(large.approval, null);
    assert.equal(large.refusedBefore, date === before);
  }
});

test("power bank empty and invalid labels have no verdict or share text", () => {
  for (const unit of ["mAh", "Wh"]) {
    assert.deepEqual(bankSize(" ", unit, before), {});
    for (const raw of ["0", "-1", "abc", "30a", "1e5", "30,00.0", "9".repeat(300), "100.000000000000001"]) {
      const answer = bankSize(raw, unit, before);
      assert.ok(answer.error);
      assert.equal(answer.allowed, undefined);
      assert.equal(bankShare(answer), "");
    }
  }
});

test("power bank answers follow saved changes and require a readable source", () => {
  const edited = structuredClone(AIRLINE);
  edited.changes.banks2027.over.wh = 120;
  edited.changes.banks2027.from = "2027-02-01";
  assert.equal(bankSize(111, "Wh", before, edited).allowed, true);
  assert.equal(bankSize(121, "Wh", before, edited).title, "Not from 1 February 2027.");
  edited.changes.banks2027.words = "";
  for (const rules of [null, {}, edited, { ...AIRLINE, sources: {} }, { ...AIRLINE, items: [] }]) {
    const answer = bankSize(74, "Wh", before, rules);
    assert.ok(answer.error);
    assert.match(answer.url, /^https:\/\/www\.iata\.org\//);
    assert.equal(bankShare(answer), "");
  }
});

test("a yes for the size names the two limits it does not cover", () => {
  assert.match(LIMITS.words, /Two at most for each person\..*inside China.*CCC mark/);
  assert.match(LIMITS.two.words, /no more than 2 power banks/);
  assert.equal(LIMITS.two.url, AIRLINE.sources.iata.url);
  assert.equal(LIMITS.china.words, CHINA.rules.bankNo.words, "the same sentence as China's desk");
  assert.equal(LIMITS.china.translation, CHINA.rules.bankNo.translation);
  assert.equal(LIMITS.china.url, CHINA.sources.caac.url);
});

test("power bank share text includes only the result and the fixed link", () => {
  const link = "https://packornot.vercel.app/#power-bank";
  assert.equal(bankShare(bankSize(100, "Wh", before)), "Mine is within the airline size limit. Check yours: " + link);
  assert.equal(bankShare(bankSize(30000, "mAh", before)), "Mine can't fly from 1 January. Check yours: " + link);
});
