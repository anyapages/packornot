// The live rule check, against stand-in pages: changed, down, slow, refused, and shared.
//   node --test tests/*.test.mjs
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { KEEP_MS, liveCheck, OfficialPages } from "../live/official-pages.mjs";
import { isoDay } from "../live/page-text.mjs";
import { allowed } from "../live/robots.mjs";
import { travellerLive } from "../live/traveller.mjs";
import { weather } from "../live/weather.mjs";
import { build, readCountries, readLiquids, readSites, ROOT } from "../tools/build.mjs";
import { madeUpPages } from "./pages.mjs";

const out = await mkdtemp(path.join(os.tmpdir(), "bag-"));
const sites = await readSites();
await build({ sites, countries: await readCountries(), out });
const desk = await import(path.join(out, "singapore/js/rules-desk.js"));
test.after(() => rm(out, { recursive: true, force: true }));

const HSA = "https://www.hsa.gov.sg/travelling-with-medication-and-medical-devices/personal-medications/";
const DAY_MS = 864e5;

async function setUp(options = {}) {
  const { countries, site } = await madeUpPages();
  const country = countries.find((entry) => entry.desk === "singapore");
  const clock = { now: Date.parse("2026-12-26T12:00:00Z") };
  const pages = new OfficialPages({ country, fetch: site.fetch, now: () => clock.now, ...options });
  const opened = () => site.opened.filter((url) => url === HSA).length;
  /** What a traveller is told about one thing, after a check like the desk's own. */
  const ask = async (item, { visit = "transit", saved = null } = {}) => {
    const checks = {};
    for (const key of Object.keys(country.sources)) {
      const seen = await pages.read(key);
      checks[key] = seen.state === "read" ? { ...seen, live: true, age: 0 } : { ...(seen.last || saved), live: false, why: seen.why };
    }
    return desk.answer({ items: [item], visit }, checks, clock.now).answers[0];
  };
  return { site, clock, pages, opened, ask, country };
}

test("a live answer carries the sentence, the page's own date and the moment of the check", async () => {
  const { ask } = await setUp();
  const answer = await ask("nicotine-patch");
  assert.equal(answer.verdict, "no");
  assert.equal(answer.pageDate, "2026-10-23");
  assert.equal(answer.checkedAt, "2026-12-26T12:00:00.000Z");
  assert.equal(answer.live, true);
  assert.match(answer.words, /NOT allowed to be brought in/);
});

test("the two dates are never merged, and a page without a date says so", async () => {
  const { ask } = await setUp();
  const answer = await ask("vape", { visit: "enter" });
  assert.equal(answer.verdict, "no");
  assert.equal(answer.pageDate, "");
  assert.ok(answer.checkedAt);
});

test("page changed: the sentence is gone, so nothing is shown as allowed", async () => {
  const { ask, site } = await setUp();
  site.pages.set(HSA, "<p>Last updated on 25 December 2026 On this page</p><p>New rules apply.</p>");
  for (const item of ["codeine", "paracetamol", "nicotine-patch"]) {
    const answer = await ask(item);
    assert.equal(answer.verdict, "again", item);
    assert.equal(answer.label, "Check again before you fly");
    assert.equal(answer.url, HSA);
    assert.equal(answer.words, undefined);
  }
});

test("list changed: a file that is not the one we read needs a person again", async () => {
  const { ask, site, country } = await setUp();
  site.pages.set(country.sources.list.url, "another file");
  assert.equal((await ask("codeine")).verdict, "again");
  assert.equal((await ask("paracetamol")).verdict, "fine", "an answer that does not rest on the list stays");
});

test("page down: a recent ban stays, marked as a saved check", async () => {
  const { ask, site, clock } = await setUp();
  const before = await ask("nicotine-patch");
  assert.equal(before.verdict, "no");
  clock.now += KEEP_MS + 1000;
  site.status = 503;
  const answer = await ask("nicotine-patch");
  assert.equal(answer.verdict, "no");
  assert.equal(answer.words, before.words);
  assert.equal(answer.url, before.url);
  assert.match(answer.note, /couldn’t read.*26 December 2026.*Open it before you fly/);
  assert.equal(answer.live, false);
  assert.equal(answer.checkedAt, "2026-12-26T12:00:00.000Z");
  assert.equal(answer.saved, "did not answer");
});

