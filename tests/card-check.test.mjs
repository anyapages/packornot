// A sentence brought to a desk. Run after node tools/build.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { deskCardLink } from "../traveller/js/desk-card.js";
import { readCountries } from "../tools/build.mjs";

/** Just enough of a page to see which texts and elements a result has. */
class Element {
  constructor(tag) { Object.assign(this, { tag, dataset: {}, children: [], textContent: "" }); }
  append(...parts) { this.children.push(...parts.map((part) => (typeof part === "string" ? Object.assign(new Element("#text"), { textContent: part }) : part))); }
  addEventListener() {}
  get all() { return [this, ...this.children.flatMap((part) => part.all || [])]; }
}
globalThis.document = { createElement: (tag) => new Element(tag) };

const load = async (desk) => {
  const js = new URL(`../dist/${desk}/js/`, import.meta.url);
  const [card, rules, { RULES, SAVED }] = await Promise.all(["card-check.js", "rules-desk.js", "rules.js"].map((name) => import(new URL(name, js))));
  const now = new Date().toISOString();
  const read = Object.fromEntries(Object.entries(SAVED).map(([key, check]) => [key, { ...check, checkedAt: now, live: true }]));
  const both = (item, checks = read) => ["transit", "enter"].map((visit) => rules.answer({ items: [item], visit }, checks).answers[0]);
  return { ...card, RULES, SAVED, read, both };
};
const { readCard, askedOf, judge, resultOf, RULES, read, both } = await load("singapore");
const [staying, leaving] = both("codeine");
const card = (words) => ({ request: "Only in the airport: codeine?", words });
const hash = (value) => `#card=${encodeURIComponent(JSON.stringify(value))}`;
const say = (parts) => parts.flatMap((part) => part.all).map(({ textContent }) => textContent).join(" | ");
const unread = (check) => ({ ...check, live: false, why: "did not answer" });

const FOR_GATES = "This sentence is only for people who do not go through passport control.";

test("the transit sentence fits staying, and not leaving", () => {
  assert.equal(judge(card(staying.words), "transit", staying, leaving), "fits");
  assert.equal(judge(card(staying.words), "enter", staying, leaving), "wrong-trip");
  const text = say(resultOf(card(staying.words), "enter", staying, leaving));
  for (const part of ["Right words, wrong trip", FOR_GATES, "Through passport control: needs permission first", leaving.words, "at least 2 weeks before your arrival", "Latest check of the official page: "]) assert.ok(text.includes(part), part);
});

test("the entry sentence fits leaving, and not staying", () => {
  assert.equal(judge(card(leaving.words), "enter", staying, leaving), "fits");
  assert.equal(judge(card(leaving.words), "transit", staying, leaving), "wrong-trip");
  assert.match(say(resultOf(card(leaving.words), "transit", staying, leaving)), /This sentence is for people who go through passport control with it\./);
});

test("only spaces and the shape of quotation marks may differ", () => {
  const spaced = `  ${staying.words.replaceAll(" ", "\n ")} `;
  assert.equal(judge(card(spaced), "transit", staying, leaving), "fits");
  for (const other of [staying.words.replace("not need", "need"), staying.words.toUpperCase(), `${staying.words} ${leaving.words}`, staying.words.slice(0, 80), `${staying.words}.`]) {
    for (const visit of ["transit", "enter"]) assert.equal(judge(card(other), visit, staying, leaving), "not-ours", other);
  }
});

test("the longer passage that begins with the transit sentence is no match", () => {
  assert.ok(leaving.goingIn.words.startsWith(staying.words.slice(0, 200)));
  for (const visit of ["transit", "enter"]) assert.equal(judge(card(leaving.goingIn.words), visit, staying, leaving), "not-ours");
});

test("a page that did not open never gives a match", () => {
  const closed = Object.fromEntries(Object.entries(read).map(([key, check]) => [key, unread(check)]));
  const [stay, leave] = both("codeine", closed);
  assert.equal(leave.verdict, "permission", "the recent permit rule stays as a saved check");
  for (const words of [staying.words, leaving.words]) for (const visit of ["transit", "enter"]) {
    const result = judge(card(words), visit, stay, leave);
    assert.equal(result, "unknown", `${visit}: ${words}`);
    assert.match(say(resultOf(card(words), visit, stay, leave)), /^We can’t tell right now/);
  }
});

