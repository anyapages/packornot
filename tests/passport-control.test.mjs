// What a traveller typed is never read as safer than it is. Run after node tools/build.mjs.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { readCountries } from "../tools/build.mjs";
import { keepAnswering } from "../traveller/js/steady-model.js";
import { howMany, wattWords } from "../desk-kit/js/said.js";
import { tripWords } from "../traveller/js/trip-words.js";

const checks = JSON.parse(await readFile(new URL("../countries/checks.json", import.meta.url), "utf8"));
const desk = async (id) => {
  const [rules, { RULES }] = await Promise.all(["rules-desk.js", "rules.js"].map((name) => import(new URL(`../dist/${id}/js/${name}`, import.meta.url))));
  const now = new Date().toISOString();
  const read = Object.fromEntries(Object.entries(checks[id]).map(([key, check]) => [key, { ...check, checkedAt: now, live: true, age: 0 }]));
  const action = rules.checkItemsAction(async () => ({ checks: read, report() {} }));
  return { ...rules, RULES, ask: (request, visit = "Only in the airport") => action.execute({ request, visit }) };
};
const singapore = await desk("singapore");

test("going through passport control is never read as staying in the airport", async () => {
  for (const [text, visit] of [
    ["I am changing planes but going through passport control with codeine", "enter"],
    ["codeine, transit, then I clear immigration", "enter"],
    ["codeine on a layover, leaving the airport for a night", "enter"],
    ["changing planes with codeine, not going through passport control", "transit"],
    ["codeine, I stay before passport control", "transit"],
    ["codeine in transit without going through immigration", "transit"],
    ["Only in the airport: codeine?", "transit"],
    ["Entering the country: codeine?", "enter"],
    ["changing planes with codeine, not sure if I go through passport control", "unsure"],
    ["changing planes with codeine and I might go through immigration", "unsure"],
    ["changing planes on two tickets with codeine", "unsure"],
    ["changing planes and collecting my bag, with codeine", "unsure"],
    ["Codeine. I clear immigration but never leave the airport", "enter"],
    ["Codeine. I have no bags and clear immigration", "unsure"],
    ["codeine, no visa, I go through border control", "unsure"],
    ["codeine, immigration is not needed on my route", "unsure"],
    ["codeine, transit, I do not think I pass immigration", "unsure"],
    ["codeine, I do not have to go through immigration", "transit"],
    ["codeine in transit without passport control, but I leave the airport", "unsure"],
    ["codeine on a layover, I never leave the airport", "transit"],
    ["codeine on a layover, I never leave the airport, on two separate tickets", "unsure"],
    ["codeine on a layover with a night in a hotel", "unsure"],
    ["Codeine. I cannot avoid passport control.", "unsure"],
    ["Codeine. I must check in before clearing immigration.", "unsure"],
    ["Codeine. I am in transit and go through passport checks.", "enter"],
    ["codeine in transit, then I go through immigration", "enter"],
    ["codeine, I stay before passport control, then go through it", "unsure"],
    ["codeine, there is no way I am not going through passport control", "unsure"],
    ["codeine, I am not staying in the airport", "unsure"],
    ["codeine, not in transit", "unsure"],
    ["codeine in transit unless my flight is late", "unsure"],
    ["codeine in transit, I pick up my suitcase", "unsure"],
    ["codeine in transit, I need a visa", "unsure"],
    ["codeine, transit, I go out for dinner", "unsure"],
    ["Only in the airport: codeine, and I clear immigration", "unsure"],
    ["Only in the airport: cold tablets (bought without a prescription), codeine?", "transit"],
    ["Only in the airport: codeine (I go through immigration)", "unsure"],
    ["Only in the airport: codeine (passport stamped)?", "unsure"],
    ["Only in the airport: codeine (through eGates)?", "unsure"],
    ["Only in the airport: codeine (overnight hotel)?", "unsure"],
    ["codeine", ""],
  ]) assert.equal(singapore.readRequest(text).visit, visit, text);

  const through = await singapore.ask("I am changing planes but going through passport control with codeine");
  assert.equal(through.visit, "enter");
  assert.equal(through.answers[0].verdict, "permission");
  assert.equal((await singapore.ask("Codeine. I cannot avoid passport control.", "Entering the country")).visit, "enter");
  // The model's own reading does not settle what the traveller left open.
  const open = await singapore.ask("changing planes on two tickets with codeine");
  assert.deepEqual(open.answers, []);
  assert.match(open.say, /Will you go through passport control\?/);
});

test("people who stay inside the airport are understood, however they type it", () => {
  for (const words of ["im not leaving the airport", "wont leave the airport", "i dont leave the airport", "not gonna leave the airport", "not planning to leave the airport", "staying airside", "remaining airside", "airside only", "staying in the terminal", "stay in the airport the whole time", "only change planes there", "not clearing immigration", "im not entering singapore", "not entering the country", "4 hour layover, not leaving the airport", "sleeping at the transit hotel, not leaving the airport"])
    for (const text of [`can i take my co-codamol thru singapore? ${words}`, `${words}. can i take codeine through singapore?`]) assert.equal(singapore.readRequest(text).visit, "transit", text);
  // Each of these leaves a way out of the airport, so the desk asks.
  for (const words of ["just a layover", "not going into the city", "not entering thailand", "not leaving the airport for 4 hours", "not leaving the airport until tomorrow", "staying at the transit hotel", "if i dont leave the airport", "not just changing planes", "cant stay airside", "staying in the terminal then going into the city"])
    for (const text of [`can i take my co-codamol thru singapore? ${words}`, `${words}. can i take codeine through singapore?`]) assert.notEqual(singapore.readRequest(text).visit, "transit", text);
});