test("page down: a saved check never says something is allowed", async () => {
  const { ask, site, clock, country } = await setUp();
  site.status = 500;
  const saved = (days, more = {}) => ({ same: true, pageDate: "", found: Object.keys(country.rules), checkedAt: new Date(clock.now - days * DAY_MS).toISOString(), ...more });
  const fine = await ask("paracetamol", { saved: saved(1) });
  assert.equal(fine.verdict, "again");
  assert.equal(fine.words, undefined);
  assert.equal((await ask("nicotine-patch", { saved: saved(29) })).verdict, "no");
  assert.equal((await ask("nicotine-patch", { saved: saved(30) })).verdict, "no");
  for (const [why, last] of [["future date", saved(-1)], ["past the boundary", saved(30+1/DAY_MS)], ["too old", saved(31)], ["page had changed", saved(1, { same: false })], ["sentence was gone", saved(1, { found: [] })]]) {
    const answer = await ask("nicotine-patch", { saved: last });
    assert.equal(answer.verdict, "again", why);
    assert.equal(answer.words, undefined, why);
    const text = desk.lines({ answers: [answer] });
    assert.ok(text.includes(HSA));
    assert.ok(text.includes(answer.note));
    assert.doesNotMatch(text, /Saved check|Checked on the official pages|Not allowed/);
  }
});

/** One desk's checks: every page read a moment ago, except those named, which did not open. */
async function deskWith(name, down, now = Date.parse("2026-12-30T10:00:00Z"), last = {}) {
  const { RULES } = await import(path.join(out, `${name}/js/rules.js`));
  const { answer, lines } = await import(path.join(out, `${name}/js/rules-desk.js`));
  const found = [...Object.keys(RULES.rules), ...Object.keys(RULES.questions || {}).map((key) => `question:${key}`), ...RULES.items.map(({ id }) => `item:${id}`), ...Object.keys(RULES.papers || {}).map((key) => `paper:${key}`), ...Object.keys(RULES.changes || {}).map((key) => `change:${key}`), "change:trial"];
  const checks = Object.fromEntries(Object.keys(RULES.sources).map((key) => [key, { same: true, pageDate: "", found, ...(down.includes(key)
    ? { live: false, why: "did not answer", checkedAt: "2026-12-26T09:00:00.000Z", ...last } : { live: true, age: 0, checkedAt: new Date(now).toISOString() }) }]));
  return { RULES, lines, ask: (asked) => answer({ visit: "enter", ...asked }, checks, now) };
}

test("two pages behind one rule: if either did not open, the answer is a saved check", async () => {
  const { ask, lines } = await deskWith("japan", ["list"]);
  const result = ask({ items: ["codeine"], told: new Map([["codeine", "more than 1%"]]) });
  const [answer] = result.answers;
  assert.equal(answer.verdict, "permission");
  assert.equal(answer.live, false);
  assert.equal(answer.checkedAt, "2026-12-26T09:00:00.000Z");
  assert.doesNotMatch(lines(result), /Checked on the official pages/);
  assert.match(lines(result), /couldn’t open the official page just now\. This is our check of 2026-12-26[\s\S]*Saved check, 2026-12-26 09:00 UTC/);
});

test("a permit rule on a saved check keeps its papers and its note", async () => {
  const { ask, lines } = await deskWith("georgia", ["mfa"]);
  const result = ask({ items: ["codeine"] });
  const [answer] = result.answers;
  assert.match(lines(result), /papers in English and a customs declaration/);
  assert.equal(answer.verdict, "permission");
  assert.equal(answer.live, false);
  assert.match(answer.note, /couldn’t read.*papers in English and a customs declaration/);
  assert.equal(answer.papers.length, 3);
});

