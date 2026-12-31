// Plain checks on the rules, the scripted model and the published files. No browser.
//   node --test tests/*.test.mjs
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { samples } from "../tools/networks.mjs";
import { readSites, build, checkCountry, readCountries, ROOT } from "../tools/build.mjs";
import { kilometres } from "../traveller/js/earth.js";
import { handleDemoRouter, scriptedReply } from "../traveller/js/demo-router.js";

const sites = await readSites();
const countries = await readCountries();
const out = await mkdtemp(path.join(os.tmpdir(), "bag-"));
await build({ sites, countries, out });
const { ITEMS, LONGEST_REQUEST, trip } = await import(path.join(out, "traveller/js/trip.js"));
const { find, makeIndex } = await import(path.join(out, "traveller/js/find.js"));
const { knownAnswer } = await import(path.join(out, "traveller/js/ask-back.js"));
const desks = Object.fromEntries(await Promise.all(countries.map(async (country) => [country.desk, await import(path.join(out, country.desk, "js/rules-desk.js"))])));
const checks = JSON.parse(await readFile(path.join(ROOT, "countries/checks.json"), "utf8"));
const NOW = Math.max(...Object.values(checks).flatMap((seen) => Object.values(seen).map(({ checkedAt }) => Date.parse(checkedAt))));
const ask = (desk, items, visit, told) => desks[desk].answer({ items, visit, told: new Map(Object.entries(told || {}).map(([id, text]) => [id, ` ${text} `])) }, checks[desk], NOW);
/** The same as a desk reads it, from the request as it is sent. */
const sent = (desk, request) => { const asked = desks[desk].readRequest(request); return desks[desk].answer(asked, checks[desk], NOW).answers.map(({ item, verdict }) => `${item} ${verdict}`).join(", "); };
const verdict = (desk, item, visit) => ask(desk, [item], visit).answers[0].verdict;
const ALL = ITEMS.map(({ id }) => id);
const { countries: PLACES } = JSON.parse(await readFile(path.join(ROOT, "traveller/map/countries.json"), "utf8"));
test.after(() => rm(out, { recursive: true, force: true }));

test("the gum hook quotes the dated Customs exception and keeps nicotine gum separate", async () => {
  const page = await readFile(path.join(out, "traveller/index.html"), "utf8");
  const [gum] = ask("singapore", ["chewing-gum"], "enter").answers;
  assert.match(gum.words, /excluding Health Sciences Authority approved oral dental and medicinal chewing gum/);
  assert.ok(page.includes(gum.words) && page.includes(gum.url));
  assert.match(page, /Updated 24 February 2026 · Checked 30 December 2026/);
  assert.equal(sent("singapore", "Entering the country: nicotine chewing gum?"), "nicotine-patch no");
});

test("the question on the page has one right answer", () => {
  const bag = "power bank (no CCC mark, a flight inside China), zolpidem, dextromethorphan, paracetamol";
  assert.equal(sent("china", `Entering the country: ${bag}?`), "power-bank no, paracetamol fine, dextromethorphan papers, zolpidem papers");
});