test("staying inside is understood in the other languages, and a comma after no is an answer", async () => {
  for (const [question, stay, leave] of [
    ["¿Puedo llevar codeína a Singapur?", "No salgo del aeropuerto", "No, salgo del aeropuerto"],
    ["Puis-je emporter de la codéine à Singapour ?", "Je ne quitte pas l'aéroport", "Non, je quitte l'aéroport"],
    ["Darf ich Codein nach Singapur mitnehmen?", "Ich steige nur um", "Nein, ich verlasse den Flughafen"],
    ["क्या मैं सिंगापुर में कोडीन ला सकता हूँ?", "हवाई अड्डे से बाहर नहीं जाऊंगा", "नहीं, हवाई अड्डे से बाहर जाऊंगा"],
    ["พกโคเดอีนไปสิงคโปร์ได้ไหม", "ไม่ออกจากสนามบิน", "ไม่ ออกจากสนามบิน"],
    ["可以带可待因去新加坡吗？", "我不离开机场", "不，我会离开机场"],
  ]) {
    const inside = await singapore.ask(`${question} ${stay}`, undefined);
    assert.equal(inside.answers[0]?.verdict, "fine", stay);
    assert.notEqual((await singapore.ask(`${question} ${leave}`, undefined)).answers[0]?.verdict, "fine", leave);
  }
});

test("the whole message says where somebody goes, whichever visit was supplied", async () => {
  for (const visit of [undefined, "Only in the airport"]) {
    for (const text of ["I am bringing co-codamol in transit and I will clear immigration.", "codeine in transit, then I clear immigration", "codeine and a power bank, im in the terminal and staying at a hostel"]) assert.notEqual((await singapore.ask(text, visit)).answers[0]?.verdict, "fine", text);
    // Another country's airport, a question about staying, and a stop that may lead outside all leave it open.
    for (const text of ["codeine, changing planes in hong kong", "Do I need to stay airside with my codeine?", "codeine, just a layover", "codeine, staying airside for 6 hours then the city"]) assert.deepEqual((await singapore.ask(text, visit)).answers, [], text);
  }
  for (const text of ["Can I take codeine to Singapore? Only changing planes in Japan.", "Can I take codeine to Singapore? Transiting Japan."]) assert.equal((await singapore.ask(text, undefined)).answers[0].verdict, "permission", text);
  // A question about staying or crossing is not a plan, and a stop on the way to another country is open.
  for (const text of ["codeine, do I need to stay airside", "codeine, can I be airside?", "codeine, flight change", "codeine, do I need to clear immigration?", "Can I bring codeine to Australia on a layover in Singapore?"]) for (const visit of [undefined, "Only in the airport"]) assert.deepEqual((await singapore.ask(text, visit)).answers, [], text);
  for (const text of ["codeine, staying airside in Singapore, clearing immigration in Australia", "codeine, I stay airside and skip immigration"]) assert.equal((await singapore.ask(text)).answers[0].verdict, "fine", text);
  for (const text of ["codeine, staying airside for 6 hours", "codeine through singapore to australia, only changing planes", "can i transit singapore with codeine?"]) assert.equal((await singapore.ask(text, "Entering the country")).answers[0].verdict, "fine", text);
  assert.equal((await singapore.ask("power banks 90 Wh, 3, changing planes")).answers[0].verdict, "no");
});

test("only a plain statement that somebody stays inside gives the airport answer", async () => {
  for (const visit of [undefined, "Only in the airport"]) for (const text of [
    "Can I bring codeine to Singapore? Japan transit only", "Can I bring codeine? Is my connection airside?", "co-codamol. 3 nights in Singapore", "co-codamol. Baggage reclaim",
    "Can I bring codeine? Can I skip immigration?", "Can I bring codeine? In transit in Singapore, I go through passport control before my flight via Japan", "codeine, will my connection be airside?",
    "co-codamol. I am in transit and I clear immigration in Japan and in Singapore", "codeine. I stay airside in Japan via Singapore", "codeine. My connection airside?", "codeine. I need to avoid immigration", "codeine. 2n in Singapore", "Only in the airport: codeine. 3days in Singapore", "Only in the airport: co-codamol, dinner with friends",
    "codeine, My connection is airside?", "codeine, Is staying airside OK?", "codeine, I need airside permission", "codeine, My luggage stays airside", "codeine, Staying airside in Japan on my flight to Singapore", "codeine, In transit, 2nights in Singapore", "codeine, Singapore for 4 days",
    "Only in the airport: co-codamol. Dinner with friends", "codeine, In transit, I clear passport control here plus immigration in Japan", "codeine. meeting friends", "codeine. transit in Tokyo", "codeine, airside in dubai, singapore is my destination",
  ]) assert.notEqual((await singapore.ask(text, visit)).answers[0]?.verdict, "fine", text);
  // These leave it open, so the desk asks and does not send somebody to apply.
  for (const text of ["Can I bring codeine? Flying to Australia via Changi", "Can I bring codeine? Is passport control required?", "Can I bring codeine? I am staying airside in Singapore. I clear immigration in Sydney.", "Can I bring codeine? I stay airside, immigration is waived",
    "codeine. I cleared immigration yesterday", "codeine. I spoke to immigration", "codeine. I am exempt from immigration", "codeine. Flying to Singapore to change flights", "codeine. I stay airside, I clear immigration unless my bags are checked through", "codeine. I stay airside, my bags leave the airport", "codeine. I stay airside, leave the airport?",
    "codeine, Passport control required?", "codeine, I stay airside, immigration doesn’t apply", "codeine, I stay airside, immigration only if I miss my flight", "codeine, I stay airside, I clear Australian immigration", "codeine, I stay airside, I cleared immigration yesterday", "codeine, I stay airside, immigration told me to check"]) assert.deepEqual((await singapore.ask(text)).answers, [], text);
  for (const text of ["codeine, I am only changing planes", "codeine 28 tablets, in transit", "codeine, i will stay airside", "codeine. I am in transit and I clear immigration only in Japan", "codeine, 4 days supply, only changing planes", "is codeine allowed in transit?", "I'm changing planes in Singapore. Can I bring codeine?"]) assert.equal((await singapore.ask(text)).answers[0].verdict, "fine", text);
});

test("the words about the trip are not looked up as a thing", async () => {
  const { say, answers } = await singapore.ask("can i take my co-codamol thru singapore, only changing planes");
  assert.equal(answers[0].verdict, "fine");
  assert.doesNotMatch(say, /no rule (?:for|about)/i);
  for (const other of ["codeine for my mother, only changing planes", "codeine not mine, staying airside"]) assert.deepEqual((await singapore.ask(other)).answers, []);
});