test("a rule that names the papers to bring stands on a recent saved check, and says so", async () => {
  const asked = { items: ["codeine"] };
  const { ask, lines } = await deskWith("australia", ["odc"]);
  const result = ask(asked);
  const [answer] = result.answers;
  assert.equal(answer.verdict, "papers");
  assert.equal(answer.live, false);
  assert.equal(answer.saved, "did not answer");
  assert.equal(answer.checkedAt, "2026-12-26T09:00:00.000Z");
  assert.match(answer.words, /You need a prescription or letter from your doctor/);
  assert.match(answer.url, /odc\.gov\.au/);
  assert.match(answer.note, /couldn’t read.*Open it before you fly/);
  assert.match(lines(result), /This is our check of 2026-12-26/);
  assert.doesNotMatch(lines(result), /Checked on the official pages/);
  const now = Date.parse("2026-12-30T10:00:00Z");
  for (const [why, last] of [
    ["over 30 days old", { checkedAt: new Date(now - 30 * DAY_MS - 1000).toISOString() }],
    ["dated in the future", { checkedAt: new Date(now + 1000).toISOString() }],
    ["the page had changed", { same: false }], ["the sentence was gone", { found: [] }],
  ]) {
    const old = (await deskWith("australia", ["odc"], now, last)).ask(asked).answers[0];
    assert.equal(old.verdict, "again", why);
    assert.equal(old.words, undefined, why);
  }
});

test("Australia's page is slow, refuses or hangs up: the dated check is shown each time, never as a live one", async () => {
  for (const why of ["was too slow", "refused to be read by a program", "closed the connection", "did not answer"]) {
    const { ask, lines } = await deskWith("australia", ["odc"], undefined, { why });
    const result = ask({ items: ["codeine"] });
    const [answer] = result.answers;
    assert.equal(answer.verdict, "papers", why);
    assert.equal(answer.live, false, why);
    assert.equal(answer.saved, why);
    assert.equal(answer.checkedAt, "2026-12-26T09:00:00.000Z");
    assert.match(lines(result), /couldn’t open the official page just now\. This is our check of 2026-12-26/, why);
  }
  // In the same state, a plain yes from the same page is not given.
  const { ask } = await deskWith("australia", ["odc"], undefined, { why: "closed the connection" });
  assert.equal(ask({ items: ["paracetamol"] }).answers[0].verdict, "again");
});

test("a site that hangs up is named as such and left alone for a minute", async () => {
  let asked = 0;
  let now = Date.parse("2026-12-30T10:00:00Z");
  const pages = new OfficialPages({ country: (await readCountries()).find(({ desk }) => desk === "australia"), now: () => now, fetch: async () => {
    asked += 1;
    throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNRESET" } });
  } });
  const seen = await pages.read("odc");
  assert.deepEqual([seen.state, seen.why, seen.code, seen.refused], ["unread", "closed the connection", "ECONNRESET", true]);
  now += 59 * 1000;
  await pages.read("odc");
  assert.equal(asked, 1);
});

test("a papers rule with nothing to bring is still no answer on a saved check", async () => {
  const { RULES, ask } = await deskWith("australia", ["goods"]);
  const plain = RULES.items.filter(({ enter }) => RULES.rules[enter]?.verdict === "papers" && RULES.rules[enter].source === "goods" && !RULES.rules[enter].bring?.length);
  assert.ok(plain.length);
  for (const { id } of plain) assert.equal(ask({ items: [id] }).answers[0].verdict, "again", id);
});

test("a dated change makes a saved rule stricter, never softer", async () => {
  const { RULES, ask } = await deskWith("australia", ["goods"]);
  const eggs = RULES.items.find(({ id }) => id === "eggs");
  try {
    for (const [verdict, expected] of [["no", "no"], ["fine", "permission"]]) {
      RULES.changes = { ...RULES.changes, trial: { from: "2026-12-29", source: "arrival", words: "Trial.", say: "Trial", verdict, label: "Trial" } };
      eggs.changes = ["trial"];
      const [answer] = ask({ items: ["eggs"] }).answers;
      assert.equal(answer.verdict, expected);
      assert.equal(answer.live, false);
    }
    // A saved ban outranks a permit rule that starts on a day.
    RULES.changes.trial = { ...RULES.changes.trial, verdict: "permission" };
    const kept = RULES.rules.eggs.verdict;
    RULES.rules.eggs.verdict = "no";
    try { assert.equal(ask({ items: ["eggs"] }).answers[0].verdict, "no"); } finally { RULES.rules.eggs.verdict = kept; }
  } finally { delete eggs.changes; delete RULES.changes.trial; }
});

test("a page that was down may be asked again after 8 seconds, a refusal after a minute", async () => {
  for (const [status, waits] of [[503, 8], [403, 60]]) {
    const { pages, site, clock } = await setUp();
    site.status = status;
    assert.equal((await pages.read("hsa")).state, "unread");
    site.status = 200;
    clock.now += waits * 1000 - 1;
    assert.equal((await pages.read("hsa")).state, "unread", `${status} just before`);
    clock.now += 2;
    assert.equal((await pages.read("hsa")).state, "read", `${status} after`);
  }
});