test("a rule that is only a saved check settles nothing, whichever trip it is for", () => {
  const old = (found) => ({ ...found, live: false, saved: "did not answer", checkedAt: "2026-12-26T09:05:00.000Z" });
  for (const [stay, leave] of [[staying, old(leaving)], [old(staying), leaving], [old(staying), old(leaving)]]) {
    for (const words of [staying.words, leaving.words, "Something else."]) for (const visit of ["transit", "enter"]) {
      const chosen = visit === "transit" ? stay : leave;
      // A sentence that is on the page now still fits. Nothing else is settled.
      const fits = chosen.live && words === chosen.words;
      assert.equal(judge(card(words), visit, stay, leave), fits ? "fits" : "unknown", `${visit}: ${words}`);
    }
  }
  const text = say(resultOf(card(staying.words), "enter", staying, old(leaving)));
  assert.match(text, /^We can’t tell right now[\s\S]*Our saved check said: needs permission first\.[\s\S]*Saved check: 26 December 2026, 09:05 UTC/);
  assert.doesNotMatch(text, /wrong trip|Latest check/);
});

test("the time of the latest check is shown, not only its day", () => {
  const found = { ...leaving, checkedAt: "2026-12-30T11:20:35.924Z" };
  for (const words of [staying.words, leaving.words]) assert.match(say(resultOf(card(words), "enter", staying, found)), /Latest check of the official page: 30 December 2026, 11:20 UTC/);
});

// How people travel. The only question is whether they go through passport control with the medicine.
for (const [moment, choice, result] of [
  ["Ava changes planes and stays by the gates", "transit", "fits"],
  ["two tickets: through passport control to collect the bag and check in again, still in the airport", "enter", "wrong-trip"],
  ["a long stop, and into the city with the medicine", "enter", "wrong-trip"],
  ["a delay turns the connection into a hotel night outside", "enter", "wrong-trip"],
  ["two tickets, and nobody has said where the bag goes", "unsure", "unsure"],
]) test(`${moment}: ${result}`, () => {
  assert.equal(judge(card(staying.words), choice, staying, leaving), result);
  const text = say(resultOf(card(staying.words), choice, staying, leaving));
  if (result === "fits") assert.match(text, /Check again if a delay, a bag or a hotel takes you through passport control\./);
  if (result === "wrong-trip") assert.ok(text.includes("at least 2 weeks before your arrival"));
  if (result === "unsure") {
    assert.match(text, /^Ask your airline first[\s\S]*passport control before my next flight, or to collect my bag[\s\S]*Immigration & Checkpoints Authority/);
    assert.doesNotMatch(text, /sentence fits|wrong trip|approval/);
  }
});

test("leaving the medicine behind is answered with the authority's own passage", () => {
  assert.match(leaving.goingIn.words, /clearing immigration without the medications/);
  for (const visit of ["transit", "enter"]) {
    const text = say(resultOf(card(staying.words), visit, staying, leaving));
    assert.ok(text.includes("Can you leave the medicine behind?") && text.includes(leaving.goingIn.words));
  }
});

test("a sentence that has left its page gives no match", () => {
  const gone = structuredClone(read);
  gone.hsa.found = gone.hsa.found.filter((name) => name !== "controlledTransit");
  const [stay, leave] = both("codeine", gone);
  assert.equal(stay.verdict, "again");
  for (const visit of ["transit", "enter"]) assert.equal(judge(card(staying.words), visit, stay, leave), "unknown");
});

test("a desk that has to ask something first gives no match", () => {
  const [stay, leave] = both("painkillers");
  assert.deepEqual([stay.verdict, leave.verdict], ["asks", "asks"]);
  for (const visit of ["transit", "enter"]) assert.equal(judge(card(staying.words), visit, stay, leave), "unknown");
});

test("the same rule for both trips fits both", () => {
  for (const visit of ["transit", "enter"]) assert.equal(judge(card(staying.words), visit, staying, staying), "fits");
});