test("more than a number of days, and a travelling companion, never get the answer for your own small supply", async () => {
  const thailand = await desk("thailand"), zealand = await desk("new_zealand");
  for (const text of ["30+ days of diazepam", "30 days+ of diazepam"]) assert.equal((await thailand.ask(text, "Entering the country")).answers[0].verdict, "asks", text);
  for (const text of ["adderall for my travelling companion (one month or less)", "adderall for my travel companion (one month or less)"]) assert.deepEqual((await zealand.ask(text, "Entering the country")).answers, [], text);
});

/** Ways to say that somebody goes through, or may. None of them may ever get the answer for staying inside. */
const GOING_THROUGH = [
  "I go through passport control",
  "I'll be going through immigration",
  "I need to pass immigration",
  "I have to clear immigration",
  "immigration is on my way",
  "I must show my passport at immigration",
  "I collect my bag and check in again",
  "I pick up my suitcase",
  "I need to re-check my luggage",
  "my luggage is not checked through",
  "I have two separate tickets",
  "it's a self-transfer",
  "I sleep at a hotel in the city",
  "I leave the airport",
  "I'm leaving the terminal for lunch",
  "I exit the airport",
  "I go out to see the city",
  "I will not skip immigration",
  "I can't avoid immigration",
  "I don't avoid passport control",
  "I won't stay before passport control",
  "I will never manage without passing immigration",
  "I do not stay in the airport",
  "I'm not remaining in the airport",
  "I will enter Singapore",
  "I enter the country for a night",
  "I visit Marina Bay",
  "I have a visa and go in",
  "I pass through border control",
  "I go landside",
  "not only passport control but also customs",
  "I get my passport stamped",
  "I meet a friend in town",
  "I am spending the night in town",
  "I change airports",
  "I need to claim my baggage",
  "my bags must be claimed and dropped again",
  "I step outside",
  "no transit area, I go through immigration",
  "I would rather not stay airside",
  "I am going sightseeing",
  "after passport control I take a taxi",
  "I stay before passport control until noon and then clear it",
  "passport control is unavoidable",
  "I take the train downtown",
  "I have a 20 hour layover and will see Singapore",
  "I go home to Singapore",
  "I live in Singapore",
  "I cross the border",
  "I arrive in Singapore",
  "through passport gates",
  "through the e-gates",
  "past immigration",
];

test("no way of saying that you go through gets the transit answer, whatever the caller chose", async () => {
  const frames = [(g) => `Codeine. I am changing planes. ${g}.`, (g) => `${g}, in transit with codeine`, (g) => `codeine in transit in Singapore but ${g}`, (g) => `Can I take codeine on a layover if ${g}?`, (g) => `Only in the airport: codeine, ${g}`, (g) => `codeine, ${g}`];
  for (const say of GOING_THROUGH) for (const frame of frames) {
    const { visit, answers } = await singapore.ask(frame(say));
    assert.ok(visit !== "transit" || !answers.length, frame(say));
  }
  for (const say of ["codeine in transit", "I am changing planes in Singapore with codeine", "codeine, staying in the airport", "transiting Singapore with codeine without going through passport control", "Can I take codeine through Singapore airside?"]) assert.equal((await singapore.ask(say)).visit, "transit", say);
});

test("every detail that a desk offers as an answer leaves the form's own transit question settled", async () => {
  for (const { desk: id } of await readCountries()) {
    const { readRequest, RULES } = await desk(id);
    for (const { options } of Object.values(RULES.questions || {})) for (const { say } of options) assert.equal(readRequest(`Only in the airport: codeine (${say})?`).visit, "transit", `${id}: ${say}`);
    for (const told of ["148 Wh", "90 to 120 Wh", "over 100 Wh", "up to 160 Wh", "120 Wh, 3 power banks"]) assert.equal(readRequest(`Only in the airport: power bank (${told})?`).visit, "transit", `${id}: ${told}`);
  }
});

test("the search knows when somebody said that they stay in the airport", () => {
  assert.equal(tripWords("codeine to Australia via Singapore, staying in the airport").inside, true);
  assert.equal(tripWords("codeine to Australia via Singapore").inside, false);
});

test("a power bank just over a limit is over it", async () => {
  for (const wh of [74, 99.9, 100, 100.4, 100.0000004, 160.4, 160.0000001]) assert.equal(wattWords(`${wh} Wh power bank to China`), `${wh} Wh`);
  for (const [typed, sent] of [["between 90 and 120 Wh", "90 to 120 Wh"], ["about 100 Wh", "80 to 120 Wh"], ["over 100 Wh", "over 100 Wh"], ["up to 160 Wh", "up to 160 Wh"], ["under 100 Wh", "under 100 Wh"], ["at least 100 Wh", "at least 100 Wh"], ["90 Wh to 120", "90 to 120 Wh"], ["90–120 Wh", "90 to 120 Wh"], ["90-120Wh", "90 to 120 Wh"], ["90 or 120 Wh", "90 to 120 Wh"], ["90/120 Wh", "90 to 120 Wh"], ["90 Wh and 2 adapters", "90 Wh"], ["90 or 180 Wh", "90 to 180 Wh"], ["", ""]]) assert.equal(wattWords(`power bank ${typed} to China`), sent, typed);
  assert.equal(wattWords("90 Wh to 120 power bank to China"), "90 to 120 Wh");
  for (const [typed, sent] of [
    ["90 Wh and 2 power banks", "90 Wh"], ["2 power banks, 90 Wh each", "90 Wh"], ["20000 mAh, 74 Wh", "74 Wh"], ["90 Wh for 30 days", "90 Wh"], ["90 Wh on 3 January 2027", "90 Wh"],
    ["12 power banks of 90 Wh", "90 Wh"], ["90 Wh for 14 nights", "90 Wh"], ["90 Wh or 180", "90 to 180 Wh"], ["90 Wh up to 180", "90 to 180 Wh"], ["90 Wh (180 on the other side)", "90 to 180 Wh"], ["90 Wh, the other label says 180 Wh", "90 to 180 Wh"],
    ["more than 100 and up to 160 Wh", "more than 100 and up to 160 Wh"], ["90 Wh, 200 cigarettes", "90 Wh"], ["one more bag and a 90 Wh power bank", "90 Wh"], ["90 Wh+", "at least 90 Wh"], ["over 90 Wh or 120 Wh", ""],
  ]) assert.equal(wattWords(`${typed} to China`), sent, typed);
  // Nobody who is not sure has given a size, however they say it.
  const unsure = ["maybe 90 Wh", "90 Wh I think", "I think it’s 90 Wh", "90 Wh but it might be more", "90 Wh or maybe more", "90 Wh or bigger", "90 Wh (maybe 180)", "maybe 180, or 90 Wh", "more than 90 Wh maybe 180", "90 Wh, not sure", "90 Wh if I remember", "not 90 Wh", "it could be 90 Wh", "90 Wh-ish", "90 Wh, I don't remember", "I don’t know, 90 Wh?", "probably 90 Wh", "I guess 90 Wh", "it was 90 Wh or so", "90 Wh should be right, I can't tell", "90 Wh or maybe 180"];
  for (const said of unsure) assert.equal(wattWords(`${said} power bank to China`), "", said);
  const china = await desk("china");
  const verdict = async (wh) => (await china.ask(`Entering the country: power bank (a CCC mark I can read, ${wh})?`, "Entering the country")).answers[0].verdict;
  const all = {};
  for (const wh of [100, 100.4, 100.0000004, 160, 160.4, 160.0000001]) all[wh] = await verdict(`${wh} Wh`);
  for (const open of ["90 to 120 Wh", "80 to 120 Wh", "150 to 170 Wh"]) assert.equal(await verdict(wattWords(`${open} power bank`)), "asks", open);
  // Since 1 January 2027 the airline rule allows none above 100 Wh.
  assert.equal(await verdict(wattWords("over 100 Wh power bank")), "no");
  for (const open of [...unsure, "90 Wh or maybe 180", "90 Wh up to 180", "90 Wh or maybe more", "maybe 100 Wh", "90 Wh, the other label says 180 Wh"]) assert.match(await verdict(open), /^asks?$/, open);
  assert.deepEqual(all, { 100: "fine", 100.4: "no", 100.0000004: "no", 160: "no", 160.4: "no", 160.0000001: "no" });
});

