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
/** "a 10 day ski trip", and "my trip to Bern is 10 days". "For my trip plus 10 days" is a second supply, not the trip. */
const TRIP_AFTER = new RegExp(`^(?:(?!(?:for|as|of|in|if|before|after|spare|extra|and|plus)\\b)\\S+ )?${TRIP.source}(?! (?:suppl|spare|reserve|stash|pack|medic|tablet|pill|extra|backup|delay|emergenc))`);
const TRIP_BEFORE = new RegExp(`(?:${TRIP.source}(?: (?:to|in) \\S+| there| which| that| will)* (?:of|is|lasts?|lasting|be|for)|\\b(?:staying|visiting))(?: (?:a|about|around|only|just|roughly))?$`);
const LESS = "no more than|not more than|not over|up to|at most|maximum of|maximum|max|less than|fewer than|under|below|within";
const MORE = "more than|over|above|exceeding|at least|from";

const WH = "(?:wh|watt[ -]?hours?)\\b";
const NUMBER = "(?<![\\d.,])\\d+(?:[.,]\\d+)?(?![\\d]|[.,]\\d)";
/** What a number counts when it is no size of a battery. */
const COUNTS = "(?!\\s*(?:v|volts?|mah|ml|cl|l|mg|g|kg|cm|days?|nights?|weeks?|months?|years?|hours?|percent|%|usd|eur|gbp|euros?|dollars?|pounds?|pcs|pieces?|cigarettes?|cigars?|tablets?|pills?|capsules?|units?|people|persons?|january|february|march|april|may|june|july|august|september|october|november|december)\\b)";
const LIMIT = "(?<!(?:more than|over|above) )";
const SIZE_FIRST = new RegExp(`${LIMIT}(${NUMBER})\\s*${WH}([^\\d]{0,40}?)(${NUMBER})(?:\\s*${WH})?${COUNTS}`, "g");
const SIZE_LAST = new RegExp(`${LIMIT}(${NUMBER})${COUNTS}(?!\\s*(?:x\\b|spare|power ?banks?|banks|batteries))([^\\d]{0,40}?)(${NUMBER})\\s*${WH}`, "g");
const UNSURE = /\b(?:maybe|may be|perhaps|possibly|probably|presumably|might|could|should be|not (?:so |very |really |entirely |quite |totally |100% )?(?:sure|certain)|unsure|uncertain|no idea|(?:don['’]?t|do not|can['’]?t|cannot|can not) (?:know|remember|recall|tell|say)|forgot|forget|think|thought|guess(?:ing|ed)?|believe|assume|assuming|suppose|supposedly|apparently|seems?|looks like|unless|if|or so|ish|either|depends|used to|not (?:a |an )?(?=\d))/;
const OR_MORE = /(?<!\b(?:no|not|one|two|three|four|five|\d) )\b(?:more|bigger|higher|larger|greater)\b(?! than \d)/;
const number = (said) => Number(said.replace(",", "."));
/**
 * A battery size counts only when it is said plainly. Someone who is not sure, or says it may be more, has
 * not given one, so the desk asks. With a second, larger number the size is a range, never the smaller number alone.
 */
function openSizes(text) {
  if (!new RegExp(`\\d\\s*${WH}`).test(text)) return text;
  const range = (whole, one, between, two) => {
    const [low, high] = [number(one), number(two)].sort((a, b) => a - b);
    // "3 banks of 90 Wh" is no range, and neither is "90 Wh and 2 cables": a count is small.
    return low < 10 || low === high || high > 1000 ? whole : `${low} to ${high} wh ${between.replace(new RegExp(WH, "g"), " ").replace(/^\s*(?:-|–|—|\/|(?:to|or|and|up to)\b)?/, " ")} `;
  };
  const said = text.replace(SIZE_FIRST, range).replace(SIZE_LAST, range).replace(new RegExp(`(${NUMBER})\\s*${WH}\\s*(?:\\+|plus\\b)`, "g"), "at least $1 wh ");
  return UNSURE.test(said) || OR_MORE.test(said.replace(/more than \d+(?:\.\d+)?(?: wh)? and up to/g, " ")) ? said.replace(new RegExp(`(?:\\d+(?:[.,]\\d+)? to )?${NUMBER}\\s*${WH}`, "g"), " ") : said;
}

