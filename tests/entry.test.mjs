// "Do I need a visa?" with invented rules from tests/entry-example. No browser, no real page.
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { compare, fingerprint, quotesOf } from "../live/official-pages.mjs";
import { bare } from "../live/page-text.mjs";
import { buildDesk, checkCountry, readCountries, ROOT } from "../tools/build.mjs";
import { compileEntry } from "../tools/entry-rules.mjs";
import { monthsBefore } from "../traveller/js/words.js";

const folder = path.join(ROOT, "tests/entry-example");
const countries = await readCountries(undefined, folder);
const out = await mkdtemp(path.join(os.tmpdir(), "entry-"));
test.after(() => rm(out, { recursive: true, force: true }));
const NOW = Date.parse("2026-12-26T12:00:00Z");
const desks = {};
for (const name of (await readdir(folder)).filter((file) => !["schengen.json", "passports.json"].includes(file))) {
  const country = countries.find(({ desk }) => `${desk}.json` === name);
  const checks = Object.fromEntries(Object.keys(country.sources).map((key) => [key, { same: true, checkedAt: new Date(NOW).toISOString(), pageDate: "", found: quotesOf(country, key).map(([rule]) => rule) }]));
  await buildDesk({ country, checks, folder: path.join(out, country.desk) });
  desks[country.desk] = { country, checks, ...await import(path.join(out, country.desk, "js/rules-desk.js")) };
}
const ask = (desk, request, checks = desks[desk].checks, now = NOW) => desks[desk].answer(desks[desk].readRequest(request), checks, now);
const entry = (desk, codes, ...rest) => ask(desk, `Entering the country: ${codes}?`, ...rest).entry;

test("each passport gets the answer of its own list, and an unknown one is told to ask", () => {
  assert.equal(entry("japan", "passport GH").label, "Visa needed");
  assert.equal(entry("japan", "passport IE").label, "No visa for a short visit, up to 90 days");
  assert.equal(entry("italy", "passport BR").label, "No visa for a short visit, up to 90 days in any 180 days");
  assert.equal(entry("italy", "passport PL").label, "No visa for a short visit, up to 3 months", "its own file comes before the shared one");
  assert.equal(entry("united_kingdom", "passport BR").label, "Online permission needed");
  const unknown = entry("japan", "passport FJ");
  assert.equal(unknown.verdict, "ask");
  assert.equal(unknown.words, undefined);
  assert.equal(entry("singapore", "passport FJ").verdict, "free", "this desk's page has a sentence for every other passport");
  assert.equal(entry("japan", "passport JP").verdict, "ask", "its own passport");
});

test("the online permission has its own address, and no visa has none", () => {
  assert.equal(entry("united_kingdom", "passport BR").apply.url, "https://example.org/uk/online");
  assert.equal(entry("united_kingdom", "passport GH").apply.url, "https://example.org/uk/apply");
  assert.equal(entry("japan", "passport IE").apply, undefined);
  assert.equal(entry("united_kingdom", "passport GH").centres.url, "https://example.org/uk/centres");
  assert.equal(entry("united_kingdom", "passport BR").centres, undefined);
});

test("a condition is part of the answer, in the line an agent passes on too", () => {
  const said = entry("japan", "passport BR");
  assert.equal(said.label, "No visa for a short visit, up to 90 days, on one condition");
  assert.equal(said.otherwise, "Visa needed");
  assert.match(said.condition.words, /only for holders/);
  assert.ok(said.apply, "the way to a visa stays, for a passport that does not meet it");
  assert.match(desks.japan.lines(ask("japan", "Entering the country: passport BR?")), /The condition: The passport is an electronic one\. If not: visa needed\./);
  const { checks } = desks.japan;
  const kept = checks.entry_free.found.filter((name) => !name.endsWith("_if"));
  assert.equal(entry("japan", "passport BR", { ...checks, entry_free: { ...checks.entry_free, found: kept } }).verdict, "again", "without the sentence about it there is no answer");
});

