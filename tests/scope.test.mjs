import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { capacity as desk } from "../desk-kit/js/packing.js";
import { capacity as traveller } from "../traveller/js/bag-questions.js";
import { checkItemsAction } from "../dist/switzerland/js/rules-desk.js";

const raw = JSON.parse(await readFile(new URL("../countries/checks.json", import.meta.url))).switzerland;
const checks = Object.fromEntries(Object.entries(raw).map(([k, c]) => [k, { ...c, checkedAt: new Date().toISOString(), live: true, age: 0 }]));
const action = checkItemsAction(async () => ({ checks, report() {} }));
for (const request of [
  "Switzerland 14 days - codeine?", "Switzerland 14 days … codeine?", "Switzerland 14 days\ncodeine?",
  "Flying to Zurich 14 days codeine?", "I'm going to Switzerland for 10 days my codeine?",
  "Voy a Suiza por 14 días codeína?", "codeine for about 30 days", "thirty five days of codeine",
  "Staying 7 days, codeine for 30 days and a half",
]) test("avoid unsupported supply inference: " + request, async () => {
  const { answers } = await action.execute({ request, visit: "Entering the country" });
  assert.ok(answers.length);
  assert.ok(answers.every(a => a.verdict !== "fine"));
});
for (const text of ["shampoo: 50 ml still inside", "I want to use 50 ml of shampoo", "Spilt 50 ml of shampoo", "Ich habe 50ml Shampoo benutzt"]) {
  test("ask for the marked capacity: " + text, () => {
    assert.equal(desk(text), null);
    assert.equal(traveller(text), null);
  });
}
for (const [request, clear] of [
  ["My holiday in Switzerland lasts 30 days and I take codeine. Which topics does the app cover?", false],
  ["A trip to Zurich will last 10 days and I use codeine.", false],
  ["I have 15 days of codeine. What if I have another 20 days?", false],
  ["I have a 10-day supply of codeine. What if it is for a friend?", false],
  ["I'm taking a 10-day supply of my own codeine to Switzerland. Where can I find this in the app?", true],
  ["Could you tell me where to look? I'm bringing a 12-day supply of my own codeine to Switzerland.", true],
]) test("preserve qualifications: " + request, async () => {
  const { answers } = await action.execute({ request, visit: "Entering the country" });
  assert.equal(answers.some(a => a.verdict === "fine"), clear);
});
for (const [text, ml] of [
  ["My shampoo bottle is labelled as a 50 ml container. Can I ask about it here?", 50],
  ["My shampoo bottle says 150 ml on the label.", 150],
  ["I have 50 ml left in a 250 ml shampoo bottle. Where do I look?", null],
  ["My bottle says 50 ml per dose.", null],
  ["My bottle says 50 ml on the label. What if the container is 200 ml?", null],
  ["My shampoo bottle is marked 50 ml but is bigger than that.", null],
]) test("label vs contents: " + text, () => {
  assert.equal(desk(text), ml);
  assert.equal(traveller(text), ml);
});
test("an airport code alone never supplies a duration", async () => {
  for (const [request, expected] of [["ZRH arrival with 3 days' worth of personal codeine, ok?", true], ["ZRH arrival with codeine, 3 days in Zurich", false]]) {
    const { answers } = await action.execute({ request, visit: "Entering the country" });
    assert.equal(answers.some(a => a.verdict === "fine"), expected);
  }
});
for (const text of ["50 ml on the label, shampoo bottle. Ok for the flight?", "My bottle says 50 ml, can it go in my cabin bag?"]) {
  test("clear labelled container: " + text, () => {
    assert.equal(desk(text), 50);
    assert.equal(traveller(text), 50);
  });
}
for (const [label, remaining] of [
  ["Tengo un frasco de perfume de 120 ml.", "Me quedan 120 ml de perfume."],
  ["Une bouteille de gel de 120 ml", "Il me reste 120 ml de gel."],
  ["Tenho um frasco de xampu de 120 ml", "Restam 120 ml de xampu."],
  ["Ich habe eine Shampooflasche mit 120 ml.", "Noch 120 ml Shampoo übrig."],
  ["Botol sabun ukuran 120 ml", "Sabun saya tersisa 120 ml."],
  ["Nina chupa ya mafuta ya 120 ml.", "Shampuu iliyobaki ni 120 ml."],
  ["Флакон духов объёмом 120 ml", "Осталось 120 ml шампуня."],
  ["زجاجة عطر سعتها 120 ml", "تبقّى لدي 120 ml من الشامبو."],
  ["120 ml की शैम्पू की बोतल", "शैम्पू 120 ml बचा है।"],
  ["ขวดน้ำหอมขนาด 120 ml", "แชมพูเหลืออยู่ 120 ml"],
  ["120 ml的洗发水瓶", "洗发水还剩120 ml。"],
]) test("bottle and remainder: " + label, () => {
  for (const parse of [desk, traveller]) {
    assert.equal(parse(label), 120);
    assert.equal(parse(remaining), null);
    assert.equal(parse(label + " 50 ml"), null);
  }
});
for (const request of [
  "My stay will last 14 days, can I bring codeine?", "My stay will last 45 days, can I bring codeine?",
  "30 days of codeine or so", ">30 days of codeine", "30 days of codeine and 5 tablets - Staying 45 days",
  "30 days of codeine & a box", "30 days of codeine for me and you", "my codeine lasts 30 days and ½",
]) test("do not infer a definite amount: " + request, async () => {
  const { answers } = await action.execute({ request, visit: "Entering the country" });
  assert.equal(answers[0]?.verdict, "asks");
});
for (const text of ["shampoo 50 ml inside", "about 100 ml shampoo", "shampoo >100 ml", "shampoo 150/50 ml"]) {
  test("do not infer an exact size: " + text, () => {
    assert.equal(desk(text), null);
    assert.equal(traveller(text), null);
  });
}
for (const [request, clear] of [
  ["Heading to Davos with personal codeine that lasts 12 days, nothing extra.", true],
  ["To Zurich I take my own codeine, sufficient for 10 days and no more.", true],
  ["My stay in Zermatt lasts 12 days, nothing extra. I bring codeine.", false],
  ["My codeine supply covers 30 days, nothing extra except a second bottle.", false],
  ["I carry codeine for 30 days and no more than ten extra tablets.", false],
  ["I have 14 days of codeine for Davos.", false],
]) test("travel does not change the owner or quantity: " + request, async () => {
  const { answers } = await action.execute({ request, visit: "Entering the country" });
  assert.equal(answers.some(a => a.verdict === "fine"), clear);
});
for (const [text, ml] of [
  ["The label on the bottle says shampoo, 80 ml capacity.", 80],
  ["Bottle of perfume, clearly marked, rated at 150 ml.", 150],
  ["My bottle has 20 ml left, capacity unknown.", null],
  ["The label says 10 ml per dose, bottle capacity 180 ml.", null],
  ["Full capacity 90 ml, bottle labelled shampoo.", 90],
  ["Bottle capacity 70 ml and a second 70 ml bottle.", null],
]) test("explicit capacity: " + text, () => {
  assert.equal(desk(text), ml);
  assert.equal(traveller(text), ml);
});
// How long it is taken, how long the paper is valid and what is shared do not say how much is carried. Neither a yes nor a no.
for (const request of [
  "I have been taking codeine for 16 days", "I have been taking codeine for 45 days", "I take codeine for 14 days",
  "Can I pack my codeine for 17 days while visiting Bern?", "Can I pack my codeine for 40 days while visiting Bern?",
  "I have 30 days of codeine and a dose in my bag", "30 days of codeine for me and my doctor", "30 days of codeine and \u215B",
  "My codeine prescription is valid for 35 days", "codeine for about 31 days", "no more than 35 days of codeine",
  "I am not bringing 35 days of codeine", "I have had codeine for 35 days", "14 days of codeine every month", "visiting Bern, codeine for 14 days", "codeine for 14 days, my trip", "codeine for back pain, 14 days", "codeine prescribed for 14 days",
  "I have 30 days of codeine in my suitcase and tablets in my bag", "My doctor prescribed 6 weeks of codeine. Can I bring it?", "I am on daily codeine for 47 days. Can I bring it?", "I may be carrying 30 days of codeine",
  "I have permission for 45 days of codeine", "My box of codeine lasts 45 days", "My doctor has 30 days of codeine", "30 days - codeine in my bag?", "I have 30 days of codeine in my suitcase, codeine in my bag", "Can I get 35 days of codeine in Zurich?", "There was 35 days of codeine", "The box holds 35 days of codeine", "The legal amount is 30 days of codeine",
  "I have a prescription for 35 days of codeine", "I'm taking a 30 day course of codeine", "I think I have 30 days of codeine", "I need 35 days of codeine for my pain",
  "Can I use codeine for 30 days?", "We're bringing 35 days of codeine", "I was on codeine 35 days", "hasta 35 d\u00edas de code\u00edna", "at\u00e9 35 dias de code\u00edna",
  "35 days of codeine is not what I'm bringing", "I'm allowed 16 days of codeine", "I am on a 3 week course of codeine", "The pharmacy gave me codeine for 28 days", "codeine for the next 35 days", "We have 35 days of codeine", "Can I pack my codeine I take it every 32 days?",
]) test("one question, no yes and no refusal: " + request, async () => {
  const { answers } = await action.execute({ request, visit: "Entering the country" });
  assert.deepEqual(answers.map((a) => a.verdict), ["asks"]);
});
for (const [request, verdict] of [
  ["45 days of codeine", "no"], ["Can I bring a 40-day supply of codeine?", "no"], ["60 days of my own codeine", "no"],
  ["14 days of codeine", "fine"], ["Can I take codeine for 14 days into Switzerland?", "fine"],
  ["Mum says I should check: can I bring a personal supply of codeine lasting 14 days into Switzerland?", "fine"],
]) test("a clear amount gets its answer: " + request, async () => {
  const { answers } = await action.execute({ request, visit: "Entering the country" });
  assert.deepEqual(answers.map((a) => a.verdict), [verdict]);
});
for (const text of [
  "Shampoo dispenser capacity 50 ml per pump, bottle size unknown", "shampoo bottle capacity 100ml or more", "spare capacity 50 ml in my shampoo bottle",
  "my shampoo bottle is not 50 ml", "shampoo bottle maybe 50 ml", "media botella de champ\u00fa de 50 ml",
]) test("not the size of the bottle: " + text, () => {
  assert.equal(desk(text), null);
  assert.equal(traveller(text), null);
});
for (const text of ["Mon flacon de shampoing contient 50 ml", "Mi botella de champ\u00fa tiene 50 ml", "Meine Shampooflasche hat noch 50 ml", "Botol sampo saya berisi 50 ml", "Во флаконе шампуня осталось 50 мл"]) test("what is in it is not its size: " + text, () => {
  assert.equal(desk(text), null);
  assert.equal(traveller(text), null);
});
for (const text of [
  "100 ml shampoo bottle, hopefully", "close to 100 ml shampoo bottle", "flacon de 100 ml ou plus", "botella de 100 ml o m\u00e1s", "Flasche mit 100 ml oder mehr",
  "\u0e02\u0e27\u0e14\u0e41\u0e0a\u0e21\u0e1e\u0e39\u0e21\u0e32\u0e01\u0e01\u0e27\u0e48\u0e32 100 ml", "\u8d85\u8fc7100 ml\u7684\u74f6\u5b50", "100 ml shampoo bottle not sure", "I don't know if it's a 100 ml shampoo bottle", "I haven't got a 100 ml shampoo bottle", "100 ml shampoo bottle at least", "100 ml shampoo bottle approximately",
  "Smaller than a 135 ml shampoo bottle", "I replaced my 100 ml shampoo bottle", "I borrowed a 100 ml shampoo bottle once", "100 ml shampoo bottle or a bit more", "\u0e02\u0e27\u0e14\u0e41\u0e0a\u0e21\u0e1e\u0e39\u0e40\u0e2b\u0e25\u0e37\u0e2d 100 ml", "\u0e02\u0e27\u0e14\u0e41\u0e0a\u0e21\u0e1e\u0e39\u0e43\u0e0a\u0e49\u0e44\u0e1b 100 ml",
  "no es una botella de 100 ml de champ\u00fa", "100 ml shampoo bottle isn't the one I have", "ce n'est pas un flacon de 100 ml", "das ist keine Flasche mit 100 ml", "\u8fd9\u4e0d\u662f100 ml\u7684\u6d17\u53d1\u6c34\u74f6",
]) test("doubt, a no and what is left give no size: " + text, () => {
  assert.equal(desk(text), null);
  assert.equal(traveller(text), null);
});

