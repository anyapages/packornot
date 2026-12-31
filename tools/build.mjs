import { legalPages, operator } from "./legal.mjs";
import { publishPages, hostedRuntime, checkPublic } from "./share.mjs";
// Build every site into dist/, each folder complete and ready to host on its own address.
//
//   node tools/build.mjs
//   node tools/build.mjs --sites my-sites.json     use other addresses than sites.json
//
// One folder comes from traveller/. One comes from desk-kit/ for each file in countries/, so
// a new country is one new JSON file and one address in sites.json.
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { besides, quotesOf, sentenceHash } from "../live/official-pages.mjs";
import { refuseNames } from "./names.mjs";
import { deskFiles, slug, travellerFiles } from "./networks.mjs";
import { customs as customsPage } from "./customs.mjs";
import { moreItems } from "../traveller/js/items.js";
import { MEDICINES } from "../traveller/js/names.js";
import { LOOKS } from "../traveller/js/look.js";
import { compileEntry, readEntryFiles } from "./entry-rules.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VENDOR = path.join(ROOT, "vendor/agentify-website");
const json = async (file) => JSON.parse(await readFile(file, "utf8"));
const escape = (text) => String(text).replace(/[&<>"]/g, (mark) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[mark]);

/** Who needs a visa, one file for each desk that has one. Tests and new work can use another folder. */
const ENTRY_FOLDER = path.resolve(process.env.ENTRY_RULES || path.join(ROOT, "entry-rules"));

/** The visa question is on or off for every site at once: "visa" in name.json, or VISA=off for one build. */
export const visaOn = async () => process.env.VISA !== "off" && (await json(path.join(ROOT, "name.json"))).visa === true;

export async function readCountries(folder = path.join(ROOT, "countries"), entryFolder = ENTRY_FOLDER) {
  const names = (await readdir(folder)).filter((name) => name.endsWith(".json") && name !== "checks.json");
  const countries = await Promise.all(names.map((name) => json(path.join(folder, name))));
  const airline = await json(path.join(ROOT, "airline-rules/iata.json"));
  const entries = await visaOn() ? await readEntryFiles(entryFolder) : {};
  for (const country of countries) {
    if (entries[country.desk]) addEntry(country, entries[country.desk], entries);
    addAirline(country, airline);
    checkCountry(country);
  }
  return countries.sort((a, b) => a.country.localeCompare(b.country, "en"));
}

/** What airports say about liquids, in the shape the live check reads. */
export const readLiquids = () => json(path.join(ROOT, "airport-rules/liquids.json"));

/** Countries the UK has a travel advice page for, by the name in its address. */
export const readAdvice = async () => (await json(path.join(ROOT, "traveller/map/countries.json"))).countries.map(({ advice }) => advice).filter(Boolean);

/** Every site's address on this computer: the ones in sites.json, and the next free ports for the other desks. */
export async function readSites(file = path.join(ROOT, "sites.json"), countries = null) {
  const sites = await json(file);
  let port = Math.max(...Object.values(sites).map((origin) => Number(new URL(origin).port) || 0));
  for (const { desk } of countries || await readCountries()) if (!sites[desk] && port) sites[desk] = `http://localhost:${port += 1}`;
  return sites;
}

const LONGEST = 400;
/** Every text that is shown with an answer. The page has room for 400 characters of each, and more in a visa rule. */
function* textsOf(country) {
  const parts = [...Object.entries(country.rules || {}).map(([key, rule]) => [`rule ${key}`, rule]), ...besides(country), ...(country.arrests ? [["arrests", country.arrests]] : [])];
  for (const [name, part] of parts) for (const key of ["words", "translation", "note", "advice"]) if (part[key]) yield [`${name}, ${key}`, part[key]];
  for (const [name, part] of parts) for (const [passport, words] of Object.entries(part.wordsFor || {})) yield [`${name}, words for ${passport}`, words];
  for (const item of country.items || []) if (item.note) yield [`item ${item.id}, note with its rule's note`, [country.rules?.[item.enter]?.note, item.note].filter(Boolean).join(" ")];
}

/** The airlines' rules count on a flight to any country, so every desk holds them beside its own. */
function addAirline(country, { sources, rules, changes, items }) {
  Object.assign(country.sources, structuredClone(sources));
  country.changes = { ...country.changes, ...structuredClone(changes) };
  for (const item of items) {
    const own = country.items.find(({ id }) => id === item.id);
    if (own) own.changes = [...(own.changes || []), ...item.changes];
    else { country.items.push(structuredClone(item)); Object.assign(country.rules, structuredClone(rules)); }
  }
}

/** Put a country's visa rules, and the pages they rest on, beside its rules for bags. */
function addEntry(country, file, shared) {
  if (file.home?.length !== 1 || file.home[0] !== country.code) throw new Error(`${country.desk}: "home" of its visa file must be ["${country.code}"]`);
  const { entry, sources } = compileEntry(file, shared);
  for (const key of Object.keys(sources)) if (country.sources[key]) throw new Error(`${country.desk}: two sources are called ${key}`);
  Object.assign(country.sources, sources);
  country.entry = entry;
}

/** Refuse visa rules that leave something open: each passport leads to a sentence, and each address is a page to open. */
function checkEntry({ entry, code }, fail) {
  const address = (at, name) => { if (!at?.name || !/^https:\/\//.test(at.url || "")) fail(`${name} needs a name and an https address`); };
  const day = (value) => /^\d{4}-\d\d-\d\d$/.test(value);
  address(entry.apply, "where to apply");
  for (const name of ["online", "centres"]) if (entry[name]) address(entry[name], `apply, ${name},`);
  for (const [key, rule] of Object.entries(entry.rules)) {
    for (const [name, most] of [["days", 365], ["months", 12], ["per", 365]]) if (rule[name] !== undefined && !(Number.isInteger(rule[name]) && rule[name] > 0 && rule[name] <= most)) fail(`entry rule ${key}: ${name} must be a whole number`);
    if (rule.until && !day(rule.until)) fail(`entry rule ${key}: until must be a day, such as 2027-12-31`);
    if (rule.onlyIf && !((rule.condition || rule.wordsFor) && rule.otherwise)) fail(`entry rule ${key} has a condition, so it needs onlyIfWords and otherwise`);
    if (rule.verdict === "ask" && !rule.note) fail(`entry rule ${key} says "ask first" and needs a note that says why`);
  }
  for (const passport of [...Object.keys(entry.passports), ...(entry.exceptions || []).flatMap(({ passports }) => passports || [])]) if (!/^[A-Z]{2}$/.test(passport)) fail(`${passport} is no passport code`);
  if (Object.hasOwn(entry.passports, code)) fail("its own passport is no visitor's passport");
  if (entry.window && !(entry.parts[entry.window].months > 0 || entry.parts[entry.window].days > 0)) fail("the time to apply needs its months or its days");
}

/** A day that exists, such as 2026-12-31. */
const isDay = (text) => typeof text === "string" && /^\d{4}-\d\d-\d\d$/.test(text) && !Number.isNaN(Date.parse(text)) && new Date(text).toISOString().startsWith(text);

/** Refuse a rules file that would show an answer without its source. */
export function checkCountry(country) {
  const fail = (text) => { throw new Error(`${country.desk || "country"}: ${text}`); };
  if (!/^[a-z][a-z_]*$/.test(country.desk || "")) fail("desk must be a short lowercase name");
  if (!/^[A-Z]{2}$/.test(country.code || "")) fail('code must be the country\'s two-letter code, such as "JP"');
  for (const key of ["country", "city", "authority"]) if (!country[key]) fail(`${key} is missing`);
  if (!/^[A-Z]{3}$/.test(country.airport?.code || "") || !/^[A-Z]{4}$/.test(country.airport?.icao || "") || !country.airport?.timeZone) fail("airport needs its three-letter code, its four-letter code and its time zone");
  if (![country.airport.lat, country.airport.lon].every(Number.isFinite)) fail("airport needs lat and lon, its place in degrees");
  for (const key of ["sources", "rules"]) if (!Object.keys(country[key] || {}).length) fail(`${key} is empty`);
  if (!country.items?.length) fail("items is empty");
  if (!/^https:\/\//.test(country.contact?.url || "")) fail("contact needs an https address");
  for (const [key, source] of Object.entries(country.sources)) {
    if (!/^https:\/\//.test(source.url)) fail(`source ${key} needs an https address`);
    if (source.read && !/^https:\/\//.test(source.read)) fail(`source ${key}: "read" needs an https address`);
    if (source.manual && !(isDay(source.readAt) && Date.parse(source.readAt) <= Date.now())) fail(`source ${key}: "manual" needs "readAt", the day a person read the page, such as 2026-12-31`);
    if (source.manual && !(typeof source.manual === "string" && source.manual.trim())) fail(`source ${key}: "manual" says in a few words why programs may not open the page`);
    if (source.stated && !source.same && !key.startsWith("entry_")) fail(`source ${key}: "stated" is for a document that is checked by its fingerprint, so it needs "same" too. For a web page use "dated".`);
    if (source.part && !(source.part.from && source.part.to && /^[0-9a-f]{64}$/.test(source.part.same || ""))) fail(`source ${key}: "part" needs from, to and same`);
  }
  for (const [key, rule] of Object.entries(country.rules)) {
    if (!["fine", "papers", "permission", "no", "ask"].includes(rule.verdict)) fail(`rule ${key} has no known verdict`);
    if (rule.verdict !== "ask" && !(rule.words && country.sources[rule.source])) fail(`rule ${key} needs the authority's words and a source`);
    // One answer has one form. 
    if (rule.verdict === "no" && rule.label && (!rule.label.startsWith("Not allowed") || /without|unless|only|first|paper|permit|\bask\b|declare/i.test(rule.label))) fail(`rule ${key} is a no, so its label starts with "Not allowed" and names no way around it`);
    if (rule.exceptFrom && !(rule.verdict === "no" && rule.exceptFrom.every((from) => /^([A-Z]{2}|EEA|some)$/.test(from)))) fail(`rule ${key}: "exceptFrom" is for a no. It lists two-letter country codes, "EU", "EEA", or "some" when the page has exceptions that it does not list`);
    if (rule.verdict === "permission" && rule.label && !rule.label.startsWith("Needs ")) fail(`rule ${key} needs permission, so its label starts with "Needs"`);
    if (rule.verdict === "ask" && /unless|without|permission|permit/i.test(rule.label || "")) fail(`rule ${key} is not settled, so its label may not sound like a permit`);
    if (rule.cabin && !/hand luggage|hand baggage|carry-on|cabin|手提行李/i.test([rule.words, ...(rule.also || [])].join(" "))) fail(`rule ${key} says "cabin", but no sentence of the authority does`);
  }
  const most = (name) => (name.startsWith("entry") ? 640 : LONGEST);
  for (const [name, text] of textsOf(country)) if (text.length > most(name)) fail(`${name} is ${text.length} characters long. The page shows ${most(name)} at most, and nothing is cut off in silence. Choose the sentence that matters, or put more sentences under "also".`);
  for (const [name, part] of besides(country)) if (!(part.words || part.wordsFor) || !country.sources[part.source]) fail(`${name} needs the authority's words and a source`);
  for (const [name, change] of Object.entries(country.changes || {})) {
    if (!/^\d{4}-\d\d-\d\d$/.test(change.from || "") || !change.say) fail(`change ${name} needs "from", a day such as 2027-01-01, and "say", the change in a few words`);
    if (change.before && !change.also?.length) fail(`change ${name} says what the rule was "before", so it needs the authority's sentence about that under "also"`);
    for (const one of [change, change.over, change.more].filter((part) => part?.verdict)) if (!["no", "permission", "papers", "ask"].includes(one.verdict) || !one.label) fail(`change ${name} needs a label and a verdict. It cannot say "fine": a rule that gets milder waits for its day.`);
  }
  if (country.entry) checkEntry(country, fail);
  for (const [key, rule] of Object.entries(country.rules)) for (const name of rule.bring || []) if (!country.papers?.[name]) fail(`rule ${key} asks for a paper that does not exist: ${name}`);
  for (const key of Object.values(country.rules).flatMap((rule) => rule.needs || []).concat(country.items.flatMap((item) => item.needs || []))) if (!country.sources[key]) fail(`needs a source that does not exist: ${key}`);
  // A thing leads to a rule, or to a question ("?name") that leads to one.
  const known = (at) => (at.startsWith("?") ? Object.hasOwn(country.questions || {}, at.slice(1)) : Object.hasOwn(country.rules, at));
  for (const item of country.items) {
    if (![item.id, item.name].every((text) => text && typeof text === "string") || !Array.isArray(item.aliases) || !item.aliases.every((text) => typeof text === "string")) fail(`${item.id || "an item"} needs id, name and "aliases", the other words people use for it. The list may be empty`);
    if (!item.enter || !known(item.enter)) fail(`${item.id} has no rule for entering`);
    if (item.transit && !known(item.transit)) fail(`${item.id} names a transit rule that does not exist`);
    for (const name of item.changes || []) if (!country.changes?.[name]) fail(`${item.id} names a change that does not exist: ${name}`);
    if (item.named && !country.rules[item.namedIn || item.enter]) fail(`${item.id} needs namedIn, the rule its own words belong to`);
  }
  for (const [name, question] of Object.entries(country.questions || {})) {
    if (!question.ask || !question.words || !country.sources[question.source]) fail(`question ${name} needs its text, the authority's words and a source`);
    if (question.look && !Object.hasOwn(LOOKS, question.look)) fail(`question ${name}: unknown picture ${question.look}`);
    if (!question.options?.some(({ say }) => say === "not sure")) fail(`question ${name} needs the answer "not sure"`);
    for (const { say, enter = "", transit } of question.options) if (!say || /[(),]/.test(say) || !known(enter) || (transit && !known(transit))) fail(`question ${name}: “${say}” leads nowhere`);
    for (const option of question.options) if (option.say === "not sure" && [option.enter, option.transit].some((at) => country.rules[at]?.verdict === "fine")) fail(`question ${name}: "not sure" can never be allowed`);
  }
}

function fill(template, values) {
  return template.replace(/%([A-Z]+)%/g, (whole, key) => (typeof values[key] === "function" ? values[key]() : key in values ? escape(values[key]) : whole));
}

async function common(folder) {
  await cp(path.join(VENDOR, "runtime"), path.join(folder, "runtime"), { recursive: true });
  await mkdir(path.join(folder, "bridge"), { recursive: true });
  await cp(path.join(VENDOR, "templates/bridge/action-bridge.html"), path.join(folder, "bridge/action-bridge.html"));
  for (const name of ["assistant.css", "styles.css"]) await cp(path.join(ROOT, "desk-kit", name), path.join(folder, name));
  await cp(path.join(ROOT, "desk-kit/font"), path.join(folder, "font"), { recursive: true });
  await mkdir(path.join(folder, "js"), { recursive: true });
  for (const name of ["security.js", "bag-questions.js", "dom.js", "model-status.js", "demo-router.js", "steady-model.js"]) await cp(path.join(ROOT, "traveller/js", name), path.join(folder, "js", name));
  // Share only the official departure links with desks. The traveller holds the airport checks.
  const { sources } = await readLiquids();
  const cities = { DUB: "Dublin", LHR: "London", FCO: "Rome", FRA: "Frankfurt", MUC: "Munich", DXB: "Dubai" };
  const links = Object.entries(cities).map(([code, city]) => ({ code, city, url: sources[code].url }));
  await writeFile(path.join(folder, "js/airport-links.js"), `export const LINKS = ${JSON.stringify(links)};\n`);
  // How the desks read everyday words and amounts. The page reads a typed question the same way.
  for (const name of ["passage.js", "chat-voice.js", "packing.js", "classes.js", "kinds.js", "entry-core.js", "everyday.js", "said.js", "supply.js", "tongues.js", "when.js"]) await cp(path.join(ROOT, "desk-kit/js", name), path.join(folder, "js", name));
}

async function writeJson(folder, files) {
  for (const [name, value] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(folder, name)), { recursive: true });
    await writeFile(path.join(folder, name), `${JSON.stringify(value, null, 2)}\n`);
  }
}

// AI Catalog 0.9. The manifest names the network and links to it via networks[].hocon.
function writeCatalog(folder, entries) {
  return writeJson(folder, { ".well-known/ai-catalog.json": { specVersion: "0.9", entries } });
}

export async function build({ sites, countries, codeLink = false, out = path.join(ROOT, "dist") }) {
  for (const country of countries) if (!sites[country.desk]) throw new Error(`No address for ${country.desk} in the sites file`);
  const details = operator(sites);
  await refuseNames(ROOT);
  await rm(out, { recursive: true, force: true });
  const traveller = path.join(out, "traveller");
  await cp(path.join(ROOT, "traveller"), traveller, { recursive: true });
  await common(traveller);
  await writeNames(traveller, countries, true);
  await cp(path.join(ROOT, "vendor/three"), path.join(traveller, "three"), { recursive: true });
  // The helper that looks at a picture. A browser loads it only when a picture is chosen.
  await cp(path.join(ROOT, "vendor/look"), path.join(traveller, "look"), { recursive: true });
  // The project's name is in name.json and nowhere else. The headline is a question, not the name.
  const { name: NAME } = await json(path.join(ROOT, "name.json"));
  const singapore = countries.find(({ desk }) => desk === "singapore");
  const gum = singapore?.rules.gum;
  const customs = singapore?.sources[gum?.source];
  const checks = await json(path.join(ROOT, "countries/checks.json"));
  const { issuer } = await json(path.join(ROOT, "entry-rules/schengen.json"));
  if (sentenceHash(issuer.words) !== issuer.sha256) throw Error("Check the Schengen visa FAQ quotation");
  await writeFile(path.join(traveller, "js/issuer.js"), `export const issuer = ${JSON.stringify(issuer)};\n`);
  const savedGum = checks.singapore?.[gum?.source];
  const visa = countries.some(({ entry }) => entry);
  // One lazy local book for all destinations. Its request reveals no selection.
  const entries = {};
  for (const { desk, country, code, airport, entry, sources } of countries.filter(one => one.entry)) {
    const pages = Object.fromEntries(Object.entries(sources).filter(([id]) => id.startsWith("entry_")));
    const book = { desk, country, code, airport, entry, sources: pages, rules: {}, items: [] };
    const saved = { ...Object.fromEntries(Object.keys(pages).map(id => [id, checks[desk]?.[id]])), ...readByPerson(book) };
    const hashes = Object.keys(pages).flatMap(id => quotesOf(book, id).flatMap(([, lines]) => lines.map(line => [line, sentenceHash(line)])));
    entries[desk] = { ...book, saved, hashes };
  }
  await writeFile(path.join(traveller, "js/visas.js"), `export default ${JSON.stringify(entries)};\n`);
  const whole = await readFile(path.join(traveller, "index.html"), "utf8");
  const page = visa ? whole : whole.replace(/ *<form id="trip"[\s\S]*?<\/form>\n/, "");
  await writeFile(path.join(traveller, "index.html"), fill(page, { NAME, GUM: () => savedGum?.found.includes("gum") ? `<details class="gum" data-checked="${escape(savedGum.checkedAt)}"><summary>Can Ava take chewing gum to Singapore?</summary>
        <p>Singapore Customs lists ordinary chewing gum under Prohibited Goods.</p>
        <blockquote>${escape(gum.words)}</blockquote>
        <a href="${escape(customs.url)}">${escape(customs.name)}</a> · Updated ${day(savedGum.pageDate)} · Checked ${day(savedGum.checkedAt)}</details>` : "", DESKS: () => countries.map((country) => `<a href="${escape(sites[country.desk])}/">${escape(country.country)}</a>`).join(", ").replace(/, (<a[^,]+)$/, " and $1") }));
  const tries = await json(path.join(ROOT, "evidence/ai-tries.json"));
  // Where each desk lives and its airport. No rules: this site has none.
  const desks = Object.fromEntries(countries.map((country) => [country.desk, { customs: customsPage(country), ids: country.items.map(item => item.id), tool: slug(country), place: country.country, city: country.city, airport: country.airport.code, timeZone: country.airport.timeZone, lat: country.airport.lat, lon: country.airport.lon, code: country.code, origin: new URL(sites[country.desk]).origin }]));
  await writeFile(path.join(traveller, "js/desks.js"), `// Made by tools/build.mjs from countries/ and the sites file.\nexport const DESKS = ${JSON.stringify(desks, null, 2)};\n\n// Do the desks answer about visas?\nexport const VISA = ${visa};\n\n// Things that only some desks have a rule for.\nexport const MORE = ${JSON.stringify(moreItems(countries, MEDICINES).map(({ id, name, short, aliases }) => ({ id, name, short, aliases })))};\n\n// From the saved comparison.\nexport const AI_TRIES = ${JSON.stringify({ asked: tries.asked, times: tries.times ?? tries.answers.length, allowed: tries.patchAllowed })};\n`);
  const liquids = await readLiquids();
  const airportChecks = (await json(path.join(ROOT, "countries/checks.json"))).airports || {};
  await writeFile(path.join(traveller, "js/airport-rules.js"), `// Made by tools/build.mjs from airport-rules/liquids.json.\nexport const LIQUIDS = ${JSON.stringify({ sources: liquids.sources, rules: liquids.rules, things: liquids.things })};\n\n// The last time tools/check-words.mjs found these words on the airports' pages.\nexport const SAVED = ${JSON.stringify(airportChecks)};\n${hashTable(liquids, airportChecks)}\n`);
  const airline = await json(path.join(ROOT, "airline-rules/iata.json"));
  await writeFile(path.join(traveller, "js/airline.js"), `export const AIRLINE = ${JSON.stringify({ ...airline, checked: Object.fromEntries(Object.keys(airline.sources).map(id => [id, checks.singapore[id]?.checkedAt])) })};\n`);
  await writeJson(traveller, travellerFiles(countries, sites));
  await writeFile(path.join(traveller, "saved.html"), fill(await readFile(path.join(traveller, "saved.html"), "utf8"), { NAME }));

  const example = await readFile(path.join(ROOT, "examples/smallest-desk.json"), "utf8");
  // Keep the configured desk origin in the example file, off the visitor page.
  const [, lines] = /\/\/ Ask\n([\s\S]*?)\n\/\/ Show/.exec(await readFile(path.join(ROOT, "examples/ask-a-desk.html"), "utf8"));
  const asking = lines.replace(/^const desk = .*$/m, 'const desk = JAPAN_DESK_ORIGIN;');
  // The one line that puts the box on another site, with this site's own address.
  const [, line] = /<!-- Box -->\n(.*)\n<!-- End -->/.exec(await readFile(path.join(ROOT, "examples/your-site.html"), "utf8"));
  const box = line.replace("http://localhost:4900", new URL(sites.traveller).origin);
  await writeFile(path.join(traveller, "run-a-desk.html"), fill(await readFile(path.join(traveller, "run-a-desk.html"), "utf8"), { NAME, EXAMPLE: example, ASK: () => escape(asking), BOX: () => escape(box) }));
  await writeFile(path.join(traveller, "box.html"), fill(await readFile(path.join(traveller, "box.html"), "utf8"), { NAME }));
  const catalogEntries = [];
  for (const country of countries) {
    const { desk } = country;
    const url = new URL("/agent-manifest.json", sites[desk]).href;
    const entry = {
      identifier: url, type: "application/json", url,
      displayName: `${country.country} bag desk, unofficial`,
      tags: [desk, slug(country), "nsdeploy"],
    };
    catalogEntries.push(entry);
    const folder = path.join(out, desk);
    await buildDesk({ country, checks: checks[desk] || {}, folder });
    await writeCatalog(folder, [entry]);
  }
  await writeCatalog(traveller, catalogEntries);
  const voiceDir = path.join(traveller, "voice");
  const clips = await readdir(voiceDir);
  const agentLines = JSON.parse(await readFile(path.join(voiceDir, "lines.json"), "utf8"));
  const available = Object.entries(agentLines).filter(([id]) => clips.includes(id + ".mp3"));
  await writeFile(path.join(voiceDir, "available.json"), JSON.stringify(Object.fromEntries(available)));
  await writeWorld({ traveller, countries, checks, out });
  const names = ["traveller", ...countries.map(country => country.desk)];
  // Freeze the same saved replies that the desks show without scripts.
  const examples = [];
  for (const [label, desk, visit, verdict] of [["transit","singapore","transit","fine"], ["entry","singapore","enter","permission"], ["australia","australia","enter","papers"]]) {
    const js = path.join(out, desk, "js");
    const { answer } = await import(pathToFileURL(path.join(js,"rules-desk.js")));
    const { SAVED } = await import(pathToFileURL(path.join(js,"rules.js")));
    const [reply] = answer({items:["codeine"],visit}, SAVED).answers;
    if (reply.verdict !== verdict || !reply.words || !reply.checkedAt || (label === "entry" && reply.apply?.days !== 14)) throw Error("Review hotel demo for " + label);
    examples.push(`export const ${label} = ${JSON.stringify(reply)};`);
  }
  await writeFile(path.join(traveller,"js/example.js"), examples.join("\n"));
  await writeFile(path.join(traveller, "desks.html"), directory(countries, checks, sites));
  await publishPages(out, sites, countries, NAME, codeLink);
  if (Object.values(sites).some(site => site.startsWith("https:"))) {
    for (const site of names) await hostedRuntime(path.join(out, site));
  }
  await legalPages(ROOT, out, sites, details, NAME, escape, codeLink);
  if (Object.values(sites).some(site => site.startsWith("https:"))) {
    await checkPublic(out);
  }
  return names;
}

/**
 * The world map's data: which countries have a desk, and what each desk's own code answers for
 * each thing from its last saved check. The map says so. A live answer still comes from the desk.
 */
async function writeWorld({ traveller, countries, checks, out }) {
  const file = path.join(traveller, "map/countries.json");
  const world = await json(file);
  const [listed, atlas] = [new Map(world.countries.map((country) => [country.id, country])), {}];
  for (const country of countries) {
    if (!listed.has(country.code)) throw new Error(`${country.desk}: ${country.code} is not a country on the map`);
    Object.assign(listed.get(country.code), { desk: country.desk });
    const { answer } = await import(pathToFileURL(path.join(out, country.desk, "js/rules-desk.js")));
    const items = country.items.map(({ id }) => id);
    const [enter, transit] = ["enter", "transit"].map((visit) => answer({ items, visit }, checks[country.desk] || {}).answers);
    atlas[country.desk] = Object.fromEntries(items.map((id, i) => [id, { enter: enter[i].verdict, says: enter[i].label, ...(enter[i].exceptFrom ? { exceptFrom: enter[i].exceptFrom } : {}), ...(country.items[i].transit ? { transit: transit[i].verdict, transitSays: transit[i].label } : {}), checkedAt: enter[i].checkedAt || "" }]));
  }
  await writeFile(file, `${JSON.stringify(world)}\n`);
  await writeFile(path.join(traveller, "map/atlas.json"), `${JSON.stringify(atlas)}\n`);
}

function directory(countries, checks, sites) {
  const title = `Our ${countries.length} desks`;
  const sections = countries.map(book => {
    const saved = { ...checks[book.desk], ...readByPerson(book) };
    const topics = [...new Set(book.items.map(item => item.name))];
    if (book.entry) topics.push("Visitor visas");
    const rows = Object.entries(book.sources).map(([id, page]) => {
      const date = saved[id]?.checkedAt;
      const label = date ? `Checked <time datetime="${date.slice(0, 10)}">${day(date)}</time>` : "No recorded check";
      return `<li><a href="${escape(page.url)}">${escape(page.name)}</a><br>${label}${page.manual ? " by hand" : ""}</li>`;
    });
    return `<section><h2><a href="${escape(sites[book.desk])}/">${escape(book.country)}</a></h2>
      <p>${topics.map(escape).join(" · ")}</p><ul>${rows.join("\n")}</ul></section>`;
  });
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title}</title><link rel="stylesheet" href="styles.css">
    <main class="wrap desk directory"><a href="./">Back to the bag</a><h1>${title}</h1>
    <p>Choose a country to ask its desk. Each link below it opens an official source. Dates show when we last checked our saved copies.</p>
    ${sections.join("\n")}</main></html>`;
}

// Catch edits between a saved read and the build. New desks can still run with live checks alone.
function hashTable(country, checks) {
  const values = new Map();
  for (const key of Object.keys(country.sources)) {
    const saved = checks[key];
    for (const [id, sentences] of quotesOf(country, key)) {
      for (const words of sentences) {
        const hash = sentenceHash(words);
        if (saved?.sha256 && saved.found.includes(id) && !saved.sha256.includes(hash)) {
          throw new Error(`${country.desk}/${key}/${id} differs from the saved copy. Check the source again.`);
        }
        values.set(words, hash);
      }
    }
  }
  return `export const HASHES = new Map(${JSON.stringify([...values])});`;
}

/** What a person found on the pages that programs may not open, with the day it was read. */
export const readByPerson = (country) => Object.fromEntries(Object.entries(country.sources).filter(([, source]) => source.manual).map(([key, source]) => [key, { checkedAt: `${source.readAt}T12:00:00.000Z`, same: true, pageDate: source.stated || "", found: quotesOf(country, key).map(([name]) => name) }]));

const day = (iso) => new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * The desk's rules as plain text in its page, for search engines, other agents and anybody
 * without scripts. They come from the last saved check, and every one says so with its date.
 * The page's own script puts the live check in their place.
 */
export function rulesAsText({ country, items, answer, checks }) {
  function proof({ url, words, checkedAt, sha256 }) {
    if (!words) return "";
    return `<details class="proof"><summary>Where this comes from</summary><p><a href="${escape(url)}">${escape(url)}</a> Saved check of ${day(checkedAt)}, not a live answer. Read on ${escape(checkedAt.slice(0, 10))} UTC.</p><blockquote>${escape(words)}</blockquote><p>SHA-256 <code>${sha256}</code></p></details>`;
  }
  return items.map(({ id, name }) => {
    const [transit] = answer({ items: [id], visit: "transit" }, checks).answers;
    const [found] = answer({ items: [id], visit: "enter" }, checks).answers;
    const { label, words, translation, note, url, source, by, pageDate, checkedAt, question, open, changes = [] } = found;
    const dates = [...(pageDate ? [`Page last updated: ${day(pageDate)}.`] : []), ...(checkedAt ? [`Saved check of ${day(checkedAt)}, not a live answer.`] : [])];
    const cited = url ? [[`<a href="${escape(url)}">${escape(source)}</a>${by ? `, advice from ${escape(by)}` : ""}.`, ...dates].join(" ")] : [];
    return [`<h3>${escape(name)}, into ${escape(country)}</h3>`, `<p>${escape(label)}</p>`, proof(found), ...(words && translation ? [`<p>Our translation: ${escape(translation)}</p>`] : []),
      ...(question ? [`<p>The desk asks: ${escape(question.ask)}</p>`] : []), ...(note ? [`<p>${escape(note)}</p>`] : []), ...(open ? [`<p>Ask ${escape(open)}.</p>`] : []), ...changes.filter(({ say }) => say).map((change) => `<p>From ${day(change.from)}${change.airline ? ", airline rule" : ""}: ${escape(change.say)}.</p>`), ...cited.map((line) => `<p class="source">${line}</p>`),
      ...changes.map(proof), ...(transit.words ? [`<p>Staying in the airport. ${escape(transit.label)}</p>`, proof(transit)] : [])].join("\n");
  }).join("\n");
}

// Keep the compound-name guard in sync with the rules available on this site.
async function writeNames(folder, countries, traveller = false) {
  const names = new Set(countries.flatMap(country => country.items.flatMap(item => [item.id, item.name, ...item.aliases])));
  const ingredients = [];
  const groups = new Map();
  const packetNames = {};
  for (const country of countries) for (const item of country.items) {
    if (!["?cold", "?sleep", "?pain", "?diet", "?adhd"].includes(item.enter)) continue;
    for (const alias of item.aliases) groups.set(alias, item.id);
    const question = country.questions[item.enter.slice(1)];
    if (!question.many) continue;
    for (const { say, also = [] } of question.options) for (const name of [say, ...also]) {
      if (/^\p{L}+$/u.test(name) || name === "mixed amphetamine salts") {
        names.add(name);
        groups.set(name, item.id);
        ingredients.push([item.id, name]);
        (packetNames[country.desk] ||= []).push([item.id, name]);
      }
    }
  }
  const data = traveller ? { groups: Object.fromEntries(groups), packetNames } : { ingredients };
  await writeFile(path.join(folder, "js/item-names.js"), Object.entries({ names: [...names], ...data })
    .map(([key, value]) => `export const ${key} = ${JSON.stringify(value)};\n`).join(""));

}

/** One country's website, agent and bridge. :param checks: what the checker found, kept for when a page is down. */
export async function buildDesk({ country, checks, folder }) {
  await cp(path.join(ROOT, "desk-kit"), folder, { recursive: true });
  await common(folder);
  await writeNames(folder, [country]);
  const files = deskFiles(country);
  const hashes = hashTable(country, checks);
  checks = { ...checks, ...readByPerson(country) };
  await writeFile(path.join(folder, "js/rules.js"), `// Made by tools/build.mjs from countries/${country.desk}.json.\nexport const RULES = ${JSON.stringify({ ...country, customs: customsPage(country) }, null, 2)};\n\n// The last time tools/check-words.mjs found these words on the official pages.\nexport const SAVED = ${JSON.stringify(checks, null, 2)};\n${hashes}\n`);
  const template = await readFile(path.join(folder, "index.html"), "utf8");
  const { answer } = await import(pathToFileURL(path.join(folder, "js/rules-desk.js")));
  await writeFile(path.join(folder, "index.html"), fill(template, { RULES: () => rulesAsText({ country: country.country, items: country.items, answer, checks }), COUNTRY: country.country, AUTHORITY: country.authority, SAMPLE: files["agent-manifest.json"].networks[0].sample_queries[0] }));
  await writeJson(folder, files);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf("--sites");
  const countries = await readCountries();
  const sites = await readSites(at > 0 ? path.resolve(process.argv[at + 1]) : undefined, countries);
  if (at > 0 && Object.values(sites).some(site => !site.startsWith("https://"))) throw Error("Public builds require HTTPS");
  console.log(`Built ${(await build({ sites, countries })).map((name) => `dist/${name}`).join(", ")}`);
  console.log(`Networks: bag_check, ${countries.map(slug).join(", ")}`);
}