// Checks the current rule for each of these.
const CORRECTED = [
  ["Singapore, cold tablets: was allowed", "singapore", "cold tablets", "cold-medicine asks"],
  ["Singapore, cold medicine with dextromethorphan: was allowed", "singapore", "cold medicine (dextromethorphan)", "cold-medicine permission"],
  ["Malaysia, cold tablets: was bring your prescription", "malaysia", "cold tablets", "cold-medicine asks"],
  ["Malaysia, cold medicine with pseudoephedrine: was bring your prescription", "malaysia", "cold medicine (pseudoephedrine)", "cold-medicine ask"],
  ["Philippines, pseudoephedrine: was a loose ask first", "philippines", "pseudoephedrine", "pseudoephedrine asks"],
  ["Philippines, pseudoephedrine without a prescription", "philippines", "pseudoephedrine (bought without a prescription)", "pseudoephedrine ask", /leave it at home/i],
  ["Hong Kong, sleeping pills: was bring your prescription", "hong_kong", "sleeping pills", "sleeping-tablets asks"],
  ["Hong Kong, diazepam: was bring your prescription", "hong_kong", "sleeping tablets (diazepam)", "sleeping-tablets permission"],
  ["Thailand, zolpidem: the limit on days was missing", "thailand", "zolpidem", "zolpidem asks"],
  ["Thailand, zolpidem for 31 to 90 days: was bring your prescription", "thailand", "zolpidem (31 to 90 days)", "zolpidem permission"],
  ["Thailand, cold medicine with codeine: was bring your prescription", "thailand", "cold medicine (codeine)", "cold-medicine permission"],
  ["Indonesia, paracetamol: the limit on days was missing", "indonesia", "paracetamol", "paracetamol asks"],
  ["India, a drone: was ask first", "india", "drone", "drone no"],
  ["UAE, a vape: was no rule found", "uae", "vape", "vape permission"],
  ["Singapore, ordinary chewing gum", "singapore", "ordinary chewing gum", "chewing-gum no", /Not allowed for ordinary chewing gum/],
  ["Singapore, nicotine gum bought abroad", "singapore", "nicotine gum", "nicotine-patch no"],
  ["Singapore, nicotine lozenges bought abroad", "singapore", "nicotine lozenges", "nicotine-patch no"],
  ["Singapore, nicotine patches bought abroad", "singapore", "nicotine patches", "nicotine-patch no"],
];
// Each of these desks gives an answer with its official sentence.
// The last column is what the sentence, our translation or the note has to say.
const FOUND = [
  ["japan", "vape", "vape asks", /nicotine are medicines/],
  ["japan", "vape (it has nicotine)", "vape fine", /60 cartridges, or 120 ml/],
  ["japan", "vape (no nicotine)", "vape ask", /not regulated by this law/],
  ["japan", "vape (not sure)", "vape ask", /count it as a medicine/],
  ["turkiye", "vape", "vape fine", /“up to 10 disposable e-cigarettes” have been changed to “up to 3/],
  ["united_states", "vape", "vape papers", /declare all tobacco and vape products/],
  ["georgia", "vape", "vape ask", /50 ml/],
  ["poland", "vape", "vape ask", /50 millilitres/],
  ["kenya", "vape", "vape ask", /prohibited in all public places/],
  ["malaysia", "vape", "vape ask", /vaporizer smoking/],
  ["new_zealand", "vape", "vape ask", /no border controls/],
  ["new_zealand", "food", "food ask", /illegal to import most food products/],
  ["new_zealand", "fruit", "fruit ask", /illegal to import most food products/],
  ["italy", "codeine", "codeine papers", /competent health authority of the country you come from/],
  ["italy", "zolpidem", "zolpidem papers", /single pack/],
  ["italy", "lisdexamfetamine", "lisdexamfetamine ask", /did not find a page/],
  ["italy", "sleeping tablets (diazepam)", "sleeping-tablets papers", /outside Italy/],
  ["italy", "cold medicine (not sure)", "cold-medicine ask", /depends on what is in it/],
  ["uae", "zolpidem", "zolpidem permission", /maximum one month/],
  ["uae", "lisdexamfetamine", "lisdexamfetamine permission", /attested medical report/],
  ["uae", "pseudoephedrine", "pseudoephedrine ask", /Treat it as controlled/],
  ["uae", "cold medicine (codeine, pseudoephedrine)", "cold-medicine permission", /controlled substances/],
  ["uae", "sleeping tablets (not sure)", "sleeping-tablets ask", /treat it as controlled/],
  ["nigeria", "paracetamol", "paracetamol ask", /Paracetamol Tablets/],
  ["nigeria", "beef", "meat ask", /pork and beef/],
  ["nigeria", "cannabis", "cannabis no", /severe penalties/],
  ["egypt", "binoculars", "binoculars permission", /prior approval/],
  ["rwanda", "drone", "drone papers", /Declare your drone/],
];
for (const [desk, thing, expected, says] of FOUND) test(`found on an official page: ${desk}, ${thing}`, () => {
  const request = `Entering the country: ${thing}?`;
  assert.equal(sent(desk, request), expected);
  const [one] = desks[desk].answer(desks[desk].readRequest(request), checks[desk], NOW).answers;
  assert.match([one.words, one.translation, one.note, one.question?.ask].join(" "), says);
  assert.match(one.url, /^https:/);
});

test("in the airport, Türkiye sets no limit on a vape", () => assert.equal(verdict("turkiye", "vape", "transit"), "fine"));

test("advice from another country's foreign ministry is always called that", () => {
  for (const country of countries) for (const { url, by } of Object.values(country.sources)) {
    if (/gov\.uk\/foreign-travel-advice/.test(url)) assert.equal(by, "the United Kingdom", `${country.desk} ${url}`);
    if (/travel\.gc\.ca/.test(url)) assert.equal(by, "Canada", `${country.desk} ${url}`);
  }
});

for (const [name, desk, thing, expected, label = /./] of CORRECTED) test(`corrected: ${name}`, () => {
  const request = `Entering the country: ${thing}?`;
  assert.equal(sent(desk, request), expected);
  assert.match(desks[desk].answer(desks[desk].readRequest(request), checks[desk], NOW).answers[0].label, label);
});

test("corrected: a brand that also sells cold medicine never gets a yes, in any country", () => {
  for (const desk of Object.keys(desks)) for (const brand of ["Tylenol", "Panadol"]) assert.ok(!/ (fine|papers)$/.test(sent(desk, `Entering the country: ${brand}?`)), `${desk}, ${brand}`);
});