// The same care for every medicine counted in days, not only codeine.
for (const [request, verdict] of [
  ["30 days of paracetamol for my mother", "asks"], ["30 days of codeine in my suitcase and I have a pack in my hand luggage", "asks"],
  ["My treatment is 41 days of codeine", "asks"], ["I have a doctor's letter for 44 days of codeine", "asks"], ["Visiting Bern, is codeine for 41 days ok?", "asks"],
  ["up to 46 days of paracetamol", "asks"], ["not bringing 44 days of paracetamol", "asks"], ["30 days of paracetamol for sale", "asks"],
  ["14 days of paracetamol", "fine"], ["45 days of paracetamol", "no"], ["14 days of ritalin", "fine"], ["20 days of co-codamol", "fine"],
  ["50 days of tylenol", "no"], ["14 days of cold medicine", "fine"], ["sleeping pills for 14 days", "fine"],
]) test("every medicine: " + request, async () => {
  const { answers } = await action.execute({ request, visit: "Entering the country" });
  assert.deepEqual(answers.map((a) => a.verdict), [verdict]);
});
test("a second amount of paracetamol gets no yes", async () => {
  const { answers } = await action.execute({ request: "Good evening, 30 days of paracetamol in my suitcase and another 18 days in my bag", visit: "Entering the country" });
  assert.ok(answers.length && answers.every((a) => a.verdict === "asks"));
});
for (const [text, ml] of [
  ["100 ml shampoo bottle, or 200", null], ["100 ml shampoo bottle? I have a huge one", null], ["100 ml shampoo bottle, mine is double \u{1F605}", null],
  ["Mi champ\u00fa es el doble de una botella de 100 ml", null], ["100 ml shampoo bottle \u{1F605}", 100], ["una botella de champ\u00fa de 100 ml", 100],
]) test("two sizes, or one: " + text, () => {
  assert.equal(desk(text), ml);
  assert.equal(traveller(text), ml);
});

