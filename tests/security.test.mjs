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
  for (const text of ["100 ml tube and a half full bottle", "big shampoo bottle with only 50ml in it", "my shampoo bottle only has 50ml in it", "large bottle of shampoo containing 50ml", "a shampoo bottle with 50 ml", "there is 50 ml of shampoo in it", "shampoo bottle down to 50ml", "shampoo bottle, 50ml inside", "shampoo bottle that's got 50ml inside", "I put 50ml of shampoo into a bigger bottle", "shampoo bottle is a quarter full, about 50ml", "I poured 50ml of shampoo into a regular bottle", "shampoo bottle, 50ml of shampoo still inside", "shampoo bottle - 50ml in the bottom", "50 ml of shampoo from a big bottle", "my bottle has about 50 ml", "shampoo bottle, 50ml out of 250", "shampoo bottle, 50 ml at most inside", "large shampoo bottle, 50ml max inside", "big shampoo bottle, 50ml or so inside", "shampoo bottle, 50 ml of it", "big shampoo bottle, 50ml is all it has", "shampoo bottle, 50ml on the bottom", "shampoo bottle, 50ml is all it contains", "shampoo bottle, 50ml is all that remains", "shampoo bottle, 50 ml and the rest is empty", "big shampoo bottle, 50ml to use up", "big shampoo bottle, 50ml to go", "shampoo bottle, 50ml for the flight, rest is empty", "shampoo bottle, 50 ml to finish", "shampoo bottle, 50ml to transfer", "shampoo bottle, 50ml for refilling", "shampoo bottle, 50ml in"]) assert.equal(capacity(text), null, text);
  for (const text of ["100ml shampoo bottle", "a bottle of shampoo, 100 ml", "I have 100 ml of shampoo", "a large 100 ml bottle", "a 100 ml bottle with shampoo in it", "shampoo bottle is 100ml", "a 100ml plastic travel bottle", "shampoo bottle (100 ml)", "100 ml shampoo", "shampoo bottle, 100 ml, in my cabin bag", "a bottle of shampoo 100ml to Dubai"]) assert.equal(capacity(text), 100, text);
  assert.equal(comparison(general, null, "handbag"), "");
  for (const [text, ml] of [["100 ml",100], ["101ml",101], ["150 ml",150], ["half-empty 200 ml bottle",200], ["100ml bottle half full of shampoo",100], ["1.5 litres",1500]]) {
    assert.equal(capacity(text), ml);
    for (const kind of ["handbag","cabin"]) {
      assert.equal(comparison(general,ml,kind), `A ${ml} ml container is ${ml <= 100 ? "within" : "over"} general guidance.`);
      for (const code of ["DUB","FCO","LHR"]) assert.equal(comparison(limitAt(code),ml,kind), `A ${ml} ml container is within the container limit.`);
    }
    assert.equal(comparison(general,ml,"checked"), "");
  }
  assert.equal(comparison(limitAt("DUB"),2001,"handbag"),"A 2001 ml container is over the container limit.");
  for (const code of ["FRA","MUC"]) assert.match(comparison(limitAt(code),150,"handbag"), /checkpoint/);
  assert.equal(comparison(limitAt("DXB"),150,"cabin"),"A 150 ml container is over the container limit.");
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
  for (const [text,ml] of [["six bottles 0,1 L each",100],[".5 litre",500],["10-cl perfume",100],["400g jar",null],["250ml shampoo and 150ml gel",null],["1L water",1000],["-3ml",null],["1,000 ml bottle of shampoo",1000],["1 000 ml of shampoo",1000],["50 ml of shampoo in an 8 oz bottle",null],["3.4 oz shampoo",null],["1,500 ml bottle of shampoo",1500],["1.500 ml of shampoo",1500],["50ml of shampoo in a half litre bottle",null],["50ml of shampoo in a one-litre bottle",null],["half a litre of water",500],["a litre of water",1000],["1/2 litre of water",500],["a pint bottle with 50 ml",null],["50ml shampoo left in a full size bottle",null],["50ml of shampoo in a 250mls bottle",null],["50ml of shampoo in a half L bottle",null],["50ml of shampoo in a two litre bottle",null],["50 ml of shampoo in a big bottle",null],["shampoo in a 100 ml bottle",100],["100 ml bottle of shampoo in my hand luggage",100],["100ml shampoo in my cabin bag",100],["100 mls shampoo",100]]) assert.equal(capacity(text),ml,text);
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
