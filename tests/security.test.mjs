// Soft food, snow globes, breast milk: what airport security has a rule for. And who goes
// where: the country they leave, the one they change planes in, and the one they enter.
//   node --test tests/security.test.mjs
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { build, readCountries, readLiquids, readSites, ROOT } from "../tools/build.mjs";

const countries = await readCountries();
const out = await mkdtemp(path.join(os.tmpdir(), "security-"));
await build({ sites: await readSites(), countries, out });
test.after(() => rm(out, { recursive: true, force: true }));
const js = (name) => import(pathToFileURL(path.join(out, "traveller/js", name)));
const { atSecurity } = await js("security.js");
const { find, makeIndex } = await js("find.js");
const { ITEMS } = await js("trip.js");
const { countries: places } = JSON.parse(await readFile(path.join(out, "traveller/map/countries.json"), "utf8"));
const index = makeIndex({ items: ITEMS, countries: places });
const ids = (list) => list.map(({ id }) => id);
const liquids = await readLiquids();

test("soft food, snow globes and breast milk are never taken for something else", () => {
  for (const [text, things, items] of [
    ["crunchy peanut butter to the US", ["spread"], []], ["breast milk and ice packs to the US", ["breast-milk", "ice-pack"], []], ["a snow globe from Dublin", ["snow-globe"], []], ["a tube of toothpaste", ["toothpaste"], []],
    ["honey and bread and butter to Australia", ["spread"], ["cheese"]], ["homemade jam to China", ["spread"], ["home-made-food"]], ["dry shampoo", ["spray"], []], ["duty free whisky to India", ["duty-free"], ["alcohol"]], ["whisky, duty-free, to India", ["duty-free"], ["alcohol"]],
    ["milk for my 14 month old to Australia", ["baby-food"], []], ["butter and milk to Australia", [], ["cheese"]], ["花生酱去日本", ["spread"], []], ["母乳を日本に", ["breast-milk"], []], ["ยาสีฟันไปญี่ปุ่น", ["toothpaste"], []],
    ["a power bank in my checked luggage", ["battery"], ["power-bank"]], ["power bank to Japan", [], ["power-bank"]], ["my vape on the plane", ["vape"], ["vape"]], ["safety razor in my cabin bag", ["razor"], []], ["a needle and small scissors", ["sharp"], []],
  ]) {
    const { things: found, rest } = atSecurity(text);
    assert.deepEqual(found, things, text);
    assert.deepEqual(ids(find(rest, index).items), items, text);
  }
});

test("every such thing has a sentence from an official page that was found again", async () => {
  const checks = JSON.parse(await readFile(path.join(ROOT, "countries/checks.json"), "utf8")).airports;
  for (const [id, { name, say, rules }] of Object.entries(liquids.things)) {
    assert.ok(name && say && rules.length, id);
    for (const rule of rules) {
      const { source, words, in: place } = liquids.rules[rule];
      assert.ok(words && ["GB", "US", "CA", "AIRLINES"].includes(place), rule);
      assert.ok(checks[source]?.same && checks[source].found.includes(rule), `${rule}: not found on ${liquids.sources[source].url}`);
    }
  }
});

test("where they leave, where they change planes and where they go in", () => {
  for (const [text, to, via, from] of [
    ["a vape to Japan with a transit in Doha", ["JP"], "QA", undefined], ["vape, layover in Dubai, to Thailand", ["TH"], "AE", undefined], ["codeine via Singapore to Australia", ["AU"], "SG", undefined], ["vape Dublin to Singapore to Sydney", ["AU"], "SG", "IE"],
    ["lamb, Tunisia to the US", ["US"], undefined, "TN"], ["a drone from Bangalore to Bangkok", ["TH"], undefined, "IN"], ["alcohol out of Italy", [], undefined, "IT"], ["I live in Ghana and fly to Japan with codeine", ["JP"], undefined, "GH"],
    ["codeine to Japan and Thailand", ["JP", "TH"], undefined, undefined], ["a drone to NZ", ["NZ"], undefined, undefined], ["codeine to Japan from my doctor", ["JP"], undefined, undefined],
  ]) {
    const found = find(text, index);
    assert.deepEqual([ids(found.countries).sort(), found.via?.id, found.from?.id], [to, via, from], text);
  }
});

test("a thing that is only like one we hold is asked about", () => {
  const found = find("chicken to the UK", index);
  assert.deepEqual([ids(found.items), ids(found.near), found.unknown, found.asks], [[], ["meat"], ["chicken"], true]);
  assert.deepEqual(find("chicken", index).hits, []);
  assert.deepEqual(ids(find("supplement pills in a ziploc bag", index).items), [], "the bag they are in is not the thing");
  assert.deepEqual(ids(find("a spare 18650 battery", index).items), ["spare-batteries"]);
});