const SIZES = new RegExp(`${NUMBER}\\s*${WH}`, "gi");
const withoutSizes = (text) => text.replace(SIZES, " ").trim();
/** Is a battery size in this text open: in doubt, more than one, or beside words nobody here understands? */
function openSize(text, known) {
  const sizes = text.match(SIZES);
  if (!sizes) return false;
  const low = text.toLowerCase();
  if (openSizes(low) !== low || new Set(sizes.map((size) => parseFloat(size.replace(",", ".")))).size > 1) return true;
  return Boolean(known) && low.replace(SIZES, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").some((word) => word && !/^\d/.test(word) && !SAYS_NOTHING.has(word) && !known(word));
}
/** Words that stand in a plain question about a battery and leave its size as it is. Any other word makes the desk ask. */
const SAYS_NOTHING = new Set(`a an the i im we my our you your it its is am are m s re ve ll they them their all each both of this that these those here there me us
  have has got with clear clearly readable visible legible ccc mark marked certified certification logo symbol can may will would could like want need please hello hi hey thanks thank do does be what about question
  bring bringing take taking carry carrying pack packing packed fly flying flight flights travel traveling travelling enter entering entry go going into in inside to from via through and for on at by only just also so
  power bank banks powerbank battery batteries charger portable pack phone label says say read reads show shows printed written stated rated rating capacity size energy wh watt hour hours mah volts v
  allowed allow ok okay legal legally permitted fine country airport trip holiday vacation cabin bag bags luggage hand baggage carryon plane board city tomorrow today next week month year days nights
  january february march april june july august september october november december monday tuesday wednesday thursday friday saturday sunday
  one two three four five six seven eight nine ten`.split(/\s+/));

/**
 * A request with only the battery sizes that are plain. Every word around a size has to be understood, as with
 * passport control: whatever could change the size leaves it out, and the desk asks what the label says.
 * Read before a sentence is split, so no part is judged without the doubt in the next one.
 * :param known: Says if a word belongs to a thing or a place.
 */
export function plainSizes(request, known) {
  if (!request.match(SIZES)) return request;
  // The form's own list: what stands in brackets belongs to one thing and is judged there.
  if (/^\s*(?:only in the airport|entering the country|on a flight)\s*:/i.test(request)) {
    const [, start, list] = /^([^:]*:)([\s\S]*)$/.exec(request);
    const outside = openSize(list.replace(/\([^()]*\)/g, " "), known);
    const doubt = UNSURE.test(list.replace(/\([^()]*\)/g, " ").toLowerCase());
    return start + list.replace(/\([^()]*\)|[^()]+/g, (part) => {
      // An answer to the desk's own question about the size stands last, and settles what was said before it.
      const [, before, answer] = part[0] === "(" && /^(.*, )((?:\d+ Wh or less|more than \d+(?: and up to \d+)? Wh)\))$/i.exec(part) || [];
      if (answer) return before.replace(SIZES, " ") + answer;
      return (part[0] === "(" ? doubt || openSize(part) : outside) ? part.replace(SIZES, " ") : part;
    });
  }
  return openSize(request, known) ? withoutSizes(request) : request;
}

/** Big numbers in one spelling: "12 000", "12.000 dollars", "$12k" and "12 grand" are all 12000. */
export function plainNumbers(text) {
  const money = Object.keys(MONEY).join("|");
  return String(text).replace(/(?<![\d.,])(\d{1,3})((?:[ \u00a0\u202f]\d{3})*)[ \u00a0\u202f]000(?![\d.,]*\d)/g, (whole) => whole.replace(/[ \u00a0\u202f]/g, ""))
    .replace(/([$€£]\s?)(\d{1,3})((?:\.\d{3})+)(?!\d)/g, (whole, sign, first, more) => sign + first + more.replaceAll(".", ""))
    .replace(new RegExp(`(?<![\\d.,])(\\d{1,3})((?:\\.\\d{3})+)(?= ?(?:${money})\\b)`, "gi"), (whole, first, more) => first + more.replaceAll(".", ""))
    .replace(new RegExp(`\\b((?:${money}) ?)(\\d{1,3})((?:\\.\\d{3})+)(?!\\d)`, "gi"), (whole, sign, first, more) => sign + first + more.replaceAll(".", ""))
    .replace(/(\d+(?:\.\d+)?) ?(k|thousand|grand|million|m)\b(?! ?(?:ah|wh)\b)/gi, (whole, n, size) => (/^m$/i.test(size) && !/[$€£]\s?$/.test(text.slice(0, text.indexOf(whole))) ? whole : String(Number(n) * (/^m/i.test(size) ? 1e6 : 1e3))));
}

