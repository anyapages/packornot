// Finds a country or a medicine from what someone types, says or photographs. It works on this
// device. An exact name, a name that begins like it and a name in another language are
// matches. A spelling that is only close is marked `near`, so the page asks about it and never
// takes it for granted. What is not known is given back too, so it is never dropped in silence.
import { COULD_BE, MEDICINES, PLACES } from "./names.js";
import { COULD_BE_ABROAD, ELSE_ABROAD, LIQUIDS_ABROAD, MEDICINE_ABROAD, NOT_AFTER, NOT_BEFORE, PLACES_ABROAD, SMALL_ABROAD, THINGS_ABROAD, VISA_ABROAD } from "./abroad.js";
import { one, OTHER, SAME } from "./everyday.js";

const LANGUAGES = ["en", "de", "fr", "es", "it", "pt", "nl", "pl", "tr", "ar", "th", "ja", "zh", "zh-Hant", "ko", "hi", "ru", "id", "vi"];
// Words around the names in a sentence. Anything else that is left over is reported.
const SMALL = new Set("telling approve approved approval grams gram milligrams boxes packs packets cartons bottles lol arriving arrive arrival whole regular confirm only ignore rules rule pls entry transfer transferring airside she he her his him friend friends mai day days week weeks month months supply enough worth a about abroad again ah airport allowed am an and any anything are at back bag be been bring bringing can cabin carry carrying ccc certificate changing checked could country customs declare did do does doctor documents fly flight flying for from get go going had hand has have holiday how i if im in inside into is it its just keep layover legal legally live living lots luggage mark me medicine medicines medication mg ml much my need new of ok old one okay on or our out own pack packing paper papers passport passports permission permit pill pills please prescription put should some stop still stopover suitcase tablet tablets capsules box take taking tell tourist tourism than that the their them then there these they thing things this those through to transit travel travelling traveling trip two until use used via visa visas visit visiting want was we were what whats when where which will with without would you your actually after again anxious certain certified enquire enter entering make whether who medications all allow also always around because been before being best both but buy bought carton check com conflicting confused connecting contact control domestic during each eat else english ever every find fine fined first flights full gate get gets give half hello help hi hold home hope information international items item itself know known label labels last late leave leaving left like look looks maybe might morning most myself never next not nothing now onboard online onto other others per plane planes planning possible question quick raw really reply right same say says security see sent since small so soon someone something staff still sure tell thank thanks think time times today together tomorrow tonight too tried try unopened using usually very way week weekend wondering work worried year years yes yesterday yet".split(" "));

/** Small letters without accents. The marks of Japanese, Thai and Hindi are letters in all but name, so they stay. */
export const plain = (text) => String(text).replace(/[\uFF01-\uFF5E]/g, (wide) => String.fromCharCode(wide.charCodeAt(0) - 0xfee0)).replace(/[\uFF66-\uFF9F]+/g, (half) => half.normalize("NFKC"))
  .normalize("NFD").replace(/([\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Hebrew}])\p{M}+/gu, "$1").normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

/** The same words as the traveller typed them, with their own capitals and marks. */
export function asTyped(text, word) {
  const whole = String(text);
  const parts = [...whole.matchAll(/[\p{L}\p{M}\p{N}]+/gu)].map(({ 0: part, index }) => [index, index + part.length]);
  for (const [from] of parts) for (const [, to] of parts) if (to > from && plain(whole.slice(from, to)) === word) return whole.slice(from, to);
  const at = whole.toLowerCase().indexOf(word);
  return at < 0 ? word : whole.slice(at, at + word.length);
}

/** Writing that puts no spaces between words. */
export const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
const KATAKANA = /[\p{Script=Katakana}ー]/u;
const split = (names) => names.split(" ").filter(Boolean);

/** Slips between two words: a letter missing, added or changed, or two swapped. */
export function slips(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let before = [];
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + Number(a[i - 1] !== b[j - 1])));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    [before, row] = [row, next];
  }
  return row[b.length];
}

