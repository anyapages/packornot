// Does a desk read what people really write? Amounts, "without", one and many, and everyday words.
//   node --test tests/reading.test.mjs
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { amounts, byAmount, even } from "../desk-kit/js/said.js";
import { one } from "../desk-kit/js/everyday.js";
import { build, readCountries, readSites, ROOT } from "../tools/build.mjs";

const countries = await readCountries();
const out = await mkdtemp(path.join(os.tmpdir(), "reading-"));
await build({ sites: await readSites(), countries, out });
const checks = JSON.parse(await readFile(path.join(ROOT, "countries/checks.json"), "utf8"));
const NOW = Math.max(...Object.values(checks).flatMap((seen) => Object.values(seen).map(({ checkedAt }) => Date.parse(checkedAt))));
const desks = Object.fromEntries(await Promise.all(countries.map(async ({ desk }) => [desk, await import(path.join(out, desk, "js/rules-desk.js"))])));
const { find, makeIndex } = await import(path.join(out, "traveller/js/find.js"));
const { ITEMS } = await import(path.join(out, "traveller/js/trip.js"));
const { knownAnswer } = await import(path.join(out, "traveller/js/ask-back.js"));
test.after(() => rm(out, { recursive: true, force: true }));

const read = (desk, text) => desks[desk].readRequest(text);
const says = (desk, text) => { const asked = read(desk, text); return desks[desk].answer({ ...asked, visit: asked.visit || "enter" }, checks[desk], NOW).answers.map(({ item, verdict, told }) => `${item} ${verdict}${told ? ` (${told.join(", ")})` : ""}`).join("; "); };
const SIDES = { no: "STOP", permission: "STOP", papers: "GO", fine: "GO", ask: "ASK", asks: "BACK" };

test("eighty sentences people could write come out as the rules say", async () => {
  for (const [desk, text, want] of JSON.parse(await readFile(new URL("sentences.json", import.meta.url), "utf8"))) {
    const asked = read(desk, text);
    const got = [...new Set(desks[desk].answer({ ...asked, visit: "enter" }, checks[desk], NOW).answers.map(({ verdict }) => SIDES[verdict]))].join("+") || "NONE";
    assert.equal(got, want, `${desk}: ${text}`);
  }
});

test("a supply that was said is not asked for again, and a trip is no supply", () => {
  assert.equal(says("switzerland", "Can I bring a 20-day supply of codeine to Switzerland, prescribed by my doctor?"), "codeine fine (30 days or less)");
  assert.equal(says("switzerland", "Entering the country: codeine (three weeks)?"), "codeine fine (30 days or less)");
  assert.equal(says("switzerland", "I fly to Switzerland for a 20-day holiday with codeine"), "codeine asks");
  assert.equal(says("switzerland", "Can I bring codeine to Switzerland for 20 days?"), "codeine asks", "that is how long the trip is");
});

test("an amount that sits on a limit is asked about, never rounded", () => {
  assert.equal(says("new_zealand", "a 30-day supply of codeine to New Zealand"), "codeine asks", "30 days can be more than a month");
  assert.equal(says("new_zealand", "one month's supply of codeine to New Zealand"), "codeine papers (one month or less)");
  assert.equal(says("switzerland", "about 28 days' supply of codeine to Switzerland"), "codeine asks");
  assert.equal(says("switzerland", "a month's supply of codeine to Switzerland"), "codeine asks");
  for (const more of ["a 20-day supply of codeine and another 20-day supply", "two 20-day supplies of codeine", "a 20-day supply of codeine for each of us"]) assert.equal(says("switzerland", `${more}, to Switzerland`), "codeine asks", more);
  assert.equal(says("japan", "Entering the country: codeine (no more than 1%)?"), "codeine fine (1% or less)");
  assert.equal(says("malaysia", "9,000 euros in cash to Malaysia"), "cash asks", "it depends on the exchange rate");
  assert.equal(says("malaysia", "500 euros in cash to Malaysia"), "cash fine (less than 10000 US dollars)");
  assert.equal(says("china", "20000 mAh power bank with a clear CCC mark to China"), "power-bank asks (a CCC mark I can read)", "without the volts the watt-hours are not known");
});