/** The text in one plain spelling: small letters, "10,000" as 10000, "$5" as "5 dollars", "without" as "no". */
export function even(text) {
  let flat = openSizes(plainNumbers(String(text).toLowerCase())).replace(/[’‘]/g, "'").replace(/(\d)[,'](?=\d{3}(?!\d))/g, "$1").replace(/(\d),(\d{1,2})(?!\d)/g, "$1.$2");
  flat = flat.replace(/(?:us|usd)?\s?\$\s?(\d+(?:\.\d+)?)/g, "$1 usd ").replace(/€\s?(\d+(?:\.\d+)?)/g, "$1 eur ").replace(/£\s?(\d+(?:\.\d+)?)/g, "$1 gbp ").replace(/\b(usd|eur|gbp|chf|rmb|cny|php|egp|etb|vnd|xof)\s?(\d+(?:\.\d+)?)/g, "$2 $1 ");
  flat = flat.replace(/(\d)\s*%/g, "$1 percent ").replace(/\bper cent\b/g, "percent").replace(/(\d)\.(?!\d)/g, "$1 ").replace(/(?<!\d)\./g, " ").replace(/'s?\b/g, " ").replace(/[^\p{L}\p{N}.]+/gu, " ");
  flat = flat.replace(/(?<=\d ?)wks?\b/g, " weeks").replace(/(?<=\d ?)(?:mths?|mos)\b/g, " months").replace(/(?<=\d ?)yrs?\b/g, " years").replace(/(?<=\d ?)mls\b/g, " ml").replace(/(?<=\d ?)ltrs?\b/g, " litres");
  flat = flat.replace(/(\d)(?=\p{L})/gu, "$1 ").replace(new RegExp(`\\b(${COUNT.join("|")})\\b`, "g"), (word) => COUNT.indexOf(word) + 1).replace(/\b(thirty|forty|fifty|sixty|ninety)\b/g, (word) => TENS[word]);
  flat = flat.replace(/\b(\d+(?:\.\d+)?) ?(k|thousand|grand|million|m)\b/g, (whole, n, size) => String(Number(n) * (size === "million" || size === "m" ? 1e6 : 1e3)));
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

/** Every word of what is joined on has to be one of these, or it may be more medicine: "and I put a handful in my bag". */
const HARMLESS = new Set(("a an the my our his her their its valid signed original full gp written copy of english official uk irish swiss "
  + "doctor doctors s prescription prescriptions prescribed letter note label labels labelled certificate paperwork papers document documents permit passport visa name "
  + "i we it they he she me us am m is are will ll be that this no not only by for from to on at in into via and with or if so then "
  + "permitted permissible permit permits when which period question quick quickly across covering cover covers confirm possess possessing possession amount good intended intending adequate sufficient enough regarding acceptable quantity solely wondering greetings import importing specifically contain contains containing excuse whether duration legally lawfully tell list regulations query contents upon shortly prepare preparing way ask asking alright curious clarification checking check while through checkpoint owned includes include nation sorry items item arrival hope help think baggage approaching permission kindly personally privately exclusively approximately roughly bother possible coming able yes advise guidance ensure comply rules rule specific authorized authorised belongings usage along brought landed inquire timeframe transport transporting place well last travels traveller currently lucerne lausanne lugano zermatt davos luzern winterthur montreux chur grindelwald verbier interlaken gallen moritz st zurich zürich geneva basel bern swiss "
  + "keep keeping allow allows would could any heading headed lasts last lasted planning plan hoping flights abroad vacation packing problems issues been declare declared declaring problem issue daily travelled fly flying flight flights go going travel travelling traveling land landing arrive arriving leave leaving return returning stay staying visit visiting trip holiday journey tour home back work wedding conference "
  + "need needed allowed ok okay fine legal can do does may should must take taking bring bringing carry carrying them use personal please thanks thank you hand luggage cabin checked hold airport "
  + "monday tuesday wednesday thursday friday saturday sunday january february march april june july august september october november december today tomorrow tonight next week month morning evening "
  + "day days weeks months year years old mg percent").split(" "));
function addsNothing(joined) {
  // The place someone is going to can be any word: "to Zurich", "from Dublin".
  const said = joined.replace(new RegExp(`\\b(visit|visiting|see|seeing|with) (?:my|our) ${PERSON}s?\\b`, "g"), "visit").replace(/\b(to|into|from|via) (?:the )?(?!my\b|the\b|a\b|bring\b|take\b|carry\b|have\b|keep\b|use\b)\p{L}+/gu, "$1")
    .replace(/^((?:(?:i|we|am|are|m|will|ll|be) )*(?:fly|flying|travel|travelling|traveling|land|landing|arrive|arriving|stay|staying|going|can i (?:bring|take|carry) (?:it|them)|is (?:it|that|this) (?:ok|okay|allowed|legal|fine))\b.*?) in (?:the )?(?!my\b|a\b|case\b|reserve\b)\p{L}+/u, "$1").trim().split(" ").filter(Boolean);
  if (/\b(?:bring|bringing|take|taking|carry|carrying)\b/.test(joined) && !/\b(?:it|them|this|that|letter|note|prescription|passport|permit)\b/.test(joined)) return false;
  return said.every((word, i) => HARMLESS.has(word) || (/^\d+(?:\.\d+)?$/.test(word) && /^(?:days?|weeks?|months?|years?|mg|percent|january|february|march|april|may|june|july|august|september|october|november|december)$/.test(said[i + 1] || "")));
}

const TOWN_NAMES = "united states of america|united arab emirates|republic of ireland|ho chi minh city|northern ireland|singapore changi|canary islands|rio de janeiro|united kingdom|great britain|luxembourgish|new zealander|san francisco|south african|united states|christchurch|johannesburg|kuala lumpur|saudi arabia|south africa|south korean|vatican city|bangladeshi|brazzaville|ivory coast|los angeles|mexico city|netherlands|new zealand|north korea|philippines|singaporean|south korea|switzerland|the bahamas|australian|cape verde|chiang mai|copenhagen|east timor|indonesian|lithuanian|manchester|micronesia|portuguese|queenstown|senegalese|sri lankan|vietnamese|wellington|abu dhabi|amsterdam|argentina|australia|bangalore|barcelona|bengaluru|brazilian|bulgarian|cape town|edinburgh|ethiopian|falklands|frankfurt|hong kong|hungarian|hyderabad|icelandic|indonesia|las vegas|macedonia|malaysian|marrakech|marrakesh|mauritian|melbourne|norwegian|pakistani|pyongyang|sao paulo|singapore|slovenian|sri lanka|stockholm|swaziland|taiwanese|tanzanian|ukrainian|vancouver|american|auckland|austrian|brisbane|brussels|canadian|colombia|croatian|egyptian|emirates|estonian|eswatini|filipina|filipino|ghanaian|hellenic|helsinki|holy see|honolulu|istanbul|japanese|kinshasa|malaysia|mallorca|malvinas|montreal|moroccan|new york|nigerian|portugal|romanian|scotland|scottish|shanghai|tenerife|thailand|tunisian|viet nam|zanzibar|america|antalya|atlanta|austria|bahrain|bangkok|beijing|belgian|belgium|britain|british|chennai|chicago|chinese|colombo|cypriot|czechia|denmark|emirati|england|english|finland|finnish|germany|holland|iceland|ireland|israeli|italian|jakarta|latvian|madeira|maltese|mexican|morocco|nairobi|nigeria|okinawa|orlando|russian|seattle|sharjah|spanish|swedish|toronto|turkish|turkiye|vietnam|vilnius|athens|azores|berlin|bharat|boston|brazil|brunei|canada|cancun|ceylon|changi|danish|dublin|europe|france|french|geneva|german|greece|hawaii|indian|israel|jeddah|jordan|kenyan|krakow|kuwait|lisbon|london|madrid|manila|mexico|moscow|mumbai|munich|nepali|nippon|norway|penang|persia|phuket|poland|polish|prague|riyadh|russia|saigon|sicily|slovak|sweden|sydney|turkey|vienna|warsaw|yangon|zurich|burma|busan|cairo|chile|china|congo|crete|czech|delhi|dubai|dutch|egypt|greek|hanoi|india|irish|italy|japan|kenya|korea|kyoto|miami|milan|osaka|paris|perth|qatar|saudi|seoul|spain|swiss|tokyo|wales|welsh|bali|cebu|doha|kiwi|laos|maui|oman|oslo|peru|rome|siam|thai|drc|goa|ksa|uae|usa|nz|uk|us";
const PERSON = "(?:companion|co-?travell?er|mum|mom|mother|mam|dad|father|parent|wife|husband|hubby|partner|spouse|girlfriend|boyfriend|fianc[eé]e?|son|daughter|child|children|kid|baby|toddler|teenager|brother|sister|sibling|gran|granny|nan|nana|grandma|grandmother|grandad|grandpa|grandfather|grandparent|grandson|granddaughter|aunt|auntie|uncle|cousin|niece|nephew|friend|mate|buddy|neighbou?r|flatmate|roommate|colleague|coworker|boss|relative|family|patient|client|dog|cat|pet|puppy|horse|gf|bf|bff|bestie|twin|ex|in[- ]law|other half|roomie|teammate|classmate|student|teacher|guest|carer|lady|guy|person|people|woman|man|step\\w+|god\\w+)";
// Being with someone, going to see them, or their wedding, says nothing about whose medicine it is.
const COMPANY = new RegExp(`\\b(?:with|visit|visiting|see|seeing|meet|meeting|join|joining|and|at|(?:go|going|fly|flying|travel|travelling|traveling|driving|moving|trip|flight|visit|back|home|close|next) to) (?:(?:my|our|his|her|their|a|an|the|best|old|good|travel|travell?ing) )*${PERSON}s?\\b(?!['’]s? (?!wedding|birthday|funeral|party|house|home|place|graduation))(?! (?:codeine|medicines?|medication|meds|tablets|pills|prescription|prescribed|script|has|have|needs?|takes?|uses?|too|as well))|\\b${PERSON}(?:s|['’]s?)? (?:wedding|birthday|funeral|party|house|home|place|graduation)\\b|\\b(?:my|our) ${PERSON} and i\\b(?! (?:have|need|take|bring|carry|got|share))`, "gi");
const SOMEONE = new RegExp(`\\b${PERSON}(?:s|['’]s?)?\\b|\\b(?:someone|somebody|anyone|another person|other person)\\b|\\b(?:for|give|giving) (?:him|her|them)\\b|\\b(?:bring|take|bringing|taking) (?:him|her)\\b|\\b(?:his|hers|theirs)\\b|\\bnot (?:mine|my own|for me)\\b|\\bon behalf\\b`, "i");
/** "For Sarah" is a person too. After "for" the traveller, a length of time, a trip or a complaint may come; anything else may be somebody. */
const RECEIVER = /\bfor (?!(?:(?:a|an|the|my|our|this|that|about|around|up|to|just|only|own|bad|severe|chronic|mild|upcoming|short|long|whole|entire) )*(?:\d|one\b|two\b|three\b|four\b|five\b|six\b|seven\b|eight\b|nine\b|ten\b|half\b|days?\b|weeks?\b|fortnight|months?\b|year|me\b|myself|mine\b|personal|private|own use|use\b|trip|holiday|vacation|visit|stay|journey|flight|travel|work|business|conference|wedding|christmas|easter|summer|winter|pain|back|neck|knee|tooth|dental|head|migraine|cough|cold\b|flu\b|cramps?|period|arthritis|injur|surgery|operation|condition|illness|treatment|medical|health|adhd|anxiety|sleep|insomnia|emergenc|case\b|codeine|co-?codamol|tramadol|morphine|diazepam|medicine|medication|entry|entering|customs|SELF))\S/i;
const unknownReceiver = (text) => new RegExp(RECEIVER.source.replace("SELF", TOWN_NAMES), "i").test(text);
/** Is another person named who may be the one the medicine is for? The rules for personal medicine are about the one who carries it. */
export const forSomeoneElse = (text) => { const left = text.replace(/\b(?:give|giving|to|for)(?: it)? to (?=my|a|our)/gi, "for ").replace(COMPANY, " trip ").replace(/ +/g, " "); return SOMEONE.test(left) || unknownReceiver(left); };

// Beside a personal medicine these say nothing about whose it is or how much more there is.
const OWN = new Set(("me myself mine own personal use private about around exactly total worth supply supplies long lasting course dose doses daily per tablet tablets pill pills capsule capsules medicine medicines medication meds medical painkiller painkillers strong opioid drug "
  + "pain back neck knee tooth toothache dental head headache headaches migraine migraines cough chronic severe surgery operation arthritis injury condition treatment health reasons reason "
  + "tab tabs cap caps hydrochloride phosphate sulfate sulphate adhd sleeping sleep anxiety wk wks mth mths yr yrs ski skiing beach hiking walking camping city "
  + "have has had got ve re d want wanted would like know hi hello hey there how much many what about enter entering entry country customs border hotel train car drive driving bus boat ferry cross crossing business school study month's week's day's "
  + "box pack packet bottle packaging packed container sealed pharmacy pharmacist one two three four five six seven eight nine ten fourteen fifteen twenty thirty fortnight january february march april may june july august september october november december "
  + "christmas easter summer winter spring autumn year new soon later just also too still please currently regular regularly every upcoming short whole entire suitcase bag bags handbag backpack carry-on pocket case").split(" "));
// "My wife and I", "me and my husband": the medicine may belong to both, whatever the verb.
const WHO = `(?:(?:my|our|the|his|her) )?(?:(?:best|old|good) )?${PERSON}`;
const TOGETHER = new RegExp(`\\b(?:i|me|myself),? (?:and|&|plus|\\+) ${WHO}\\b|\\b${WHO},? (?:and|&|plus|\\+) (?:i|me|myself)\\b`);
// "My wife and I are flying to Zurich." is a sentence of its own. What comes after it says who has the medicine.
const OUTING = new RegExp(`\\b(?:${WHO} and i|i and ${WHO}) (?:are |will be |are both )?(?:going|flying|travelling|traveling|visiting|driving|moving|on holiday)[^.;!?\\d]*[.;!?](?= .*\\b(?:i|my|me)\\b)`, "g");
const MADE_OUT = /\b(?:prescribed|given|issued|dispensed|belong|belongs|belonging|written|made out|addressed|sold|supplied) (?:to|for) (?!(?:me|myself|my|the|a|an|this|that|personal|use|pain|back|chronic|severe|take|travel|about|\d|one|two|three|four|five|six|seven|eight|nine|ten|fourteen|twenty|thirty)\b)(\p{L}+)/u;
/** Whoever shares the medicine or has it in their name, read from the whole message before it is split into things. */
export function ownedWith(text, known = new Set()) {
  const typed = lowered(text);
  if (TOGETHER.test(typed.replace(OUTING, " trip. "))) return ["we"];
  // "Prescribed to Jordan" names a patient, whatever else Jordan may be.
  const named = MADE_OUT.exec(typed);
  // "Prescribed, to Switzerland" is this desk's own country. A few countries are first names as well.
  return named && (!known.has(named[1]) || /^(?:jordan|georgia|chad|israel|india|kenya|malta)$/.test(named[1])) ? [named[1]] : [];
}
const lowered = (text) => text.toLowerCase().replace(/[’‘]/g, "'").replace(CARER, " doctor prescribed ");
const CARER = /\b(?:(?:my|the|a) )?(?:gp|doctor|dentist|surgeon|consultant|hospital|pharmacist|pharmacy|clinic) (?:has |have |had )?(?:just )?(?:gave|given|put|prescribed)(?: me)?(?: on)?(?! (?:my|our|her|his|him|us|them|it to)\b)/g;
const OTHERS = new Set(["not", "no", "he", "she", "her", "his", "their", "they", "we", "us", "our", "ours", "both", "unread"]);
/**
 * The words in a request that nobody here knows the meaning of, beside a personal medicine. A yes is only given when there are none:
 * "for Sarah", "to share" and "belongs to Tom" all change the answer, and no list holds every way to say so.
 */
export function unreadWords(text, known) {
  const typed = lowered(text);
  const shared = ownedWith(text, known);
  if (shared.length) return shared;
  const left = typed.replace(COMPANY, " trip ").replace(new RegExp(`\\b(?:to|into|in|from|via|through|entering|enter|visiting|visit|leaving) (?:the )?(?:${TOWN_NAMES})\\b(?!'s)`, "g"), " ");
  if (/\d\s*\+/.test(left)) return ["+"];
  // A name copied from the box, "Acme zolpidem tabs (5 mg)", has a brand in it and no sentence around it.
  const label = !/'s\b|s'|\b(?:i|we|can|is|are|to|for|from|of|my|the|and|bring|take|day|days|weeks?|months?)\b/.test(left);
  const unread = (left.replace(/'s?\b/g, " ").match(/\p{L}[\p{L}-]*/gu) || []).filter((word) => OTHERS.has(word) || !(OWN.has(word) || HARMLESS.has(word) || known.has(word) || word.split("-").every((one) => OWN.has(one) || HARMLESS.has(one) || known.has(one))));
  return label && unread.length === 1 ? [] : unread;
}

/** Words that say there is more than the amount beside them. */
const MANY_MORE = /\b(?:thousand|grand|hundred|hundreds|dozens?|couple|pairs?|few|several|many|multiple|lots|cartons|sleeves|cases|crates|packs of|packets of|boxes of|bottles of|cans of|spares?|another|extra|additional|more|each|apiece|second|both|double|triple|twice|times)\b/;
const PLACE = /\b(?:suitcases?|backpacks?|rucksacks?|handbags?|purses?|wallets?|pockets?|carry on|cabin bag|hand luggage|hold|checked bag|checked luggage|luggage|bags?)\b/g;
const MONTHS = "january|february|march|april|may|june|july|august|september|october|november|december";

/**
 * Is every number in the text part of an amount that was understood? "3 cartons of 200 cigarettes" leaves a 3 over,
 * and "$6,000 and 6000 in cheques" a second 6000. Then the amount that was read is not all there is, and the desk asks.
 */
function allCounted(text, kinds) {
  const all = amounts(text);
  let left = text;
  for (const { at, end } of [...all].reverse()) left = left.slice(0, at) + " # " + left.slice(end);
  left = left.replace(new RegExp(`\\b\\d{1,2} (?:of )?(?:${MONTHS})\\b(?: 20\\d\\d)?|\\b(?:${MONTHS}) \\d{1,2}\\b(?: 20\\d\\d)?|\\b20[2-9]\\d\\b`, "g"), " ")
    .replace(/\b(?:i am|i m|aged?|he is|she is) \d{1,2}\b|\b\d{1,2} years? old\b/g, " ").replace(/\btylenol \d\b|\b(?:co codamol|solpadeine|panadeine) (?:forte )?\d+(?: \d+)?\b/g, " ").replace(/\b\d+(?:\.\d+)? (?:mah|v|volts?|degrees|c|kg)\b/g, " ").replace(/\b(?:no )?(?:more|less|fewer) than\b|\bor (?:more|less|fewer)\b|\bat most\b/g, " ");
  // "Three 1-litre bottles" is multiplied out where the volume is read.
  if (kinds.has("ml") || kinds.has("spirits") || kinds.has("wine") || kinds.has("drink")) left = left.replace(/\b\d+ (?:# )?(?:\p{L}+ )?(?:bottles?|cans?)\b/u, " ").replace(/\beach\b/, " ");
  else if (all.some(({ kind, low, high }) => kind === "pack" && !kinds.has("pack") && (low > 1 || high > 1))) return false;
  if (kinds.has("wh")) return true;
  if (/\d/.test(left) || MANY_MORE.test(left)) return false;
  // "20 days of codeine and 15 days for emergencies": every length of time is a supply, unless it is clearly the trip.
  if (kinds.has("days")) {
    const supplies = all.filter(({ kind, at, end }) => {
      if (kind !== "days") return false;
      const [before, after] = [text.slice(0, at).trim().split(" ").slice(-4).join(" "), text.slice(end).trim()];
      return !(TRIP_AFTER.test(after) || TRIP_BEFORE.test(before) || /^(?:later|ago|from now)\b/.test(after));
    });
    if (supplies.length > 1) return false;
    // Whatever is joined on after the supply has to be something that adds no medicine, such as a letter.
    // "And a box", "with some for my wife" and "with a little buffer" do add some, and nobody said how much.
    if (supplies.length) {
      // "I have a box plus 30 days of codeine": the same goes for what is named before the supply.
      const lead = /^(.*?) (?:and|plus|also|as well as|on top of|on top|in addition to|besides|alongside)(?: (?:a|an|my|another|about|around))*$/.exec(text.slice(0, supplies[0].at).trimEnd());
      if (lead && /\b(?:box|boxes|packs?|packets?|strips?|blisters?|sleeves?|sheets?|bottles?|tins?|jars?|pots?|handful|bunch|stash|left ?over|whatever|some more|another|refills?|leftovers?|spares?|extras?|backups?|(?:some|few|couple(?: of)?|loose|extra|spare|more|other|old|\d+) (?:\S+ )?(?:tablets?|pills?|capsules?|ones))\b/.test(lead[1])) return false;
      if (lead && /^ ?(?:(?:worth|supply|supplies) )?of \p{L}/u.test(text.slice(supplies[0].end)) && !addsNothing(lead[1].replace(/\b(?:some|got|have|ve|has|packed|packing)\b/g, (word) => (word === "some" ? word : " ")).replace(/ +/g, " "))) return false;
      const rest = text.slice(supplies[0].end).replace(/\b(?:the|its|their) original (?:box|boxes|packs?|packets?|bottles?|packaging)\b/g, "the label").replace(/\b(?:in|inside) (?:(?:a|an|the|its|their|my|1|original|sealed|labelled|pharmacy) )*(?:box|boxes|packs?|packets?|strips?|bottles?|packaging)\b/g, " ").replace(/\b(?:just )?in case\b/g, " ");
      if (/\b(?:some|few|couple|bit|little|buffer|backups?|back up|reserves?|leftovers?|remaining|rest|blisters?|top up|emergenc(?:y|ies)|delays?|refills?|same|left|old|opened|loose|half|others?|last|second|separate)\b/.test(rest) || /\b(?:buffer|backups?|back up|reserves?|leftovers?)\b/.test(text)) return false;
      for (const [, joined] of rest.matchAll(/ (?:and|plus|also|with|as well as|on top of|on top|in addition to|besides|alongside|because) (.*?)(?= (?:and|plus|also|with|as well as|on top of|on top|in addition to|besides|alongside|because) |$)/g))
        if (/\b(?:box|boxes|packs?|packets?|strips?|bottles?|tablets|pills|capsules)\b/.test(joined.replace(/\b\d+ (?:days?|weeks?|months?)\b.*/, " "))
          || !addsNothing(joined)) return false;
    }
  }
  // "20 days in my carry-on and 20 days in my suitcase"
  const places = new Set([...text.matchAll(PLACE)].map(([place]) => place));
  return !(places.size > 1 && all.filter(({ kind }) => kinds.has(kind)).length > 1);
}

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
  have = have.filter(({ kind }) => kinds.has(kind));
  // "$6,000 in cash and $6,000 in cheques" is twice as much, so the same amount said twice settles nothing.
  if (have.some((one, i) => !["days", "wh", "percent"].includes(one.kind) && have.findIndex((other) => same(one, other)) !== i)) return null;
  have = have.filter((one, i, all) => all.findIndex((other) => same(one, other)) === i);
  if (!have.length) return null;
  if (!allCounted(text, new Set([...kinds, ...held(text, even(ask)).filter(({ kind }) => ROUGHLY[kind] && kinds.has("usd")).map(({ kind }) => kind)]))) return null;
  // "Another 20-day supply", "two 20-day supplies" and "5,000 dollars each" are more than the number says.
  if (/\b(another|twice|double|extra|additional|second)\b/.test(text) || /\b\d+ \d+ (day|week|month)/.test(text) || (/\beach\b/.test(text) && !have.some(({ kind }) => ["ml", "spirits", "wine", "drink"].includes(kind)))) return null;
  // "Two envelopes of $6,000" is more than one of them says.
  if (have.some(({ kind }) => CURRENCIES.has(kind)) && /\b(?:[2-9]|\d\d) (?:\p{L}+ )?(?:envelopes?|bundles?|stacks?|wads?|lots|times|x|wallets?|bags?|people|persons?|of us)\b|\b(?:both|per person|we each|apiece)\b/u.test(text)) return null;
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

/** The capacity as a desk has to hear it. A range stays a range, so that the desk asks when a limit lies inside it. */
export function wattWords(text) {
  const all = held(even(text), "").filter(({ kind }) => kind === "wh");
  if (!all.length) return "";
  if (all.every(({ low, high }) => low === high)) return `${Math.max(...all.map(({ low }) => low))} Wh`;
  if (all.length > 1) return "";
  const [{ low, high, openLow, openHigh }] = all;
  if (low === -Infinity) return `${openHigh ? "under" : "up to"} ${high} Wh`;
  if (high === Infinity) return `${openLow ? "over" : "at least"} ${low} Wh`;
  return openLow ? `more than ${low} and up to ${high} Wh` : `${low} to ${high} Wh`;
}

/** Words that say "and more of the same", words that point back at things already counted, and what a number can count instead. */
const FURTHER = /^(?:more|extra|extras|spare|spares|other|others|additional|ones)$/;
const BACK = /^(?:the|my|our|these|those|all|both|them)$/;
const JOINS = /^(?:and|plus|also)$/;
const ENDS = /^(?:and|plus|also|with|for|to|in|on|from|at|is|are)$/;
const ELSE = /^(?:days?|nights?|weeks?|months?|years?|hours?|people|persons?|adults?|children|kids|flights?|stops?|countries|percent|usd|eur|gbp|ml|cl|l|mg|g|kg|cm|january|february|march|april|may|june|july|august|september|october|november|december)$/;

/**
 * How many of a thing a text names: "three power banks" is 3, and "2 power banks + 1 portable charger" is 3 as well.
 * :param names: Everything the thing is called.
 */
export function howMany(text, names) {
  // A capacity can sit between the count and the item, as in “three 74 Wh power banks”.
  let say = even(String(text).replace(/(?<=\s)[+&](?=\s)/g, " plus ").replace(/\bx(?=\d)/gi, "x ")).replace(/\b\d+(?:\.\d+)?(?: (?:to|or|and) \d+(?:\.\d+)?)? ?(?:wh|watt hours?|mah|volts?|v)\b */g, "");
  for (const name of names.map((one) => even(one).trim()).sort((a, b) => b.length - a.length)) say = say.replace(new RegExp(`\\b${name.replace(/y$/, "(?:y|ies)")}(s?)\\b`, "g"), (whole) => (/s$/.test(whole) ? "§§" : "§"));
  const words = say.trim().split(/ +/);
  if (!say.includes("§")) return 0;
  const many = say.includes("§§");
  const thing = (word) => word === "§" || word === "§§";
  const used = new Set();
  let sum = 0, further = 0, counted = false;
  // A number over 20 on its own is what is left of a size, not a count.
  const back = [], loose = [];
  words.forEach((word, i) => {
    const before = words[i - 1] || "", next = words[i + 1];
    if (used.has(i)) return;
    const figure = /^\d{1,2}$/.test(word);
    if (!figure && !/^(?:a|an|another|my|one)$/.test(word)) return;
    const n = figure ? Number(word) : 1;
    if (figure && (ELSE.test(next || "") || ELSE.test(before) || (/^(?:on|at)$/.test(before) && !/^(?:in|with|for)$/.test(next || "")))) return;
    if (figure && /^(?:x|times)$/.test(before) && thing(words[i - 2] || "")) { used.add(i - 2); sum += n; return; }
    // The thing it counts stands within a few words, and nothing else begins before it.
    let at = i + 1;
    while (at < words.length && at < i + 8 && !thing(words[at]) && !ENDS.test(words[at]) && !ELSE.test(words[at]) && !/^\d/.test(words[at])) at += 1;
    if (thing(words[at] || "") && !used.has(at)) {
      used.add(at);
      if (figure) counted = true;
      if (figure && BACK.test(before) && !JOINS.test(words[i - 2] || "") && sum) back.push(n);
      else if (figure || word === "another" || !sum || JOINS.test(before)) sum += n;
      return;
    }
    if (word === "another" && (!next || next === "1" || FURTHER.test(next) || ENDS.test(next))) { further += 1; if (next === "1") used.add(i + 1); return; }
    const after = words[i + 2];
    if (FURTHER.test(next || "")) { if (!after || after === "1" || SAYS_NOTHING.has(after) || FURTHER.test(after)) further += n; return; }
    if (figure && n <= 20 && (!next || SAYS_NOTHING.has(next))) loose.push({ n, joined: JOINS.test(before) });
  });
  // "2 power banks, 1 for me and 1 for my son" splits up the two. "2 for me and 1 for my son" adds one.
  const parts = loose.reduce((all, { n }) => all + n, 0);
  // "Power banks: 2 in my carry-on and 1 in my bag" says how many only in its parts.
  const total = Math.max(sum, 1, counted ? 0 : parts);
  const added = parts === total ? 0 : loose.filter(({ joined }) => joined).reduce((all, { n }) => all + n, 0);
  const place = ["third", "fourth", "fifth", "sixth"].findIndex((word) => new RegExp(`\\b${word} (?:\\p{L}+ )?(?:§|1\\b)`, "u").test(say)) + 1;
  const about = many && /(?<!how )\b(?:several|few|many|multiple|dozens?|lots|loads|bunch)\b/.test(say) ? 3 : 0;
  const all = Math.max(total + further + added, about, place && place + 2, ...back, ...(many ? loose.map(({ n }) => n) : []));
  // Nobody said a number: then none is made up.
  return all > 1 || counted ? all : 0;
}

/** A range outside the stated capacity drops the note. A limit only changes the verdict when exceeded. */
export function changeFor(change, item, told, said = []) {
  const { over, more, range } = change;
  // What was typed and the answer that was picked are read apart. Joined, two sizes can read as one unclear one.
  const sizes = [told, ...said];
  // A temporary approval note only applies to the stated capacity band.
  if (range) {
    const some = sizes.flatMap((text) => held(even(text), "")).filter(({ kind }) => kind === "wh");
    if (!some.some(({ low, high }) => high > range.above && low <= range.through)) return null;
  }
  const hit = change.verdict ? change : over && sizes.some((text) => wattHours(text) > over.wh) ? over : more && howMany(told, [item.name, ...item.aliases]) > more.than ? more : null;
  return hit ? { ...change, verdict: hit.verdict, label: hit.label } : change;
}
