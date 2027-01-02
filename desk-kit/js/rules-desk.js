// One country's answers. Code reads the request and picks the rule, never a model. Every
// answer carries the authority's own words, the page, the date that page states for itself
// and the moment we last found those words on it.
import { aboutElsewhere, onlyStops, saysMore, visitIn, withoutStay } from "./passage.js";
import { packingQuestion, departureCode, departureSource } from "./packing.js";
import { entryAnswer, entryLine, entryPages, readEntry, SCHENGEN, startOf } from "./entry.js";
import { ingredients } from "./item-names.js";
import { category, clash, KINDS, itemParts, noteOnly, protectNames, medicineQuestion, noRule, kindsFor, followUp, QUESTION, referral } from "./kinds.js";
import { atSecurity } from "./security.js";
import { handSize, liquid, nextQuestion, inHold, uncertainCodeine } from "./bag-questions.js";
import { RULES, HASHES } from "./rules.js";
import { byAmount, changeFor, even, forSomeoneElse, isMoney, plainNumbers, ownedWith, plainSizes, unreadWords } from "./said.js";
import { aboutSupply, atMost, atMostElsewhere, treatmentElsewhere, withLess, moreThanOne, oneSupply, spoken } from "./supply.js";
import { inEnglish, languageOf, supplyFirst } from "./tongues.js";
import { asOf, dayIn, inWindow, isoDay } from "./when.js";
import { ANY_MEAT, BRANDS, NAMED_MEATS_ONLY, one, OTHER, SAME } from "./everyday.js";

export const VERDICTS = { fine: "Allowed within limits", papers: "Bring your prescription", permission: "Needs permission first", no: "Not allowed", ask: "No rule confirmed", asks: "It depends", again: "Check again before you fly" };
const flightCheck = RULES.desk === "china";
const VISITS = { "Only in the airport": "transit", "Entering the country": "enter", ...(flightCheck ? { "On a flight": "flight" } : {}) };
import { evidenceFor } from "./entry-core.js";
const { doubt, cite } = evidenceFor(RULES, HASHES);