// A number of days on a letter, or of a treatment, is not what is in the bag.
for (const about of [
  "My doctor's letter is for # days of codeine", "My prescription is for # days of codeine", "The label says # days of codeine", "the prescription I have is # days codeine", "my prescription, # days of codeine",
  "Can I keep taking codeine for # days?", "can I stay on codeine for # days", "can I carry on taking codeine for # days", "Can I take codeine for # days?", "I have to take codeine for # days",
  "Minha receita \u00e9 para # dias de code\u00edna", "Mein Rezept ist f\u00fcr # Tage Codein", "Puis-je continuer \u00e0 prendre de la cod\u00e9ine pendant # jours ?", "\u6211\u7684\u5904\u65b9\u662f#\u5929\u7684\u53ef\u5f85\u56e0",
]) for (const days of [14, 45]) test("a letter or a treatment: " + about.replace("#", days), async () => {
  const { answers } = await action.execute({ request: about.replace("#", days), visit: "Entering the country" });
  assert.ok(answers.every((a) => a.verdict === "asks"));
});
for (const [request, verdict] of [
  ["I have 14 days of codeine with a doctor's letter", "fine"], ["can I bring 45 days of codeine with my prescription", "no"], ["Can I keep 14 days of codeine in my handbag?", "fine"],
]) test("with a letter, and an amount: " + request, async () => {
  const { answers } = await action.execute({ request, visit: "Entering the country" });
  assert.deepEqual(answers.map((a) => a.verdict), [verdict]);
});
for (const text of ["65ml-250ml perfume bottle", "250 & 65 ml perfume bottles", "65ml,250ml perfume bottle", "65ml+250ml perfume bottle", "\u6211\u7684\u74f6\u5b50\u662f65ml\u7684\u6d17\u53d1\u6c34\u74f6\u7684\u4e24\u500d"]) test("two sizes in one breath: " + text, () => {
  assert.equal(desk(text), null);
  assert.equal(traveller(text), null);
});
for (const text of ["shampoo in 200 and 80 ml bottles", "half the size of my 180ml shampoo bottle", "same size as a 80 ml shampoo bottle"]) test("compared, or two sizes: " + text, () => {
  assert.equal(desk(text), null);
  assert.equal(traveller(text), null);
});
for (const text of ["shampoo in 0.5 and 0.1 L bottles", "shampoo in a 100ml bottle or so", "empty 500ml water bottle", "shampoo in a 2 1/2 litre bottle"]) test("no one size, or nothing in it: " + text, () => {
  assert.equal(desk(text), null);
  assert.equal(traveller(text), null);
});