test("a rule with a last day is not used after it", () => {
  assert.equal(entry("japan", "passport TH").until, "2027-07-31");
  const late = Date.parse("2027-08-01T12:00:00Z");
  const checks = Object.fromEntries(Object.entries(desks.japan.checks).map(([key, check]) => [key, { ...check, checkedAt: new Date(late).toISOString() }]));
  assert.equal(entry("japan", "passport TH", checks, late).verdict, "ask");
  assert.equal(entry("japan", "passport IE", checks, late).verdict, "free");
});

test("no visa stands only while the page says the planned permission has not begun", () => {
  const { checks } = desks.italy;
  assert.equal(entry("italy", "passport BR").more[0].title, "Not needed yet");
  assert.equal(entry("italy", "passport BR", { ...checks, entry_eu_etias: { ...checks.entry_eu_etias, found: [] } }).verdict, "again");
  assert.equal(entry("italy", "passport GH", { ...checks, entry_eu_etias: { ...checks.entry_eu_etias, found: [] } }).verdict, "visa", "it says nothing about those who need a visa");
});

test("a passport that is on no list gets our reading of the list, never a plain “no visa”", () => {
  const said = entry("singapore", "passport FJ");
  assert.equal(said.label, "Not on Singapore's visa list");
  assert.match(said.basis, /Check with them before you fly\.$/);
  assert.ok(said.apply);
  assert.match(desks.singapore.lines(ask("singapore", "Entering the country: passport FJ?")), /Not on Singapore's visa list\. Passports on that list need a visa\. Yours is not on it\. Check with them before you fly\./);
  assert.equal(entry("singapore", "passport TV").verdict, "ask", "a code that is not in the list of passports");
});

test("exceptions and other sentences go only to the passports they are for", () => {
  const titles = (desk, codes) => (entry(desk, codes).more || []).map(({ title }) => title);
  assert.deepEqual(titles("singapore", "passport IN"), ["An exception the authority names", "Before you fly"]);
  assert.deepEqual(titles("singapore", "passport GH"), ["Before you fly"]);
  assert.deepEqual(titles("united_kingdom", "passport BR"), ["An exception the authority names"]);
  assert.deepEqual(titles("italy", "passport GH"), ["What the passport needs", "How long it takes"]);
  assert.deepEqual(titles("italy", "passport BR"), ["Not needed yet"]);
  assert.match(entry("italy", "passport NR").note, /nobody knows/);
});

test("a list on a page counts only while it is the one that was read", () => {
  const country = { sources: { list: { part: { from: "Need a visa:", to: "Last updated", same: "" } } }, rules: {}, items: [] };
  const html = (list) => Buffer.from(`<p>Need a visa:</p><ul>${list.map((name) => `<li>${name}</li>`).join("")}</ul><p>Last updated 1 May 2026</p>`);
  country.sources.list.part.same = fingerprint(bare("Need a visa: Ghana India Last updated"), country.sources.list.part);
  assert.equal(compare(country, "list", html(["Ghana", "India"])).same, true);
  assert.equal(compare(country, "list", html(["Ghana", "India", "Brazil"])).same, false);
  assert.equal(compare(country, "list", Buffer.from("<p>Moved</p>")).same, false);
});

test("no passport, no word about a visa", () => {
  const result = ask("japan", "Entering the country: codeine?");
  assert.equal(result.entry, undefined);
  assert.ok(!/visa/i.test(desks.japan.lines(result)));
  assert.ok(!desks.japan.pagesFor(desks.japan.readRequest("Entering the country: codeine?")).some((key) => key.startsWith("entry")));
});

const READ = [
  ["Entering the country: passport GH, living in IE, codeine, vape?", "GH", "IE", ["codeine", "vape"], []],
  ["Entering the country: passport GH?", "GH", "", [], []],
  ["Do I need a visa for Japan with a Ghana passport?", "GH", "", [], []],
  ["I have a passport from Brazil and I live in Ireland. Can I bring codeine to Japan?", "BR", "IE", ["codeine"], []],
  ["Entering the country: Indian passport, codeine?", "", "", ["codeine"], ["indian"]],
  ["Entering the country: passport from South Korea, codeine?", "KR", "", ["codeine"], []],
  ["Entering the country: codeine, passport gh?", "", "", ["codeine"], ["gh"]],
];
for (const [request, passport, home, items, unknown] of READ) test(`read: ${request}`, () => {
  const got = desks.japan.readRequest(request);
  assert.deepEqual([got.passport, got.home, got.items.toSorted(), got.unknown], [passport, home, items, unknown]);
});

test("a visa question without a passport asks for it and guesses nothing", async () => {
  const action = desks.japan.checkItemsAction(async () => { throw new Error("no page is opened"); });
  const { say, answers } = await action.execute({ request: "Entering the country: visa?", visit: "Entering the country" });
  assert.match(say, /^Which passport\?/);
  assert.deepEqual(answers, []);
});

test("in the airport only, the desk says it holds no rule", () => {
  const { entry: said } = ask("japan", "Only in the airport: passport GH, codeine?");
  assert.equal(said.verdict, "ask");
  assert.match(said.note, /Ask the airline/);
});

test("a sentence that has gone, changed or grown old is not shown", () => {
  const { checks } = desks.japan;
  for (const [change, note] of [[{ found: [] }, /no longer on the page/], [{ same: false }, /has changed/], [{ checkedAt: "2026-11-01T00:00:00Z" }, /more than 30 days old/]]) {
    const said = entry("japan", "passport GH", { ...checks, entry_need: { ...checks.entry_need, ...change } });
    assert.equal(said.label, "Check again before you fly");
    assert.match(said.note, note);
    assert.equal(said.words, undefined);
    assert.ok(said.apply, "the way to the visa office stays");
  }
});

test("for Schengen the months and days come from the rule, with its sentence", () => {
  const said = entry("italy", "passport GH");
  assert.deepEqual([said.window.months, said.window.days], [6, 15]);
  assert.ok(said.window.words && said.tip.words);
  assert.equal(entry("italy", "passport BR").window, undefined);
  assert.deepEqual([entry("united_kingdom", "passport GH").window.months, entry("united_kingdom", "passport GH").window.days], [3, undefined]);
});

test("the day some months earlier", () => {
  assert.equal(monthsBefore("2027-03-10", 6), "2026-09-10");
  assert.equal(monthsBefore("2027-08-31", 6), "2027-02-28");
  assert.equal(monthsBefore("2028-08-31", 6), "2028-02-29");
});

test("no answer says that somebody can go in", async () => {
  const words = await Promise.all(["desk-kit/js/entry.js", "traveller/js/visa.js", "traveller/js/route-line.js"].map((file) => readFile(path.join(ROOT, file), "utf8")));
  assert.ok(!/you (can|may) (enter|go in)|allowed to enter|approved|guarantee/i.test(words.join("\n")));
  for (const { country, lines } of Object.values(desks)) assert.match(lines(ask(country.desk, "Entering the country: passport GH?")), /For tourism, with an ordinary passport\. .*The border officer decides\./);
});

test("visa rules that leave something open are refused", () => {
  const broken = (change) => { const country = structuredClone(desks.italy.country); change(country.entry); return () => checkCountry(country); };
  assert.throws(broken((e) => { delete Object.values(e.rules)[0].words; }), /needs the authority's words/);
  assert.throws(broken((e) => { Object.values(e.rules)[0].onlyIf = "Something."; }), /has a condition/);
  assert.throws(broken((e) => { delete e.apply; }), /where to apply/);
  assert.throws(broken((e) => { e.passports.IT = "visa"; }), /own passport/);
  assert.throws(broken((e) => { delete e.parts[e.window].words; }), /needs the authority's words/);
  const twice = { desk: "x", home: ["XX"], sources: { a: {} }, groups: [{ answer: "visa_needed", source: "a", words: "w", passports: ["GH", "GH"] }] };
  assert.throws(() => compileEntry(twice), /in two groups/);
  assert.throws(() => compileEntry({ ...twice, uses: "nowhere" }), /no file called/);
  assert.throws(() => compileEntry({ ...twice, groups: [{ answer: "sure", source: "a", words: "w", passports: [] }] }), /is no answer/);
});
