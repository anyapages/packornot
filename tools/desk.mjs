#!/usr/bin/env node
// Run a desk for your country, from one JSON file.
//   node tools/desk.mjs new <country>    start a file for a country that has no desk yet
//   node tools/desk.mjs check <file>     is the file complete, and is every sentence on its official page?
//   node tools/desk.mjs try <file>       the same, then open the finished desk on this computer
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import { liveCheck, OfficialPages, quotesOf, sentenceHashes } from "../live/official-pages.mjs";
import { buildDesk, checkCountry, ROOT } from "./build.mjs";
import { siteServer } from "./serve.mjs";
import { newSites, safeFetch, visitorProblems } from "./visitor-file.mjs";

const PORT = 4870;

/**
 * Every problem with one country's file, in plain words. Reads each official page once, and once more if it was slow.
 * "silent" holds the pages that did not answer. That is no fault in the file.
 */
export async function checkDesk(country, options = {}) {
  try { checkCountry(country); } catch (error) { return { problems: [error.message], notes: [], checks: {}, silent: [] }; }
  const open = (key) => new OfficialPages({ country, patience: 30000, ...options }).read(key);
  const [problems, notes, checks, silent] = [[], [], {}, []];
  for (const [key, source] of Object.entries(country.sources)) {
    if (source.manual) { notes.push(`${source.name}: programs may not open it. A person read it on ${source.readAt}`); continue; }
    let found = await open(key);
    if (found.state !== "read" && !found.refused && !found.gone) found = await open(key);
    const { state, why, refused, gone, source: _, tookMs, ...seen } = found;
    if (gone) { problems.push(`${source.name}: there is no page at this address any more: ${source.url}`); continue; }
    if (state !== "read" && !refused) { silent.push({ key, text: `${source.name} ${why} twice. Your file may be fine, so try again later: ${source.url}` }); continue; }
    if (state !== "read") { problems.push(`${source.name} ${why}, so its sentences could not be checked: ${source.url}`); continue; }
    if (!seen.same) problems.push(`${source.name} is not the file you read. Read it again, then change "same" and "stated".`);
    if (source.dated && !seen.pageDate) problems.push(`"dated" finds no date on ${source.name}. Leave it out if the page gives none. These are read: 23 October 2026, October 23, 2026, 23.10.2026, 2026-10-23.`);
    const quotes = quotesOf(country, key);
    checks[key] = { ...seen, sha256: sentenceHashes(quotes.filter(([id]) => seen.found.includes(id))) };
    for (const [name, sentences] of quotes) if (seen.same && !seen.found.includes(name)) problems.push(`${name}: not on the page word for word: “${sentences.join("” and “")}”`);
    notes.push(`${source.name}: ${seen.found.length} of ${quotes.length} found, ${seen.pageDate ? `it says it was updated on ${seen.pageDate}` : source.same ? "no full date is printed on the document" : "the page gives no date"}`);
  }
  return { problems, notes, checks, silent };
}

/** The main airport of the countries people are asked for first: its three letters, its four letters and its time zone. */
const MAIN = { ES: ["MAD", "LEMD", "Europe/Madrid"], PT: ["LIS", "LPPT", "Europe/Lisbon"], GR: ["ATH", "LGAV", "Europe/Athens"], FR: ["CDG", "LFPG", "Europe/Paris"], NL: ["AMS", "EHAM", "Europe/Amsterdam"], CA: ["YYZ", "CYYZ", "America/Toronto"], BR: ["GRU", "SBGR", "America/Sao_Paulo"] };
const EU = new Set("AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK".split(" "));

/**
 * A file to start from. Each "WRITE:" is one thing to fill in, and the check names every one that is left.
 *
 * :param airports: The map's airports. The main one is filled in when we know it.
 * :param shared: A desk of an EU country. Its food rule is the same in all of them, so it comes filled in.
 */
export function starter({ name, id }, { airports = [], shared = null } = {}) {
  const [code, icao, timeZone] = MAIN[id] || [];
  const main = airports.find((airport) => airport.code === code);
  const food = EU.has(id) && shared;
  const meat = food ? shared.rules.meat : { verdict: "WRITE: no, permission, papers, fine or ask", source: "official", words: "WRITE: the sentence, copied exactly" };
  return {
    desk: name.normalize("NFD").toLowerCase().replace(/[^a-z ]/g, "").trim().replace(/ +/g, "_"),
    country: name,
    code: id,
    city: main?.city || "WRITE: the city of its main airport",
    airport: main ? { code, icao, timeZone, lat: main.lat, lon: main.lon } : { code: "WRITE: three letters, such as LIS", icao: "WRITE: four letters, such as LPPT", timeZone: "WRITE: such as Europe/Lisbon", lat: "WRITE: a number, such as 38.77", lon: "WRITE: a number, such as -9.13" },
    authority: "WRITE: who makes the rule, such as the customs service",
    contact: { name: "WRITE: the office a traveller can ask", who: "WRITE: the same office as it reads in a sentence, such as the Portuguese embassy", url: "WRITE: its https address" },
    sources: food ? { [meat.source]: shared.sources[meat.source] } : { official: { name: "WRITE: the name of the authority and the page", url: "WRITE: the https address of the page with the rule" } },
    rules: { meat },
    items: [{ id: "meat", name: "Meat or cheese", aliases: ["meat", "cheese", "sausage", "ham", "dairy"], enter: "meat" }],
  };
}