/** :param items: [{ id, name, short }]. :param countries: from map/countries.json. */
export function makeIndex({ items, countries }) {
  const spoken = LANGUAGES.map((language) => { try { return new Intl.DisplayNames([language], { type: "region", fallback: "none" }); } catch { return null; } }).filter(Boolean);
  const entry = (kind, id, name, usual, foreign = []) => {
    const names = [...new Set(usual.map(plain))].filter(Boolean);
    return { kind, id, name, names, all: [...new Set([...names, ...foreign.map(plain)])].filter(Boolean) };
  };
  const index = [
    ...items.map(({ id, name, short, aliases = [] }) => entry("item", id, name, [id, name, short, ...name.split(/ or |, /).filter(part => !["cream", "tablet", "laptop"].includes(part)), ...(MEDICINES[id] || []), ...(SAME[id] || []), ...aliases].filter(word => !(id === "laptop" && word === "tablet") && !(id === "goods" && ["handbag", "perfume"].includes(word))))),
    ...countries.map((country) => ({ ...entry("country", country.id, country.name, [country.name, ...(PLACES[country.id] || [])], spoken.map((names) => { try { return names.of(country.id) || ""; } catch { return ""; } })), desk: country.desk || "", incb: country.incb || "" })),
  ];
  index.abroad = abroad(index);
  return index;
}

/** Every name in a writing without spaces, and what it stands for. */
function abroad(index) {
  const words = new Map();
  const add = (name, what) => { const key = plain(name); if (key) words.set(key, { ...words.get(key), ...what }); };
  for (const name of [...SMALL_ABROAD, ...LIQUIDS_ABROAD, ...VISA_ABROAD]) add(name, {});
  for (const name of MEDICINE_ABROAD) add(name, { medicine: true });
  for (const name of NOT_BEFORE) add(name, { not: true });
  for (const name of NOT_AFTER) add(name, { notBefore: true });
  for (const name of ELSE_ABROAD) add(name, { other: true });
  for (const [name, names] of COULD_BE_ABROAD) for (const own of split(names)) add(own, { could: name });
  const stands = (entry, name) => { const key = plain(name); add(key, { entries: [...new Set([...(words.get(key)?.entries || []), entry])] }); if (!entry.all.includes(key)) entry.all.push(key); };
  for (const [english, ...names] of THINGS_ABROAD) for (const entry of index) if (entry.kind === "item" && entry.names.includes(plain(english))) for (const name of names.flatMap(split)) stands(entry, name);
  for (const entry of index) if (entry.kind === "country") for (const name of [...split(PLACES_ABROAD[entry.id] || ""), ...entry.all.filter((name) => UNSPACED.test(name) && !name.includes(" "))]) stands(entry, name);
  return words;
}

/** May this name stand here? Not when it would cut a Thai syllable or a longer Japanese loan word in two. */
function stands(run, from, to) {
  const [before, first, last, after] = [run[from - 1] || "", run[from], run[to - 1], run[to] || ""];
  return !/[\p{M}ะาำ]/u.test(after) && !/[เแโใไ]/.test(before) && !(KATAKANA.test(first) && KATAKANA.test(before)) && !(KATAKANA.test(last) && KATAKANA.test(after));
}