const plain = (text) => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}%]+/gu, " ")} `;

/** How many letters differ between two words, counted up to a limit. */
function apart(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + Number(a[i - 1] !== b[j - 1])));
    row = next;
  }
  return row[b.length];
}

// Names that cover different medicines. No desk may answer yes or no to one of these.
const VAGUE = ["sleeping tablets", "sleeping pills", "painkillers", "pain killers", "adhd medicine", "adhd medication", "antidepressants", "antidepressant", "allergy tablets", "diet pills", "prescription medicine", "paracetamol brand", "tylenol", "panadol", "cold medicine", "cold tablets", "cough medicine", "cough syrup", "decongestant"];
const STRICT = ["no", "permission", "ask", "papers", "fine"];
// Answers that stand on their own. "None of these" together with an ingredient makes no sense.
const ALONE = ["none of these", "not sure"];

/** Things that hold one of several medicines. When the medicine itself is named, that is the answer. */
const GROUPS = ["cold-medicine", "painkillers", "sleeping-tablets", "adhd-medicine", "diet-pills", "paracetamol-brand", "prescription-medicine", "antidepressant"];
/** Health offices know medicines. For everything else, customs is the one to ask. */
const HEALTH = new Set([...GROUPS, "nicotine-patch", "cbd", "cannabis", "lenses", "ampoule"]);
/** Said with every answer that is no settled rule, so nobody reads it as a yes or as "you need a permit". */
const OPEN = "That does not mean it is allowed, and it does not mean that you need a permit.";
const words = (name) => plain(name).trim().split(" ").map(one).join(" ");
const NAMES = (() => {
  const all = new Map();
  const add = (id, name) => { const key = words(name); if (!all.has(key)) all.set(key, { id, name: plain(name).trim(), key }); };
  for (const item of RULES.items) for (const name of [item.id, item.name, ...item.aliases]) {
    // The bare word can also be a dose of medicine.
    if (item.id === "laptop" && words(name) === "tablet") continue;
    add(item.id, name);
  }
  for (const item of RULES.items) for (const name of [...(SAME[item.id] || []), ...(item.id === "meat" && !NAMED_MEATS_ONLY.includes(RULES.desk) ? ANY_MEAT : [])]) add(item.id, name);
  // "Diazepam" is a sleeping tablet at a desk that only knows it from its question about those.
  for (const [id, name] of ingredients) add(id, name);
  return [...all.values()].map((name) => ({ ...name, parts: name.key.split(" ") })).sort((a, b) => b.key.length - a.key.length);
})();
/** The words of every thing, answer and place this desk knows. They say what is carried, not where somebody goes. */
const UNDERSTOOD = new Set([...NAMES.flatMap(({ parts }) => parts), ...plain(`${RULES.country} ${RULES.city || ""}`).trim().split(" ")]);
const DETAILS = new Set([..."bought sold without with no not or and less more than days day sealed unopened opened new each both counter percent".split(" "), ...Object.values(RULES.questions || {}).flatMap(({ options }) => options.flatMap(({ say, also = [] }) => [say, ...also].flatMap((text) => plain(text).trim().split(" "))))]);
// "Codeine (1% or less)" repeats a choice this desk offered, so those words are understood.
const OFFERED = new Set(Object.values(RULES.questions || {}).flatMap(({ options }) => options.map(({ say }) => say.toLowerCase())));
const withoutOffered = (text) => text.replace(/\(([^()]*)\)/g, (whole, detail) => detail.split(/[,;]/).every((part) => OFFERED.has(part.trim().toLowerCase())) ? " " : whole);
const understood = (word) => UNDERSTOOD.has(word) || UNDERSTOOD.has(word.replace(/s$/, ""));
understood.here = plain(RULES.country).trim();
understood.detail = (word) => understood(word) || DETAILS.has(word);
const customsNames = new Set(NAMES.map(({ name }) => name));
// Words that say something about a thing on a list, and are no thing themselves.
const ABOUT = /^(prescribed|bought|with|without|no|not|for|in|as|each|both|all|it|they|that|which|because|although|also|only|sealed|unopened|clean|worth)\b/;
const BRINGING = /^.*\b(bring|bringing|take|taking|carry|carrying|pack|packing|packed|with)\b/;
const AFTER_IT = /\b(to|into|in|from|for|on|at|when|while|is|are|if|that|which|through|okay|ok|allowed|please|thanks|because|prescribed|worth)\b.*$/;
const VISIT_ENTER = "Entering the country";
const SMALL = new Set("one two three four five six seven eight nine ten twelve ml cl litre litres liter liters wh mah coming back home tablet tablets pill pills day days week weeks month months supply enough prescription doctor going flying landing travelling traveling fly go uk us usa eu so and or also both each just only today tomorrow a an the my some any few bit of pair other his her our this these those yes no not okay ok please thanks thank you hello hi me it them i we do can".split(" "));
/** Every word the questions of this desk offer as an answer: "clear CCC mark" is an answer, and no thing. */
const ANSWERS = new Set(Object.values(RULES.questions || {}).flatMap(({ options }) => options.flatMap(({ say, also = [] }) => [say, ...also].flatMap((name) => plain(name).trim().split(" ")))));
/** The thing a part of a sentence names, when it is one nobody here knows. Otherwise nothing. */
function strange(say, afterThing) {
  if (!BRINGING.test(say) && !afterThing) return "";
  const rest = say.replace(BRINGING, "").replace(AFTER_IT, "").trim().split(" ").filter((word) => word && !SMALL.has(word) && !/^\d/.test(word));
  return rest.length && rest.length <= 3 && !rest.every((word) => ANSWERS.has(word)) && !ABOUT.test(rest[0]) && !startOf(rest.join(" ")) ? rest.join(" ") : "";
}
/** Where one part of a sentence ends and the next begins. */
const BREAK = new Set(["|", "and", "plus"]);

/**
 * What a request names, and whether the traveller stays in the airport.
 *
 * Small slips in a long word are read as the word that was meant. A thing on a list that is
 * still unknown is given back in `unknown`, so it is never dropped in silence. `visit` is
 * empty when the request does not say and "unsure" when it leaves passport control open, because the answer depends on it. `on` is the day it
 * names, if any. `told` holds what the
 * request already says about each thing, so that nobody is asked twice.
 */
export function readRequest(whole, now = Date.now()) {
  const { rest, passport, home, wanted } = readEntry(whole);
  // "10,000 yuan" is one amount, not two things on a list.
  const request = plainNumbers(plainSizes(rest, understood)).replace(/(?<=\s)[+&](?=\s)/g, " plus ").replace(/(\d)[,’'](?=\d{3}(?!\d))/g, "$1").replace(/(\d),(?=\d{1,2}(?!\d))/g, "$1.")
    .replace(/(?:us)?([$€£])\s?(\d+(?:\.\d+)?)/gi, (whole, sign, n) => `${n} ${{ $: "usd", "€": "eur", "£": "gbp" }[sign]}`);
  const text = plain(whole);
  // "Entering the country: a, b" is a list, even when it names one thing.
  const [, , list] = /^\s*(only in the airport|entering the country)\s*:([\s\S]*)$/i.exec(request) || [];
  const natural = list === undefined;
  const { request: open, told } = takeDetails(list ?? request, natural);
  // Every word as it was written, and in the form it is looked up in.
  const safe = clash(open) ? itemParts(open).map(part => clash(part) ? "" : part).join(", ") : open;
  const restText = atSecurity(protectNames(safe), true, customsNames).rest;
  const raw = restText.toLowerCase().replace(/(?<!\d)\.|\.(?!\d)|[,;?!\n]|(?<=\s)[-–—]+(?=\s)|—/g, " | ").replace(/[^\p{L}\p{N}%.|]+/gu, " ").trim().split(/\s+/).filter(Boolean).map((word) => BRANDS[word] || word);
  const keys = raw.map(one);
  const holders = raw.map((word) => (word === "|" ? "|" : ""));
  const at = (parts, i) => i + parts.length <= keys.length && parts.every((part, j) => !holders[i + j] && keys[i + j] === part);
  const take = (from, to, id) => holders.fill(id, from, to);
  const found = new Set();
  const called = new Map();
  const unknown = safe === open ? [] : itemParts(open).filter(clash);
  // Longest names first, each taken once, so "Tylenol 3" is not also read as "Tylenol".
  for (const { id, name, key, parts } of NAMES) for (let i = 0; i < keys.length; i += 1) {
    if (!at(parts, i)) continue;
    const end = i + parts.length;
    if (without(raw, i)) { take(i, end, "-"); continue; }
    // "Dairy-free cheese" and "plant based sausage" take two words with them.
    const from = !(OTHER.before[id] || []).includes(keys[i - 1]) ? i : /^(free|based)$/.test(keys[i - 1]) && i > 1 ? i - 2 : i - 1;
    const to = [...(OTHER.after[id] || []), ...(OTHER.after[key] || [])].includes(keys[end]) ? end + 1 : end;
    if (to - from > parts.length) { unknown.push(raw.slice(from, to).join(" ")); take(from, to, "?"); continue; }
    take(i, end, id);
    found.add(id);
    if (!called.has(id)) called.set(id, name);
  }
  const vague = [];
  for (const name of VAGUE) { const parts = name.split(" ").map(one); for (let i = 0; i < keys.length; i += 1) if (at(parts, i)) { if (!vague.includes(name)) vague.push(name); take(i, i + parts.length, "?"); } }

  // Each part of the request, with the thing it is about. A part without a thing says more about the one before it.
  const pieces = [[]];
  raw.forEach((word, i) => { if (word === "|" || (natural && BREAK.has(word))) pieces.push([]); else pieces.at(-1).push(i); });
  const clauses = [];
  let after = false;
  for (const piece of pieces.filter((some) => some.length)) {
    const ids = new Set(piece.map((i) => holders[i]).filter((id) => id && !["-", "?"].includes(id)));
    const say = piece.map((i) => raw[i]).join(" ");
    const meant = (word, id) => { found.add(id); called.set(id, word); ids.add(id); };
    if (!ids.size) {
      const whole = piece.every((i) => !holders[i]) && close(say, [[10, 2], [7, 1]]);
      if (whole) meant(say, whole.id);
      // One long word in a sentence that is nearly a name: "pseudoefedrine".
      else if (natural) for (const i of piece) { const near = !holders[i] && close(raw[i], [[10, 2], [8, 1]]); if (near && near.name.length >= 8) meant(raw[i], near.id); }
      // "About 3,000 dollars" is cash, also when nobody says so. "A watch worth 300 dollars" is not.
      if (!ids.size && RULES.items.some(({ id }) => id === "cash") && isMoney(say)) meant("cash", "cash");
    }
    if (!ids.size && piece.every((i) => !holders[i])) {
      const thing = noteOnly(say) ? "" : natural ? strange(say, after) : ABOUT.test(say) || /^\d+[\d.]* ?\p{L}*$/u.test(say) ? "" : say.slice(0, 40);
      if (thing) { unknown.push(thing); after = true; continue; }
    }
    after = ids.size > 0 || piece.some((i) => holders[i] === "?");
    if (ids.size || !clauses.length) clauses.push({ ids, say: [say] });
    else clauses.at(-1).say.push(say);
  }
  for (const { ids } of clauses) {
    // "Home-made cookies" are home-made food. What else they are does not change that.
    if (ids.has("home-made-food") && ids.delete("snacks") && !clauses.some((clause) => clause.ids.has("snacks"))) { found.delete("snacks"); called.delete("snacks"); }
    // "Pseudoephedrine cold tablets" is one thing, and it has said what is in it.
    if (![...ids].some((id) => !GROUPS.includes(id) && MEDICINE.has(id))) continue;
    for (const id of [...ids].filter((one) => GROUPS.includes(one) && !told.has(one))) {
      ids.delete(id);
      if (!clauses.some((clause) => clause.ids.has(id))) { found.delete(id); called.delete(id); }
    }
  }
  const sentence = raw.filter((word) => word !== "|").join(" ");
  const from = cameFrom(whole);
  const on = dayIn(whole, now);
  for (const { ids, say } of clauses) for (const id of ids) {
    // Where a sentence about a medicine stops or breaks, something may be added to it. said.js looks at what.
    const all = MEDICINE.has(id) && natural ? (found.size === 1 ? raw.map((word) => (word === "|" ? "plus" : word)).join(" ").replace(/^(?:plus )+|(?: plus)+$/g, "").replace(/(?:plus )+(and|plus|also|with)\b/g, "$1") : say.join(" plus ")) : natural && found.size === 1 ? sentence : say.join(" ");
    told.set(id, [told.get(id), !told.has(id) || natural ? all : "", from].filter(Boolean).join(" "));
  }
  return { items: RULES.items.filter((item) => found.has(item.id)).map((item) => item.id), visit: visitIn(whole, understood), ...(on ? { on } : {}), unknown, vague, told, called, ...(wanted ? { passport, home, wanted } : {}) };
}

/** Medicines that are named by what is in them. */
const MEDICINE = new Set(["codeine", "pseudoephedrine", "dextromethorphan", "tramadol", "zolpidem", "methylphenidate", "amphetamine", "lisdexamfetamine", "pregabalin", "metamizole", "paracetamol", "tadalafil"]);

/** Medicines a border treats as controlled, so it matters whose they are. */
const SUPPLIED = "codeine";
// Only a desk that asks how long the supply lasts reads the message as one supply.
// It is the rule that counts, not the words of the question: any answer with a number of days, weeks or months in it.
const LENGTH = /\b(\d+|an?|one|two|three|six) (day|week|month)s?\b/gi;
const COUNTING = Object.entries(RULES.questions || {}).filter(([, { options }]) => options.some(({ say }) => say.match(LENGTH)));
const LASTING = COUNTING.length > 0;
const LIMITS = [...new Set(COUNTING.flatMap(([, { options }]) => options.flatMap(({ say }) => [...say.matchAll(LENGTH)].map(([, n, unit]) => (Number(n) || { two: 2, three: 3, six: 6 }[n.toLowerCase()] || 1) * { day: 1, week: 7, month: 30 }[unit.toLowerCase()]))))];
/** Everything this desk counts in days, with the names it goes by. */
const leadsTo = (thing, keys) => keys.some((key) => JSON.stringify(thing).includes(`"?${key}"`));
const namesOf = (id) => NAMES.filter((name) => name.id === id).map(({ name }) => name);
const asWords = (names) => [...new Set(names.map((name) => name.toLowerCase().replace(/[^\p{L}]+/gu, " ").trim()).filter(Boolean))].sort((a, b) => b.length - a.length).join("|");
const COUNTED = new Map(RULES.items.filter((item) => leadsTo(item, COUNTING.map(([key]) => key))).map(({ id }) => [id, asWords(namesOf(id))]));
/** Things with another question first: "sleeping tablets", then which one, then how many days. */
const VIA = new Map();
for (let size = -1; size !== VIA.size;) {
  size = VIA.size;
  for (const [key, question] of Object.entries(RULES.questions || {})) if (!VIA.has(key) && leadsTo(question, [...COUNTING.map(([one]) => one), ...VIA.keys()])) VIA.set(key, question.options.flatMap(({ say, also = [] }) => /^(?:none|not sure|only|something|neither)/.test(say) ? [] : [say, ...also]));
}
for (const item of RULES.items) if (!COUNTED.has(item.id) && leadsTo(item, [...VIA.keys()])) COUNTED.set(item.id, asWords([...namesOf(item.id), ...[...VIA].filter(([key]) => leadsTo(item, [key])).flatMap(([, says]) => says)]));
const FIRST_WHICH = new Set(RULES.items.filter((item) => leadsTo(item, [...VIA.keys()])).map(({ id }) => id));
const ANY_LENGTH = /(?:\b\d+|\b(?:an?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fourteen|twenty|thirty|sixty|ninety|several|few|couple of))[ -]?(?:full |whole )?(?:days?|weeks?|months?|fortnights?|years?)\b/i;
const NOT_OWN = /\bnot (?:for )?(?:my|mine|me|myself)\b|\bfor (?:him|her|them|someone|somebody|another)\b|\bbelongs? to (?!me\b)/i;
const AMOUNT_PICKED = (text) => (text.match(/\(([^()]*)\)/g) || []).some((one) => COUNTING.some(([, { options }]) => options.some(({ say, also = [] }) => [say, ...also].some((option) => one.slice(1, -1).split(/[,;]/).some((part) => part.trim().toLowerCase() === option.toLowerCase())))));
/** "Sleeping tablets (diazepam)" is one medicine with two names. */
const oneName = (text, names) => text.replace(new RegExp(`(?:my |the |some )?\\b(?:${names}) ?\\((${names})\\)`, "giu"), "$1");
const VISIT_PREFIX = /^\s*(?:entering the country|only in the airport|on a flight)\s*:\s*/i;
/** The request in plain English, and as one plain supply when it is nothing else. */
function asWritten(typed, visit) {
  const request = supplyFirst(inEnglish(spoken(typed)), SUPPLIED);
  const only = LASTING && VISITS[visit] !== "transit" && !/^\s*only in the airport/i.test(request) ? oneSupply(request.replace(VISIT_PREFIX, ""), SUPPLIED, UNDERSTOOD) : "";
  return only ? `${VISIT_PREFIX.exec(request)?.[0] || ""}${only}` : request;
}
/** "Codeine, not leaving the airport" is the thing and the visit. The form writes them apart, so this does too. */
function visitFirst(input) {
  if (typeof input?.request !== "string" || VISIT_PREFIX.test(input.request) || VISITS[input.visit] === "flight") return input;
  const said = inEnglish(spoken(input.request)), asked = readRequest(said);
  if (asked.visit !== "transit") return input;
  let things = withoutStay(said);
  things = things.replace(new RegExp(`\\b(?:not (?:enter|entering)|to|through|thru|via|in|into)(?: the)? (?:${[RULES.country, RULES.city].filter(Boolean).join("|")})\\b`, "gi"), " ").replace(/ +(?=[?!.,]|$)/g, "").replace(/ {2,}/g, " ");
  const request = `Only in the airport: ${things}`, again = readRequest(request);
  return again.visit === "transit" && asked.items.length && String(again.items) === String(asked.items) ? { ...input, request, visit: "Only in the airport" } : input;
}
const RELATIVE = /\b(?:grand(?:pa|ma|dad|father|mother|parents?|son|daughter)|mum|mom|mother|dad|father|husband|wife|sister|brother|son|daughter|aunt|uncle|cousin|friend|colleague|partner|girlfriend|boyfriend|neighbou?r|someone|somebody)\b/i;
function wholeMessage(input, request, result) {
  // Who the medicine belongs to is read from the whole message. From another language, the whole message has to be understood, and not only the part about the medicine.
  if (!(result.answers || []).some(({ item, verdict }) => (PERSONAL.has(item) || (item === "painkillers" && languageOf(input.request.replace(VISIT_PREFIX, "")))) && verdict === "fine")) return result;
  const unread = languageOf(input.request.replace(/^[^:]{0,40}:/, "")) ? unreadWords(withoutOffered(request), UNDERSTOOD) : ownedWith(request, UNDERSTOOD);
  const more = LASTING && result.answers.some(({ item, verdict }) => item === SUPPLIED && verdict === "fine") ? moreThanOne(withoutOffered(request).replace(VISIT_PREFIX, "").replace(/[()]/g, " , ")) : "";
  // A family word can stand in English inside another language, or in brackets.
  const relative = RELATIVE.exec(/[^\x00-\u024f]/.test(input.request) || languageOf(input.request.replace(VISIT_PREFIX, "")) ? `${input.request} ${request}` : (withoutOffered(input.request).match(/\([^()]*\)/g) || []).join(" "));
  if (relative && !new RegExp(`\\bmy (?:${relative[0]}) (?:and i|says?|said|told|asked|thinks?)\\b`, "i").test(input.request)) unread.push(relative[0]);
  if (more && !unread.length) unread.push(more);
  return unread.length ? { ...result, answers: [], routes: [], customs: RULES.customs, say: misread(unread) } : result;
}
const ONLY_READ = `This is the rule for your own ${SUPPLIED}. I may not have understood the rest of your message, so ask about anything else by its name.`;
/** A word that was not understood is marked inside. The answer never shows the mark. */
function inPlainWords(result) {
  if (!/\bunread[- ]/.test(JSON.stringify(result))) return result;
  const plainly = (value) => typeof value === "string" ? value.replace(/\nThis desk has no rule for: [^\n]*\bunread[- ][^\n]*/, "\nI may not have understood the rest of your message. Ask about anything else by its name.").replace(/\bunread[- ]/g, "")
    : Array.isArray(value) ? value.map(plainly) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, one]) => [key, plainly(one)])) : value;
  return plainly({ ...result, unknown: (result.unknown || []).filter((one) => !/\bunread[- ]/.test(one)) });
}
const misread = (unread) => `I can't say yes to that medicine, because I may have misread ${unread[0] === "+" ? "the amount" : `“${unread[0].replace(/^unread-/, "")}”`}. If it is your own medicine, ask again with only its name and how many days you are bringing: “14 days of codeine”. If it is for another person, ask ${whoKnows()} before you travel.`;
const PERSONAL = new Set([...MEDICINE].filter((id) => !["paracetamol", "tadalafil"].includes(id)));

