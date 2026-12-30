// Shared by the desk and the on-device passport lookup.
export const ENTRY_LABELS = { visa: "Visa needed", free: "No visa for a short visit", online: "Online permission needed", ask: "Not confirmed, so ask", again: "Check again before you fly" };

export function entryFor(RULES) {
  const book = () => RULES.entry || {};
  /** The day it is in this country now. A rule that ends on 31 December ends when that day is over there. */
  const dayThere = (now) => new Intl.DateTimeFormat("en-CA", { timeZone: RULES.airport.timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

  /** The rule for a passport, and every sentence that goes with it: [name for the live check, part]. */
  function ruleFor({ passport, visit }, now) {
    const { rules = {}, passports = {}, parts = {}, exceptions = [], window, tip } = book();
    const key = visit === "enter" && passport !== RULES.code ? passports[passport] : "";
    const rule = rules[key];
    // A rule with a last day is no rule after that day.
    if (!rule || rule.until < dayThere(now)) return rule ? { ended: rule.until } : null;
    const part = (name) => (name ? [`entry-part:${name}`, parts[name]] : null);
    // Some pages have one sentence for each passport.
    const own = rule.wordsFor?.[passport];
    const visa = rule.verdict === "visa" || rule.otherwise === "visa";
    return {
      rule: own ? { ...rule, words: own } : rule, name: own ? `entry:${key}:${passport}` : `entry:${key}`, condition: part(rule.condition), planned: part(rule.planned), more: (rule.more || []).map(part), window: visa ? part(window) : null, tip: visa ? part(tip) : null,
      exceptions: exceptions.filter((one) => !(one.until < dayThere(now)) && (one.kind ? one.kind === rule.verdict : one.passports.includes(passport))).map((one) => ({ ...one, part: part(one.part) })),
    };
  }

  /** The official pages an answer about this passport rests on. */
  function entryPages(asked, now = Date.now()) {
    const found = asked.passport ? ruleFor(asked, now) : null;
    if (!found?.rule) return [];
    return [...new Set([found.rule, ...[found.condition, found.planned, found.window, found.tip, ...found.more, ...found.exceptions.map(({ part }) => part)].filter(Boolean).map(([, part]) => part)].map(({ source }) => source))];
  }

  const longDay = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  /** "up to 90 days in any 180 days", or nothing when the page sets no number. */
  const longest = ({ days, months, per }) => (days ? `up to ${days} days${per ? ` in any ${per} days` : ""}` : months ? `up to ${months} ${months === 1 ? "month" : "months"}` : "");
  /** What it means that a passport is not on a list, for the two kinds of list. */
  const READING = { free: "Passports on that list need a visa. Yours is not on it. Check with them before you fly.", visa: "Yours is not on it, so expect to need a visa. Check with them before you fly." };

  function labelOf(rule) {
    // The passport is not on a list. That is our reading of the list, and no sentence of the authority.
    if (rule.list) return `Not on ${RULES.country}'s ${rule.list}`;
    const label = [ENTRY_LABELS[rule.verdict], ...(rule.verdict === "free" ? [longest(rule)] : []), ...(rule.possible ? [`possible ${rule.possible}`] : [])].filter(Boolean).join(", ");
    return [label, ...(rule.until ? [`until ${longDay(rule.until)}`] : []), ...(rule.onlyIf ? ["on one condition"] : [])].join(", ");
  }

  /**
   * :param doubt: Why a sentence may not be shown now, or nothing. From rules-desk.js.
   * :param cite: The name and address of a source. From rules-desk.js.
   */
  function entryAnswer({ passport, home, visit }, checks, { doubt, cite, now }) {
    const base = { passport, home, country: RULES.country };
    const { apply, online, centres, otherNote } = book();
    const ask = (note) => ({ ...base, verdict: "ask", label: ENTRY_LABELS.ask, note });
    if (visit !== "enter") return ask("This desk holds no rule about visas for changing planes. Ask the airline.");
    if (passport === RULES.code) return ask("This is the country's own passport, and this desk only holds rules for visitors.");
    const found = ruleFor({ passport, visit }, now);
    if (!found?.rule) return { ...ask(found ? "The last official rule we read for this passport has ended." : otherNote || "This desk holds no official sentence about this passport."), ...(found ? { ended: found.ended } : {}), ...(apply ? { apply } : {}) };
    const { rule, name, condition, planned } = found;
    const good = ([key, part]) => !doubt([key], part.source, [part.source], checks, now);
    const show = ([, part]) => { const { source, ...rest } = part; return { ...rest, ...cite(source, part.words, checks) }; };
    const check = checks[rule.source];
    const seen = { ...cite(rule.source), pageDate: check?.pageDate || "", checkedAt: check?.checkedAt || "", live: Boolean(check?.live), age: check?.age ?? null, saved: check?.why || "" };
    const where = { ...(rule.verdict === "online" ? { apply: online || apply } : rule.verdict === "free" && !rule.otherwise && !rule.list ? {} : { apply }), ...(centres && [rule.verdict, rule.otherwise].includes("visa") ? { centres } : {}) };
    // A condition is part of the answer, and so is the page that says a new permission has not begun.
    const why = [[name, rule], condition, planned].filter(Boolean).map(([key, part]) => doubt([key], part.source, [part.source], checks, now)).find(Boolean);
    if (why) return { ...base, ...seen, verdict: "again", label: ENTRY_LABELS.again, note: why, ...where };
    const more = [...(planned ? [planned] : []), ...found.more].filter(good).map(show);
    const exceptions = found.exceptions.filter(({ part }) => good(part)).map(({ holds, effect, until, part }) => ({ title: "An exception the authority names", say: [holds && `If you have this: ${holds}.`, effect === "no_visa" ? "No visa then." : effect, until && `Until ${until}.`].filter(Boolean).join(" "), ...show(part) }));
    const extra = Object.fromEntries(["window", "tip"].filter((key) => found[key] && good(found[key])).map((key) => [key, show(found[key])]));
    const kept = Object.fromEntries(["days", "months", "per", "until", "line", "translation", "note", "onlyIf"].filter((key) => rule[key]).map((key) => [key, rule[key]]));
    return {
      ...base, verdict: rule.verdict, label: labelOf(rule), sha256: cite(rule.source, rule.words, checks).sha256, words: rule.words, ...kept, ...(rule.list ? { basis: READING[rule.verdict] } : {}), ...(rule.name ? { permission: rule.name } : {}), ...(rule.verdict === "online" && longest(rule) ? { stay: longest(rule) } : {}),
      ...(rule.otherwise ? { otherwise: ENTRY_LABELS[rule.otherwise] } : {}), ...(condition ? { condition: show(condition) } : {}), ...seen, ...where, ...extra, ...(more.length + exceptions.length ? { more: [...exceptions, ...more] } : {}),
    };
  }
  return { entryAnswer, entryPages };
}

const OLDEST_CHECK_MS = 30 * 24 * 60 * 60 * 1000;
export function evidenceFor(RULES, HASHES) {
  /** Why a rule may not be shown now: its words are gone, its list changed, or the check is old. */
  function doubt(names, quoted, sources, checks, now) {
    for (const source of sources) {
      const check = checks[source];
      const { name } = RULES.sources[source];
      if (!check?.checkedAt || !Number.isFinite(Date.parse(check.checkedAt))) return `We have no check of ${name}.`;
      if (Date.parse(check.checkedAt) > now) return "The check is dated in the future. Check the date on your device.";
      const dated = reason => {
        const date = new Date(check.checkedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
        return `${reason} Last checked ${date}.`;
      };
      if (check.why || (check.live === false && !RULES.sources[source].manual)) return dated("We couldn’t read the official page.");
      if (now - Date.parse(check.checkedAt) > OLDEST_CHECK_MS) return dated("This check is more than 30 days old.");
      if (!check.same) return dated("The official page has changed.");
      if (quoted === source && names.some(name => !check.found?.includes(name))) return dated("The wording is no longer on the page.");
    }
    return "";
  }

  /**
   * `file` says that the check compares the whole document, not each sentence. `by` names another
   * country when the sentence is its advice, not this country's own words. `airline` says that the
   * sentence is the airlines' rule and no country's law.
   */
  const cite = (source, words, checks) => {
    const { name, url, same, by, airline } = RULES.sources[source];
    return { source: name, url, ...(words ? { sha256: HASHES.get(words), checkedAt: checks[source].checkedAt } : {}), ...(same ? { file: true } : {}), ...(by ? { by } : {}), ...(airline ? { airline: true } : {}) };
  };
  return { doubt, cite };
}