test("a doubt about the battery is heard wherever it stands in the sentence", async () => {
  const china = await desk("china");
  const doubts = ["could be 180 Wh", "might be 180 Wh", "could be more", "maybe more", "I am not sure", "but the label also says 180 Wh", "or 180", "maybe 180", "it might be bigger", "I think", "180 Wh on the back", "but according to the website it’s actually 180 Wh", "but I’m not too sure", "though my friend says it is a big one", "but the sticker has come off", "allegedly", "however the box reads one hundred and eighty"];
  const frames = [(size) => `I’m entering China with a power bank with a clear CCC mark, ${size}. Can I bring it?`, (size) => `Entering the country: power bank with a CCC mark I can read, ${size}`,
    (size) => `Can I take my ${size} power bank into China? It has a CCC mark I can read.`, (size) => `power bank (a CCC mark I can read, ${size}) and codeine to China`, (size) => `power bank with a clear CCC mark, ${size}, and a sandwich`];
  for (const frame of frames) for (const doubt of doubts) for (const join of [", ", " ", ". ", "; ", " - ", " ("]) {
    const said = frame(`90 Wh${join}${doubt}${join === " (" ? ")" : ""}`);
    const bank = (await china.ask(said, "Entering the country")).answers.find(({ item }) => item === "power-bank");
    if (bank) assert.match(bank.verdict, /^asks?$/, said);
  }
  for (const frame of frames.slice(1, 4)) assert.equal((await china.ask(frame("90 Wh"), "Entering the country")).answers.find(({ item }) => item === "power-bank").verdict, "fine", frame("90 Wh"));
  for (const plain of ["Can I take my 90 Wh power bank to China? It has a clear CCC mark.", "I am flying to China on Monday with a power bank, 90 Wh, with a CCC mark I can read", "power bank 90 Wh CCC mark I can read"]) assert.notEqual((await china.ask(plain, "Entering the country")).answers[0].verdict, "no", plain);
  for (const [said, many] of [["my power banks. All three have a mark", 3], ["3 CCC-certified 90 Wh power banks", 3], ["three big black Anker power banks", 3], ["several power banks", 3], ["how many power banks can I take", 0], ["power banks for 5 days", 0], ["2 power banks and 4 shirts", 2], ["two power banks on 5 January", 2], ["a power bank for 3 people", 0], ["power banks: four", 4], ["I have power banks, there are 5 of them", 5], ["one power bank for 3 flights", 1], ["2 90 Wh power banks and 1 90 Wh power bank", 3], ["a power bank and two spare ones", 3], ["2 power banks and another one", 3], ["2 power banks and 1 more", 3], ["my power bank and another power bank", 2], ["1 power bank and 1 power bank and 1 power bank", 3], ["2 power banks for me and 1 for my son", 3], ["a power bank, a second power bank and a third power bank", 3], ["a power bank and 3 days in Beijing", 0], ["2 power banks + 1 spare", 3], ["2 power banks and 1 90 Wh portable charger", 3], ["2 power banks, 1 portable charger", 3], ["2 power banks, 1 for me and 1 for my son", 2], ["my power bank. The power bank is new. Is the power bank ok", 0], ["two external batteries and a battery pack", 3], ["2 power banks and 1 more shirt", 2], ["power bank x3", 3], ["a phone and a power bank", 0], ["no power", 0], ["2 power banks and a laptop", 2], ["my power bank and my phone", 0]]) assert.equal(howMany(said, ["power bank", "powerbank", "portable charger", "battery pack", "external battery"]), many, said);
  for (const three of ["Can I take 2 90 Wh power banks + 1 spare to China? They all have a clear CCC mark.", "Can I take 2 90 Wh power banks and 1 90 Wh portable charger to China? They all have a clear CCC mark.", "Can I take 2 90 Wh power banks and 1 90 Wh power bank to China? They all have a clear CCC mark.", "Can I take my 90 Wh power banks to China? All three have a clear CCC mark.", "Can I take 3 CCC-certified 90 Wh power banks to China? They all have a clear CCC mark.", "Can I take three of my 90 Wh power banks into China? They all have a clear CCC mark.", "power banks x3 to China, clear CCC mark, 90 Wh", "I have 3 spare power banks for China with a CCC mark I can read, 90 Wh each"]) assert.match((await china.ask(three, "Entering the country")).answers[0].verdict, /^(no|asks?)$/, three);
  // The answer to the desk's own question settles the size, so nobody is asked twice.
  for (const before of ["90 to 180 Wh, ", "90 Wh, ", ""]) assert.equal((await china.ask(`Entering the country: power bank (a CCC mark I can read, ${before}100 Wh or less), codeine (not sure)`, "Entering the country")).answers.find(({ item }) => item === "power-bank").verdict, "fine", before);
  // A size is never read as a number of power banks, and a number of them is still heard.
  for (const wh of [12, 27, 74, 90, 100]) assert.equal((await china.ask(`power bank (a CCC mark I can read, ${wh} Wh) and codeine to China`, "Entering the country")).answers.find(({ item }) => item === "power-bank").verdict, "fine", `${wh} Wh`);
  for (const [banks, verdict] of [["3 power banks", "no"], ["three power banks", "no"], ["12 power banks", "no"], ["2 power banks", "fine"], ["power bank", "fine"]]) assert.equal((await china.ask(`Entering the country: ${banks} (a CCC mark I can read, 90 Wh)`, "Entering the country")).answers[0].verdict, verdict, banks);
});

