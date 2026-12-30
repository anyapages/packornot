import test from "node:test";
import assert from "node:assert/strict";
import { sentenceHash } from "../live/official-pages.mjs";
import { cardFor } from "../traveller/js/airport.js";
import rules from "../entry-rules/schengen.json" with { type: "json" };

test("the issuing-country answer fingerprints the general rule and the entry caveat together", () => {
  const { issuer } = rules;
  assert.equal(sentenceHash(issuer.words), issuer.sha256);
  const card = cardFor(issuer.question, [issuer]);
  assert.match(card.sources[0].lines[0], /any Schengen country\. However, the short-stay visa does not automatically entitle you/);
  assert.equal(card.sources[0].lines[0], issuer.words);
});

test("only evidence is copied, preserving original, translation and exception", () => {
  const page = { url: "https://example.org/", source: "Example", checkedAt: "2026-12-29" };
  const reply = { ...page, words: "Sauf le dimanche.", translation: "Except on Sundays.", lang: "fr",
    passport: "IE", home: "FR", label: "Private", question: "Private", note: "Private" };
  const card = cardFor("When?", [reply, { ...page, words: "Weekdays only.", also: ["Except holidays."] }]);
  assert.equal(card.sources[0].translation, reply.translation);
  assert.equal(card.sources[0].lang, "fr");
  assert.deepEqual(card.sources.flatMap(one => one.lines), [reply.words, "Weekdays only.", "Except holidays."]);
  assert.doesNotMatch(JSON.stringify(card), /Private|passport|home|IE|FR/);
  assert.equal(cardFor("When?", [page]), null);
  assert.equal(cardFor("When?", [reply, { words: "Missing citation" }]), null);
});