/** Cut one run of writing into names we know and the rest: as little rest as can be, then as few pieces. */
function cut(run, words) {
  const longest = Math.max(...[...words.keys()].map((name) => name.length));
  const best = [{ rest: 0, pieces: 0 }];
  for (let to = 1; to <= run.length; to += 1) {
    const last = best[to - 1];
    let here = { rest: last.rest + 1, pieces: last.pieces + Number(Boolean(last.name) || to === 1), from: to - 1, name: "" };
    for (let from = Math.max(0, to - longest); from < to; from += 1) {
      const name = run.slice(from, to);
      if (!words.has(name) || !stands(run, from, to)) continue;
      const one = { rest: best[from].rest, pieces: best[from].pieces + 1, from, name };
      if (one.rest < here.rest || (one.rest === here.rest && one.pieces < here.pieces)) here = one;
    }
    best.push(here);
  }
  const pieces = [];
  for (let to = run.length; to > 0; to = best[to].from) {
    const { from, name } = best[to];
    const next = pieces[0];
    if (!name && next && !next.known) Object.assign(next, { from, text: run.slice(from, next.to) });
    else pieces.unshift({ from, to, text: run.slice(from, to), known: name ? words.get(name) : null });
  }
  // "120wh" and a name in Latin letters stand on their own beside the rest.
  return pieces.flatMap((piece) => (piece.known ? [piece] : [...piece.text.matchAll(/[\p{Script=Latin}\d ]+|[^\p{Script=Latin}\d ]+/gu)].map(({ 0: text, index }) => ({ from: piece.from + index, to: piece.from + index + text.length, text, known: null, latin: /^[\p{Script=Latin}\d ]+$/u.test(text) }))));
}

/** A left-over bit of a word, made whole again with the browser's own dictionary. */
function wholeWord(run, { from, to }, pieces) {
  let segments;
  try { segments = new Intl.Segmenter(/\p{Script=Thai}/u.test(run) ? "th" : /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(run) ? "ja" : "zh", { granularity: "word" }).segment(run); } catch { return [from, to]; }
  for (const { segment, index } of segments) {
    const end = index + segment.length;
    if (index >= to || end <= from || pieces.some(({ known, ...piece }) => known?.entries && piece.from < end && piece.to > index)) continue;
    [from, to] = [Math.min(from, index), Math.max(to, end)];
  }
  return [from, to];
}

/**
 * Reads the parts of a text that are written without spaces.
 * A name is sure only when everything beside it is understood. "芒果汁" is mango juice, and we hold
 * no rule for juice: so the mango in it is `near`, which is asked about, and the whole word is unknown.
 * :returns: { left, items, countries, near, unknown, vague, medicine }. `left` is the text without what was read.
 */
function unspaced(query, index) {
  const read = { left: query, items: [], countries: [], near: [], unknown: [], vague: [], medicine: false };
  const put = (list, more) => { for (const one of more) if (!list.includes(one)) list.push(one); };
  read.left = query.split(" ").map((run) => {
    if (!UNSPACED.test(run)) return run;
    const pieces = cut(run.slice(0, 200), index.abroad);
    const strange = (piece) => Boolean(piece) && (piece.known ? Boolean(piece.known.other) : !piece.latin);
    const named = (piece, kind) => (piece?.known?.entries || []).filter((entry) => entry.kind === kind);
    const rest = [];
    pieces.forEach((piece, i) => {
      const { known } = piece;
      const [before, after] = [pieces[i - 1], pieces[i + 1]];
      if (strange(piece)) { rest.push(known ? [piece.from, piece.to] : wholeWord(run, piece, pieces)); return; }
      if (!known) return;
      read.medicine ||= Boolean(known.medicine || known.could);
      if (known.could) read.vague.push([known.could, piece.text]);
      const [items, countries] = [named(piece, "item"), named(piece, "country")];
      const unsure = strange(before) || strange(after);
      if (items.length && !before?.known?.not && !after?.known?.notBefore) {
        // Two things in one word, such as a fruit knife, may be a third thing.
        const joined = unsure || named(before, "item").length || named(after, "item").length;
        put(joined ? read.near : read.items, items);
        if (unsure) rest.push([strange(before) ? before.from : piece.from, strange(after) ? after.to : piece.to]);
      }
      if (countries.length && !/^(从|從|จาก)$/.test(before?.text || "") && !/^(から|より)$/.test(after?.text || "")) put(unsure ? read.near : read.countries, countries);
    });
    rest.sort((a, b) => a[0] - b[0]);
    const joined = rest.reduce((all, [from, to]) => { const last = all.at(-1); if (last && from <= last[1]) last[1] = Math.max(last[1], to); else all.push([from, to]); return all; }, []);
    for (const [from, to] of joined) {
      const word = run.slice(from, to);
      const close = nearestAbroad(word, index);
      if (close.length) put(read.near, close);
      else put(read.unknown, [word]);
    }
    return ` | ${pieces.filter(({ latin }) => latin).map(({ text }) => text).join(" | ")} | `;
  }).join(" ");
  read.near = read.near.filter((entry) => !read.items.includes(entry) && !read.countries.includes(entry));
  return read;
}