test("bottles use container capacity and only the applicable hand luggage rule", async () => {
  const { capacity, comparison, limitAt, legs } = await js("liquids.js");
  const general = limitAt("SIN");
  assert.equal(general.own, false);
  assert.equal(capacity("a bottle of shampoo"), null);
  assert.equal(comparison(general, null, "handbag"), "");
  for (const [text, ml] of [["100 ml",100], ["101ml",101], ["150 ml",150], ["half-empty 200 ml bottle",200], ["1.5 litres",1500]]) {
    assert.equal(capacity(text), ml);
    for (const kind of ["handbag","cabin"]) {
      assert.equal(comparison(general,ml,kind), ml <= 100 ? "Within general guidance." : "Over general guidance.");
      for (const code of ["DUB","FCO","LHR"]) assert.equal(comparison(limitAt(code),ml,kind), "Within the container limit.");
    }
    assert.equal(comparison(general,ml,"checked"), "");
  }
  assert.equal(comparison(limitAt("DUB"),2001,"handbag"),"Over the container limit.");
  for (const code of ["FRA","MUC"]) assert.match(comparison(limitAt(code),150,"handbag"), /checkpoint/);
  assert.equal(comparison(limitAt("DXB"),150,"cabin"),"Over the container limit.");
  const london = {code:"LHR"}, sydney = {code:"SYD"}, singapore = {code:"SIN",desk:"singapore"};
  const route = out => legs(out,sydney,"australia").map(({code,to})=>limitAt(code,to).maxMl);
  assert.deepEqual(route([london]),[100,100]);
  assert.deepEqual(route([london,singapore]),[2000,100,100]);
  assert.deepEqual(route([singapore,london]),[100,100,100]);
  for (const text of ["baby milk","duty-free perfume"]) {
    assert.match(comparison(general,150,"handbag",atSecurity(text).things),/separate rules/);
  }
  assert.deepEqual(atSecurity("150 ml spray").things,["spray"]);
});

test("every security quotation including supporting lines has a saved date and fingerprint", async () => {
  const { quotesOf, sentenceHashes } = await import("../live/official-pages.mjs");
  const { SAVED } = await js("airport-rules.js");
  for (const [key, source] of Object.entries(liquids.sources)) {
    const saved = SAVED[key];
    assert.match(source.url, /^https:\/\//);
    assert.ok(Number.isFinite(Date.parse(saved.checkedAt)), key);
    for (const hash of sentenceHashes(quotesOf(liquids,key))) assert.ok(saved.sha256.includes(hash), key);
  }
});

test("container size is per bottle and never converted from weight or guessed across items", async () => {
  const {capacity} = await js("liquids.js");
  for (const [text,ml] of [["six bottles 0,1 L each",100],[".5 litre",500],["10-cl perfume",100],["400g jar",null],["250ml shampoo and 150ml gel",null],["1L water",1000],["-3ml",null]]) assert.equal(capacity(text),ml,text);
});

test("medical equipment and exceptions are separate from sewing and ordinary limits", async () => {
  const { sentencesFor, comparison } = await js("liquids.js");
  const { nextQuestion } = await js("bag-questions.js");
  for (const [text,things] of [["insulin syringes",["syringe","insulin"]],["pen needles",["syringe"]],["knitting needles",["sharp"]],["liquid paracetamol",["medicine"]],["glucose tablets",[]],["breast milk",["breast-milk"]],["baby milk",["baby-food"]],["disposable razor",["cartridge"]],["screwdriver",["tools"]],["camp stove",["stove"]],["superglue",["glue"]]]) {
    assert.deepEqual(atSecurity(text).things,things,text);
  }
  assert.match(nextQuestion("needles"),/medical/);
  assert.match(comparison({words:"limit",maxMl:100},200,"cabin",["insulin"]),/separate/);
  assert.ok(sentencesFor("insulin","GB").every(rule => !rule.first));
  assert.match(sentencesFor("insulin","CA")[0].words,/insulin/);
  assert.match(sentencesFor("knife","GB")[0].words,/6cm/);
});

test("country actions protect compounds, distinguish uncertainty and keep the fallback short", async () => {
  const { readRequest, checkItemsAction } = await import(path.join(out,"australia/js/rules-desk.js"));
  for (const text of ["peanut butter","almond butter","oat milk","breast milk","nappy rash cream","cream for skin","water filter","egg-free","butterfly","eggplant"]) assert.deepEqual(readRequest(text).items,[],text);
  for (const [text,id] of [["Elf Bar","vape"],["powerbnk","power-bank"],["cow's milk","cheese"],["Ritalin","methylphenidate"],["beef","meat"],["eggs","eggs"]]) assert.deepEqual(readRequest(text).items,[id],text);
  const local = checkItemsAction(async () => { throw Error("No page needed"); });
  for (const request of ["shoes","pens","headphones","maybe codeine","peanut butter","unknown widget","vapre"]) {
    const answer = await local.execute({request,visit:"Entering the country"});
    assert.doesNotMatch(answer.say,/It knows|allowed/i);
    assert.ok((answer.suggestions || []).length <= 4);
    if (request==="vapre") assert.ok(answer.suggestions.includes("Vape"));
    if (["shoes","pens","headphones"].includes(request)) assert.match(answer.say,/We found no rule about (shoes|pens|headphones)\..*abf.gov.au/);
  }
});

test("the named departure wins over a different airport in the same country", async () => {
  const { departure } = await js("security.js");
  const places = [{code:"FRA",city:"Frankfurt"},{code:"MUC",city:"Munich"},{code:"LHR",city:"London"}];
  assert.equal(departure("shampoo from Munich to Frankfurt", places).code,"MUC");
  assert.equal(departure("leaving Heathrow with a knife", places).code,"LHR");
  assert.equal(departure("shampoo to Munich", places),undefined);
});