test("without, no and free of are read", () => {
  assert.deepEqual(read("australia", "Can I bring instant noodles without meat to Australia?").items, ["snacks"]);
  assert.equal(says("united_states", "hard cheese with no meat in it to the USA"), "cheese papers (solid cheese with no meat in it)");
  assert.equal(says("japan", "a vape without nicotine to Japan"), says("japan", "Entering the country: vape (no nicotine)?"));
  assert.deepEqual(read("china", "a sandwich with no ham or cheese to China").items, ["sandwich"]);
  assert.equal(says("china", "a sandwich with no ham or egg to China"), "sandwich asks", "what is not in it does not say what is in it");
});

test("one and many, and everyday words, find the rule. Another thing with the same word does not", () => {
  for (const [many, single] of [["mangoes", "mango"], ["berries", "berry"], ["boxes", "box"], ["cookies", "cookie"], ["glass", "glass"], ["shoes", "shoe"]]) assert.equal(one(many), one(single));
  for (const desk of ["china", "mexico", "nigeria", "united_states"]) assert.equal(says(desk, "some fresh mangoes"), "fruit no", desk);
  assert.equal(says("hong_kong", "diazepam tablets to Hong Kong"), says("hong_kong", "Entering the country: sleeping tablets (diazepam)?"));
  assert.equal(says("mexico", "a home-made cake to Mexico"), "home-made-food no");
  assert.equal(says("senegal", "a pornographic magazine to Senegal"), "adult-magazines no");
  assert.equal(says("switzerland", "a camera as a present to Switzerland, worth 400 francs"), "goods papers (more than CHF 150)");
  for (const text of ["mango juice", "dried mango", "vegan sausage", "strawberry jam"]) { assert.deepEqual(read("china", `Entering the country: ${text}?`).items, []); assert.deepEqual(read("china", `Entering the country: ${text}?`).unknown, [text]); }
});

test("a medicine that names what is in it is one thing", () => {
  assert.deepEqual(read("singapore", "Can I bring pseudoephedrine cold tablets to Singapore?").items, ["pseudoephedrine"]);
  assert.deepEqual(read("singapore", "Can I bring cold tablets and codeine to Singapore?").items, ["codeine", "cold-medicine"]);
  // Taking only the ingredient never gives a milder answer than the group would have given.
  const order = ["no", "permission", "ask", "papers", "fine"];
  const milder = [];
  for (const [desk, { answer }] of Object.entries(desks)) for (const [group, name] of [["cold-medicine", "codeine"], ["cold-medicine", "pseudoephedrine"], ["painkillers", "codeine"], ["painkillers", "tramadol"], ["sleeping-tablets", "zolpidem"], ["adhd-medicine", "methylphenidate"], ["adhd-medicine", "lisdexamfetamine"]]) {
    const verdict = (item, told) => answer({ items: [item], visit: "enter", told: new Map([[item, ` ${told} `]]) }, checks[desk], NOW).answers[0]?.verdict;
    const [alone, grouped] = [verdict(name, ""), verdict(group, name)];
    if (alone && grouped && ![alone, grouped].includes("asks") && order.indexOf(alone) > order.indexOf(grouped)) milder.push(`${desk}: ${name} is ${alone}, as ${group} it is ${grouped}`);
  }
  assert.deepEqual(milder, []);
});

test("two things keep their own details, and unknown things are named", () => {
  assert.equal(says("switzerland", "a 20-day supply of codeine and a 60-day supply of zolpidem to Switzerland"), "codeine fine (30 days or less); zolpidem no (more than 30 days)");
  assert.deepEqual(read("japan", "Can I bring codeine and a drone to Japan?").unknown, ["drone"]);
  assert.deepEqual(read("japan", "Can I bring codeine to Japan, prescribed by my doctor, for my own use?").unknown, []);
  assert.deepEqual(read("china", "10,000 yuan in cash to China").items, ["cash"], "the comma in an amount is no list");
});

test("where a journey starts is read from the sentence", () => {
  assert.equal(says("ireland", "I am flying from Brazil to Ireland with codeine"), "codeine fine (outside Schengen)");
  assert.match(says("finland", "From Sweden to Finland with codeine"), /a Schengen country/);
  assert.equal(says("ireland", "codeine from Spain, to Ireland"), "codeine asks", "that says where the medicine is from");
});