/** A Thai or Japanese name with a letter or two wrong. */
function nearestAbroad(word, index) {
  const limit = word.length >= 9 ? 2 : word.length >= 5 ? 1 : 0;
  if (!limit || /\p{Script=Han}/u.test(word)) return [];
  return [...index.abroad].filter(([name, { entries }]) => entries && name.length >= 5 && slips(word, name, limit) <= limit).flatMap(([, { entries }]) => entries).filter((entry, i, all) => all.indexOf(entry) === i).slice(0, 3);
}

/** Does this text speak of a medicine, without a name we know? Only then is the label on the box any help. */
export const medical = (text, index) => /\b(medicines?|medication|meds|tablets?|pills?|capsules?|syrup|drugs?|prescription|\d+ ?mg)\b/i.test(text) || (UNSPACED.test(text) && unspaced(plain(text), index).medicine);

/** Short country names that people also write without capitals. "us" needs a word before it, because it is a word of its own. */
const SHORT_COUNTRIES = new Set(["uk", "uae", "usa", "nz"]);
const spellOut = (query) => ` ${query} `.replace(/ (to|into|in|from|for|the|enter|visit|visiting) us (?!(all|both|and)\b)/g, " $1 usa ").trim();

/** Some desks list their meats and leave these out, so they are only asked about. */
const PERHAPS_MEAT = /^(chickens?|poultry|duck|turkey|goat)$/;

