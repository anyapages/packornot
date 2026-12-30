// What a request already says about a thing. A desk must not ask "How many days?" when it has just
// been told "a 30-day supply". This reads amounts, and compares them with the answers a question
// offers. When an amount is missing, unclear, or sits across a limit, nothing is chosen and the
// desk asks. It never rounds in the traveller's favour.

const COUNT = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(" ");
const TENS = { thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90 };
/** How many days a week, a month and a year can have. */
const DAYS = { day: [1, 1], week: [7, 7], fortnight: [14, 14], month: [28, 31], year: [365, 366] };
/** Rough worth in US dollars. Only used when the answer is the same anywhere in that range. */
const ROUGHLY = { eur: [0.8, 1.7], gbp: [0.9, 2], chf: [0.8, 2] };
const MONEY = { "(?:us|u s|american) dollars?|usd|dollars?": "usd", "euros?|eur": "eur", "sterling|gbp|british pounds?|pounds sterling": "gbp", "(?:swiss )?francs?|chf": "chf", "yuan|rmb|renminbi|cny": "yuan", "egyptian pounds?|egp": "egp", "(?:ethiopian )?birr|etb": "birr", "(?:philippine )?pesos?|php": "peso", "(?:cfa |fcfa )francs?|cfa|fcfa|xof": "cfa", "(?:vietnamese )?dong|vnd": "dong" };
const SPIRITS = /\b(whisk(?:y|ey|ies|eys)|vodka|gin|rum|tequila|brandy|cognac|liqueur|spirits?|liquor)\b/;
const WINE = /\b(wine|champagne|prosecco)\b/;
const TRIP = /\b(holiday|trip|stay|stays|staying|vacation|visit|visiting|tour|cruise|break|honeymoon|conference)\b/;
const LESS = "no more than|not more than|not over|up to|at most|maximum of|maximum|max|less than|fewer than|under|below|within";
const MORE = "more than|over|above|exceeding|at least|from";