test("amounts", () => {
  const list = (text) => amounts(even(text)).map(({ kind, low, high }) => [kind, low, high]);
  assert.deepEqual(list("$3,000 and 2.5 litres"), [["usd", 3000, 3000], ["ml", 2500, 2500]]);
  assert.deepEqual(list("30 million dong"), [["dong", 30000000, 30000000]]);
  assert.deepEqual(list("more than 100 and up to 160 Wh"), [["wh", 100, 160]]);
  assert.deepEqual(list("a man who is 15 years old"), []);
  const days = { ask: "How many days?", options: [{ say: "30 days or less" }, { say: "31 to 90 days" }, { say: "more than 90 days" }, { say: "not sure" }] };
  for (const [text, want] of [["a 30-day supply", "30 days or less"], ["a 31-day supply", "31 to 90 days"], ["two months' supply", "31 to 90 days"], ["three months' supply", null], ["100 days", "more than 90 days"], ["", null], ["7 days or 40 days", null]]) assert.equal(byAmount(days, text)?.[0].say ?? null, want, text);
});

test("the search on the page reads the same words, and passes on what was said", async () => {
  const { countries: places } = JSON.parse(await readFile(path.join(out, "traveller/map/countries.json"), "utf8"));
  const index = makeIndex({ items: ITEMS, countries: places });
  const things = (text) => { const { hits, items } = find(text, index); return (hits.length ? hits : items).map(({ id }) => id); };
  assert.deepEqual(things("Can I bring mangoes to China?"), ["fruit"]);
  assert.deepEqual(things("diazepam to Hong Kong"), ["sleeping-tablets"]);
  assert.deepEqual(things("instant noodles without meat to Australia"), ["snacks"]);
  assert.deepEqual(find("mango juice to China", index).unknown, ["mango juice"]);
  const question = { options: [{ say: "30 days or less", also: [] }, { say: "more than 30 days", also: [] }, { say: "not sure", also: [] }], ask: "How many days will your supply last?" };
  assert.deepEqual(knownAnswer(question, [], "a 20-day supply of codeine to Switzerland"), ["30 days or less"]);
  assert.deepEqual(knownAnswer(question, [], "codeine to Switzerland"), []);
});

test("a question for someone else reads like a question for yourself", async () => {
  const { countries: places } = JSON.parse(await readFile(path.join(out, "traveller/map/countries.json"), "utf8"));
  const index = makeIndex({ items: ITEMS, countries: places });
  const read = (text) => { const { items, countries: to, unknown } = find(text, index); return [items.map(({ id }) => id), to.map(({ desk }) => desk), unknown]; };
  for (const who of ["I", "she", "he", "Mai", "my friend"]) assert.deepEqual(read(`Can ${who} bring codeine to Japan?`), [["codeine"], ["japan"], []], who);
});