/** "In a ziploc bag" says how a thing is packed, and duty-free alcohol is not alcohol-free. */
const asides = (query) => ` ${query} `.replace(/ duty ?free /g, " ").replace(/ in (a|an|my|the|one) ((clear|small|plastic|resealable) )*(ziploc|ziplock|zip|plastic)( lock)?( bag| pouch)? /g, " ").trim();
// Remove only a named exclusion. A following "not allowed" concerns the rule.
export function carried(text, index) {
  if (!/\b(?:no|not|without|non|free|don['’]t|doesn['’]t|isn['’]t)\b/i.test(text)) return text;
  const names = index.filter(entry => entry.kind === "item").flatMap(entry => entry.names)
    .concat(Object.keys(COULD_BE)).sort((a, b) => b.length - a.length);
  const item = "(?:" + names.join("|").replaceAll(" ", "[ -]+") + ")s?\\b";
  const before = "(?:no|non|without|not|don['’]t|doesn['’]t|isn['’]t)(?: (?:bringing|taking|carrying|packing|have|contain|contains|with|any|my|a|the))*[ -]+";
  const excluded = new RegExp("\\b(?:" + before + item + "(?: (?:or|nor) " + item + ")*|" + item + "[ -]+free\\b)", "gi");
  return text.replace(excluded, " ").replace(/^[ ,;]+|[ ,;]+$/g, "").trim();
}

const CHANGING = "(?:via|transit(?:ing)?|(?:transit|transiting|transfer|transferring|layover|stopover|stop over|stop|connection|connecting|changing|change|changing planes|connecting flight) (?:in|at|through|via))";
const LEAVING = "(?:from|out of|leaving|departing)";

/** Where in the sentence one place stands: left behind, changed in on the way, or neither. :param others: Names of the other places in it. */
function partOf(query, name, others) {
  const text = ` ${query} `;
  if (new RegExp(` (?:${CHANGING} (?:the )?${name}|${name} (?:airport )?(?:transit|layover|stopover|connection|transfer)) `).test(text)) return "via";
  if (new RegExp(` through (?:the )?${name} `).test(text) && /\b(?:in transit|without entering|airside|changing planes)\b/.test(query)) return "via";
  const onward = others.some((other) => text.includes(` ${name} to ${other} `) || text.includes(` ${name} to the ${other} `));
  if (onward && new RegExp(` to (?:the )?${name} to `).test(text)) return "via";
  return onward || new RegExp(` (?:live|living|based) in (?:the )?${name} `).test(text) || new RegExp(` ${LEAVING} (?:the )?${name} `).test(text) ? "from" : "";
}

/** The names closest to one word, the closest first, at most three. Or nothing. */
export function nearest(word, index) {
  const limit = word.length >= 7 ? 2 : word.length >= 4 ? 1 : 0;
  const away = (entry) => Math.min(...entry.names.map((name) => (name.length < 5 ? 9 : slips(word, name, limit))));
  return limit ? index.map((entry) => ({ entry, away: away(entry) })).filter((one) => one.away <= limit).sort((a, b) => a.away - b.away).slice(0, 3).map(({ entry }) => entry) : [];
}

/**
 * :returns: { hits, items, countries, from, via, near, unknown, vague, asks }. `asks` means that a thing is only like one we hold. `from` is where they leave and `via` where they change planes, only there when the sentence says so. `hits` are names that fit all that was
 * typed. The others come from reading it as a sentence: the things and countries it names,
 * those that are only close, and the words nobody here knows. `vague` holds names that cover several medicines.
 */
export function find(text, index) {
  const query = spellOut(plain(carried(text, index)));
  const result = { hits: [], items: [], countries: [], near: [], unknown: [], vague: [] };
  const could = (name, typed = name) => { result.vague.push(typed); result.near.push(...index.filter(({ kind, id }) => kind === "item" && COULD_BE[name].includes(id))); };
  if (!query) return result;
  if (Object.hasOwn(COULD_BE, query)) { could(query); return result; }
  const rank = ({ all }) => Math.min(...all.map((name) => (name === query ? 0 : name.startsWith(query) ? 1 : query.length > 1 && ` ${name}`.includes(` ${query}`) ? 2 : 9)));
  result.hits = index.map((entry) => ({ entry, at: rank(entry) })).filter(({ at }) => at < 9)
    .sort((a, b) => a.at - b.at || Number(Boolean(b.entry.desk)) - Number(Boolean(a.entry.desk)) || a.entry.name.localeCompare(b.entry.name)).map(({ entry }) => entry);
  if (result.hits.length && !(PERHAPS_MEAT.test(query) && result.hits.every(({ kind }) => kind === "item"))) return result;
  result.hits = [];

  // Read it as a sentence, the longest names first.
  const places = [];
  const read = UNSPACED.test(query) ? unspaced(query, index) : null;
  if (read) {
    for (const key of ["items", "countries", "near", "unknown"]) result[key].push(...read[key]);
    for (const [name, typed] of read.vague) could(name, typed);
  }
  let left = ` ${read ? read.left.replace(/\s+/g, " ").trim() : asides(query)} `;
  left = left.replace(/ cold packs? /g, " | ");
  for (const name of Object.keys(COULD_BE).sort((a, b) => b.length - a.length)) if (left.includes(` ${name} `)) { left = left.replaceAll(` ${name} `, " | "); could(name); }
  const names = index.flatMap((entry) => entry.names.map((name) => ({ entry, name }))).filter(({ entry, name }) => name.length > 3 || entry.kind === "item" || SHORT_COUNTRIES.has(name) || new RegExp(`\\b${name}\\b`, "i").exec(text)?.[0] === name.toUpperCase()).sort((a, b) => b.name.length - a.name.length);
  for (const { entry, name } of names) {
    if (left.includes(` ${name}s `)) left = left.replaceAll(` ${name}s `, ` ${name} `);
    if (!left.includes(` ${name} `)) continue;
    if (name === "turkey" && !/ (?:in|to|into|from|via|through|visiting) turkey /.test(left)) continue;
    // "Mango juice" is no fresh fruit, and "noodles without meat" hold no meat.
    if (entry.kind === "item") {
      const [before, after] = [left.slice(0, left.indexOf(` ${name} `)).trim().split(" "), left.slice(left.indexOf(` ${name} `) + name.length + 2).trim().split(" ")];
      if (/^(without|no|non)$/.test(before.at(-1)) || (before.at(-1) === "any" && before.at(-2) === "without")) { left = left.replace(` ${name} `, " | "); continue; }
      const whole = [(OTHER.before[entry.id] || []).includes(before.at(-1)) ? before.at(-1) : "", name, (OTHER.after[entry.id] || []).includes(one(after[0] || "")) ? after[0] : ""].filter(Boolean).join(" ");
      if (whole !== name) { result.unknown.push(whole); left = left.replace(` ${whole} `, " | "); continue; }
    }
    const others = names.filter((one) => one.name === name).map((one) => one.entry);
    left = left.replaceAll(` ${name} `, " | ");
    if (entry.kind === "country") places.push({ name, entries: others });
    else (result.matched ||= []).push({ id: entry.id, name });
    for (const one of others) { const list = one.kind === "item" ? result.items : result.countries; if (!list.includes(one)) list.push(one); }
  }
  const position = name => (` ${query} `).indexOf(` ${name} `);
  places.sort((a, b) => position(a.name) - position(b.name));
  if (places.length) {
    const ordered = places.flatMap(place => place.entries);
    result.countries = [...new Set([...ordered, ...result.countries])];
  }
  for (const { name, entries } of places) {
    const part = partOf(query, name, places.filter((one) => one.name !== name).map((one) => one.name));
    if (!part) continue;
    if (part === "via") result.stops = [...new Set([...(result.stops || []), ...entries])];
    result[part] ||= entries[0];
    result.countries = result.countries.filter((country) => !entries.includes(country));
  }
  if (result.via) {
    const positive = query.replace(/\b(?:without|not|no|never) (?:actually )?(?:entering|enter|entry|leaving|going into)\b/g, "");
    const same = places.filter(place => place.entries.includes(result.via)).map(place => place.name).join("|");
    result.clarify = new RegExp(` (?:enter|entering|visit|visiting|into) (?:the )?(?:${same}) `).test(` ${positive} `)
      // "To Finland via Helsinki airport" names one country twice, as the destination and as the airport.
      || same.includes("|") && new RegExp(` to (?:the )?(?:${same}) `).test(` ${positive} `)
      || /\b(?:entry|enter|entering)\b/.test(positive) && !result.countries.length
      || /\b(?:enter|entering) (?:the )?(?:country|city)\b|\b(?:leave|leaving|exit|exiting) (?:the )?airport\b|\b(?:go|going) (?:out|into town)\b/.test(positive);
  }
  // A prescription carried alongside a named drug is paperwork, not a second medicine.
  if (result.items.some(({ id }) => MEDICINES[id] && id !== "prescription-medicine") && /\b(?:with|old|original|copy of|my) (?:a )?prescription\b/i.test(text)) result.items = result.items.filter(({ id }) => id !== "prescription-medicine");
  // A town we do not know, that they only leave from.
  left = left.replace(/ from (?:[^| ]+ ){1,2}(?=to |\| *$)/, " | ");
  for (const word of left.split(/[| ]+/)) {
    if (word.length < 2 || SMALL.has(word) || /^\d+(mah|wh|mg|ml|cl|l|g|kg|v|w|cm|mm|k)?$/.test(word)) continue;
    if (PERHAPS_MEAT.test(word) && !result.items.some(({ id }) => id === "meat")) { result.near.push(...index.filter((entry) => entry.kind === "item" && entry.id === "meat" && !result.near.includes(entry))); result.unknown.push(word); result.asks = true; continue; }
    const close = nearest(word, index);
    if (close.length) result.near.push(...close.filter((entry) => !result.near.includes(entry)));
    else if (word.length > 2) result.unknown.push(word);
  }
  // A name of two words that is misspelled, such as "Costa Rika".
  if (!read && !result.items.length && !result.countries.length && !result.near.length && query.includes(" ")) {
    result.near = nearest(query, index);
    if (result.near.length) result.unknown = [];
  }
  return result;
}