/** The text in one plain spelling: small letters, "10,000" as 10000, "$5" as "5 dollars", "without" as "no". */
export function even(text) {
  let flat = String(text).toLowerCase().replace(/[’‘]/g, "'").replace(/(\d)[,'](?=\d{3}(?!\d))/g, "$1").replace(/(\d),(\d{1,2})(?!\d)/g, "$1.$2");
  flat = flat.replace(/(?:us|usd)?\s?\$\s?(\d+(?:\.\d+)?)/g, "$1 usd ").replace(/€\s?(\d+(?:\.\d+)?)/g, "$1 eur ").replace(/£\s?(\d+(?:\.\d+)?)/g, "$1 gbp ").replace(/\b(usd|eur|gbp|chf|rmb|cny|php|egp|etb|vnd|xof)\s?(\d+(?:\.\d+)?)/g, "$2 $1 ");
  flat = flat.replace(/(\d)\s*%/g, "$1 percent ").replace(/\bper cent\b/g, "percent").replace(/(\d)\.(?!\d)/g, "$1 ").replace(/(?<!\d)\./g, " ").replace(/'s?\b/g, " ").replace(/[^\p{L}\p{N}.]+/gu, " ");
  flat = flat.replace(/(\d)(?=\p{L})/gu, "$1 ").replace(new RegExp(`\\b(${COUNT.join("|")})\\b`, "g"), (word) => COUNT.indexOf(word) + 1).replace(/\b(thirty|forty|fifty|sixty|ninety)\b/g, (word) => TENS[word]);
  flat = flat.replace(/\b(\d+(?:\.\d+)?) ?(k|thousand|million|m)\b/g, (whole, n, size) => String(Number(n) * (size === "million" || size === "m" ? 1e6 : 1e3)));
  flat = flat.replace(/\b(without|with no|free of|containing no|contains no|has no|have no|does not (?:contain|have|include)|doesn t (?:contain|have|include)|do not (?:contain|have)|not any|zero)\b( (?:a|an|any|the|my))?/g, "no").replace(/\b0 (?:mg |percent )?(?=nicotine)/g, "no ").replace(/\bno (?:a|an|any) /g, "no ");
  return ` ${flat.replace(/\s+/g, " ").trim()} `;
}

const UNITS = [
  [/^(day|week|fortnight|month|year)s?$/, (found) => ({ kind: "days", unit: found[1] })],
  [/^(wh|watt hours?)$/, () => ({ kind: "wh" })],
  [/^percent$/, () => ({ kind: "percent" })],
  [/^(ml|millilit(?:er|re)s?)$/, () => ({ kind: "ml", times: 1 })],
  [/^cl$/, () => ({ kind: "ml", times: 10 })],
  [/^(l|lit(?:er|re)s?)$/, () => ({ kind: "ml", times: 1000 })],
  [/^mg$/, () => ({ kind: "mg" })],
  [/^cm$/, () => ({ kind: "cm" })],
  [/^(pack|packet|box|boxes|bottle)s?$/, () => ({ kind: "pack" })],
  [/^(devices?|vapes?|e cigarettes?|disposable vapes?)$/, () => ({ kind: "device" })],
  [/^(pods?|cartridges?)$/, () => ({ kind: "pod" })],
  [/^cigarettes?$/, () => ({ kind: "cigarette" })],
  [/^cigars?$/, () => ({ kind: "cigar" })],
  [/^(g|grams?)$/, () => ({ kind: "gram" })],
  ...Object.entries(MONEY).map(([names, kind]) => [new RegExp(`^(?:${names})$`), () => ({ kind })]),
];
const UNIT = `(?:watt hours?|e cigarettes?|disposable vapes?|${Object.keys(MONEY).join("|")}|days?|weeks?|fortnights?|months?|years?|wh|percent|ml|millilit(?:er|re)s?|cl|l|lit(?:er|re)s?|mg|cm|packs?|packets?|box|boxes|bottles?|devices?|vapes?|pods?|cartridges?|cigarettes?|cigars?|g|grams?)`;
const AMOUNT = new RegExp(`(?:\\b(${LESS}|${MORE}|about|around|roughly|nearly|almost|approximately|just under|just over) )?\\b(?:(\\d+(?:\\.\\d+)?)(?: (?:to|and|or) (\\d+(?:\\.\\d+)?))?|(a|an)) (${UNIT})\\b(?: (or less|or fewer|or under|or more|or over|at most|old))?`, "g");

const range = (low, high, openLow = false, openHigh = false) => ({ low, high, openLow, openHigh });
const inside = (a, b) => (a.low > b.low || (a.low === b.low && (a.openLow || !b.openLow))) && (a.high < b.high || (a.high === b.high && (a.openHigh || !b.openHigh)));
const apart = (a, b) => a.high < b.low || b.high < a.low || (a.high === b.low && (a.openHigh || b.openLow)) || (b.high === a.low && (b.openHigh || a.openLow));

/** Every amount in a text: { kind, unit, at, end, ...range }. */
export function amounts(text) {
  // "more than 750 ml and up to 1500 ml" and "more than 100 and up to 160 wh" are one range.
  const flat = text.replace(new RegExp(`more than (\\d+(?:\\.\\d+)?)(?: ${UNIT})? and up to (\\d+(?:\\.\\d+)?) (${UNIT})`, "g"), "above $1 to $2 $3");
  return [...flat.matchAll(AMOUNT)].flatMap((found) => {
    const [whole, before = "", first, last, , word, after = ""] = found;
    const { kind, unit, times = 1 } = UNITS.map(([pattern, make]) => { const fits = pattern.exec(word); return fits && make(fits); }).find(Boolean);
    if (after === "old" || (last && Number(last) <= Number(first))) return [];
    const n = first ? Number(first) * times : times;
    const about = /about|around|roughly|nearly|almost|approximately|just/.test(before);
    const less = new RegExp(`^(?:${LESS})$`).test(before) || /less|fewer|under|most/.test(after);
    const more = new RegExp(`^(?:${MORE})$`).test(before) || /more|over$/.test(after);
    if (less && more) return [];
    let size = range(n, n);
    if (last) size = range(n, Number(last) * times, before === "above");
    else if (about) size = range(n * 0.8, n * 1.2);
    else if (less) size = range(-Infinity, n, false, /^(less than|fewer than|under|below)$/.test(before));
    else if (more) size = range(n, Infinity, /^(more than|over|above|exceeding)$/.test(before));
    const from = found.index + (before ? whole.indexOf(before) : 0);
    return [{ kind, unit, ...size, at: from, end: found.index + whole.length }];
  });
}

const inDays = ({ unit, ...one }, few, many) => ({ ...one, low: one.low * few, high: one.high * many });
/** How an amount lies to a limit: "in", "out", "across" when it could be either, or "missing". */
function against(amount, limit) {
  if (!amount) return "missing";
  if (limit.kind !== "days" || amount.unit === limit.unit) return inside(amount, limit) ? "in" : apart(amount, limit) ? "out" : "across";
  // "One month" meets a limit of one month. 30 days may be a little more than a month, or less.
  const days = inDays(amount, ...DAYS[amount.unit]);
  const [few, many] = DAYS[limit.unit];
  return inside(days, inDays(limit, many, few)) ? "in" : apart(days, inDays(limit, few, many)) ? "out" : "across";
}

/** Is this time the supply, and not the length of the trip? */
function isSupply({ at, end }, text) {
  const [before, after] = [text.slice(0, at).trim(), text.slice(end).trim()];
  if (new RegExp(`^${TRIP.source}`).test(after) || /^(in|later|ago|time|from now|of (?:rest|work|skiing|travel|holiday))\b/.test(after)) return false;
  if (/^(s )?(supply|supplies|worth|course|dose|doses|of)\b/.test(after)) return true;
  if (/\b(supply|enough|tablets?|pills?|medicines?|medication|doses?|prescription|prescribed|painkillers?|lasts?|last me|packets?|packs?|box|taking|need)\b(?: (?!to |in |into )\S+){0,6}$/.test(before) && !/\b(to|into|in|visit)\b [^|]*$/.test(before.split(/\b(?:supply|enough|tablets?|pills?|medicines?|medication|painkillers?|prescribed)\b/).pop()) && !TRIP.test(before.split(" ").slice(-6).join(" "))) return true;
  // A short answer such as "30 days" or "codeine, 10 days" can only mean the supply.
  return text.trim().split(" ").length <= 8 && !TRIP.test(text) && !/\b(to|in|into|visit) \p{L}+/u.test(text);
}

const CURRENCIES = new Set(Object.values(MONEY));
/** Does a text give a sum of money that somebody carries, and not a price? */
export const isMoney = (text) => !/\b(worth|costs?|price|value|paid|pay|fee|bought for)\b/.test(text) && amounts(even(text)).some(({ kind }) => CURRENCIES.has(kind));

/** What a text says it holds, ready to compare: supply time, watt-hours, drink by kind, money and more. */
function held(text, ask) {
  const all = amounts(text).filter((one) => one.kind !== "days" || isSupply(one, text));
  // "20000 mah at 3.7 volts". Without the volts nobody can know the watt-hours.
  const charge = /\b(\d+(?:\.\d+)?) ?mah\b/.exec(text);
  const volts = /\b(\d+(?:\.\d+)?) ?(?:v|volts?)\b/.exec(text);
  if (charge && volts && !all.some(({ kind }) => kind === "wh")) { const wh = (Number(charge[1]) * Number(volts[1])) / 1000; all.push({ kind: "wh", ...range(wh, wh) }); }
  // "three 1-litre bottles" and "two bottles of 700 ml" are three litres and 1.4 litres.
  const size = all.filter(({ kind }) => kind === "ml");
  const bottles = /\b(\d+) (?:\d+(?:\.\d+)? (?:ml|cl|l|lit(?:er|re)s?) )?(?:(?!(?:ml|cl|l|lit(?:er|re)s?) )\p{L}+ )?(?:bottles?|cans?)\b/u.exec(text);
  if (size.length === 1 && bottles && Number(bottles[1]) > 1 && !/\b(in all|in total|altogether)\b/.test(text)) { size[0].low *= Number(bottles[1]); size[0].high *= Number(bottles[1]); }
  else if (size.length === 1 && !bottles && /\bbottles\b/.test(text) && !/\b(in all|in total|altogether)\b/.test(text)) all.splice(all.indexOf(size[0]), 1);
  if (SPIRITS.test(text) || WINE.test(text) || /\b(alcohol|beer)\b/.test(`${text}${ask}`)) for (const one of size) one.kind = SPIRITS.test(text) === WINE.test(text) ? "drink" : SPIRITS.test(text) ? "spirits" : "wine";
  return all;
}

const same = (a, b) => a.kind === b.kind && a.low === b.low && a.high === b.high && a.unit === b.unit;
const OTHERWISE = /^ (more than that|under both limits) $/;

/** The limits in one answer a question offers. */
function limits(say, ask) {
  let text = even(say).replace(/\bforeign money\b/, " ");
  if (/^ ?(how many cigarettes)/.test(even(ask).trimStart())) text = text.replace(/(\d+)( or less)? $/, (whole, n, less = "") => `${n} cigarettes${less} `);
  const all = amounts(text);
  for (const one of all.filter(({ kind }) => kind === "ml")) {
    const after = text.slice(one.at).split(" and ")[0];
    if (SPIRITS.test(after) || /over 12 percent/.test(even(ask))) one.kind = "spirits";
    else if (WINE.test(after)) one.kind = "wine";
  }
  // "Up to 2 devices with 6 pods and 12 ml" is the most of each.
  if (all[0]?.low === -Infinity) for (const one of all.slice(1)) if (one.low === one.high) one.low = -Infinity;
  // "Up to 200" leaves nothing below it out, and "201 to 400" starts where the one before it stopped.
  return all.map((one) => (one.unit === "day" && one.low > 1 && one.high < Infinity && one.low !== one.high ? { ...one, low: one.low - 1, openLow: true } : one));
}

const PRESCRIBED = /\b(prescribed|on prescription|(?:with|have|has|got|carry) (?:(?:a|the|my|his|her|their) )?(?:doctor s? ?)?prescription(?! (?:medicines?|medication|tablets?|pills?|drugs?|painkillers?)\b)|doctor prescribed)\b/;
const NOT_PRESCRIBED = /\b(no prescription|not prescribed|over the counter|isn t prescribed)\b/;

/**
 * The answer an amount in the text gives, or null when it gives none for certain.
 * :returns: The options it names. Several only when the question lets several be true.
 */
export function byAmount({ ask, options, many }, told) {
  const text = even(told);
  const prescribed = NOT_PRESCRIBED.test(text) ? false : PRESCRIBED.test(text) ? true : null;
  const offered = options.map((option) => ({ option, limits: limits(option.say, ask), needs: / prescription /.test(even(option.say)) && !/^ (more than|no |bought no)/.test(even(option.say)) ? true : null }));
  const age = /\b(?:i am|i m|aged?|he is|she is) (\d{1,2})\b(?! (?:day|week|month|percent|ml|mg|wh))/.exec(text) || /\b(\d{1,2}) years? old\b/.exec(text);
  const young = options.find(({ say }) => /\b(under 18|18 or younger)\b/.test(say));
  if (young && age && Number(age[1]) < (/18 or younger/.test(young.say) ? 19 : 18)) return [young];
  const ranged = offered.filter(({ limits: some }) => some.length);
  if (!ranged.length) return null;
  const kinds = new Set(ranged.flatMap(({ limits: some }) => some.map(({ kind }) => kind)));
  let have = held(text, even(ask));
  if (kinds.has("usd")) have = have.map((one) => (ROUGHLY[one.kind] && !kinds.has(one.kind) ? { ...one, kind: "usd", low: one.low * ROUGHLY[one.kind][0], high: one.high * ROUGHLY[one.kind][1] } : one));
  have = have.filter(({ kind }) => kinds.has(kind)).filter((one, i, all) => all.findIndex((other) => same(one, other)) === i);
  if (!have.length) return null;
  // "Another 20-day supply", "two 20-day supplies" and "5,000 dollars each" are more than the number says.
  if (/\b(another|twice|double|extra|additional|second)\b/.test(text) || /\b\d+ \d+ (day|week|month)/.test(text) || (/\beach\b/.test(text) && !have.some(({ kind }) => ["ml", "spirits", "wine", "drink"].includes(kind)))) return null;
  // Two different amounts of one kind: nobody can tell which one is meant.
  if (new Set(have.map(({ kind }) => kind)).size < have.length) return null;
  const pick = (having) => {
    let sure = true;
    for (const { option, limits: some, needs } of ranged) {
      if (needs && prescribed === null) { sure = false; continue; }
      if (needs && !prescribed) continue;
      const seen = some.map((limit) => against(having.find(({ kind }) => kind === limit.kind), limit));
      if (seen.includes("across")) { sure = false; continue; }
      if (seen.includes("out")) continue;
      if (seen.every((state) => state === "in") || (seen.includes("in") && some.every(({ kind }) => !["device", "pod", "ml"].includes(kind)))) return sure ? option : null;
      // An answer about another kind of amount does not compete with this one.
      if (seen.includes("in")) sure = false;
    }
    return sure ? options.find(({ say }) => OTHERWISE.test(even(say))) || null : null;
  };
  if (!many) { const option = pick(have); return option ? [option] : null; }
  const picked = have.map((one) => pick([one]));
  if (picked.includes(null)) return null;
  const all = [...new Set(picked)];
  // "Under both limits" is only true when nothing is over one.
  return all.length > 1 ? all.filter(({ say }) => !OTHERWISE.test(even(say))) : all;
}

/** The most watt-hours a text gives one battery, or null. "Up to 100 Wh" gives none for certain. */
export function wattHours(text) {
  const all = held(even(text), "").filter(({ kind }) => kind === "wh").map(({ low, openLow }) => (openLow ? low + 0.01 : low));
  return all.length ? Math.max(...all) : null;
}

/** How many of a thing a text names: "three power banks" is 3. */
export function howMany(text, names) {
  // A capacity can sit between the count and the item, as in “three 74 Wh power banks”.
  const say = even(text).replace(/\b\d+(?:\.\d+)? ?(?:wh|watt hours?|mah|volts?|v)\b */g, "");
  return Math.max(0, ...names.flatMap((name) => [...say.matchAll(new RegExp(`\\b(\\d{1,2}) (?:\\p{L}+ )?${even(name).trim()}s?\\b`, "gu"))].map((found) => Number(found[1]))));
}

/** A range outside the stated capacity drops the note. A limit only changes the verdict when exceeded. */
export function changeFor(change, item, told) {
  const { over, more, range } = change;
  // A temporary approval note only applies to the stated capacity band.
  if (range) {
    const wh = wattHours(told);
    if (!(wh > range.above && wh <= range.through)) return null;
  }
  const hit = change.verdict ? change : over && wattHours(told) > over.wh ? over : more && howMany(told, [item.name, ...item.aliases]) > more.than ? more : null;
  return hit ? { ...change, verdict: hit.verdict, label: hit.label } : change;
}