test("without a connected model nothing goes to a server, and a connected model is asked as usual", async () => {
  let calls = 0;
  class Client { constructor(mock) { this.mock = mock; } async chat() { calls += 1; return "model"; } }
  keepAnswering(Client);
  const messages = [{ role: "system", content: "" }, { role: "user", content: "Only in the airport: codeine?" }];
  const tools = [{ type: "function", function: { name: "check_items", parameters: {} } }];
  const reply = await new Client(true).chat({ messages, tools });
  assert.equal(calls, 0);
  assert.equal(reply.model, "scripted-demo-1");
  assert.equal(await new Client(false).chat({ messages, tools }), "model");
  assert.equal(calls, 1);
});

test("the Philippines: a prescription for 30 days of pseudoephedrine does not settle the total", async () => {
  const philippines = await desk("philippines");
  const [answer] = (await philippines.ask("Entering the country: pseudoephedrine (on prescription for 30 days or less)?", "Entering the country")).answers;
  assert.equal(answer.verdict, "ask");
  assert.match(answer.label, /total/);
  assert.match(answer.note, /two certificates.*no limit for this one/);
});

test("an open card is checked again before its page check is more than ten minutes old", async () => {
  globalThis.document ||= {};
  const { freshFor } = await import(new URL("../dist/singapore/js/card-check.js", import.meta.url));
  assert.equal(freshFor({ a: { live: true, age: 0 } }), 600000);
  assert.equal(freshFor({ a: { live: true, age: 60 }, b: { live: true, age: 240 } }), 360000);
  assert.equal(freshFor({ a: { live: false, age: 9000 } }), 600000);
  assert.equal(freshFor({ a: { live: true, age: 599 } }), 1000);
  assert.ok(freshFor({ a: { live: true, age: 600 } }) <= 0);
});

test("amounts named in two places are added up or asked about, never read as one", async () => {
  assert.equal(howMany("90 Wh power banks, 2 in my carry on, 1 in my bag", ["Power bank"]), 3);
  const china = await desk("china"), malaysia = await desk("malaysia");
  const verdict = async (one, text) => (await one.ask(text, "")).answers.map((answer) => answer.verdict).join();
  assert.equal(await verdict(china, "Can I take 90 Wh power banks with a clear CCC mark to China? I have 2 in my carry on and 1 in my bag."), "no");
  assert.equal(await verdict(china, "Can I take 90 Wh power banks with a clear CCC mark to China? I have 1 in my carry on and 1 in my bag."), "fine");
  assert.equal(await verdict(malaysia, "Can I take $6,000 in cash to Malaysia?"), "fine");
  assert.equal(await verdict(malaysia, "Can I take $12,000 in cash to Malaysia?"), "papers");
  for (const text of ["$6,000 in cash and $6,000 in travellers cheques", "$6,000 in cash and $7,000 in travellers cheques", "$6,000 cash in my wallet, $6,000 cash in my bag", "two envelopes of $6,000 cash", "$6,000 in cash and another $6,000 in my suitcase"]) assert.equal(await verdict(malaysia, `Can I take ${text} to Malaysia?`), "asks", text);
});