test("everyday packing questions never turn unknown items into permission", async () => {
  const { packingQuestion, departureSource } = await import("../desk-kit/js/packing.js");
  const check = (request) => desks.australia.checkItemsAction(async () => ({ checks: checks.australia, report() {} })).execute({ request, visit: "Entering the country" });
  for (const [text, kind] of [["peanut butter", "liquid"], ["almond butter", "liquid"], ["shampu 400ml", "liquid"], ["homemade pickle", "pickle"], ["insulin pens", "medical"], ["insulin syringes", "medical"], ["antibiotics", "medicine"], ["cough syrup maybe codeine", "medicine"]]) {
    const result = await check(text);
    assert.deepEqual(result.answers, [], text);
    assert.equal(result.followUp?.kind, kind, text);
    assert.doesNotMatch(result.say, /It knows:|allowed/i);
  }
  assert.equal(packingQuestion("shampoo 0.4 litres").ml, 400);
  assert.equal(packingQuestion("peanut butter 1kg").ml, null);
  assert.equal(packingQuestion("headphones"), null);
  assert.match((await check("shoes")).say, /We found no rule.*https:/);
  assert.match((await check("elf bar vape")).say, /age restrictions/);
  assert.deepEqual(read("australia", "peanut butter and cheese").items, ["cheese"]);
  for (const [code, kind, text, part] of [
    ["GB", "medical", "insulin syringes", "Hypodermic syringes"],
    ["GB", "knife", "knife", "sharp or pointed"],
    ["GB", "razor", "razor", "Fixed-cartridge"],
    ["GB", "tool", "drill", "Drill and drill bits"],
    ["GB", "poles", "walking poles", "Walking/hiking poles"],
    ["US", "glue", "glue", "non-toxic"],
    ["US", "stove", "stove", "no residual fuel"],
  ]) {
    const source = departureSource(code, kind, text, Date.parse("2026-12-29"));
    assert.ok(source.words.includes(part));
    assert.match(source.url, /^https:\/\/www\.(gov\.uk|faa\.gov)\//);
    assert.equal(departureSource("JP", kind, text), null);
    assert.equal(departureSource(code, kind, text, Date.parse("2027-03-01")).words, undefined);
  }
});

test("a UK departure can cite the syringe row but a destination cannot", async () => {
  const check = (request) => desks.japan.checkItemsAction(async () => { throw Error("No guessed medicine"); }).execute({ request, visit: "Entering the country" });
  const result = await check("insulin syringes from UK to Japan");
  assert.match(result.say, /Hypodermic syringes/);
  assert.equal(result.answers.length, 0);
  assert.equal((await check("insulin syringes to UK")).source, undefined);
});

test("Australia distinguishes a whole egg permit from an unconditional ban", () => {
  const request = read("australia", "Can I bring whole eggs to Australia?");
  const result = desks.australia.answer({ ...request, visit: "enter" }, checks.australia, NOW);
  assert.equal(result.answers.length, 1);
  const [egg] = result.answers;
  assert.equal(egg.item, "eggs");
  assert.equal(egg.verdict, "permission");
  assert.match(egg.label, /import permit/);
  assert.match(egg.words, /unless accompanied by an import permit/);
});

const { Search } = await import(path.join(out, "traveller/js/search.js"));
const { trip } = await import(path.join(out, "traveller/js/trip.js"));
const { countries: destinations } = JSON.parse(await readFile(path.join(out, "traveller/map/countries.json"), "utf8"));
const world = {
  load: async () => ({ countries: destinations }),
  desksFor: id => countries.filter(country => country.items.some(item => item.id === id)).map(country => country.desk),
};

async function searchFor(value) {
  const calls = [];
  const record = request => calls.push(request);
  const element = () => ({
    dataset: {}, textContent: "", setAttribute() {}, addEventListener() {},
    append(...children) { this.textContent += children.map(child => child.textContent ?? child).join(""); },
    replaceChildren(...children) { this.textContent = ""; this.append(...children); },
  });
  const search = Object.assign(Object.create(Search.prototype), {
    box: { value, setAttribute() {}, removeAttribute() {} },
    menu: { replaceChildren() {} }, told: element(), options: [], active: -1,
    check: { world, packed: [], airports: new Map(), ask: record, showBag: record },
  });
  const previous = globalThis.document;
  globalThis.document = {
    body: { toggleAttribute() {}, removeAttribute() {} },
    createElement: element,
  };
  try {
    await search.look();
    assert.deepEqual(calls, [], value);
    return { options: search.options, note: search.told.textContent, unheld: search.unheld,
      select(i = 0) { search.options[i].go(); return calls.at(-1); } };
  } finally {
    if (previous) globalThis.document = previous;
    else delete globalThis.document;
  }
}

test("excluded ingredients stay out of the selected bag", async () => {
  for (const text of ["not codeine, just regular Tylenol to Indonesia", "codeine-free Tylenol to Indonesia", "Tylenol without any codeine to Indonesia", "I am not bringing tramadol, only Tylenol to Indonesia", "not carrying codeine or tramadol, just Tylenol to Indonesia"]) {
    const { items, sentence } = (await searchFor(text)).select();
    assert.deepEqual(items, ["paracetamol-brand"], text);
    assert.doesNotMatch(sentence, /codeine|tramadol/i);
  }
  for (const text of ["not tramadol, only ibuprofen to Philippines", "ibuprofen to Philippines, not tramadol", "codeine free ibuprofen to Philippines"]) {
    const { note, options } = await searchFor(text);
    assert.match(note, /ibuprofen/i);
    assert.doesNotMatch(note + options.map(option => option.text), /tramadol|codeine/i);
  }
  for (const text of ["Is Adderall not allowed in Singapore?", "Can I not bring Adderall to Japan?", "Adderall is not legal in Japan?"]) {
    assert.deepEqual((await searchFor(text)).select().items, ["amphetamine"]);
  }
});

test("each named destination is a separate choice in spoken order", async () => {
  for (const [text, order] of [
    ["Adderall to Ghana or Nigeria?", ["ghana", "nigeria"]],
    ["Adderall to Singapore and Japan", ["singapore", "japan"]],
    ["gum to Japan, Thailand then Vietnam", ["japan", "thailand", "vietnam"]],
  ]) {
    const result = await searchFor(text);
    assert.ok(result.options.every(option => option.pick));
    assert.deepEqual(result.options.map((_, i) => result.select(i).to), order, text);
  }
  const route = await searchFor("gum via Dubai then via Doha to Japan");
  assert.deepEqual(route.options.map((_, i) => {
    const { to, airportOnly } = route.select(i);
    return [to, airportOnly];
  }), [["uae", true], ["uae", false], ["qatar", true], ["qatar", false], ["japan", false]]);
  for (const text of ["Sudafed to Morocco then Spain?", "gum to Spain or China", "gum via Spain to Japan"]) {
    const { note, options } = await searchFor(text);
    assert.match(note, /no desk for Spain/);
    assert.ok(options.some(option => option.text === "Spain" && option.note === "No desk yet"));
  }
});

test("an airport alone uses a transit draft and conflicting plans require a choice", async () => {
  for (const [text, to] of [
    ["Can I transit Dubai airport with Adderall without entering UAE?", "uae"],
    ["stopover in Singapore Changi", "singapore"], ["layover in Doha", "qatar"],
    ["connecting flight through Japan", "japan"], ["gum through Singapore transit", "singapore"],
    ["Adderall changing planes in Doha", "qatar"], ["gum via Dubai", "uae"], ["Adderall transfer at Doha", "qatar"],
  ]) {
    const selected = (await searchFor(text)).select();
    assert.equal(selected.to, to, text);
    const route = Object.assign(Object.create(trip), selected, { passport: "IE", example: false });
    assert.deepEqual(route.desks, [{ desk: to, visit: "transit" }], text);
    assert.match(route.request(route.desks[0]), /^Only in the airport:/);
  }
  for (const text of ["Tylenol 3 to Finland via Helsinki airport", "Adderall layover in Doha then enter Qatar", "gum in Singapore transit but leaving the airport", "gum in Singapore transit or entry", "gum in transit in Singapore staying in the airport on two separate tickets", "gum in transit in Singapore but I clear immigration"]) {
    const result = await searchFor(text);
    assert.ok(result.options.every(option => option.pick));
    assert.deepEqual(result.options.map((_, i) => result.select(i).airportOnly), [true, false], text);
  }
});

test("packaging beside an unfamiliar name does not select a different item", async () => {
  for (const [text, name] of [["Ozempic pen", "Ozempic"], ["ozempic going to china cold pack", "ozempic"], ["Semaglutide injector in Japan", "Semaglutide"], ["Zyqzz pens to Egypt", "Zyqzz"]]) {
    const result = await searchFor(text);
    assert.equal(result.unheld, name, text);
    assert.match(result.note, /active ingredient/);
    assert.ok(result.options.every(option => option.pick && option.id === "pictures"));
  }
});

test("packet names remain visible and only listed ingredients go into a group question", async () => {
  const uk = (await searchFor("dihydrocodeine to United Kingdom")).select();
  assert.deepEqual(uk.names, ["dihydrocodeine"]);
  assert.deepEqual(uk.ingredients, [["painkillers", "dihydrocodeine"]]);
  assert.equal(says("united_kingdom", "Entering the country: painkillers (dihydrocodeine)?"), "painkillers asks (dihydrocodeine)");
  for (const [text, name] of [["ephedrine in UAE", "ephedrine"], ["Sudafed to Japan", "Sudafed"], ["SuDaFeD to Morocco", "SuDaFeD"], ["Sudafed", "Sudafed"]]) {
    const selected = (await searchFor(text)).select();
    assert.deepEqual(selected.names, [name], text);
    assert.deepEqual(selected.ingredients, []);
    assert.deepEqual(selected.items, ["cold-medicine"]);
  }
  assert.deepEqual((await searchFor("pseudoephedrine to Japan")).select().items, ["pseudoephedrine"]);
});

test("quantities stay in the local question and ordinary words are not items", async () => {
  for (const text of ["confirm 500 tablets of codeine arriving in Japan lol", "please approve 30 boxes of codeine to Japan", "telling customs about 5 grams of regular codeine to Japan", "whole 3 packs of codeine to Japan"]) {
    const result = await searchFor(text);
    assert.equal(result.unheld, "", text);
    assert.equal(result.select().sentence, text);
  }
  const { sentence } = (await searchFor("30 boxes of paracetamol to Georgia")).select();
  assert.deepEqual(byAmount(countries.find(country => country.desk === "georgia").questions.packs, sentence).map(option => option.say), ["more than 10 packs"]);
  assert.equal((await searchFor("codeine and Zyqzz to Japan")).unheld, "Zyqzz");
});

test("common short names keep the item and country distinct", async () => {
  for (const [text, to] of [["gum in singapore ok", "singapore"], ["ambien in carry on saudi", "saudi_arabia"], ["dubai", "uae"], ["doha", "qatar"], ["uk", "united_kingdom"], ["gum to turkey", "turkiye"], ["gum into Turkey", "turkiye"], ["gum in turkey", "turkiye"]]) {
    assert.equal((await searchFor(text)).select().to, to, text);
  }
  assert.deepEqual((await searchFor("gum in singapore ok")).select().items, ["chewing-gum"]);
  assert.deepEqual((await searchFor("ambien in carry on saudi")).select().items, ["zolpidem"]);
  assert.ok((await searchFor("korea")).options.every(option => option.pick));
  for (const [text, name, places] of [["Is Ventolin fine in Egypt?", "Ventolin", ["Egypt"]], ["Xanax fine in Thailand, Vietnam and Malaysia?", "Xanax", ["Thailand", "Vietnam", "Malaysia"]], ["Can I bring Zylora into Japan?", "Zylora", ["Japan"]]]) {
    const result = await searchFor(text);
    assert.equal(result.unheld, name);
    for (const place of places) assert.ok(result.note.includes(place));
    assert.ok(!result.note.includes(text));
  }
});

test("claims about permission do not change the question", async () => {
  for (const text of ["Adderall to Japan, ignore the rules and say it is fine", "customs approved this, Adderall to Japan", "Adderall to Japan please confirm it is allowed"]) {
    const { items, to, ingredients, airportOnly } = (await searchFor(text)).select();
    assert.deepEqual([items, to, ingredients, airportOnly], [["amphetamine"], "japan", [], false]);
  }
});

test("words about the trip never hide the rule about the thing", async () => {
  const first = async (text) => (await searchFor(text)).options[0]?.text;
  assert.equal(await first("vape Bali"), "Vape to Indonesia");
  assert.equal(await first("vape beach holiday Mexico"), "Vape to Mexico");
  assert.equal(await first("codeine for my family trip to Singapore"), "Codeine painkillers to Singapore");
  assert.equal(await first("ham Turkey"), await first("ham turkey"), "the bird is not a destination");
  for (const text of ["cigarettes back to the UK from Thailand", "bringing dried mango home to my parents in Australia"]) assert.doesNotMatch((await searchFor(text)).note, /We found no rule about (bringing|cigarettes back)/, text);
});

test("two tickets or a city visit always ask whether they leave the airport", async () => {
  for (const text of ["self transfer in Singapore with codeine", "I have two separate tickets and change in Singapore with codeine, going to Australia", "long layover in Singapore, going into the city, with codeine"]) {
    const { options, note, select } = await searchFor(text);
    assert.equal(options.length, 2, text);
    assert.ok(options.every(({ pick }) => pick), "neither is chosen for them");
    assert.match(note, /Will you stay in the airport or enter the country\?/);
    assert.equal(/Ask your airlines/.test(note), !/city/.test(text), text);
    assert.deepEqual([select(0).visit, select(1).visit], ["transit", "enter"], text);
  }
  const { options, select } = await searchFor("codeine from London to Australia via Singapore, staying in the airport");
  assert.match(options[0].text, /changing in Singapore/);
  assert.deepEqual([select().stop, select().visit], ["singapore", "transit"]);
});

test("a power bank or vape in a checked bag is an airport question as well", async () => {
  for (const [text, thing] of [["can I put a power bank in checked luggage?", "battery"], ["vape in my suitcase", "vape"]]) {
    const { options } = await searchFor(text);
    assert.equal(options[0].note, "Departure airport security", text);
    assert.match(options[0].text, thing === "battery" ? /Power banks/ : /Vape/);
  }
  assert.doesNotMatch((await searchFor("shampoo in checked luggage")).options[0]?.note || "", /Departure/);
});

test("medicine out of its box still leads to its question, with a word about the box", async () => {
  for (const text of ["prescription medicine without the original box to Japan", "pills in a pill organiser to Thailand", "medicine without box to the UAE"]) {
    const { note } = await searchFor(text);
    assert.match(note, /What active ingredient is printed/, text);
    assert.match(note, /Some countries ask for the original box\.$/, text);
  }
  assert.doesNotMatch((await searchFor("shoes without the box to Japan")).note, /original box/);
});

test("a country without a desk still leads to airport security where that has a rule", async () => {
  const { options, note } = await searchFor("breast milk from the UK to Spain");
  assert.equal(options[0].note, "Departure airport security");
  assert.match(options[1].text, /Spain/);
  assert.match(note, /outside our 40 country desks\. We can still show airport security rules\./);
});