async function start(wanted) {
  const { countries } = JSON.parse(await readFile(path.join(ROOT, "traveller/map/countries.json"), "utf8"));
  const plain = (text) => text.normalize("NFD").replace(/[^A-Za-z]/g, "").toLowerCase();
  const country = countries.find(({ name, id }) => plain(name) === plain(wanted) || id === wanted.toUpperCase());
  if (!country) { console.log(`FAIL there is no “${wanted}” on the map. Use its English name or its two letters, such as PT`); return 1; }
  const folder = path.join(ROOT, "countries");
  for (const name of (await readdir(folder)).filter((name) => name.endsWith(".json") && name !== "checks.json")) {
    if (JSON.parse(await readFile(path.join(folder, name), "utf8")).code === country.id) { console.log(`${country.name} has a desk already: countries/${name}. You can correct it, or add a rule to it.`); return 1; }
  }
  const airports = JSON.parse(await readFile(path.join(ROOT, "traveller/map/airports.json"), "utf8"));
  const shared = JSON.parse(await readFile(path.join(folder, "ireland.json"), "utf8"));
  const made = starter(country, { airports, shared });
  const file = `countries/${made.desk}.json`;
  await writeFile(path.join(ROOT, file), `${JSON.stringify(made, null, 2)}\n`, { flag: "wx" });
  console.log(`Made ${file}. Fill in each “WRITE:”, then run: node tools/desk.mjs check ${file}`);
  if (EU.has(country.id)) console.log("The EU's rule on meat and cheese is in it already, so the desk works once its contact is filled in. Then add a rule of your own country.");
  if (country.document) console.log(`A place to begin, its own document about medicines at the UN's drug control board: ${country.document}`);
  if (country.advice) console.log(`To compare with, the UK's advice: https://www.gov.uk/foreign-travel-advice/${country.advice}`);
  return 0;
}

if (process.argv[1]?.endsWith("desk.mjs")) {
  const [, , job, ...rest] = process.argv;
  const file = rest.join(" ");
  if (!["new", "check", "try"].includes(job) || !file) {
    console.log("usage: node tools/desk.mjs new <country>\n       node tools/desk.mjs check|try <your-country.json>");
    process.exit(2);
  }
  if (job === "new") process.exit(await start(file));
  let country;
  const text = await readFile(file, "utf8").catch(() => "");
  try { country = JSON.parse(text); } catch (error) {
    console.log(`FAIL ${file} is not readable JSON: ${error.message}`);
    process.exit(1);
  }
  // The file may come from anybody. No page is opened before the file itself is plain data.
  const unsafe = visitorProblems(text, country);
  const { problems, notes, checks, silent } = unsafe.length ? { problems: unsafe, notes: [], checks: {}, silent: [] } : await checkDesk(country, { fetch: safeFetch() });
  if (!unsafe.length) for (const { host, official } of await newSites(country, path.join(ROOT, "countries"), file)) console.log(`look  ${host} is used by no other desk${official ? ". Its name ends like an authority's" : ", and its name does not show whose it is"}. A person confirms that the authority runs it.`);
  for (const note of notes) console.log(`read  ${note}`);
  for (const problem of problems) console.log(`FIX   ${problem}`);
  for (const { text: line } of silent) console.log(`WAIT  ${line}`);
  console.log(problems.length ? `FAIL ${problems.length} thing(s) to fix` : silent.length ? `WAIT ${country.country}: nothing to fix, but ${silent.length} official page(s) did not answer. Try later, or send it and say so` : `PASS ${country.country}: every sentence is on its official page. It is ready to send`);
  // A page that is down does not stop anybody from opening the desk. It stops a clean pass.
  if (problems.length || (silent.length && job === "check")) process.exit(1);
  // A file in countries/ also keeps its check, for the days when an official page is down. A day when one was down keeps none.
  if (!silent.length && path.dirname(path.resolve(file)) === path.join(ROOT, "countries")) {
    const kept = path.join(ROOT, "countries/checks.json");
    await writeFile(kept, `${JSON.stringify({ ...JSON.parse(await readFile(kept, "utf8")), [country.desk]: checks }, null, 1)}\n`);
    console.log("Kept this check in countries/checks.json");
  }
  if (job === "try") {
    const folder = await mkdtemp(path.join(os.tmpdir(), "desk-"));
    await buildDesk({ country, checks, folder });
    // The tags for link previews need a public address, so a desk on your computer has none.
    const index = path.join(folder, "index.html");
    await writeFile(index, (await readFile(index, "utf8")).replace("%SHARE%", ""));
    const server = siteServer(folder, { live: liveCheck({ country }) }).listen(PORT, "127.0.0.1");
    await once(server, "listening");
    console.log(`Open http://localhost:${PORT}/ and ask it something. Press Ctrl+C to stop.`);
    process.on("SIGINT", async () => { await rm(folder, { recursive: true, force: true }); process.exit(0); });
  }
}