/** The name a word was meant to be, when it is only a slip away. It has to begin with the same letter. */
function close(word, limits) {
  const [, limit = 0] = limits.find(([length]) => word.length >= length) || [];
  return limit ? NAMES.find(({ name }) => name[0] === word[0] && apart(word, name, limit) <= limit) : undefined;
}

/** Does "without", "no" or "not" stand before this word? "Noodles without meat" hold no meat. */
function without(raw, at) {
  let i = at - 1;
  while (i > 1 && /^n?or$/.test(raw[i])) i -= 2;
  if (/^(any|a|an)$/.test(raw[i])) i -= 1;
  return /^(without|no|non|not)$/.test(raw[i] || "") || (raw[i] === "of" && raw[i - 1] === "free");
}

/** Where the journey starts, for a desk whose rule depends on it, in the words of its question. */
function cameFrom(whole) {
  const place = /\b(?:fly|flying|travel|travelling|traveling|come|coming|arrive|arriving|go|going|starts?|starting|leave|leaving) (?:\p{L}+ )?from ([\p{L} '’-]+)/iu.exec(whole);
  const straight = /\bfrom ([\p{L} '’-]+?) to (?!bring|take|eat|give)/iu.exec(whole);
  const code = (place && startOf(place[1])) || (straight && startOf(straight[1]));
  return code ? (SCHENGEN.includes(code) ? "a Schengen country" : "outside Schengen") : "";
}

/** Details in brackets belong to the thing before them: "codeine (1% or less)". */
function takeDetails(request, natural) {
  const told = new Map();
  const open = request.replace(/([^,;:()]*)\(([^()]*)\)/g, (whole, before, detail) => {
    const key = ` ${words(before)} `;
    const name = NAMES.find((entry) => key.includes(` ${entry.key} `));
    if (!name) return whole;
    // A brand or group before brackets must not hide a named ingredient inside.
    if (!GROUPS.includes(name.id) && NAMES.some(entry => entry.id !== name.id && (" " + words(detail) + " ").includes(" " + entry.key + " "))) return whole;
    // "3 power banks (90 Wh)": the number stands before the brackets, and the airline rule counts them.
    told.set(name.id, name.id === "power-bank" && !natural ? ` ${before} ${detail} ` : ` ${detail} `);
    return before;
  });
  return { request: open, told };
}

/** The options a text names, or nothing when it does not settle the question. */
function optionsIn(question, told, visit) {
  const text = even(told || "");
  const all = question.options.flatMap((option) => [option.say, ...(option.also || [])].map((say) => ({ option, say: even(say) }))).sort((a, b) => b.say.length - a.say.length);
  const seen = all.flatMap(({ option, say }) => {
    const places = [];
    for (let from = text.indexOf(say); from >= 0; from = text.indexOf(say, from + 1)) places.push({ option, from, to: from + say.length });
    // "No more than 3 days" does not say "more than 3 days", and "no egg" does not say "egg".
    return places.filter(({ from }) => say.startsWith(" no ") || !/ (no|not|non)( \S+ n?or)* $/.test(text.slice(0, from + 1)));
  });
  // "Cheese with meat in it" does not also say "cheese".
  const real = seen.filter((a) => !seen.some((b) => b.option !== a.option && b.to - b.from > a.to - a.from && b.from <= a.from && b.to >= a.to));
  const named = new Set(real.map(({ option }) => option));
  // "codeine, not sure": the second answer belongs to the next question, when an ingredient leads to one that takes it.
  const further = [...named].filter(({ say }) => !ALONE.includes(say)).flatMap((option) => (option[visit]?.startsWith("?") ? RULES.questions[option[visit].slice(1)].options : []));
  for (const option of [...named]) if (ALONE.includes(option.say) && further.some(({ say }) => say === option.say)) named.delete(option);
  if (!named.size) { const amount = byAmount(question, told || ""); return amount && { options: amount, left: told }; }
  let left = text;
  for (const { option, say } of all) if (named.has(option)) left = left.replaceAll(say, " # ");
  const clear = named.size === 1 || (question.many && ![...named].some(({ say }) => ALONE.includes(say)));
  return clear ? { options: [...named], left } : null;
}

/**
 * The rule for one thing, or the question this desk has to ask before it can choose one.
 * Each answer leads to a rule, or to the next question. A rule is never guessed, and when
 * several fit, the strictest one stands.
 */
function settle(item, visit, told = "") {
  // The power bank questions are shared by both routes through the airport.
  if (visit === "flight" && flightCheck && item.id === "power-bank") visit = "transit";
  const follow = (at, text) => {
    if (!at?.startsWith("?")) return { rule: RULES.rules[at] || { verdict: "ask", note: visit === "transit" && item.enter ? "This desk has an entry rule for this item but no transit rule for staying inside the airport." : "We found no rule about staying inside the airport." }, said: [] };
    const question = { id: at.slice(1), ...RULES.questions[at.slice(1)] };
    const named = optionsIn(question, text, visit);
    if (!named) return { question, said: [] };
    const ways = named.options.map((option) => follow(option[visit], named.left));
    const next = ways.find((way) => way.question) || ways.sort((a, b) => STRICT.indexOf(a.rule.verdict) - STRICT.indexOf(b.rule.verdict))[0];
    return { ...next, said: [...named.options.map(({ say }) => say), ...ways.flatMap(({ said }) => said)] };
  };
  return follow(item[visit], told);
}

/** What each thing in a request comes to. */
const settled = ({ items, visit, told = new Map() }) => RULES.items.filter((item) => items.includes(item.id)).map((item) => ({ item, ...settle(item, visit, told.get(item.id)) }));

const keyOf = (rule) => Object.keys(RULES.rules).find((key) => RULES.rules[key] === rule);
/** When to apply and what to bring for one rule. This only matters to someone who goes in. */
function besideOf(rule, visit) {
  const key = keyOf(rule);
  if (visit !== "enter" || !key) return {};
  return { apply: rule.apply && [`apply:${key}`, { source: rule.source, ...rule.apply }], papers: (rule.bring || []).map((name) => [`paper:${name}`, RULES.papers[name]]), goingIn: RULES.goingIn?.rule === key ? ["goingIn", RULES.goingIn] : null };
}
const partsOf = ({ apply, papers = [], goingIn }) => [apply, ...papers, goingIn].filter(Boolean);

const needsOf = ({ item, rule, question }) => [...new Set([...((rule || question).source ? [(rule || question).source] : []), ...(rule?.needs || []), ...(item.needs || [])])];

/** What changes on a day for one thing, with its key. The airline's rule counts wherever the bag goes. */
const changesOf = ({ item }) => (item.changes || []).map((name) => [`change:${name}`, RULES.changes[name]]);

/** One change, as it stands now. It gives another answer only when it does so for everybody, or for what the traveller said. */
function changed([name, change], { item }, told, said, checks, now) {
  const good = !doubt([name], change.source, [change.source], checks, now);
  const hit = changeFor(change, item, told, said);
  if (!hit) return null;
  return { from: change.from, ...(change.until ? { until: change.until } : {}), ...(good && change.before ? { before: change.before } : {}), say: good ? change.say : "", note: (good && change.note) || "", words: good ? change.words : "", ...(good && change.also ? { also: change.also } : {}), ...(good && change.translation ? { translation: change.translation } : {}), ...(good && hit.verdict ? { verdict: hit.verdict, label: hit.label } : {}), ...cite(change.source, good && change.words, checks), checkedAt: checks[change.source]?.checkedAt || "" };
}

function arrestsFor(parts, visit) {
  return RULES.arrests && visit === "enter" && parts.some(({ item, rule }) => item.arrests && rule && rule.verdict !== "fine") ? RULES.arrests : null;
}

/** A ban, or a rule that needs permission first. */
const firm = ({ verdict }) => verdict === "no" || verdict === "permission";
/** A rule that a recent saved check may still answer. One that names papers to bring asks for something, so it is never read as a yes. */
const stands = (rule) => firm(rule) || (rule.verdict === "papers" && Boolean(rule.bring?.length));

/** The official pages an answer rests on. */
export function pagesFor(asked) {
  const parts = settled(asked);
  const beside = parts.filter(({ rule }) => rule).flatMap(({ rule }) => partsOf(besideOf(rule, asked.visit))).flatMap(([, part]) => [part.source, ...(part.local ? [part.local.source] : [])]);
  const arrests = arrestsFor(parts, asked.visit);
  return [...new Set([...entryPages(asked), ...parts.flatMap(needsOf), ...parts.flatMap(changesOf).map(([, { source }]) => source), ...beside, ...(arrests ? [arrests.source] : [])])];
}

/** One sentence beside a rule, as it stands now. When it has gone, only the link to its page is given. */
function quoted([name, part], checks, now) {
  const good = !doubt([name], part.source, [part.source], checks, now);
  const local = part.local && !doubt([`${name}:local`], part.local.source, [part.local.source], checks, now) ? { words: part.local.words, lang: part.local.lang, ...cite(part.local.source, part.local.words, checks) } : null;
  return { name: part.name || "", days: (good && part.days) || null, advice: (good && part.advice) || "", words: good ? part.words : "", ...(good && part.also ? { also: part.also } : {}), ...(good && part.translation ? { translation: part.translation } : {}), ...cite(part.source, good && part.words, checks), checkedAt: checks[part.source]?.checkedAt || "", local };
}

/**
 * Answer for this country alone.
 *
 * :param request.items: Item ids from RULES.items.
 * :param request.visit: "transit" (stays in the airport) or "enter" (goes through immigration).
 * :param request.told: What the traveller said about a thing, by item id.
 * :param request.on: The day the request named. Without it the rule of today is given.
 * :param request.passport: A two-letter code. Without it nothing is said about a visa.
 * :param checks: What checkPages() found, by source.
 */
export function answer(asked, checks, now = Date.now()) {
  const { visit } = asked;
  const day = asked.on || isoDay(now);
  const parts = settled(asked);
  const answers = parts.map((part) => {
    const { item, question, said } = part;
    const rule = part.rule || { ...question, verdict: "asks", label: VERDICTS.asks };
    const sources = needsOf(part);
    const names = [question ? `question:${question.id}` : keyOf(rule), ...(item.named && visit === "enter" && keyOf(rule) === (item.namedIn || item.enter) ? [`item:${item.id}`] : [])];
    const why = doubt(names, rule.words ? rule.source : "", sources, checks, now);
    const base = { item: item.id, name: item.name, ...(asked.called?.has(item.id) ? { called: asked.called.get(item.id) } : {}), ...(said.length ? { told: said } : {}) };
    const cited = rule.source || sources[0];
    const check = cited ? checks[cited] : null;
    const seen = check ? { pageDate: check.pageDate || "", checkedAt: check.checkedAt || "", live: Boolean(check.live), age: check.age ?? null, saved: check.why || "" } : {};
    const again = why ? { ...base, verdict: "again", label: VERDICTS.again, note: why, ...cite(cited), ...seen } : null;
    // A page did not open, and nothing says its rule changed. A recent ban, permit rule or
    // rule that names papers to bring stays, dated as a saved check. A saved "allowed" never does.
    const unread = why ? sources.filter((name) => checks[name]?.why || (checks[name]?.live === false && !RULES.sources[name].manual)) : [];
    if (why) {
      const last = Object.fromEntries(sources.map((name) => [name, { ...checks[name], why: "", live: undefined }]));
      if (question || !stands(rule) || !rule.words || !unread.length || doubt(names, rule.source, sources, last, now)) return again;
      // Every page the rule needs counts. The oldest one that did not open gives the date.
      const oldest = unread.map((name) => checks[name]).sort((a, b) => Date.parse(a.checkedAt) - Date.parse(b.checkedAt))[0];
      Object.assign(seen, { checkedAt: oldest.checkedAt, live: false, age: null, saved: oldest.why || "did not answer" });
    }
    if (question) base.question = { id: question.id, ask: question.ask, help: question.help || "", ...(question.look ? { look: question.look } : {}), many: Boolean(question.many), options: question.options.map(({ say, also = [] }) => ({ say, also })) };
    const note = [why && `${why} Open it before you fly.`, rule.note, item.note].filter(Boolean).join(" ");
    const { apply, papers = [], goingIn } = besideOf(rule, visit);
    if (apply) base.apply = quoted(apply, checks, now);
    if (goingIn) base.goingIn = quoted(goingIn, checks, now);
    if (papers.length) base.papers = papers.map((paper) => quoted(paper, checks, now));
    const told = `${asked.told?.get(item.id) || ""} ${said.join(" ")}`;
    const changes = changesOf(part)
      .filter(([, change]) => inWindow(change, day))
      .map((change) => changed(change, part, told, [asked.told?.get(item.id) || "", ...said], checks, now)).filter(Boolean);
    if (changes.length) base.changes = changes;
    const dated = asOf({ ...base, verdict: rule.verdict, label: rule.label || VERDICTS[rule.verdict], ...(rule.verdict === "ask" ? { open: whoKnows(item, rule), ...(whoKnows(item, rule) === (RULES.contact.who || RULES.contact.name) || rule.who ? { openAt: RULES.contact.url } : {}), means: OPEN } : {}), ...(rule.cabin ? { cabin: true } : {}), ...(rule.exceptFrom ? { exceptFrom: rule.exceptFrom } : {}), ...(rule.words ? { words: rule.words } : {}), ...(rule.words && rule.also ? { also: rule.also } : {}), ...(rule.translation ? { translation: rule.translation } : {}), ...(cited ? cite(cited, rule.words, checks) : {}), ...seen, ...(note ? { note } : {}), ...(rule.note ? { remark: rule.note } : {}) }, day);
    // A dated change may make a saved rule stricter, never softer.
    return why && !firm(dated) && dated.verdict !== "papers" ? again : dated;
  });
  const arrests = arrestsFor(parts, visit);
  const shown = arrests && !doubt(["arrests"], arrests.source, [arrests.source], checks, now);
  return { desk: RULES.desk, country: RULES.country, visit, contact: RULES.contact, answers, ...(asked.passport ? { entry: entryAnswer(asked, checks, { doubt, cite, now }) } : {}), ...(shown ? { arrests: { words: arrests.words, ...(arrests.also ? { also: arrests.also } : {}), note: arrests.note || "", ...(arrests.translation ? { translation: arrests.translation } : {}), ...cite(arrests.source, arrests.words, checks) } } : {}) };
}

/** Who can settle what this desk could not, for a sentence: "who" in the country file, or "medicines" when its contact is no health office. :param item: An item, or nothing for a thing it does not know. */
const whoKnows = (item, rule) => rule?.who || (rule === RULES.rules.airlineOnly && rule ? "your airline" : item && (MEDICINE.has(item.id) || HEALTH.has(item.id)) ? RULES.contact.medicines || RULES.contact.who || RULES.contact.name : `the customs service of ${RULES.country}, or its embassy`);

/** Said beside a rule that stands on a saved check, with its own date. */
const unopened = ({ words, live, saved, checkedAt }) => (words && live === false && saved ? ` We couldn’t open the official page just now. This is our check of ${checkedAt.slice(0, 10)}, so open the page before you fly.` : "");
/** What a permit or a prescription rule asks for beside its sentence, such as papers in English. */
const asks = ({ verdict, remark }) => (remark && ["permission", "papers"].includes(verdict) ? ` ${remark}` : "");

/** The same answer in lines an agent can pass on as they are. */
export function lines(result) {
  const all = [...(result.entry ? [result.entry] : []), ...result.answers].filter(({ verdict }) => verdict !== "again");
  const times = all.filter(({ checkedAt }) => checkedAt).map(({ checkedAt }) => checkedAt).sort();
  const live = all.every(({ checkedAt, live: seen }) => seen || !checkedAt);
  const when = times.length ? [`${live ? "Checked on the official pages" : "Saved check"}, ${times[0].slice(0, 16).replace("T", " ")} UTC.`] : [];
  const later = ({ changes = [], was, label: outcome }) => changes.filter(({ say }) => say).map(({ from, say, label, airline, source, words, until }) => {
    if (was && airline) return label === outcome ? ` From ${from}, ${source} “${words}”` : "";
    if (until) return ` ${say}. ${source} “${words}”`;
    return ` From ${from}${airline ? ", airline rule (IATA)" : ""}: ${label || say}.`;
  }).join("");
  const one = (answer) => {
    if (answer.verdict === "again") {
      const page = answer.url ? `\n${answer.source || "Official page"}\n${answer.url}` : "";
      return `- ${answer.name}: ${answer.label}. ${answer.note || ""}${page}`;
    }
    const quote = answer.words && answer.url ? `\n“${answer.words}”\n${answer.url}` : "";
    if (result.visit === "flight" && answer.question) return answer.question.ask + quote;
    if (result.visit === "flight" && answer.verdict === "no" && !answer.was) return answer.label + "." + unopened(answer) + quote;
    const details = answer.told ? ` (${answer.told.join(", ")})` : "";
    const referral = answer.open && !answer.changes?.some(part => part.until && part.words)
      ? ` We could not confirm a rule that settles it. ${OPEN} Ask ${answer.open}.` : "";
    const question = answer.question ? " " + answer.question.ask : "";
    const label = answer.label.toLowerCase().endsWith(` for ${answer.name.toLowerCase()}`) ? answer.label.slice(0, -(answer.name.length + 5)) : answer.label;
    return `- ${answer.name}${details}: ${label}.${asks(answer)}${unopened(answer)}${referral}${question}${later(answer)}${quote}`;
  };
  return [...(result.entry ? [entryLine(result.entry)] : []), ...result.answers.map(one), ...when].join("\n");
}

export const KNOWN = RULES.items.map((item) => item.name);

/** The lookup, with the live check in the middle. :param checkPages: from live-check.js. */
export function checkItemsAction(checkPages) {
  return {
    name: "check_items",
    description: `Looks up what ${RULES.country} says about the things named in a request${RULES.entry ? ", and about a visa when it names a passport" : ""}, on the official pages, now. Keep the original request. For a question already answered, add the matching option in brackets beside the item and check again. Changes nothing.`,
    effect: "read",
    timeoutMs: 40000,
    inputSchema: { type: "object", additionalProperties: false, required: ["request", "visit"], properties: {
      request: { type: "string", minLength: 1, maxLength: 1000, description: "The original request with confirmed item details in brackets." },
      kind: { type: "string", enum: KINDS, description: "Kind of a single item, only for routing when no exact rule matches." },
      kinds: { type: "array", items: { type: "string", enum: KINDS }, description: "For multiple items, one kind per item in order." },
      visit: { type: "string", enum: Object.keys(VISITS), description: `Entry or airside transit as stated.${flightCheck ? " For a power bank on a flight choose On a flight and include the route in request." : ""}` },
    } },
    async execute(input) {
      input = visitFirst(input);
      const said = inEnglish(spoken(input.request)), request = supplyFirst(said, SUPPLIED);
      const foreign = languageOf(input.request.replace(VISIT_PREFIX, ""));
      const result = foreign ? inPlainWords(await this.look(input)) : await this.look(input);
      const settled = wholeMessage(input, request, result);
      const base = (id = SUPPLIED) => this.look({ request: id.replace(/-/g, " "), visit: VISITS[input.visit] ? input.visit : Object.keys(VISITS).find((key) => VISITS[key] === result.visit) });
      // A yes and a refusal need the same thing: the message says how much is carried. Without it, the desk asks its own question.
      const counted = settled.answers.filter(({ item, verdict }) => COUNTED.has(item) && verdict !== "asks" && (!FIRST_WHICH.has(item) || ANY_LENGTH.test(said)));
      // A length picked from the desk's own question settles the amount, not whose it is. A medicine in brackets, "sleeping tablets (diazepam)", settles neither.
      const picked = AMOUNT_PICKED(request);
      if (counted.length && (!picked || RELATIVE.test(said) || NOT_OWN.test(said))) {
        const less = input.less || counted.every(({ verdict }) => verdict === "fine") ? null : (await this.execute({ request: withLess(said), visit: input.visit, less: true })).answers;
        const most = atMost(input.request) || atMost(inEnglish(input.request)) || foreign && atMostElsewhere(input.request);
        const asks = new Map();
        for (const { item, verdict } of counted) {
          const sure = !(foreign && treatmentElsewhere(input.request)) && !picked && aboutSupply(oneName(said.replace(VISIT_PREFIX, ""), COUNTED.get(item)), COUNTED.get(item), LIMITS) && (verdict === "fine" || !most) && (!less || verdict === "fine" || less.some((one) => one.item === item && one.verdict !== "asks"));
          if (!sure) asks.set(item, (await base(item)).answers.find((one) => one.item === item && one.verdict === "asks"));
        }
        if (asks.size) {
          const answers = settled.answers.map((one) => asks.get(one.item) || one);
          return { ...settled, answers, say: lines({ ...settled, answers }) };
        }
      }
      // A message that was only partly understood still gets the medicine's own question, never a yes.
      if (!(foreign || LASTING) || settled.answers.length || !new RegExp(`\\b${SUPPLIED}\\b`, "i").test(request) || RELATIVE.test(`${request} ${input.request}`) || /\bnot (?:for )?(?:my|mine|me)\b/i.test(request)) return settled;
      const only = await base();
      return only.answers.length && !only.answers.some(({ verdict }) => verdict === "fine") ? { ...only, say: `${only.say}\n${ONLY_READ}` } : settled;
    },
    async look({ request: typed, visit, kind, kinds }) {
      // Another language is put into plain English first. A word that was not understood stays marked.
      const request = asWritten(typed, visit);
      if (kind !== undefined && !KINDS.includes(kind)) throw new TypeError("Unknown item kind");
      const parts = itemParts(request);
      if (kinds !== undefined && (kind !== undefined || !Array.isArray(kinds) || kinds.length !== parts.length || !kinds.every(value => KINDS.includes(value)))) throw new TypeError("Expected one valid kind per item");
      const asked = readRequest(request);
      if (asked.visit === "unsure" || pointsOut(asked, request, visit)) return single(request, visit, kind ?? kinds?.[0]);
      // Preserve the combined lookup when all items are known, including shared dates and origins.
      if (parts.length > 1 && !asked.wanted && parts.some(part => !readRequest(part).items.length)) {
        if (kind !== undefined) throw new TypeError("Use kinds for multiple items");
        const results = [];
        const plainParts = itemParts(plainSizes(request, understood));
        for (const [i, whole] of parts.entries()) { const part = plainParts.length === parts.length ? plainParts[i] : plainSizes(whole + " maybe", understood).replace(/ maybe$/, ""); // The whole message says where somebody goes, not the part a thing is in.
          const lead = asked.visit && asked.visit !== "flight" && !VISIT_PREFIX.test(part) ? `${asked.visit === "enter" ? VISIT_ENTER : "Only in the airport"}: ` : "";
          if (part.trim()) results.push(await single(asked.visit === "enter" ? lead + part : part, Object.keys(VISITS).find(key => VISITS[key] === asked.visit) || visit, kinds?.[i])); }
        const join = key => results.flatMap(result => result[key] || []);
        const routes = join("routes");
        const unmatched = routes.map(route => route.text);
        const summary = unmatched.length ? noRule(unmatched) + " No rule was confirmed. " + RULES.customs : "";
        const details = results.map(result => {
          const route = result.routes?.[0];
          if (!route) return result.say;
          if (!route.kind) return "";
          return route.text + " · " + route.title + ". " + followUp(route.kind, route.text) + " " + route.label +
            (route.url === RULES.customs ? "" : " " + route.url) + (route.security ? " " + route.security.label + " " + route.security.url : "");
        });
        return { ...results[0], answers: join("answers"), unknown: join("unknown"), vague: join("vague"),
          routes, customs: results.find(result => result.customs)?.customs,
          say: [summary, ...details].filter(Boolean).join("\n") };
      }
      return single(request, visit, kind ?? kinds?.[0]);
    },
  };

  function pointsOut(asked, request, visit) {
    if (asked.visit || VISITS[visit] !== "transit") return false;
    // The visit is a model's reading here. A stop on the way does not settle it.
    return (!VISIT_PREFIX.test(request) && (onlyStops(request) || aboutElsewhere(request, understood.here) || (asked.items.length > 0 && saysMore(request, understood)))) || visitIn(`Only in the airport: ${request}`, understood) !== "transit";
  }

  async function single(request, visit, kind) {
    const asked = readRequest(request);
    const security = atSecurity(request);
    const uncertain = uncertainCodeine(request);
    // The request's own words decide. The model's reading is used only when they do not say.
    // "Entering" from the caller is the careful reading, so it may settle what the words leave open. "Only in the airport" may not.
    if (asked.visit === "unsure" && visit === VISIT_ENTER) asked.visit = "enter";
    // A caller's "Only in the airport" counts when nothing in the words points out of it.
    if (pointsOut(asked, request, visit)) asked.visit = "unsure";
    const open = asked.visit === "unsure";
    if (open) asked.visit = "";
    else asked.visit ||= VISITS[visit] || "";
    const packing = !asked.passport && !inHold(request) && packingQuestion(request);
    const nothing = (say) => ({ ...(packing ? { followUp: packing } : {}), desk: RULES.desk, country: RULES.country, visit: asked.visit, contact: RULES.contact, answers: [], unknown: asked.unknown, vague: asked.vague, say });
    const route = selected => {
      const item = selected ? referral(request, selected, RULES.customs) : { text: request, question: QUESTION, choices: kindsFor(request, RULES.items.map(item => item.id), RULES.airport.code), say: noRule([request]) + " No rule was confirmed. " + RULES.customs };
      if (selected) item.say += " " + followUp(selected, request);
      else if (handSize(request) && !clash(request)) item.say += " " + nextQuestion(request);
      const nearby = selected ? [] : NAMES.filter(({ key }) => key.length >= 4 && apart(key, plain(request).trim(), 2) <= 2);
      const suggestions = [...new Set(nearby.map(({ id }) => RULES.items.find(item => item.id === id).name))].slice(0, 4);
      return { ...nothing(item.say), routes: [item], suggestions, customs: RULES.customs };
    };
    if (packing && !asked.items.length && !asked.wanted && !kind) {
      const source = departureSource(departureCode(request), packing.kind, request);
      if (source) return { ...nothing([source.name + " departures", source.summary, "Checked " + source.checked, source.url].join("\n")), source };
    }
    if (!asked.wanted && !asked.items.length && noteOnly(request) && !category(request) && !security.things.length && !asked.vague.length && !/[([{].*[)\]}]/.test(request)) return nothing("What are you bringing?");
    if (!asked.wanted && !asked.items.length && !security.things.length && medicineQuestion(request)) return route(KINDS[1]);
    if (!asked.wanted && !asked.items.length && (kind || clash(request))) return route(kind);
    const which = asked.vague.length ? `“${asked.vague.join("”, “")}” can be many different medicines. Ask again with the active ingredient printed on the box.` : "";
    if (uncertain && asked.items.includes("codeine")) return nothing(nextQuestion(request));
    // Personal medicine rules are for the person who carries it. A yes for "my mum's codeine" would be a guess.
    if (asked.visit !== "transit" && asked.items.some((id) => PERSONAL.has(id)) && forSomeoneElse(request)) return { ...nothing(`This desk's medicine rules are for someone carrying their own medicine. If it is for another person, ask ${whoKnows()} before you travel. Ask again about anything else you are bringing.`), customs: RULES.customs };
    if (!asked.items.length && !asked.passport && which) return { ...nothing(which), customs: RULES.customs };
    if (!asked.items.length && !asked.passport && asked.wanted) return nothing('Which passport? Ask again and name it: "Entering the country: passport GH?"');
    if (!asked.items.length && !asked.passport) {
      const { things } = security;
      const prompt = nextQuestion(request, things);
      // A prescription note can identify the class, even without the ingredient.
      if (/,[ ]*prescription\b/i.test(request) && !things.length && !category(request)) return route(KINDS[1]);
      if (handSize(request) && !things.length && !liquid.test(request) && !category(request)) return route();
      if (prompt) return { ...nothing("“" + request + "” " + prompt), things, customs: RULES.customs };
      if (inHold(request) && [KINDS[2], KINDS[5]].includes(category(request))) return route();
      if (category(request)) return route(category(request));
      return route();
    }
    if (!open && VISITS[visit] === "flight" && asked.items.length === 1 && asked.items[0] === "power-bank" && !asked.wanted) asked.visit = "flight";
    else if (!asked.visit || asked.visit === "flight") return nothing(open ? "Will you go through passport control? Collecting a bag or changing terminals can take you through it. Ask your airline, then ask again and begin with “Entering the country:” or “Only in the airport:”." : "Are you entering the country or staying in the airport?");
    const { checks, report } = await checkPages(pagesFor(asked));
    const result = answer(asked, checks);
    // A yes for a personal medicine needs every word of the request to be understood.
    if (asked.visit !== "transit" && result.answers.some(({ item, verdict }) => PERSONAL.has(item) && verdict === "fine")) {
      const unread = unreadWords(withoutOffered(request), UNDERSTOOD);
      if (unread.length) return { ...nothing(misread(unread)), customs: RULES.customs };
    }
    const all = [...(result.entry ? [result.entry] : []), ...result.answers];
    report({ step: "answered", kept: all.filter(({ verdict }) => verdict !== "again").length, of: all.length });
    const follow = result.answers.some(a => a.verdict === "ask" && ["power-bank", "paracetamol"].includes(a.item))
      ? nextQuestion(request, security.things) : "";
    const rest = asked.unknown.length ? `\nThis desk has no rule for: ${asked.unknown.join(", ")}. ${OPEN} Ask ${whoKnows()}.` : "";
    const age = result.answers.some(({ item }) => item === "vape") ? "\nCheck age restrictions with the destination authority before travelling." : "";
    return { ...result, ...(follow && packing ? { followUp: packing } : {}), unknown: asked.unknown, vague: asked.vague, say: `${follow ? follow + "\n" : ""}${lines(result)}${age}${which && `\n${which}`}${rest}` };
  }
}