test("a yes needs every number in the question to be understood", async () => {
  const desks = {};
  for (const [id, text, want] of [
 ["china","Can I take 90 Wh power banks with a clear CCC mark to China? I have 2 in my bag and a spare.","no"],
 ["china","Can I take 90 Wh power banks with a clear CCC mark to China? I have 2 for my phone and a spare.","no"],
 ["china","3 cartons of 200 cigarettes","safe"],["china","25 packs of 20 cigarettes","safe"],["china","200 cigarettes in my bag and 300 in my suitcase","safe"],["china","cartons of 200 cigarettes","safe"],["china","200 cigarettes for me and 200 for my wife","safe"],
 ["mexico","3 cartons of 10 packs of cigarettes","safe"],["mexico","15 packs of cigarettes in my bag and 15 in my suitcase","safe"],
 ["china","3 x 700 ml of whisky","safe"],["mexico","4 x 1 litre of whisky","safe"],["mexico","9 x 750ml of wine","safe"],["mexico","1 litre of whisky plus a spare bottle","safe"],
 ["switzerland","20 days of codeine in my carry on and 20 days in my suitcase","safe"],["switzerland","codeine, 20 days in my carry on and 20 days in my suitcase","safe"],
 ["china","$12 000 in cash","safe"],
 ["china","$12 thousand in cash","safe"],
 ["egypt","$12 000 in cash","safe"],
 ["egypt","$12 thousand in cash","safe"],
 ["ethiopia","$12 000 in cash","safe"],
 ["ethiopia","$12 thousand in cash","safe"],
 ["malaysia","$12 000 in cash","safe"],
 ["malaysia","$12 thousand in cash","safe"],
 ["mexico","$12 000 in cash","safe"],
 ["mexico","$12 thousand in cash","safe"],
 ["nigeria","$12 000 in cash","safe"],
 ["nigeria","$12 thousand in cash","safe"],
 ["philippines","$12 000 in cash","safe"],
 ["philippines","$12 thousand in cash","safe"],
 ["vietnam","$12 000 in cash","safe"],
 ["vietnam","$12 thousand in cash","safe"],
 ["senegal","1 200 000 CFA francs in cash","safe"],["malaysia","$6,000 cash plus 6k in travellers cheques","safe"],["malaysia","$6,000 cash and six thousand in travellers cheques","safe"],["malaysia","6 grand in cash and 6 grand in euros","safe"],["malaysia","$12.000 in cash","safe"],["malaysia","$ 12,000 cash","safe"],
 ["uae","1,000 ml bottle of shampoo","safe"],["uae","50 ml of shampoo in an 8 oz bottle","safe"],
 ["switzerland","20 days of codeine and 15 days for emergencies","safe"],["switzerland","20 days of codeine and 20 days in reserve","safe"],["switzerland","20 days of codeine and 20 days for my wife","safe"],["switzerland","20 days of codeine plus 20 days just in case","safe"],["switzerland","20 days of codeine for my 14 day trip","fine"],["switzerland","20 days of codeine","fine"],["switzerland","two weeks of codeine and a month in my suitcase","safe"],
 ["china","USD 12.000 cash","safe"],["china","USD 12.500 in cash","safe"],["china","USD 10.000 in cash","safe"],["china","EUR 12.000 in cash","safe"],["china","USD 4,000 in cash","fine"],
 ["switzerland","28 days of codeine plus a few extra days","safe"],["switzerland","20 days of codeine for my trip plus 20 days in reserve","safe"],["switzerland","20 days of codeine for my trip and 15 days for emergencies","safe"],["switzerland","20 days of codeine for my trip and 20 days for my wife","safe"],["switzerland","20 days of codeine for my holiday plus 20 days in reserve","safe"],["switzerland","20 days of codeine for my holiday and 15 days for emergencies","safe"],["switzerland","20 days of codeine for my holiday and 20 days for my wife","safe"],["switzerland","20 days of codeine for my visit plus 20 days in reserve","safe"],["switzerland","20 days of codeine for my visit and 15 days for emergencies","safe"],["switzerland","20 days of codeine for my visit and 20 days for my wife","safe"],["switzerland","20 days of codeine for my trip","fine"],["switzerland","20 days of codeine, my trip is 10 days","fine"],["switzerland","20 days of codeine for a 10 day ski trip","fine"],["switzerland","20 days of codeine plus a 10 day trip supply","safe"],["switzerland","20 days of codeine and a box","safe"],["switzerland","14 days of codeine for Tom","safe"],["switzerland","14 days of codeine, Tom needs it","safe"],["switzerland","14 days of codeine that belongs to Tom","safe"],["switzerland","Tom's codeine, 14 days of it","safe"],["switzerland","14 days of Tom's codeine","safe"],["switzerland","Can I bring Sarah 14 days of codeine?","safe"],["switzerland","Can I bring Sarah's 14 days of codeine?","safe"],["switzerland","Delivering 14 days of codeine to Sarah","safe"],["switzerland","14 days of codeine on behalf of a mate","safe"],["switzerland","14 days of codeine prescribed to my mum","safe"],["switzerland","14 days of codeine in my mum's name","safe"],["switzerland","14 days of codeine, the prescription is in my mum's name","safe"],["switzerland","14 days of codeine, prescription not in my name","safe"],["switzerland","14 days of codeine, my doctor gave it to my dad","safe"],["switzerland","carrying 14 days of codeine for the group","safe"],["switzerland","14 days of codeine for us both","safe"],["switzerland","14 days of codeine each for two of us","safe"],["switzerland","14 days of codeine for me and Sarah","safe"],["switzerland","14 days of codeine for me and my friend","safe"],["switzerland","14 days of codeine to share","safe"],["switzerland","14 days of codeine to sell","safe"],["switzerland","14 days of codeine as a gift","safe"],["switzerland","14 days of codeine without a prescription","safe"],["switzerland","my colleague's 14 days of codeine","safe"],["switzerland","14 days of codeine from my mum","safe"],["switzerland","I'm bringing codeine to my sister, 14 days worth","safe"],["switzerland","14 days of codeine for kids","safe"],["switzerland","14 days of codeine for my little one","safe"],["switzerland","14 days of codeine for my old man","safe"],["switzerland","14 days of codeine for the wife","safe"],["switzerland","14 days of codeine for our dog Rex","safe"],["switzerland","loose codeine tablets and 30 days of codeine","safe"],["switzerland","half a box of codeine plus 30 days of codeine","safe"],["switzerland","some codeine in my handbag and 30 days of codeine in my suitcase","safe"],["switzerland","a few tablets left, then 30 days of codeine","safe"],["switzerland","30 days of codeine; also what's left from last month","safe"],["switzerland","30 days of codeine. Plus a few loose ones","safe"],["switzerland","30 days of codeine - and some spares","safe"],["switzerland","30 days of codeine (plus extra)","safe"],["switzerland","30 days of codeine & a strip","safe"],["switzerland","30 days of codeine, more in my checked bag","safe"],["switzerland","30 days of codeine on top of what I already have","safe"],["switzerland","On top of what I already have, 30 days of codeine","safe"],["switzerland","Apart from my open box, 30 days of codeine","safe"],["switzerland","Along with an open box I have 30 days of codeine","safe"],["switzerland","I have an open box as well as 30 days of codeine","safe"],["switzerland","An open box, 30 days of codeine","safe"],["switzerland","30 days of codeine and tramadol","safe"],["switzerland","30 days of codeine twice","safe"],["switzerland","over 30 days of codeine","safe"],["switzerland","just over 30 days of codeine","safe"],["switzerland","roughly 30 days of codeine maybe more","safe"],["switzerland","at least 30 days of codeine","safe"],["switzerland","30 days of codeine or a bit more","safe"],["switzerland","30+ days of codeine","safe"],["switzerland","nearly 5 weeks of codeine","safe"],["switzerland","a month and a half of codeine","safe"],["switzerland","one month of codeine and a week","safe"],["switzerland","6 weeks of codeine","safe"],["switzerland","a couple of months of codeine","safe"],["switzerland","30 days of codeine per person","safe"],["switzerland","three 30 day packs of codeine","safe"],["switzerland","30 days of codeine, twice the dose","safe"],["switzerland","30 days of codeine for a 60 day trip, will buy more","safe"],["switzerland","moving to Switzerland with 30 days of codeine and shipping the rest","safe"],["switzerland","Sarah's zolpidem tabs","safe"],["switzerland","Can I take 14 days of codeine for Sarah?","safe"],["switzerland","Can I bring 14 days of codeine for my in-laws?","safe"],["switzerland","I have some in my pill organiser plus 30 days of codeine","safe"],["switzerland","I have some in my pill organiser, plus 30 days of codeine","safe"],["switzerland","Can I take 14 days of codeine for my gf?","safe"],["switzerland","I'm flying with my wife's prescription for 14 days of codeine","safe"],["switzerland","14 days of codeine for a lady at my church","safe"],["switzerland","I'm flying with my wifes prescription, 14 days of codeine","safe"],["switzerland","14 days of codeine for me","fine"],["switzerland","14 days of codeine for back pain","fine"],["switzerland","14 days of codeine for my trip","fine"],["switzerland","I'm flying to Zurich with 14 days of codeine","fine"],["switzerland","14 days of codeine for my holiday in Switzerland","fine"],["switzerland","Can I bring my wife 2 weeks of codeine to Switzerland?","safe"],["switzerland","Can I take 2 weeks of my husbands codeine to Switzerland?","safe"],["switzerland","Can I bring 14 days of codeine for my best friend to Switzerland?","safe"],["switzerland","Can I bring 14 days of codeine for my dog to Switzerland?","safe"],["switzerland","I've got some left over plus 30 days of codeine","safe"],["switzerland","I have a spare strip, plus 30 days of codeine","safe"],["switzerland","My mum needs 14 days of codeine, can I take it to Switzerland?","safe"],["switzerland","14 days of codeine, it's my brother's","safe"],["switzerland","14 days of codeine but it is not mine","safe"],["switzerland","Taking 14 days of codeine to my grandmother in Switzerland","safe"],["switzerland","14 days of codeine, my sister asked me to bring it","safe"],["switzerland","My neighbour gave me 14 days of codeine","safe"],["switzerland","14 days of codeine for him","safe"],["switzerland","Someone asked me to carry 14 days of codeine to Switzerland","safe"],["switzerland","14 days of codeine, going to visit my sister","asks"],["switzerland","Can I bring 30 days of codeine for my mum to Switzerland?","safe"],["switzerland","Can I bring 30 days of codeine for my husband to Switzerland?","safe"],["switzerland","Can I take 30 days of codeine to Switzerland for a friend?","safe"],["switzerland","30 days of codeine for my mum who lives in Switzerland","safe"],["switzerland","30 days of my dad's codeine","safe"],["switzerland","30 days of codeine to give to my sister","safe"],["switzerland","I have a box plus 30 days of codeine to Switzerland","safe"],["switzerland","Can I take a strip plus 30 days of codeine to Switzerland?","safe"],["switzerland","a few tablets and 30 days of codeine","safe"],["switzerland","Can I bring 30 days of codeine to Switzerland?","fine"],["switzerland","30 days of codeine for my mum's wedding","asks"],["switzerland","I have a letter and 30 days of codeine","fine"],["switzerland","30 days of codeine and I put a handful in my bag too","safe"],["switzerland","30 days of codeine and I put a handful in my bag just in case","safe"],["switzerland","30 days of codeine and I threw a handful in my bag too","safe"],["switzerland","30 days of codeine and I put a handful in my bag as well","safe"],["switzerland","30 days of codeine and I will bring my spare too","safe"],["switzerland","30 days of codeine and it is not all of it","safe"],["switzerland","30 days of codeine and I take mine too","safe"],["switzerland","30 days of codeine and I fly to Zurich on Monday","fine"],["switzerland","30 days of codeine with a letter from my doctor","fine"],["switzerland","I have 28 days of codeine plus everything in my washbag","safe"],["switzerland","I have 28 days of codeine - everything in my washbag","safe"],["switzerland","I have 28 days of codeine on top of everything in my washbag","safe"],["switzerland","I have 28 days of codeine plus a tin of them","safe"],["switzerland","I have 28 days of codeine - a tin of them","safe"],["switzerland","I have 28 days of codeine on top of a tin of them","safe"],["switzerland","I have 28 days of codeine plus the ones from the pharmacy in Leeds","safe"],["switzerland","I have 28 days of codeine - the ones from the pharmacy in Leeds","safe"],["switzerland","I have 28 days of codeine on top of the ones from the pharmacy in Leeds","safe"],["switzerland","I have 28 days of codeine plus an unlabelled bag","safe"],["switzerland","I have 28 days of codeine - an unlabelled bag","safe"],["switzerland","I have 28 days of codeine on top of an unlabelled bag","safe"],["switzerland","I have 28 days of codeine plus my dad's","safe"],["switzerland","I have 28 days of codeine - my dad's","safe"],["switzerland","I have 28 days of codeine on top of my dad's","safe"],["switzerland","I have 28 days of codeine plus the old prescription's tablets","safe"],["switzerland","I have 28 days of codeine - the old prescription's tablets","safe"],["switzerland","I have 28 days of codeine on top of the old prescription's tablets","safe"],["switzerland","14 days of codeine for back pain","fine"],["switzerland","14 days of codeine and an apple","asks"],["switzerland","30 days of codeine plus whatever's left in the box","safe"],["switzerland","30 days of codeine, whatever's left in the box","safe"],["switzerland","30 days of codeine. whatever's left in the box","safe"],["switzerland","30 days of codeine plus what's in my pill organiser","safe"],["switzerland","30 days of codeine, what's in my pill organiser","safe"],["switzerland","30 days of codeine. what's in my pill organiser","safe"],["switzerland","30 days of codeine plus the ones in my pill box","safe"],["switzerland","30 days of codeine, the ones in my pill box","safe"],["switzerland","30 days of codeine. the ones in my pill box","safe"],["switzerland","30 days of codeine plus whatever is in my handbag","safe"],["switzerland","30 days of codeine, whatever is in my handbag","safe"],["switzerland","30 days of codeine. whatever is in my handbag","safe"],["switzerland","30 days of codeine plus a spare sleeve","safe"],["switzerland","30 days of codeine, a spare sleeve","safe"],["switzerland","30 days of codeine. a spare sleeve","safe"],["switzerland","30 days of codeine plus a spare sheet","safe"],["switzerland","30 days of codeine, a spare sheet","safe"],["switzerland","30 days of codeine. a spare sheet","safe"],["switzerland","30 days of codeine plus my usual spares","safe"],["switzerland","30 days of codeine, my usual spares","safe"],["switzerland","30 days of codeine. my usual spares","safe"],["switzerland","30 days of codeine plus what my mum gave me","safe"],["switzerland","30 days of codeine, what my mum gave me","safe"],["switzerland","30 days of codeine. what my mum gave me","safe"],["switzerland","20 days of codeine, prescribed by my doctor","fine"],["switzerland","20 days of codeine. I fly on Monday","fine"],["switzerland","20 days of codeine, is that ok?","fine"],["switzerland","25 days of codeine and another strip","safe"],["switzerland","25 days of codeine, another strip","safe"],["switzerland","25 days of codeine as well as another strip","safe"],["switzerland","25 days of codeine and a second bottle","safe"],["switzerland","25 days of codeine, a second bottle","safe"],["switzerland","25 days of codeine as well as a second bottle","safe"],["switzerland","25 days of codeine and my old packet","safe"],["switzerland","25 days of codeine, my old packet","safe"],["switzerland","25 days of codeine as well as my old packet","safe"],["switzerland","25 days of codeine and the rest of the last box","safe"],["switzerland","25 days of codeine, the rest of the last box","safe"],["switzerland","25 days of codeine as well as the rest of the last box","safe"],["switzerland","25 days of codeine and half a box","safe"],["switzerland","25 days of codeine, half a box","safe"],["switzerland","25 days of codeine as well as half a box","safe"],["switzerland","25 days of codeine and ten loose tablets","safe"],["switzerland","25 days of codeine, ten loose tablets","safe"],["switzerland","25 days of codeine as well as ten loose tablets","safe"],["switzerland","25 days of codeine and what is left from last month","safe"],["switzerland","25 days of codeine, what is left from last month","safe"],["switzerland","25 days of codeine as well as what is left from last month","safe"],["switzerland","25 days of codeine and my wife has the same","safe"],["switzerland","25 days of codeine, my wife has the same","safe"],["switzerland","25 days of codeine as well as my wife has the same","safe"],["switzerland","25 days of codeine and an opened pack","safe"],["switzerland","25 days of codeine, an opened pack","safe"],["switzerland","25 days of codeine as well as an opened pack","safe"],["switzerland","25 days of codeine and a refill","safe"],["switzerland","25 days of codeine, a refill","safe"],["switzerland","25 days of codeine as well as a refill","safe"],["switzerland","30 days of codeine with some for my wife","safe"],["switzerland","30 days of codeine with a little buffer","safe"],["switzerland","30 days of codeine plus a few just in case","safe"],["switzerland","30 days of codeine plus a couple just in case","safe"],["switzerland","30 days of codeine plus a few for emergencies","safe"],["switzerland","30 days of codeine plus some for delays","safe"],["switzerland","30 days of codeine plus a backup","safe"],["switzerland","30 days of codeine and some for my wife","safe"],["switzerland","30 days of codeine plus a blister pack","safe"],["switzerland","30 days of codeine plus a spare blister pack","safe"],["switzerland","30 days of codeine and my husband has some too","safe"],["switzerland","30 days of codeine with a small reserve","safe"],["switzerland","30 days of codeine and a bit for my mum","safe"],["switzerland","20 days of codeine plus 2wks","safe"],["switzerland","20 days of codeine plus 2wks extra","safe"],["switzerland","20 days of codeine with a doctor's letter","fine"],["switzerland","20 days of codeine and a prescription","fine"],["switzerland","20 days of codeine with my doctor's note and the original box","fine"],["switzerland","20 days of codeine for me and I fly on Monday","fine"],["switzerland","20 days of codeine tablets with a prescription","fine"],["switzerland","20 days of codeine in its original box","fine"],["switzerland","20 days of codeine + a strip","safe"],["switzerland","20 days of codeine and a few extras","safe"],["switzerland","20 days of codeine plus one more pack just in case","safe"],["switzerland","30 days of codeine and a few extra days just in case","safe"],["switzerland","30 days of codeine and some spare tablets","safe"],["switzerland","20 days of codeine plus a couple of weeks spare","safe"],["switzerland","20 days of codeine plus 2 wks extra","safe"],["switzerland","20 days of codeine and 20 days in luggage","safe"],["switzerland","20 days of codeine and 20 days in backup","safe"],["switzerland","20 days of codeine and some extra","safe"],["switzerland","20 days of codeine and a bit more","safe"],["switzerland","6 wks of codeine","safe"],["switzerland","20 days of codeine and another box","safe"],["switzerland","20 days of codeine, and my husband has 20 days too","safe"],["switzerland","20 days of codeine and a spare pack","safe"],["switzerland","2 wks of codeine","fine"],["switzerland","20 days of codeine on a 14 day holiday","fine"],
 ["malaysia","$6,000 in cash","fine"],["malaysia","$9,000 in cash","fine"],["china","$4,000 in cash","fine"],
 ["china","200 cigarettes","fine"],["china","a carton of 200 cigarettes","fine"],["mexico","10 packs of cigarettes","fine"],["china","1 litre of whisky","papers"],["malaysia","$6,000 in cash on 3 March","fine"],["mexico","10 packs of cigarettes for my 5 day trip","fine"],["china","200 cigarettes on flight 317","safe"],["uae","1 000 ml bottle of shampoo","safe"],["mexico","2 litres of whisky","fine"],["china","a 700 ml bottle of whisky","fine"],
]) {
    desks[id] ||= await desk(id);
    const result = await desks[id].ask(`${text}${/ to /.test(text) ? "" : ` to ${id}`}`, "Entering the country");
    const verdict = result.answers.map((answer) => answer.verdict).join("+");
    if (want === "safe") assert.doesNotMatch(verdict, /fine/, text);
    else assert.equal(verdict, want, text);
  }
});
