// Reads entry-rules/: who needs a visa, one file for each desk. Its README explains the format.
// A file puts passports in groups, each group under one sentence of the authority. This turns
// the groups into what a desk looks up: one rule for each passport, and beside it the sentences
// that go with that rule. tests/entry.test.mjs compares every answer with entry-rules/answer.mjs.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const VERDICTS = { visa_needed: "visa", no_visa: "free", online_permission: "online", ask_first: "ask" };
const EFFECTS = { no_visa: "No visa then.", "no_visa for transit only": "Then you may be able to change planes without a visa.", "no_visa, 30 days": "No visa then, for up to 30 days." };
const json = async (file) => JSON.parse(await readFile(file, "utf8"));

/** Every file by its name, without the ending. A folder that is not there holds no rules. */
export async function readEntryFiles(folder) {
  const names = (await readdir(folder).catch(() => [])).filter((name) => name.endsWith(".json"));
  return Object.fromEntries(await Promise.all(names.map(async (name) => [name.slice(0, -5), await json(path.join(folder, name))])));
}

/** A source as the desks know it. The day in "dated" was read by a person, so it is only used while the page is the same. */
function sourceOf({ name, url, dated, readAt, read, same, part, data, manual }) {
  return { name, url, readAt, ...(dated ? { stated: dated } : {}), ...(read ? { read } : {}), ...(same ? { same } : {}), ...(part ? { part } : {}), ...(data ? { data } : {}), ...(manual ? { manual } : {}) };
}

const pick = (from, names) => Object.fromEntries(names.filter((name) => from[name]).map((name) => [name, from[name]]));

/**
 * :param file: One desk's visa file. :param shared: Every file in the folder, for the rules
 * that several desks use and for the list of passports.
 * :returns: { entry, sources } for a desk, with every source renamed so it cannot meet one of the bag's.
 */
export function compileEntry(file, shared = {}) {
  const verdictOf = (answer) => {
    if (!Object.hasOwn(VERDICTS, answer)) throw new Error(`${file.desk}: "${answer}" is no answer. Use ${Object.keys(VERDICTS).join(", ")}.`);
    return VERDICTS[answer];
  };
  const both = file.uses ? shared[file.uses] : null;
  if (file.uses && !both) throw new Error(`${file.desk}: there is no file called ${file.uses}`);
  const taken = new Set(file.home);
  const sources = {};
  const entry = { rules: {}, passports: {}, parts: {}, exceptions: [] };
  const add = (from, prefix) => {
    const called = (key) => `entry_${prefix}${key}`;
    for (const [key, source] of Object.entries(from.sources)) sources[called(key)] = sourceOf(source);
    const part = (name, { source, ...rest }) => {
      const key = `${prefix}${name}`.replace(/[^a-z0-9]+/gi, "_");
      entry.parts[key] = { source: called(source), ...pick(rest, ["words", "translation", "title", "months", "days"]) };
      return key;
    };
    // The sentences that belong to every answer of one kind.
    const beside = { visa: [], free: [], online: [], ask: [] };
    const each = (list, name, title, kinds) => (list || []).forEach((one, at) => { const key = part(`${name}_${at}`, { title, ...one }); for (const kind of one.for?.map(verdictOf) || kinds) beside[kind].push(key); });
    const all = ["visa", "free", "online"];
    each(from.before, "before", "Before you fly", all);
    each(from.passportValidity, "valid", "What the passport needs", all);
    each(from.changes && [from.changes], "changes", "The list can change", all);
    const { source: at, articles: [first, ...rest] = [], earliestMonths, latestDays } = from.applyTimes || {};
    if (first) entry.window = part("window", { source: at, words: first.words, months: earliestMonths, days: latestDays });
    each(rest.map(({ words }) => ({ source: at, words })), "time", "How long it takes", ["visa"]);
    const apply = from.apply || {};
    if (apply.earliestMonths || apply.latestDays) entry.window = part("window", { source: apply.source, words: apply.words, months: apply.earliestMonths, days: apply.latestDays });
    if (from.slots) entry.tip = part("tip", from.slots);
    // A planned permission that has not begun. "No visa" stands only while its page says so.
    const planned = from.etias && !from.etias.inOperation ? part("planned", { title: "Not needed yet", ...from.etias }) : "";
    const here = new Set();
    const rule = (group, at) => {
      const verdict = verdictOf(group.answer);
      const key = `${prefix}${verdict}_${at}`;
      const most = group.most ? `No more than ${group.most} days in any ${group.per} days.` : "";
      const possible = group.online ? "online" : group.onArrival ? "on arrival" : "";
      const more = [
        ...(group.stayWords ? [part(`${key}_stay`, { title: "How long you can stay", source: group.stayFrom || group.source, words: group.stayWords })] : []),
        ...(possible === "on arrival" && group.onArrival !== group.words ? [part(`${key}_arrival`, { title: "On arrival", source: group.source, words: group.onArrival })] : []),
        ...(group.also ? [part(`${key}_also`, { title: "It also says", ...group.also })] : []),
        ...beside[verdict],
      ];
      const note = [group.note, group.daysNote, most, group.unless && `Unless: ${group.unless}`].filter(Boolean).join(" ");
      entry.rules[key] = {
        verdict, source: called(group.source), ...pick(group, ["words", "wordsFor", "translation", "days", "months", "until", "name", "onlyIf", "line", "list"]),
        ...(group.per && !group.most ? { per: group.per } : {}), ...(possible ? { possible } : {}), ...(note ? { note } : {}),
        ...(group.otherwise ? { otherwise: verdictOf(group.otherwise) } : {}),
        ...(group.onlyIfWords ? { condition: part(`${key}_if`, { source: group.onlyIfFrom || group.source, words: group.onlyIfWords }) } : {}),
        ...(planned && verdict === "free" ? { planned } : {}), ...(more.length ? { more } : {}),
      };
      return key;
    };
    from.groups.forEach((group, at) => {
      const key = rule(group, at);
      for (const passport of group.passports) {
        if (here.has(passport) || (from === file && taken.has(passport))) throw new Error(`${file.desk}: passport ${passport} is in two groups, or is its own`);
        here.add(passport);
        if (!taken.has(passport)) entry.passports[passport] = key;
      }
    });
    for (const passport of here) taken.add(passport);
    const last = from.everyoneElse;
    if (last?.answer === "ask_first") { if (last.note) entry.otherNote = last.note; } else if (last) {
      // Only passports that exist. A code nobody knows never gets this answer.
      entry.other = rule(last, from.groups.length);
      for (const passport of Object.keys(shared.passports?.passports || {})) if (!taken.has(passport)) entry.passports[passport] = entry.other;
    }
    (from.exceptions || []).forEach((one, at) => {
      const kind = Object.hasOwn(VERDICTS, one.passports) ? { kind: VERDICTS[one.passports] } : { passports: one.passports };
      entry.exceptions.push({ part: part(`except_${at}`, one), effect: EFFECTS[one.effect] || one.effect, ...pick(one, ["holds", "until"]), ...kind });
    });
  };
  add(file, "");
  if (both) add(both, "eu_");
  const apply = file.apply || both?.apply;
  if (apply) Object.assign(entry, { apply: { name: apply.name, url: apply.url } }, pick(apply, ["online", "centres"]));
  if (!entry.exceptions.length) delete entry.exceptions;
  // A page that only the sentences left out here come from is not opened.
  const used = new Set([...Object.values(entry.rules), ...Object.values(entry.parts)].map(({ source }) => source));
  return { entry, sources: Object.fromEntries(Object.entries(sources).filter(([key]) => used.has(key))) };
}
