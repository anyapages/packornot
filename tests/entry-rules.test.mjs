// Entry rules: codes are real, lists do not overlap, every "no visa" has a source, and ended schemes fall back to "ask first".
// Run: node --test tests/entry-rules.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync, readdirSync} from "node:fs";
import {answer, notes, applyDates} from "../entry-rules/answer.mjs";

const here = name => new URL(`../entry-rules/${name}`, import.meta.url);
const read = name => JSON.parse(readFileSync(here(name), "utf8"));
const shared = new Set(["schengen.json", "passports.json", "appointments.json"]);
const passports = read("passports.json");
const schengen = read("schengen.json");
const book = {schengen, passports};
const files = Object.fromEntries(readdirSync(here("")).filter(f => f.endsWith(".json") && !shared.has(f)).map(f => [f.slice(0, -5), read(f)]));
const all = {...files, schengen};
const codes = Object.keys(passports.passports);
const TODAY = "2026-12-26";
const ask = (desk, passport, day = TODAY) => answer(files[desk], passport, day, book);

// ISO 3166-1 alpha-2, the 249 official codes.
const ISO = new Set(`AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ
CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY
HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ
NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ
UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW`.split(/\s+/));

test("every code is a real ISO country code, and Kosovo is the one named exception", () => {
  assert.equal(ISO.size, 249);
  assert.deepEqual(codes.filter(c => !ISO.has(c)), ["XK"]);
  assert.deepEqual(passports.notIso, ["XK"]);
  for (const [name, file] of Object.entries(all))
    for (const list of [...file.groups, ...(file.exceptions ?? []), ...(file.transit ?? []), ...(file.suspended ?? [])])
      if (Array.isArray(list.passports)) for (const c of list.passports) assert.ok(codes.includes(c), `${name}: ${c}`);
});

test("every visa file belongs to a country in countries/, and a new country can wait for its own", () => {
  const desks = readdirSync(new URL("../countries/", import.meta.url)).filter(f => f.endsWith(".json") && f !== "checks.json").map(f => f.slice(0, -5)).sort();
  assert.deepEqual(Object.keys(files).filter((desk) => !desks.includes(desk)), []);
  for (const desk of Object.keys(files)) {
    const country = JSON.parse(readFileSync(new URL(`../countries/${desk}.json`, import.meta.url), "utf8"));
    assert.equal(files[desk].code, country.code, desk);
    assert.deepEqual(files[desk].home, [country.code]);
  }
});

test("no passport is in two lists of one destination", () => {
  for (const [name, file] of Object.entries(all)) {
    const seen = new Set(file.home ?? []);
    for (const group of file.groups) for (const c of group.passports) {
      assert.ok(!seen.has(c), `${name}: ${c} twice`);
      seen.add(c);
    }
    if (file.uses) for (const group of schengen.groups) for (const c of group.passports) assert.ok(!seen.has(c), `${name} and schengen: ${c}`);
  }
});