test("slow page: the check gives up in time and says why", async () => {
  const { pages, site } = await setUp({ patience: 60 });
  site.delay = 5000;
  const began = Date.now();
  const seen = await pages.read("hsa");
  assert.equal(seen.state, "unread");
  assert.equal(seen.why, "was too slow");
  assert.ok(Date.now() - began < 1000);
});

test("refused reading: robots.txt and a 403 are both respected, with no second try", async () => {
  const closed = await setUp();
  closed.site.robots = "User-agent: *\nDisallow: /travelling-with";
  assert.equal((await closed.pages.read("hsa")).why, "asks automated readers to stay away");
  assert.equal(closed.opened(), 0);
  const forbidden = await setUp();
  forbidden.site.status = 403;
  assert.equal((await forbidden.pages.read("hsa")).why, "refused to be read by a program");
  await forbidden.pages.read("hsa");
  assert.equal(forbidden.opened(), 1);
});

test("many visitors at once share one read, and share it for ten minutes", async () => {
  const { pages, site, clock, opened } = await setUp();
  site.delay = 20;
  const seen = await Promise.all(Array.from({ length: 200 }, () => pages.read("hsa")));
  assert.equal(opened(), 1);
  assert.equal(new Set(seen.map(({ checkedAt }) => checkedAt)).size, 1);
  clock.now += KEEP_MS - 1000;
  await pages.read("hsa");
  assert.equal(opened(), 1);
  clock.now += 2000;
  await pages.read("hsa");
  assert.equal(opened(), 2);
});

test("only the pages in the rules file can be asked for, and nothing about a visitor is sent on", async () => {
  const { country, site } = await setUp();
  const headers = [];
  const answer = liveCheck({ country, fetch: (url, options) => { headers.push(options.headers); return site.fetch(url, options); } });
  assert.equal((await answer(new Request("http://desk/live/https%3A%2F%2Fexample.com"))).status, 404);
  assert.equal((await answer(new Request("http://desk/live/constructor"))).status, 404);
  assert.equal((await answer(new Request("http://desk/live/hsa", { headers: { Cookie: "a=1", "User-Agent": "someone" } }))).status, 200);
  for (const sent of headers) assert.deepEqual(Object.keys(sent).filter((name) => !["User-Agent", "Accept"].includes(name)), []);
  assert.equal(headers[0]["User-Agent"], "bag-rule-check/1.0");
});

test("robots.txt is read the way the standard says", () => {
  const text = "User-agent: *\nDisallow: /private\nAllow: /private/open\nDisallow: /*?\n\nUser-agent: othername\nDisallow: /";
  assert.equal(allowed(text, "bag-rule-check", "/a"), true);
  assert.equal(allowed(text, "bag-rule-check", "/private/x"), false);
  assert.equal(allowed(text, "bag-rule-check", "/private/open/x"), true);
  assert.equal(allowed(text, "bag-rule-check", "/a?b=1"), false);
  assert.equal(allowed("User-agent: bag-rule-check\nUser-agent: x\nDisallow: /", "bag-rule-check", "/a"), false);
  assert.equal(allowed("", "bag-rule-check", "/a"), true);
});

test("dates are read, not guessed", () => {
  assert.equal(isoDay("27 Mar 2024"), "2024-03-27");
  for (const text of ["10 de noviembre de 2026", "10 novembre 2026", "2026.11.10", "Nov 10, 2026"]) assert.equal(isoDay(text), "2026-11-10");
  assert.equal(isoDay("3 juillet 2026"), "2026-07-03");
  assert.equal(isoDay("31 February 2026"), "");
  assert.equal(isoDay("soon"), "");
});

test("the weather is one request for every airport, and missing reports stay missing", async () => {
  const { site } = await setUp();
  const answer = weather({ airports: { singapore: "WSSS", japan: "RJTT" }, fetch: site.fetch });
  const first = await (await answer()).json();
  await answer();
  assert.deepEqual(first.singapore, { celsius: 30, sky: "rain", readAt: "2026-12-26T10:00:00.000Z" });
  assert.equal(first.japan, null);
  assert.equal(site.opened.length, 1);
});

