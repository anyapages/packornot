// The real visa rules, in the desks' own code. Every answer is compared with entry-rules/answer.mjs,
// and the clock is set to the days that matter. No browser, no page is opened.
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { answer as expected } from "../entry-rules/answer.mjs";
import { quotesOf } from "../live/official-pages.mjs";
import { readEntryFiles } from "../tools/entry-rules.mjs";
import { buildDesk, readCountries, ROOT } from "../tools/build.mjs";

const files = await readEntryFiles(path.join(ROOT, "entry-rules"));
const { schengen, passports } = files;
const codes = Object.keys(passports.passports);
const out = await mkdtemp(path.join(os.tmpdir(), "entry-real-"));
test.after(() => rm(out, { recursive: true, force: true }));
const desks = {};
for (const country of await readCountries()) {
  if (!country.entry) continue;
  await buildDesk({ country, checks: {}, folder: path.join(out, country.desk) });
  desks[country.desk] = { country, ...await import(path.join(out, country.desk, "js/rules-desk.js")) };
}
const country = (desk) => desks[desk].country.code;
const noon = (day) => Date.parse(`${day}T09:00:00Z`);
function entry(desk, passport, day) {
  const { country: rules, answer } = desks[desk];
  const checks = Object.fromEntries(Object.keys(rules.sources).map((key) => [key, { same: true, checkedAt: new Date(noon(day)).toISOString(), found: quotesOf(rules, key).map(([name]) => name) }]));
  return answer({ items: [], visit: "enter", passport }, checks, noon(day)).entry;
}
const SAME = { visa: "visa_needed", free: "no_visa", online: "online_permission", ask: "ask_first" };
const DAYS = ["2026-12-26", "2026-12-31", "2027-01-01", "2027-01-11", "2027-01-15", "2027-01-19"];

test("all 40 desks answer every passport as entry-rules/answer.mjs does, on each day", () => {
  assert.equal(Object.keys(desks).length, 40);
  let compared = 0;
  for (const desk of Object.keys(desks)) for (const day of DAYS) for (const passport of codes) {
    const want = expected(files[desk], passport, day, { schengen, passports });
    const got = entry(desk, passport, day);
    assert.equal(SAME[got.verdict], want.answer, `${passport} to ${desk} on ${day}`);
    assert.equal(got.days ?? null, want.days ?? null, `${passport} to ${desk}: days`);
    assert.equal(got.onlyIf || "", want.onlyIf || "", `${passport} to ${desk}: condition`);
    if (want.answer !== "ask_first") assert.equal(got.words, want.words, `${passport} to ${desk}: sentence`);
    compared += 1;
  }
  assert.equal(compared, 40 * DAYS.length * codes.length);
});

test("a condition, a missing number and our reading of a list are said in the answer itself", () => {
  for (const desk of Object.keys(desks)) for (const passport of codes) {
    const want = expected(files[desk], passport, "2027-01-15", { schengen, passports });
    const got = entry(desk, passport, "2027-01-15");
    if (want.onlyIf) assert.match(got.label, /, on one condition$/);
    if (want.days === null && !want.months) { assert.ok(!/\d/.test(got.label), got.label); assert.ok(got.note.includes(want.daysNote), `${passport} to ${desk}`); }
    if (want.basis) { assert.match(got.label, /^Not on /); assert.match(got.basis, /Check with them before you fly\.$/); assert.ok(got.apply.url); }
    if (got.verdict === "ask" && passport !== country(desk)) assert.ok(got.apply?.url && got.note, `${passport} to ${desk}: nowhere to ask`);
  }
});

test("a rule ends by itself: a passport from India to Malaysia after 31 December 2026", () => {
  assert.equal(entry("malaysia", "IN", "2026-12-31").verdict, "free");
  assert.equal(entry("malaysia", "IN", "2026-12-31").until, "2026-12-31");
  for (const day of ["2027-01-01", "2027-01-11", "2027-01-19"]) {
    const said = entry("malaysia", "IN", day);
    assert.equal(said.verdict, "ask", day);
    assert.equal(said.ended, "2026-12-31");
    assert.equal(said.words, undefined);
  }
  // Midnight there, not here: 17:00 on 31 December in Dublin is already January in Kuala Lumpur.
  const { country, answer } = desks.malaysia;
  const late = Date.parse("2026-12-31T17:00:00Z");
  const checks = Object.fromEntries(Object.keys(country.sources).map((key) => [key, { same: true, checkedAt: "2026-12-31T16:00:00Z", found: quotesOf(country, key).map(([name]) => name) }]));
  assert.equal(answer({ items: [], visit: "enter", passport: "IN" }, checks, late).entry.verdict, "ask");
});

test("a page that programs may not open keeps the day a person read it, for 30 days", async () => {
  const { SAVED } = await import(path.join(out, "united_states/js/rules.js"));
  const { answer } = desks.united_states;
  const said = (day) => answer({ items: [], visit: "enter", passport: "CA" }, SAVED, noon(day)).entry;
  assert.equal(said("2027-01-19").verdict, "free");
  assert.equal(said("2027-01-19").checkedAt.slice(0, 10), "2026-12-26");
  assert.equal(said("2027-01-26").verdict, "again");
});

test("nothing here opens or books an appointment", async () => {
  for (const { country } of Object.values(desks)) for (const { url, read = "" } of Object.values(country.sources)) assert.ok(!/visa\.vfsglobal\.com|appointment\.|tlscontact|blsinternational/i.test(url + read), url);
  assert.ok(!/vfsglobal|tlscontact/i.test(await readFile(path.join(ROOT, "traveller/js/visa.js"), "utf8")));
});
