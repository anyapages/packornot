// One question, one answer: does this passport need a visa for this trip on this day?
// Plain functions, no network. The caller loads the JSON files.
// If anything is unknown, unclear or out of date, the answer is "ask_first".

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isDay = d => typeof d === "string" && DAY.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
const over = (rule, day) => Boolean(rule.until) && day > rule.until;

// rules: the destination file. book: {schengen, passports}, the two files every destination can need.
export function answer(rules, passport, day, {schengen: shared, passports} = {}) {
  const ask = why => ({answer: "ask_first", why, apply: rules.apply ?? shared?.apply});
  if (!isDay(day)) return ask("no day");
  if (rules.uses && !shared) return ask("shared rules missing");
  if (rules.home?.includes(passport)) return ask("own country");

  for (const file of rules.uses ? [rules, shared] : [rules]) {
    const group = file.groups.find(g => g.passports.includes(passport));
    if (!group) continue;
    if (over(group, day)) return {...ask("ended"), endedOn: group.until, source: file.sources[group.source]};
    const {passports: _, wordsFor, ...rest} = group;
    return {...rest, words: wordsFor?.[passport] ?? group.words, source: file.sources[group.source], apply: rules.apply ?? file.apply};
  }

  // A passport we have never heard of never gets the "everyone else" line.
  const last = rules.everyoneElse;
  if (!last || last.answer === "ask_first" || !Object.hasOwn(passports?.passports ?? {}, passport)) return ask("not listed");
  return {...last, source: rules.sources[last.source], apply: rules.apply};
}

// Extra facts for this passport on this day: other visas that help, airport transit, ended schemes.
export function notes(rules, passport, day, book = {}) {
  const shared = book.schengen;
  const own = answer(rules, passport, day, book).answer;
  const fits = n => n.passports === "all" || n.passports === own || (Array.isArray(n.passports) && n.passports.includes(passport));
  const pick = key => (rules.uses ? [rules, shared] : [rules])
    .flatMap(f => (f?.[key] ?? []).map(n => ({...n, source: f.sources[n.source]})))
    .filter(n => fits(n) && isDay(day) && !over(n, day))
    .map(({passports: _, ...n}) => n);
  return {exceptions: pick("exceptions"), transit: pick("transit"), suspended: pick("suspended")};
}

// First and last ordinary day to hand in a Schengen application, from the Visa Code.
export function applyDates(arrival, {earliestMonths, latestDays}) {
  if (!isDay(arrival)) return null;
  const [y, m, d] = arrival.split("-").map(Number);
  const lastOfMonth = new Date(Date.UTC(y, m - earliestMonths, 0)).getUTCDate();
  const first = new Date(Date.UTC(y, m - 1 - earliestMonths, Math.min(d, lastOfMonth)));
  const last = new Date(Date.UTC(y, m - 1, d - latestDays));
  return {earliest: first.toISOString().slice(0, 10), latest: last.toISOString().slice(0, 10)};
}