test("the desk tool passes the example, and says plainly what is wrong with a broken file", async () => {
  const { checkDesk } = await import("../tools/desk.mjs");
  const country = JSON.parse(await readFile(path.join(ROOT, "examples/smallest-desk.json"), "utf8"));
  const page = (words) => ({ fetch: async (url) => (String(url).endsWith("/robots.txt") ? new Response("", { status: 404 }) : new Response(`<p>Last updated on 23 October 2026 On this page</p><p>${words}</p>`)) });
  const { words, also } = country.rules.nicotine;
  assert.deepEqual((await checkDesk(country, page(`${also[0]} ${words}`))).problems, []);
  assert.match((await checkDesk(country, page(words))).problems[0], /^nicotine: not on the page word for word/);
  assert.match((await checkDesk({ ...country, items: [] })).problems[0], /items is empty/);
  const unsourced = structuredClone(country);
  delete unsourced.rules.nicotine.words;
  assert.match((await checkDesk(unsourced)).problems[0], /needs the authority's words/);
  // A site that is down is asked twice, and is no fault in the file.
  let asked = 0;
  const down = await checkDesk(country, { fetch: async (url) => { if (String(url).endsWith("/robots.txt")) return new Response("", { status: 404 }); asked += 1; throw new TypeError("fetch failed"); } });
  assert.deepEqual([down.problems, down.silent.length, asked], [[], Object.keys(country.sources).length, 2 * Object.keys(country.sources).length]);
  const gone = await checkDesk(country, { fetch: async () => new Response("", { status: 404 }) });
  assert.match(gone.problems[0], /there is no page at this address any more/);
  // A page only a person may open is noted, with the day it was read.
  const manual = structuredClone(country);
  for (const source of Object.values(manual.sources)) Object.assign(source, { manual: "The site refuses programs", readAt: "2026-12-30" });
  const undated = structuredClone(manual);
  delete Object.values(undated.sources)[0].readAt;
  assert.match((await checkDesk(undated)).problems[0], /needs "readAt"/);
  for (const day of ["2026-02-31", ["2026-12-30"], "2999-01-01"]) {
    Object.values(undated.sources)[0].readAt = day;
    assert.match((await checkDesk(undated)).problems[0], /needs "readAt"/);
  }
  Object.assign(Object.values(undated.sources)[0], { readAt: "2026-12-30", manual: " " });
  assert.match((await checkDesk(undated)).problems[0], /says in a few words why/);
  const bare = structuredClone(country);
  delete bare.items[0].aliases;
  assert.match((await checkDesk(bare)).problems[0], /"aliases"/);
  const read = await checkDesk(manual, { fetch: async () => { throw Error("never opened"); } });
  assert.deepEqual([read.problems, read.silent], [[], []]);
  assert.match(read.notes[0], /A person read it on 2026-12-30/);
});

test("liquids: more than 100 ml is only said where that airport's own page says it", async () => {
  const { limitAt } = await import(path.join(out, "traveller/js/liquids.js"));
  assert.match(limitAt("LHR", "japan").say, /2 litres/);
  assert.match(limitAt("LHR", "australia").say, /^100 ml each on a flight to Australia$/);
  for (const code of ["JFK", "SIN", "EDI", "AMS", "FRA", "DXB"]) assert.match(limitAt(code, "japan").say, /^100 ml each/, code);
  assert.equal(limitAt("SIN").own, false);
  const { countries, site } = await madeUpPages();
  const answer = travellerLive({ airports: { singapore: "WSSS" }, liquids: await readLiquids(), fetch: site.fetch });
  assert.equal((await (await answer(new Request("http://traveller/live/weather"))).json()).singapore.celsius, 30);
  assert.deepEqual((await (await answer(new Request("http://traveller/live/LHR"))).json()).found, ["LHR"]);
  assert.equal((await answer(new Request("http://traveller/live/SIN"))).status, 404);
  assert.ok(!countries.some(({ desk }) => desk === "airports"));
});

test("right now: a feed is read, kept for ten minutes, and says so when it is down", async () => {
  const { rightNow } = await import("../live/now.mjs");
  const FEED = `<feed><entry><id>https://www.gov.uk/foreign-travel-advice/japan#2026-12-22T10:00:00+00:00</id><updated>2026-12-22T10:00:00Z</updated><summary type="html">&lt;p&gt;Made up for this test &amp;amp; nothing else&lt;/p&gt;</summary></entry></feed>`;
  let [time, asked, down] = [Date.parse("2026-12-26T12:00:00Z"), [], false];
  const answer = rightNow({ advice: ["japan"], now: () => time, fetch: async (url) => {
    asked.push(String(url));
    if (String(url).endsWith("/robots.txt")) return new Response(String(url).includes("faa") ? "User-agent: *\nDisallow: /" : "User-agent: *\nAllow: /");
    return down ? new Response("", { status: 503 }) : new Response(FEED);
  } });
  const get = async (name) => (await answer(new Request(`http://traveller/live/${name}`))).json();
  const first = await get("now-advice");
  assert.deepEqual(first.changes, [{ slug: "japan", at: "2026-12-22T10:00:00.000Z", says: "Made up for this test & nothing else" }]);
  assert.equal(first.readAt, "2026-12-26T12:00:00.000Z");
  const reads = () => asked.filter((url) => url.endsWith(".atom")).length;
  time += 9 * 60 * 1000;
  await get("now-advice");
  assert.equal(reads(), 1, "kept for everybody");
  [time, down] = [time + 2 * 60 * 1000, true];
  assert.deepEqual(await get("now-advice"), { state: "unread" }, "an old answer is not passed on as the news");
  assert.equal(reads(), 2);
  assert.deepEqual(await get("now-delays"), { state: "unread" }, "robots.txt says no");
  assert.ok(!asked.some((url) => url.includes("airport-status")), "so the feed itself is never opened");
  for (const name of ["now-prices", "advice-atlantis", "advice-../japan"]) assert.equal((await answer(new Request(`http://traveller/live/${name}`))).status, 404, name);
});

test("right now: delays, trains and roads are read for what they say, and nothing more", async () => {
  const { delaysIn, roadsIn, trainsIn } = await import("../live/now.mjs");
  const delays = delaysIn(`<A><Update_Time>Sat Dec 26 18:27:00 2026 GMT</Update_Time><Program><ARPT>SFO</ARPT><Reason>wind</Reason><End_Time>9:00 pm EST</End_Time></Program><Airport><ARPT>LAS</ARPT><Reason>!LAS 12/001 LAS AD AP CLSD TO NON SKED TRANSIENT GA ACFT</Reason></Airport></A>`);
  assert.deepEqual(delays.listed.map(({ code }) => code), ["SFO"], "a notice for private aircraft is not a closed airport");
  const line = (says) => ({ "odpt:railway": "odpt.Railway:Toei.Oedo", "odpt:trainInformationText": { ja: says }, "dc:date": "2026-12-26T18:00:00+09:00" });
  assert.equal(trainsIn([line("現在、１５分以上の遅延はありません。")]).trouble.length, 0);
  assert.equal(trainsIn([line("運転を見合わせています。")]).trouble[0].says, "運転を見合わせています。", "in its own words, not ours");
  assert.throws(() => trainsIn([]), /no lines/, "an empty list is no good news");
  const road = (stop) => ({ start: "2026-12-26 10:00:00", stop, latitude: "13.7", longitude: "100.75" });
  assert.equal(roadsIn([road("2026-12-26 11:00:00"), road(null)], Date.parse("2026-12-26T12:00:00+07:00")).near, 1, "what is over is not counted");
});

test("an unreadable date cannot confirm a saved rule", async () => {
  const { ask, site, country } = await setUp();
  site.status = 503;
  const saved = { same: true, checkedAt: "unknown", found: Object.keys(country.rules) };
  assert.equal((await ask("paracetamol", { saved })).verdict, "again");
});

test("entry replies must match the call, visit and desk decision", async () => {
  const { entryReply } = await import(path.join(out, "traveller/js/ask-desk.js"));
  const answer = { item: "vape", verdict: "no", label: "Not allowed" };
  const reply = { desk: "singapore", visit: "enter", requestId: "current", answers: [answer], decisions: [{ ...answer }] };
  const read = (changes) => entryReply({ ...reply, ...changes }, "singapore", "current");
  assert.equal(read({}).answers[0].verdict, "no");
  assert.equal(read({ requestId: "old" }), null);
  assert.equal(read({ visit: "transit" }), null);
  for (const change of [{ verdict: "fine" }, { label: "Allowed" }, { verdict: "fine", label: "Allowed" }]) {
    assert.deepEqual(read({ answers: [{ ...answer, ...change }] }).answers, []);
  }
});
