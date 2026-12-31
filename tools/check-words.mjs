#!/usr/bin/env node
// Rules change. This opens every official page we quote and looks for the exact words again,
// with the same code the desks run live.
//   node tools/check-words.mjs            read the live pages and report
//   node tools/check-words.mjs --write    also keep each page that passed in countries/checks.json,
//                                         the saved check a desk uses when a page is down
//   node tools/check-words.mjs --only japan,mexico --write    read these countries alone
//   node tools/check-words.mjs --visa --write                 read the pages about visas alone
// Pages that programs may not open are listed for a person, and never opened from here.
// It exits with code 1 when a page cannot be read or a quotation is no longer on it.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { OfficialPages, quotesOf, sentenceHashes } from "../live/official-pages.mjs";
import { readCountries, readLiquids, ROOT } from "./build.mjs";
import { filesWithNames } from "./names.mjs";

const file = path.join(ROOT, "countries/checks.json");
const checks = JSON.parse(await readFile(file, "utf8").catch(() => "{}"));
let wrong = 0;
const good = {};
const shelf = new Map();
let sentences = 0;
// One sentence on one page counts once, however many rules or countries use it.
const asked = new Set();
const there = new Set();
const opened = new Set();
const people = [];
for (const file of await filesWithNames(ROOT)) {
  wrong += 1;
  console.log(`NAME    ${file} names a person`);
}
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1].split(",") : null;
for (const country of [...await readCountries(), await readLiquids()].filter(({ desk }) => !only || only.includes(desk))) {
  const pages = new OfficialPages({ country, patience: 30000, shelf });
  for (const [key, source] of Object.entries(country.sources)) {
    if (process.argv.includes("--visa") && !key.startsWith("entry_")) continue;
    if (source.manual) {
      people.push(`${country.country}: ${source.name}, read on ${source.readAt}. ${source.manual} ${source.url}`);
      continue;
    }
    const seen = await pages.read(key);
    if (seen.state !== "read") {
      wrong += 1;
      console.log(`UNREAD  ${country.country}: ${source.name} ${seen.why}`);
      continue;
    }
    const quotes = quotesOf(country, key);
    const missing = quotes.filter(([name]) => !seen.found.includes(name));
    const undated = source.dated && !seen.pageDate;
    wrong += missing.length + Number(!seen.same) + Number(Boolean(undated));
    if (quotes.length) opened.add(source.url);
    for (const [name, words] of quotes) for (const sentence of words) {
      asked.add(`${source.url} ${sentence}`);
      if (seen.found.includes(name)) there.add(`${source.url} ${sentence}`);
    }
    sentences += quotes.reduce((sum, [, words]) => sum + words.length, 0);
    console.log(`${missing.length || !seen.same || undated ? "CHANGED" : "there  "} ${country.country}: ${source.name}, ${seen.same && source.same ? "file unchanged" : `${seen.found.length} of ${quotes.length} rules found`}, ${seen.pageDate ? `states ${seen.pageDate}` : "states no date"}, ${seen.tookMs} ms`);
    for (const [name, words] of missing) console.log(`        gone: ${name}: ${words[0].slice(0, 100)}`);
    const { state, source: _, tookMs, ...kept } = seen;
    if (!missing.length && seen.same && !undated) (good[country.desk] ||= {})[key] = { ...kept, sha256: sentenceHashes(quotes) };
  }
}
if (process.argv.includes("--write")) {
  // A page that failed keeps its earlier check, with its earlier date. After 30 days a desk stops using it.
  for (const [desk, seen] of Object.entries(good)) checks[desk] = { ...checks[desk], ...seen };
  await writeFile(file, `${JSON.stringify(checks, null, 1)}\n`);
  console.log(`Saved ${Object.values(good).reduce((sum, seen) => sum + Object.keys(seen).length, 0)} pages that passed to countries/checks.json`);
}
console.log(`${there.size} of ${asked.size} quoted passages found on ${opened.size} official pages, ${new Date().toISOString().slice(0, 10)}. PDF files are matched by their fingerprint.`);
if (people.length) console.log(`For a person to open:\n  ${people.join("\n  ")}`);
console.log(wrong ? `${wrong} problem(s). Read the page again before showing the rule.` : `PASS ${sentences} sentences are on their official pages`);
process.exit(wrong ? 1 : 0);
