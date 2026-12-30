// "Do I need a visa?" for one country. The request gives a passport, and a country the
// traveller lives in when they want to, as two-letter codes. Code looks the passport up in this
// desk's own list and gives back the authority's sentence. It never says that somebody can go
// in: that is for the border officer.
import { RULES } from "./rules.js";

import { entryFor } from "./entry-core.js";
export { ENTRY_LABELS } from "./entry-core.js";

const plain = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const region = (() => { try { return new Intl.DisplayNames(["en"], { type: "region", fallback: "none" }); } catch { return { of: () => undefined }; } })();
const LETTERS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
/** Codes the browser has a name for that are no country. */
const NO_COUNTRY = new Set(["EU", "EZ", "UN", "QO", "XA", "XB", "ZZ"]);
let names = null;

/** Every country the browser can name, longest name first. */
function countries() {
  names ||= LETTERS.flatMap((a) => LETTERS.map((b) => a + b)).filter((code) => !NO_COUNTRY.has(code) && region.of(code)).map((code) => ({ code, name: plain(region.of(code)) })).sort((a, b) => b.name.length - a.name.length);
  return names;
}
const isCode = (code) => countries().some((one) => one.code === code);

/** Schengen states, for a rule that depends on where a journey starts. */
export const SCHENGEN = "AT BE BG CH CZ DE DK EE ES FI FR GR HR HU IS IT LI LT LU LV MT NL NO PL PT RO SE SI SK".split(" ");
/** The country a few words start with: "Brazil to Finland next month" gives BR. A city gives nothing. */
export const startOf = (words) => countries().find(({ name }) => `${plain(words)} `.startsWith(`${name} `))?.code || "";

const WORDS = "[\\p{L}'’.&-]+(?:\\s+[\\p{L}'’.&-]+){0,3}";
/** "passport GH", then "a Ghana passport" and "a passport from Ghana". Two small letters are a word, not a code. */
const PASSPORTS = [/\bpassport:?\s+([A-Z]{2})\b/u, /\b([A-Z]{2})\s+passport\b/u, new RegExp(`(${WORDS})\\s+passport\\b`, "iu"), new RegExp(`\\bpassport\\s+(?:from|of)\\s+(${WORDS})`, "iu")];
const HOMES = [/\bliving in\s+([A-Z]{2})\b/u, new RegExp(`\\b(?:living|live|lives) in\\s+(${WORDS})`, "iu")];
const AROUND = /\b(i|am|a|an|and|with|the|my|on|have|hold|holding|living|live|lives|in|passport|from|of)\b/g;

/** The country in a few words: { code, name }. Before "passport" the last one counts, otherwise the first. */
function named(words, last) {
  if (/^[A-Z]{2}$/.test(words)) return isCode(words) ? { code: words, name: words.toLowerCase() } : null;
  const text = ` ${plain(words)} `;
  const found = countries().map((one) => ({ ...one, at: text.indexOf(` ${one.name} `) })).filter(({ at }) => at >= 0);
  return found.sort((a, b) => (last ? b.at + b.name.length - a.at - a.name.length : a.at - b.at) || b.name.length - a.name.length)[0] || null;
}

/**
 * Takes the passport out of a request, so the rest can be read as things in a bag.
 *
 * :returns: { rest, passport, home, wanted }. `wanted` says that the request is about a visa or
 * a passport, also when it does not say which one.
 */
export function readEntry(request) {
  let rest = request;
  const take = (patterns) => {
    for (const pattern of patterns) {
      const found = pattern.exec(rest);
      const country = found && named(found[1], found[0].endsWith("passport"));
      if (!country) continue;
      // Only the words about the passport go. "Living in Ireland with codeine" still holds the codeine.
      const other = plain(found[0]).replace(country.name, " ").replace(AROUND, " ").trim();
      rest = rest.replace(found[0], ` ${other} `);
      return country.code;
    }
    return "";
  };
  let home = take(HOMES);
  const passport = take(PASSPORTS);
  // Where somebody lives matters only beside their passport.
  if (!passport) [home, rest] = ["", request];
  const wanted = Boolean(passport) || /\b(visa|passport|entry permit)\b/i.test(request);
  if (wanted) rest = rest.replace(/\b(visas?|passports?|entry permits?|do i need an?|need an?)\b/gi, " ");
  // Two commas in a row, or one at the start, would look like a thing with no name.
  return { rest: rest.replace(/(^|:)[\s,;]+/g, "$1 ").replace(/,(\s*,)+/g, ","), passport, home, wanted };
}

export const { entryAnswer, entryPages } = entryFor(RULES);

/** One line an agent can pass on as it is. */
export function entryLine({ passport, country, label, note, verdict, onlyIf, otherwise, permission, basis }) {
  const condition = onlyIf ? ` The condition: ${onlyIf} If not: ${otherwise.toLowerCase()}.` : "";
  return `- ${country}, with a passport from ${region.of(passport) || passport}: ${label}${permission ? `, ${permission}` : ""}.${condition}${basis ? ` ${basis}` : ""} For tourism, with an ordinary passport.${verdict === "ask" ? ` ${note} We could not confirm if a visa is needed. That does not mean that none is.` : ""} The border officer decides.`;
}