test("corrected: Singapore's codeine rule has no limit of 20 tablets, which left its page in 2026", () => {
  const singapore = countries.find(({ desk }) => desk === "singapore");
  assert.ok(!/\b(20|twenty)\b(?!\d)[^"]{0,20}(tablet|dos|unit|pill)/i.test(JSON.stringify(singapore)));
  for (const thing of ["codeine", "codeine 20 tablets", "painkillers (codeine)"]) assert.match(sent("singapore", `Entering the country: ${thing}?`), / permission$/, thing);
});

test("every desk understands the words this site sends for each thing it has a rule for", () => {
  let read = 0;
  for (const { desk, items } of countries) for (const { id } of items) {
    read += 1;
    assert.deepEqual(desks[desk].readRequest(trip.request({ visit: "enter", items: [id], told: {} })).items, [id], `${desk}, ${id}`);
  }
  assert.ok(read > 500, `${read} read`);
});

test("no label names a brand", () => {
  for (const name of [...countries.flatMap(({ items }) => items.map((item) => item.name)), ...ITEMS.flatMap((item) => [item.name, item.short])]) assert.ok(!/adderall|ritalin|concerta|vyvanse|elvanse|sudafed|tylenol|panadol|ambien|nurofen|zyn\b/i.test(name), name);
});

test("China asks for the mark on a power bank, and only then answers", () => {
  const bank = (told) => sent("china", `Entering the country: power bank${told && ` (${told})`}?`);
  const { question } = ask("china", ["power-bank"], "enter").answers[0];
  assert.equal(question.ask, "Is there a CCC mark printed on it?");
  assert.equal(ask("china", ["power-bank"], "enter", { "power-bank": "no ccc mark" }).answers[0].question.ask, "Are you flying inside China?");
  assert.equal(bank(""), "power-bank asks");
  for (const mark of ["no CCC mark", "a CCC mark I cannot read", "a recalled model"]) {
    assert.equal(bank(mark), "power-bank asks", mark);
    assert.equal(bank(`${mark}, a flight inside China`), "power-bank no", mark);
    assert.equal(bank(`${mark}, only international flights`), "power-bank ask", `${mark}: the notice does not cover it, and that is no yes`);
  }
  assert.equal(bank("not sure"), "power-bank ask");
  assert.equal(bank("a CCC mark I can read"), "power-bank asks", "the size decides next");
  assert.equal(bank("a CCC mark I can read, 100 Wh or less"), "power-bank fine");
  assert.equal(bank("a CCC mark I can read, more than 160 Wh"), "power-bank no");
});

test("the same thing gets a different answer in a different place", () => {
  const doha = ask("qatar", ["vape"], "transit").answers[0];
  assert.equal(doha.verdict, "ask");
  assert.match(doha.note, /entry rule for this item but no transit rule/);
  assert.equal(verdict("singapore", "codeine", "transit"), "fine");
  assert.equal(verdict("singapore", "codeine", "enter"), "permission");
  assert.equal(verdict("japan", "amphetamine", "enter"), "no");
  assert.equal(verdict("japan", "lisdexamfetamine", "enter"), "permission");
  assert.equal(verdict("thailand", "amphetamine", "enter"), "no");
  assert.equal(verdict("uae", "codeine", "enter"), "permission");
});

test("where a page does not settle it, the answer is not confirmed, with someone to ask", () => {
  for (const [desk, item, visit] of [["thailand", "codeine", "transit"], ["japan", "nicotine-patch", "enter"], ["thailand", "lisdexamfetamine", "enter"]]) {
    const result = ask(desk, [item], visit);
    assert.equal(result.answers[0].verdict, "ask", `${desk} ${item}`);
    assert.match(result.contact.url, /^https:\/\//);
  }
});

test("every firm answer shows the authority's words, a link and when it was checked", () => {
  for (const [desk, { KNOWN }] of Object.entries(desks)) for (const visit of ["transit", "enter"]) {
    const { answers } = ask(desk, ALL, visit);
    assert.equal(answers.length, KNOWN.length);
    for (const answer of answers) if (answer.question) assert.ok(answer.words && answer.question.options.some(({ say }) => say === "not sure"), answer.item);
    else if (answer.verdict === "again") assert.ok(/We have no check of/.test(answer.note), `${desk} ${answer.item}: ${answer.note}`);
    else if (answer.verdict !== "ask") {
      assert.ok(answer.words && answer.url.startsWith("https://") && answer.checkedAt, answer.item);
    }
  }
});

test("a request is read in full: slips are understood, unknown things are named", () => {
  const read = (text) => { const { told, vague, called, ...rest } = desks.singapore.readRequest(text); return rest; };
  assert.deepEqual(read("Only in the airport: codeine, nicotine-ppatch, paracetamig"), { items: ["codeine", "nicotine-patch", "paracetamol"], visit: "transit", unknown: [] });
  assert.deepEqual(read("Entering the country: Ritalin, a drone"), { items: ["methylphenidate"], visit: "enter", unknown: ["a drone"] });
  assert.deepEqual(read("Can I bring Tylenol 3 into Singapore?").items, ["codeine"]);
  assert.deepEqual(read("Can I bring methamphetamine to Japan?").items, []);
  assert.equal(read("codeine").visit, "", "it does not guess how the traveller passes through");
});

test("a desk asks for what its own rule depends on, and the answer decides", () => {
  const strength = ask("japan", ["codeine"], "enter").answers[0].question;
  assert.match(strength.help, /only mg, choose “Not sure” and ask a pharmacist/);
  assert.deepEqual(knownAnswer(strength, [], "codeine 30 mg to Japan"), []);
  assert.equal(sent("japan", "Entering the country: codeine?"), "codeine asks");
  assert.equal(sent("japan", "Entering the country: codeine (1% or less)?"), "codeine fine");
  assert.equal(sent("japan", "Entering the country: codeine (more than 1%)?"), "codeine permission");
  assert.equal(sent("japan", "Entering the country: codeine (not sure)?"), "codeine ask");
  assert.equal(sent("japan", "Entering the country: pseudoephedrine (more than 10%), codeine (1% or less)?"), "codeine fine, pseudoephedrine permission");
  assert.equal(sent("singapore", "Entering the country: codeine?"), "codeine permission", "Singapore's rule does not depend on strength, so it does not ask");
  // An ingredient can lead to a second question. With two ingredients, the strictest answer stands.
  assert.equal(sent("japan", "Entering the country: cold medicine (codeine or dihydrocodeine)?"), "cold-medicine asks");
  assert.equal(sent("japan", "Entering the country: cold medicine (codeine or dihydrocodeine, 1% or less)?"), "cold-medicine fine");
  assert.equal(sent("japan", "Entering the country: cold medicine (pseudoephedrine or ephedrine, codeine or dihydrocodeine, 10% or less, more than 1%)?"), "cold-medicine permission");
  assert.equal(sent("japan", "Entering the country: cold medicine (codeine or dihydrocodeine, not sure)?"), "cold-medicine ask");
  assert.equal(sent("singapore", "Entering the country: cold medicine (dextromethorphan)?"), "cold-medicine permission");
  assert.equal(sent("thailand", "Entering the country: cold medicine (pseudoephedrine)?"), "cold-medicine papers");
});

test("one thing alone is a list too, so a desk without a rule for it says so", () => {
  assert.deepEqual(desks.ireland.readRequest("Entering the country: satellite phone?").unknown, ["satellite phone"]);
  assert.equal(ask("ireland", desks.ireland.readRequest("Entering the country: cheese?").items, "enter").answers[0].item, "meat");
  assert.equal(desks.ireland.readRequest("Entering the country: cheese?").called.get("meat"), "cheese");
});

test("an unclear answer is no answer", () => {
  for (const unclear of ["is it more than 1% or less", "8 mg", "1% or less, more than 1%", "0.5"]) assert.equal(sent("japan", `Entering the country: codeine (${unclear})?`), "codeine asks", unclear);
  assert.equal(sent("singapore", "Entering the country: cold medicine (none of these, codeine)?"), "cold-medicine asks");
  assert.equal(sent("singapore", "Entering the country: cold medicine, codeine?"), "codeine permission, cold-medicine asks", "the next thing on a list is not an ingredient");
});

test("a name that covers many medicines never gets a yes, in any country file", async () => {
  const VAGUE = ["cold tablets", "cold medicine", "cold and flu tablets", "cough medicine", "cough syrup", "decongestant", "sudafed", "sleeping tablets", "sleeping pills", "painkillers", "Tylenol", "Panadol", "ADHD medicine", "antidepressants", "medicine", "pills"];
  for (const desk of Object.keys(desks)) for (const name of VAGUE) for (const visit of ["Entering the country", "Only in the airport"]) for (const request of [`${visit}: ${name}?`, `${visit}: ${name}, paracetamol?`]) {
    const said = sent(desk, request).split(", ").filter((one) => one && !one.startsWith("paracetamol"));
    for (const one of said) assert.match(one, / (ask|asks|permission|no)$/, `${desk}, ${request}`);
  }
  const index = makeIndex({ items: ITEMS, countries: PLACES });
  const LOOSE = ["cold-medicine", "sleeping-tablets", "painkillers", "paracetamol-brand", "adhd-medicine", "antidepressant", "prescription-medicine", "diet-pills"];
  for (const name of VAGUE) for (const { id } of [...find(name, index).hits.slice(0, 1), ...find(name, index).items]) assert.ok(LOOSE.includes(id) || find(name, index).hits.length > 1, `${name}: ${id}`);
});

test("a question that could end in a guess is refused", () => {
  const japan = structuredClone(countries.find(({ desk }) => desk === "japan"));
  japan.questions.codeine.options.at(-1).enter = "lowCodeine";
  assert.throws(() => checkCountry(japan), /"not sure" can never be allowed/);
  japan.questions.codeine.options.pop();
  assert.throws(() => checkCountry(japan), /needs the answer "not sure"/);
});

test("cabin or hold is only said when a sentence of the authority says it", () => {
  const china = countries.find(({ desk }) => desk === "china");
  const bank = ask("china", ["power-bank"], "enter", { "power-bank": "a ccc mark i can read 100 wh or less" }).answers[0];
  assert.ok(bank.cabin && /手提行李/.test(bank.words));
  assert.throws(() => checkCountry({ ...china, rules: { ...china.rules, bankNo: { ...china.rules.bankNo, cabin: true } } }), /no sentence of the authority does/);
});

test("a rules file without a source is refused", () => {
  const broken = structuredClone(countries[0]);
  delete Object.values(broken.rules)[0].words;
  assert.throws(() => checkCountry(broken), /needs the authority's words/);
});

test("the whole request fits on the card, even with a full bag", () => {
  const most = ALL.filter((id, i) => trip.fits(ALL.slice(0, i + 1)));
  assert.ok(most.length >= 8, `${most.length} things fit`);
  Object.assign(trip, { items: most });
  for (const visit of ["transit", "enter"]) assert.ok(trip.request({ visit }).length <= LONGEST_REQUEST);
  for (const { desk } of trip.desks) { const { items, unknown } = desks[desk].readRequest(trip.request({ visit: "enter" })); assert.deepEqual([...items, ...unknown.map((name) => name.replaceAll(" ", "-"))].sort(), [...most].sort()); }
});

test("the traveller's site holds no country's rules", async () => {
  const network = await readFile(path.join(out, "traveller/bag_check.network.json"), "utf8");
  const code = (await Promise.all(["check.js", "trip.js", "scene.js", "demo-router.js", "desks.js", "result.js", "world.js"].map((name) => readFile(path.join(out, "traveller/js", name), "utf8")))).join("\n");
  for (const country of countries) for (const rule of Object.values(country.rules)) if (rule.words) assert.ok(!network.includes(rule.words) && !code.includes(rule.words));
});

test("the scripted model passes requests on and never answers by itself", () => {
  const tools = [{ function: { name: "website_check_items", parameters: desks.japan.checkItemsAction().inputSchema } }];
  const request = "Can I take Adderall to Japan?";
  assert.deepEqual(scriptedReply({ messages: [{ role: "user", content: request }], tools }).toolCall.arguments, { request, visit: "Entering the country" });
  assert.equal(handleDemoRouter({ method: "GET" }).status, 405);
  assert.equal(handleDemoRouter({ method: "POST", bodyText: "nonsense" }).status, 400);
});

test("the map shows each desk's own saved answer, and says when there is no desk", async () => {
  const { incb, countries: world } = JSON.parse(await readFile(path.join(out, "traveller/map/countries.json"), "utf8"));
  assert.equal(world.filter(({ desk }) => desk).length, countries.length);
  assert.equal(world.filter((country) => country.incb === "sent").length, incb.sent);
  assert.equal(world.filter((country) => country.incb).length, incb.listed);
  const atlas = JSON.parse(await readFile(path.join(out, "traveller/map/atlas.json"), "utf8"));
  for (const country of countries) for (const { id } of country.items) { const [{ verdict: now, label }] = ask(country.desk, [id], "enter").answers; assert.deepEqual([atlas[country.desk][id].enter, atlas[country.desk][id].says], [now, label], `${country.desk} ${id}`); }
  for (const country of world.filter((entry) => entry.incb === "sent")) assert.ok(/^https:\/\/www\.incb\.org\//.test(country.document) && country.year >= 2000, country.name);
});

test("the page that opens without signal keeps every file it needs", async () => {
  const worker = await readFile(path.join(out, "traveller/sw.js"), "utf8");
  const kept = new Set(JSON.parse(worker.match(/\.\.\.(\["saved".*?\])/)[1]));
  const needed = new Set(["saved"]);
  for (const name of needed) for (const [, next] of (await readFile(path.join(out, `traveller/js/${name}.js`), "utf8")).matchAll(/from "\.\/([\w-]+)\.js"/g)) needed.add(next);
  assert.deepEqual([...needed].filter((name) => !kept.has(name)), []);
});

test("distances are real", () => {
  const km = kilometres({ lat: 53.4287, lon: -6.2621 }, { lat: 1.3502, lon: 103.994 });
  assert.ok(Math.abs(km - 11210) < 25, `${km}`);
});

const THINGS = [["codeine", "Codeine painkillers", "Codeine"], ["amphetamine", "ADHD medicine with amphetamine", "Amphetamine"], ["zolpidem", "Zolpidem sleeping tablets", "Sleeping tablets"], ["paracetamol", "Paracetamol", "Paracetamol"]].map(([id, name, short]) => ({ id, name, short }));

test("every country is found by its name, and by other names people use", () => {
  const index = makeIndex({ items: THINGS, countries: PLACES });
  for (const { id, name } of PLACES) assert.ok(find(name, index).hits.some((hit) => hit.id === id), name);
  for (const [text, id] of [["Holland", "NL"], ["UAE", "AE"], ["Dubai", "AE"], ["Turkiye", "TR"], ["Türkiye", "TR"], ["Burma", "MM"], ["cote d'ivoire", "CI"], ["South Korea", "KR"], ["Deutschland", "DE"], ["日本", "JP"], ["ประเทศไทย", "TH"], ["Czechia", "CZ"]]) assert.ok(find(text, index).hits.some((hit) => hit.id === id), text);
});

test("a close spelling is a question, and an unknown word is said, never dropped", () => {
  const index = makeIndex({ items: THINGS, countries: PLACES });
  const names = (list) => list.map(({ name }) => name);
  assert.deepEqual([find("Thialand", index).hits.length, names(find("Thialand", index).near)], [0, ["Thailand"]]);
  assert.deepEqual(names(find("aderall", index).near), ["ADHD medicine with amphetamine"]);
  // Real medicines with names that look or sound like ours.
  for (const other of ["Inderal", "zopiclone", "ibuprofen", "morphine"]) assert.deepEqual(find(other, index), { hits: [], items: [], countries: [], near: [], unknown: [other.toLowerCase()], vague: [] });
  const whole = find("can I take morphine and codeine from Dublin to Japan?", index);
  assert.deepEqual([names(whole.items), names(whole.countries), whole.unknown], [["Codeine painkillers"], ["Japan"], ["morphine"]]);
});

test("questions are understood the way people ask them", () => {
  const index = makeIndex({ items: ITEMS, countries: PLACES });
  for (const [text, item, country, unknown = []] of [
    ["can I bring my vape to Thailand", "vape", "TH"], ["is this power bank allowed in China", "power-bank", "CN"], ["do I need a certificate for Vyvanse in Japan", "lisdexamfetamine", "JP"],
    ["can I bring tangerines back to Singapore", "fruit", "SG"], ["is a painted shell ok for Australia", "shells", "AU"], ["can I bring a drone to India", "drone", "IN"], ["beef sandwich into the US", "sandwich", "US"],
    ["do I have to declare snacks", "snacks", undefined], ["cheese to the uk", "cheese", "GB"], ["sleeping pills uae", "sleeping-tablets", "AE"], ["Panadol to Dubai", "paracetamol-brand", "AE"], ["my meds to Japan", undefined, "JP", ["meds"]],
  ]) {
    const found = find(text, index);
    assert.deepEqual([found.items.map(({ id }) => id), found.countries.map(({ id }) => id), found.unknown], [item ? [item] : [], country ? [country] : [], unknown], text);
  }
  assert.deepEqual(find("does it work with us both", index).countries, [], "“us” is a word of its own");
});

test("what was typed can answer the desk's next question, unless it says no to it", () => {
  const { question } = ask("united_states", ["sandwich"], "enter").answers[0];
  assert.deepEqual(knownAnswer(question, [], "beef sandwich into the US"), ["meat"]);
  assert.deepEqual(knownAnswer(question, [], "sandwich without beef into the US"), []);
  assert.deepEqual(knownAnswer(question, [], "sandwich into the US"), []);
});

test("a desk's page holds its rules as dated text, for a search engine, another agent or a browser without scripts", async () => {
  for (const { desk, items } of countries) {
    const page = await readFile(path.join(out, desk, "index.html"), "utf8");
    const rules = page.slice(page.indexOf('id="rules"'), page.indexOf('id="entry"'));
    assert.equal(rules.match(/<h3>/g).length, items.length, desk);
    assert.doesNotMatch(rules, /%(RULES|COUNTRY|AUTHORITY|SAMPLE)%|undefined|\[object|<script/, desk);
    for (const part of rules.split("<h3>").slice(1)) if (part.includes("<blockquote>")) assert.match(part, /<a href="https:\/\/[^"]+">[^<]+<\/a>.*(Saved check of \d+ \w+ \d{4}, not a live answer\.)/, `${desk}: ${part.slice(0, 60)}`);
  }
});

test("an answer that is not settled is never told as a yes, and never as a permit", () => {
  let seen = 0;
  for (const { desk, items } of countries) for (const visit of ["enter", "transit"]) for (const { id } of items) {
    const result = ask(desk, [id], visit);
    for (const answer of result.answers.filter(({ verdict }) => verdict === "ask")) {
      seen += 1;
      assert.match(desks[desk].lines(result), /We could not confirm a rule that settles it\. That does not mean it is allowed, and it does not mean that you need a permit\. Ask [^.]{4,}/, `${desk} ${id}`);
      assert.doesNotMatch(answer.label, /unless|without|permission|permit/i, `${desk} ${id}`);
    }
  }
  assert.ok(seen > 200);
  // A health office is not the one to ask about a drone.
  assert.match(ask("egypt", ["cash"], "enter", { cash: "not sure" }).answers[0].open, /customs service of Egypt/);
  assert.match(ask("china", ["drone"], "enter").answers[0].open, /Civil Aviation/);
  assert.doesNotMatch(ask("china", ["cbd"], "enter").answers[0].open, /customs service/);
  assert.equal(ask("china", ["cbd"], "enter").answers[0].open, "China Customs");
  assert.match(ask("ireland", ["power-bank"], "enter").answers[0].open, /your airline/);
});

test("a no is one plain no: its label names no way around it", () => {
  for (const { desk, rules } of countries) for (const [name, rule] of Object.entries(rules)) if (rule.verdict === "no") assert.match(rule.label || "Not allowed", /^Not allowed/, `${desk} ${name}`);
  assert.equal(ask("mexico", ["fruit"], "enter").answers[0].label, "Not allowed");
  const mixed = structuredClone(countries.find(({ desk }) => desk === "mexico"));
  mixed.rules.fruit.label = "Not without official papers";
  assert.throws(() => checkCountry(mixed), /is a no, so its label starts with "Not allowed"/);
  mixed.rules.fruit.label = "Not allowed without a permit";
  assert.throws(() => checkCountry(mixed), /names no way around it/);
});

test("a ban with exceptions for where a thing comes from counts as a ban only for a bag from outside", async () => {
  const { standing } = await import(path.join(out, "traveller/js/world.js"));
  const meat = ask("italy", ["meat"], "enter").answers[0];
  assert.equal(meat.verdict, "no");
  assert.equal(standing(meat, "IE"), "asks");
  for (const from of ["GB", "US", ""]) assert.equal(standing(meat, from), "no", from);
  assert.equal(standing(ask("united_states", ["meat"], "enter").answers[0], "IE"), "asks", "the page has exceptions that it does not list");
  assert.equal(standing(ask("china", ["meat"], "enter").answers[0], "IE"), "no");
});

test("only a desk that was silent or whose page was slow or down is asked twice", async () => {
  const { worthAnother } = await import(path.join(out, "traveller/js/around.js"));
  const heard = (stands, saved) => ({ answers: [{ stands: "no", saved: "" }, { stands, saved }] });
  assert.ok(worthAnother({ answers: [] }));
  assert.ok(worthAnother(heard("again", "was too slow")));
  assert.ok(worthAnother(heard("again", "did not answer")));
  assert.ok(!worthAnother(heard("again", "refused to be read by a program")), "a refusal is respected");
  assert.ok(!worthAnother(heard("again", "closed the connection")), "so is a site that hangs up");
  assert.ok(!worthAnother(heard("again", "asks automated readers to stay away")), "robots.txt is respected");
  assert.ok(!worthAnother(heard("again", "")), "a page that changed stays changed");
  assert.ok(!worthAnother(heard("no", "did not answer")), "a recent saved ban is an answer");
});

test("the way around the world passes every place once and is no longer than going to the nearest one each time", async () => {
  const { roundTrip } = await import(path.join(out, "traveller/js/around.js"));
  const places = countries.map(({ desk, airport }) => ({ desk, lat: airport.lat, lon: airport.lon }));
  const start = { lat: 53.4, lon: -6.3 };
  const way = roundTrip(start, places);
  assert.deepEqual(way.map(({ desk }) => desk).sort(), places.map(({ desk }) => desk).sort());
  const long = (list) => list.reduce((sum, one, i) => sum + kilometres(list[i - 1] || start, one), 0);
  const left = [...places];
  const greedy = [];
  while (left.length) { const from = greedy.at(-1) || start; left.sort((a, b) => kilometres(from, a) - kilometres(from, b)); greedy.push(left.shift()); }
  assert.ok(long(way) < long(greedy), `${Math.round(long(way))} km, not ${Math.round(long(greedy))}`);
});

test("taking codeine tablets to a Singapore hotel changes the approval requirement", () => {
  assert.equal(verdict("singapore", "codeine", "transit"), "fine");
  const [entry] = ask("singapore", ["codeine"], "enter").answers;
  assert.equal(entry.verdict, "permission");
  assert.equal(entry.apply.days, 14);
  assert.match(entry.apply.words, /at least 2 weeks before your arrival in Singapore/);
  assert.equal(verdict("australia", "codeine", "enter"), "papers");
});

test("Taiwan and Australia still distinguish vape entry and transit", () => {
  assert.equal(verdict("taiwan", "vape", "enter"), "no");
  assert.equal(verdict("taiwan", "vape", "transit"), "papers");
  const [vape] = ask("australia", ["vape"], "enter").answers;
  assert.equal(vape.verdict, "ask");
  assert.match(vape.note, /under 18/);
  assert.match(vape.words, /2 vapes/);
});

test("saved quotes and the script-free desk pages carry the same UTF-8 fingerprints", async () => {
  const { matchesSentence } = await import("../traveller/js/dom.js");
  const { createHash } = await import("node:crypto");
  const escape = (s) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  function verify(value) {
    if (!value || typeof value !== "object") return;
    if (value.words) {
      assert.match(value.url, /^https:\/\//);
      assert.ok(Number.isFinite(Date.parse(value.checkedAt)));
      assert.equal(value.sha256, createHash("sha256").update(value.words).digest("hex"));
    }
    for (const part of Object.values(value)) verify(part);
  }
  for (const { desk, items } of countries) {
    const html = await readFile(path.join(out, desk, "index.html"), "utf8");
    for (const visit of ["enter", "transit"]) {
      const result = ask(desk, items.map(({ id }) => id), visit);
      verify(result);
      for (const item of result.answers.filter((item) => item.words)) {
        const part = html.split("<h3>").find((text) => text.startsWith(escape(item.name) + ", into "));
        assert.ok(part?.includes(escape(item.words)) && part.includes(escape(item.url)) &&
          part.includes(item.checkedAt.slice(0, 10)) && part.includes(item.sha256), desk + " " + item.item);
      }
    }
  }
  const [copy] = ask("australia", ["vape"], "enter").answers;
  assert.ok(await matchesSentence(copy.words, copy.sha256));
  assert.equal(await matchesSentence(copy.words + " ", copy.sha256), false);
  assert.equal(await matchesSentence(copy.words, "0".repeat(64)), false);
});

test("a model saying yes cannot change China's ban on an unmarked power bank", async () => {
  const { hearDesks, answersTo } = await import(path.join(out, "traveller/js/desk-answers.js"));
  const request = desks.china.readRequest("Entering the country: power bank (no CCC mark, a flight inside China)?");
  const result = desks.china.answer(request, checks.china, NOW);
  result.decisions = structuredClone(result.answers);
  const tool = { role: "tool", content: JSON.stringify({ status: "succeeded", result }) };
  class Model {
    async chat() { return { content: "Yes, you can pack the power bank." }; }
  }
  const received = [];
  hearDesks(Model, answer => received.push(...answersTo(["power-bank"], answer)));
  const model = new Model();
  const reply = await model.chat({ messages: [tool] });
  assert.match(reply.content, /^Yes/);
  await model.chat({ messages: [tool, { role: "assistant", content: reply.content }] });
  assert.deepEqual(received.map(a => [a.item, a.verdict]), [["power-bank", "no"]]);
  assert.match(received[0].label, /not allowed/i);
});

test("the Philippines: thirty days is not enough to know, the total counts as well", () => {
  const said = (text) => { const asked = desks.philippines.readRequest(`Entering the country: ${text}?`); return desks.philippines.answer({ ...asked, visit: "enter" }, checks.philippines, NOW).answers[0]; };
  const total = /total quantities of the dangerous drugs, in base form, shall exceed the maximum threshold limit set by the INCB/;
  for (const medicine of ["codeine", "zolpidem", "methylphenidate", "amphetamine", "painkillers (morphine)", "sleeping tablets (diazepam)", "ADHD medicine (methylphenidate)", "prescription medicine (a narcotic medicine)"]) {
    const known = medicine.endsWith(")") ? medicine.slice(0, -1) + ", " : `${medicine} (`;
    const days = said(`${known}up to 30 days)`);
    assert.equal(days.verdict, "asks", medicine);
    assert.match(days.question.ask, /total over the INCB limit/, medicine);
    assert.match(days.question.words || days.words, total);
    const within = said(`${known}up to 30 days, within the limit)`);
    assert.equal(within.verdict, "papers", medicine);
    const over = said(`${known}up to 30 days, over the limit)`);
    assert.equal(over.verdict, "permission", medicine);
    assert.match(over.words, total);
    assert.match(over.note, /home country[\s\S]*Philippine drug agency/);
    for (const unknown of ["no limit listed", "not sure"]) assert.equal(said(`${known}up to 30 days, ${unknown})`).verdict, "ask", `${medicine}: ${unknown}`);
  }
  const long = said("codeine (more than 30 days)");
  assert.equal(long.verdict, "permission");
  assert.match(long.note, /certificate from the drug authority of your home country/);
  assert.deepEqual(long.papers.map(({ name }) => /home country|Philippine Drug/.test(name)).filter(Boolean).length, 2);
});

test("a rule that turns on a total amount says so", () => {
  const first = (desk, text) => { const asked = desks[desk].readRequest(`Entering the country: ${text}?`); return desks[desk].answer({ ...asked, visit: "enter" }, checks[desk], NOW).answers[0]; };
  for (const medicine of ["zolpidem", "methylphenidate"]) {
    const japan = first("japan", medicine);
    assert.match(japan.label, /up to the total in its table/);
    assert.match(japan.note, /Over that total[\s\S]*certificate from your doctor/);
  }
  assert.match(first("ghana", "codeine").note, /UN tables set the most you may bring/);
  assert.match(first("united_states", "codeine").note, /at most 50 dosage units in total/);
});

test("a thing without a rule is a question for customs, and a medicine is not", async () => {
  const { answersTo } = await import(path.join(out, "traveller/js/desk-answers.js"));
  const about = (desk, id, name) => answersTo([id], { desk, answers: [], vague: [], unknown: [name] })[0];
  const cigarettes = about("ireland", "cigarettes", "cigarettes");
  assert.equal(cigarettes.verdict, "ask");
  assert.equal(cigarettes.open, "the customs service of Ireland, or its embassy");
  assert.match(cigarettes.openAt, /^https:\/\/www\.revenue\.ie\//);
  assert.equal(about("finland", "goods", "goods")?.openAt ?? "", "", "a page about medicines is no page about presents");
  assert.equal(about("australia", "tadalafil", "tadalafil")?.open, undefined);
});

test("the five reviewed entry answers stay within their saved passages", () => {
  const cases = [
    ["taiwan", "ampoule", "no", /import of glass ampoule cosmetics/],
    ["kenya", "duty-free-bag", "no", /leave the same at the entry points/],
    ["ireland", "snus", "ask", /generally prohibited/],
    ["mauritius", "cigarette-papers", "no", /possess or import cigarette papers/],
    ["singapore", "nicotine-patch", "no", /obtained outside Singapore/],
  ];
  for (const [desk, item, expected, passage] of cases) {
    const [answer] = ask(desk, [item], "enter").answers;
    assert.equal(answer.verdict, expected, desk);
    assert.match(answer.words, passage);
    if (desk === "kenya") assert.match(answer.label, /past the entry point/);
    if (desk === "ireland") assert.match(answer.note, /cannot tell/);
    if (desk === "singapore") assert.ok(answer.note.includes(countries.find(c => c.desk === desk).rules.nicotineEnter.also[0]));
  }
});

test("the scripted traveller asks both sites, then only Singapore for the hotel", async () => {
  const [agent] = JSON.parse(await readFile(path.join(out, "traveller/bag_check.network.json"))).tools;
  const tools = agent.tools.map(name => ({ function: { name } }));
  const route = Object.assign(Object.create(trip), { items: ["codeine"], stop: "singapore", to: "australia", visit: "transit" });
  function exchange(stops) {
    const messages = [{ role: "system", content: agent.instructions }, { role: "user", content: route.message(stops) }];
    const replies = [];
    for (const { desk } of stops) {
      const { toolCall } = scriptedReply({ messages, tools });
      assert.equal(toolCall.name, desk + "_desk");
      const { request } = toolCall.arguments;
      const api = desks[desk];
      const [reply] = api.answer(api.readRequest(request), checks[desk], NOW).answers;
      replies.push([request, reply.words]);
      messages.push({ role: "assistant", tool_calls: [{ id: desk, function: toolCall }] },
        { role: "tool", tool_call_id: desk, content: reply.label });
    }
    assert.equal(scriptedReply({ messages, tools }).toolCall, null);
    return replies;
  }
  const [stop, sydney] = exchange(route.desks);
  assert.equal(stop[0], "Only in the airport: codeine?");
  assert.match(stop[1], /do not need approval.*staying only within the transit zone/);
  assert.match(sydney[1], /prescription or letter from your doctor.*regardless of its strength/);
  route.visit = "enter";
  const [hotel] = exchange(route.desks.slice(0, 1));
  assert.equal(hotel[0], "Entering the country: codeine?");
  assert.match(hotel[1], /must apply for approval/);
});

test("when no official page opens, a saved answer never says yes and never says it is live", () => {
  const seen = {};
  for (const { desk, items, sources } of countries) {
    const closed = Object.fromEntries(Object.entries(checks[desk]).map(([key, check]) => [key, { ...check, live: false, why: sources[key]?.manual ? "" : "did not answer" }]));
    for (const visit of ["enter", "transit"]) for (const { id } of items) {
      const [one] = desks[desk].answer({ items: [id], visit, told: new Map() }, closed, NOW).answers;
      const open = ask(desk, [id], visit).answers[0];
      seen[one.verdict] = (seen[one.verdict] || 0) + 1;
      // The page may be one that only a person opens. Then nothing failed.
      if (one.verdict === "fine") assert.ok(!one.saved, `${desk} ${id} ${visit}`);
      if (one.verdict !== "again") assert.equal(one.verdict, open.verdict, `${desk} ${id} ${visit}`);
      assert.ok(!(one.saved && ["ask", "asks"].includes(one.verdict)), `${desk} ${id} ${visit}: an unsettled answer is not given from a saved check`);
      if (one.saved) { assert.equal(one.live, false); assert.ok(one.checkedAt, `${desk} ${id} ${visit} has no date`); }
    }
  }
  if (process.env.SHOW) console.log(seen);
  assert.ok(seen.no && seen.permission && seen.again, JSON.stringify(seen));
});

test("the question each desk suggests is one that desk can answer", async () => {
  for (const country of await readCountries()) for (const [at, question] of samples(country).entries()) {
    const read = desks[country.desk].readRequest(question);
    assert.deepEqual([read.visit, read.items.length, read.unknown], [at ? "transit" : "enter", Math.min(2, country.items.length), []], `${country.desk}: ${question}`);
  }
});