test("every answer is one of four, with a source, words, an address and a check date", () => {
  for (const [name, file] of Object.entries(all)) {
    for (const s of Object.values(file.sources)) {
      assert.match(s.url, /^https:\/\//, name);
      assert.match(s.readAt, /^\d{4}-\d{2}-\d{2}$/, name);
      assert.ok(s.dated === null || /^\d{4}-\d{2}-\d{2}$/.test(s.dated), name);
    }
    const rules = [...file.groups, ...(file.everyoneElse ? [file.everyoneElse] : [])];
    for (const r of rules) {
      assert.ok(["visa_needed", "no_visa", "online_permission", "ask_first"].includes(r.answer), name);
      if (r.answer !== "ask_first" || r.source) assert.ok(file.sources[r.source] && r.words, `${name}: ${r.answer} without a source`);
      if (r.answer === "no_visa" || r.answer === "online_permission")
        assert.ok(r.days > 0 || r.months > 0 || (r.days === null && r.daysNote), `${name}: no length of stay`);
      if (r.answer === "online_permission") assert.ok(r.name, `${name}: permission without its name`);
      if (r.onlyIf) assert.ok(r.otherwise, `${name}: a condition without the other answer`);
      if (r.wordsFor) assert.deepEqual(Object.keys(r.wordsFor).sort(), r.passports);
    }
    assert.match(file.apply.url, /^https:\/\//, `${name}: nowhere to apply`);
  }
});

test("an ended scheme becomes ask first the next day", () => {
  let checked = 0;
  for (const [desk, file] of Object.entries(files)) for (const group of file.groups.filter(g => g.until)) {
    const after = new Date(Date.parse(group.until) + 864e5).toISOString().slice(0, 10);
    for (const c of group.passports) {
      assert.equal(ask(desk, c, group.until).answer, group.answer, `${desk} ${c}`);
      assert.equal(ask(desk, c, after).answer, "ask_first", `${desk} ${c}`);
      checked++;
    }
  }
  assert.ok(checked > 70);
  assert.equal(notes(files.ireland, "IN", "2027-03-31", book).exceptions.length, 1);
  assert.equal(notes(files.ireland, "IN", "2027-04-01", book).exceptions.length, 0);
});

test("what we do not know is ask first, never no visa", () => {
  for (const desk of Object.keys(files)) {
    for (const c of ["ZZ", "", undefined, "sg", "EU", "constructor"]) assert.equal(ask(desk, c).answer, "ask_first", `${desk} ${c}`);
    for (const day of ["", "2027-02-30", "soon", undefined]) assert.equal(answer(files[desk], "FR", day, book).answer, "ask_first");
    assert.equal(ask(desk, files[desk].code).answer, "ask_first");
    assert.ok(ask(desk, "FR").apply?.url);
  }
  assert.equal(answer(files.italy, "JP", TODAY).answer, "ask_first");
  assert.equal(answer(files.singapore, "JP", TODAY).answer, "ask_first");
});

test("Schengen dates come from the Visa Code, and ETIAS is not in operation", () => {
  assert.deepEqual(applyDates("2027-07-15", schengen.applyTimes), {earliest: "2027-01-15", latest: "2027-06-30"});
  assert.deepEqual(applyDates("2027-08-31", schengen.applyTimes), {earliest: "2027-02-28", latest: "2027-08-16"});
  assert.equal(applyDates("2027-02-30", schengen.applyTimes), null);
  assert.equal(schengen.applyTimes.decisionDays, 15);
  assert.equal(schengen.applyTimes.decisionDaysLongest, 45);
  assert.equal(schengen.etias.inOperation, false);
  assert.match(schengen.etias.words, /currently not in operation/);
});

// Read again at the source, one by one, after the files were written.
const PAIRS = [
  ["finland", "NR", {answer: "ask_first"}],
  ["italy", "VU", {answer: "visa_needed"}],
  ["poland", "RS", {answer: "no_visa", days: 90, onlyIf: /biometric/}],
  ["switzerland", "GE", {answer: "no_visa", days: 90, onlyIf: /biometric/}],
  ["united_kingdom", "NI", {answer: "visa_needed"}],
  ["ireland", "TT", {answer: "visa_needed"}],
  ["ireland", "LC", {answer: "visa_needed"}],
  ["ireland", "UA", {answer: "no_visa", days: null}],
  ["singapore", "CN", {answer: "no_visa", days: null}],
  ["turkiye", "ME", {answer: "visa_needed"}],
  ["turkiye", "CN", {answer: "no_visa", days: 90}],
  ["japan", "UY", {answer: "no_visa", days: 90, onlyIf: /place of birth/}],
  ["japan", "ID", {answer: "visa_needed"}],
  ["hong_kong", "IN", {answer: "online_permission", days: 14}],
  ["taiwan", "PH", {answer: "no_visa", days: 14, until: "2027-07-31"}],
  ["thailand", "UZ", {answer: "visa_needed"}],
  ["thailand", "SC", {answer: "no_visa", days: 15}],
  ["united_states", "RO", {answer: "visa_needed"}],
  ["united_states", "NG", {answer: "ask_first"}],
  ["new_zealand", "KW", {answer: "visa_needed"}],
  ["china", "LT", {answer: "ask_first"}],
  ["malaysia", "IN", {answer: "no_visa", until: "2026-12-31"}],
  ["south_korea", "IE", {answer: "no_visa", days: 90, until: "2027-12-31"}],
  ["philippines", "UA", {answer: "visa_needed"}],
  ["kenya", "BW", {answer: "no_visa", days: 90}],
];

test("25 pairs read again by hand", () => {
  assert.equal(PAIRS.length, 25);
  assert.ok(new Set(PAIRS.map(p => p[0])).size >= 10);
  for (const [desk, passport, want] of PAIRS) {
    const got = ask(desk, passport);
    for (const [key, value] of Object.entries(want))
      value instanceof RegExp ? assert.match(got[key], value, `${passport} to ${desk}`) : assert.equal(got[key], value, `${passport} to ${desk}: ${key}`);
  }
});