test("wrong trip only appears where a desk has two settled rules", async () => {
  const found = [];
  for (const { desk, items } of await readCountries()) {
    const one = await load(desk);
    for (const { id } of items) {
      const [stay, leave] = one.both(id);
      for (const words of [stay.words, leave.words].filter(Boolean)) for (const visit of ["transit", "enter"]) {
        if (one.judge({ words }, visit, stay, leave) !== "wrong-trip") continue;
        assert.ok(stay.words && leave.words && stay.words !== leave.words, `${desk} ${id}`);
        if (id === "codeine") found.push(desk);
      }
    }
  }
  assert.deepEqual([...new Set(found)].sort(), ["georgia", "singapore"]);
});

test("a card holds one question and one sentence, and nothing else gets in", () => {
  const good = { request: "Only in the airport: codeine?", words: staying.words };
  assert.deepEqual(readCard(hash({ ...good, url: "https://example.com", result: "fits", __proto__: { a: 1 } })), good);
  const bad = ["", "#", "#rules", "card=1", "#card=", "#card=%", "#card=%E0%A4%A", "#card={", "#card=null", "#card=1", "#card=[]", "#card=%22a%22",
    hash({ words: good.words }), hash({ request: good.request }), hash({ ...good, words: "" }), hash({ ...good, words: "  " }), hash({ ...good, words: 5 }), hash({ ...good, words: [good.words] }), hash({ ...good, request: { toString: "codeine" } }),
    hash({ ...good, words: "a".repeat(641) }), hash({ ...good, request: "a".repeat(201) }), hash({ ...good, more: "a".repeat(4000) }), `#card=${"a".repeat(1e6)}`,
    hash({ ...good, words: `fits \u202e${good.words}` }), hash({ ...good, words: `a\u0000b` }), undefined, null, {}];
  for (const value of bad) assert.equal(readCard(value), null, String(value).slice(0, 60));
});

test("a card is about exactly one thing the desk knows, and about no passport", () => {
  assert.deepEqual(askedOf(card("x")).items, ["codeine"]);
  assert.equal("visit" in askedOf(card("x")), false, "the person chooses the trip");
  for (const request of ["Only in the airport: codeine, paracetamol?", "Only in the airport: zzyzx?", "Only in the airport: codeine, zzyzx?", "Entering the country: passport GH, codeine?", "?", "<script>alert(1)</script>"]) assert.equal(askedOf({ request, words: "x" }), null, request);
});

test("markup in a card stays text and can't bring a link", () => {
  const words = `<img src=x onerror="alert(1)"> https://example.com`;
  assert.equal(readCard(hash({ request: "codeine", words })).words, words);
  const parts = resultOf(card(words), "transit", staying, leaving).flatMap((part) => part.all);
  assert.match(say(parts), /^Not this desk’s sentence/);
  assert.deepEqual(parts.filter(({ tag }) => tag === "a").map(({ href }) => href), [RULES.sources.hsa.url]);
  assert.ok(!parts.some(({ tag }) => tag === "img"));
});

test("the traveller's link is one the desk can read, and has no result in it", async () => {
  const link = new URL(deskCardLink("https://desk.example/any/path", "Only in the airport: codeine?", staying.words));
  assert.equal(link.origin + link.pathname + link.search, "https://desk.example/");
  assert.deepEqual(readCard(link.hash), card(staying.words));
  assert.deepEqual(Object.keys(JSON.parse(decodeURIComponent(link.hash.slice(6)))), ["request", "words"]);
  for (const parts of [["", "a", "b"], ["https://a.example", "", "b"], ["https://a.example", "a", ""], ["https://a.example", "a", undefined], ["https://a.example", "a".repeat(201), "b"], ["https://a.example", "a", "b".repeat(641)], ["https://a.example", "a", "ก".repeat(600)]]) assert.equal(deskCardLink(...parts), "");
});

test("nothing on the card check claims more than it checks", async () => {
  const text = await readFile(new URL("../desk-kit/js/card-check.js", import.meta.url), "utf8");
  assert.doesNotMatch(text, /approved|verified|cleared|Singapore says|innerHTML|localStorage|sessionStorage/);
});
