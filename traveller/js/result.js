// The result as one page: the route, each thing, the official sentences, both dates and what
// to carry. The page beside the scene and the saved page are both made here.
import { airportButton } from "./airport.js";
import { freshness, quote, RANK, source, verdict, whole } from "./answers.js";
import { node } from "./dom.js";
import { ITEMS, placeOf, the } from "./trip.js";
import { asOf } from "./when.js";
import { day, daysBefore, today } from "./words.js";

const NAMES = new Map(ITEMS.map(({ id, name }) => [id, name]));
const SHORT = new Map(ITEMS.map(({ id, short }) => [id, short]));

const find = (answer, id) => answer?.answers.find((item) => item.item === id);

function worst(stops, id) {
  return stops.map(({ answer }) => find(answer, id)).filter(Boolean).sort((a, b) => RANK.indexOf(a.verdict) - RANK.indexOf(b.verdict))[0];
}

function titleOf(stops, items) {
  const gaps = stops.some(({ answer }) => items.some((id) => !find(answer, id)));
  const all = items.length;
  // One thing and one country: the desk's own answer is the clearest title.
  const only = all === 1 && stops.length === 1 && worst(stops, items[0]);
  if (only) return `${SHORT.get(items[0])} to ${the(stops[0].desk)}: ${only.label[0].toLowerCase()}${only.label.slice(1)}`;
  const count = (kind) => items.filter((id) => worst(stops, id)?.verdict === kind).length;
  for (const [kind, one, many] of [["no", "is not allowed", "are not allowed"], ["again", "must be checked again", "must be checked again"], ["permission", "needs permission first", "need permission first"], ["papers", "needs papers", "need papers"], ["asks", "depends on a question", "depend on a question"], ["ask", "is not confirmed", "are not confirmed"]]) {
    const n = count(kind);
    // A ban is said first. Anything milder waits until every desk has answered about everything.
    if (!n && kind === "no" && gaps) return "Part of the answer is missing";
    if (n) return all === 1 ? `${SHORT.get(items[0])} ${one}` : `${n} of your ${all} ${n === 1 ? one : many}`;
  }
  return "No ban found on this route";
}

/** The page's own sentence, in the country's own language as well when that page has one. */
export function sentences(part, open = false) {
  const box = node("details", undefined, "said");
  box.open = open;
  box.append(node("summary", "Official sentence"));
  for (const said of [part.local, part].filter(Boolean)) box.append(...(said.words ? quote(said) : [node("p", "We could not confirm this sentence just now. Read the page.")]), source(said));
  box.append(...airportButton(part.name ? `What does the authority require for ${part.name}?` : "What does the authority require?", [part]));
  return box;
}

/** The same sentence once, with everything in the bag it is about. */
function together(answers, pick) {
  const groups = new Map();
  for (const answer of answers) for (const part of [pick(answer)].flat().filter(Boolean)) {
    const key = `${part.name}${part.url}${part.words}`;
    if (!groups.has(key)) groups.set(key, { part, names: [] });
    groups.get(key).names.push(NAMES.get(answer.item));
  }
  return [...groups.values()];
}

function entry(title, names, part, open) {
  const box = node("div", undefined, "step");
  box.append(node("strong", title), node("p", names.join(", ")), sentences(part, open));
  return box;
}

/** When to ask for a permission. The day is counted from the flight date and the number on the page. */
function askBy(stops, flight, open) {
  const list = stops.flatMap(({ desk, answer }) => together(answer?.answers || [], (item) => item.verdict === "permission" && item.apply).map(({ part, names }) => {
    const place = placeOf(desk);
    if (!part.days) return entry(`${place}: before you fly. The page gives no number of days.`, names, part, open);
    if (!flight) return entry(`${place}: at least ${part.days} days before you fly`, names, part, open);
    const last = daysBefore(flight, part.days);
    return entry(last < today() ? `${place}: the last day was ${day(last)}. Ask the authority before you pack it.` : `${place}: ${day(last)}`, names, part, open);
  }));
  return list.length ? [node("h3", flight ? "Ask for it by" : "Ask for it in time"), ...list] : [];
}

/** One list for each country, to show at a customs desk. */
function bring(stops, open) {
  return stops.flatMap(({ desk, answer }) => {
    const list = together(answer?.answers || [], (item) => item.papers);
    return list.length ? [node("h3", `Bring this to ${the(desk)}`), ...list.map(({ part, names }) => entry(part.name, names, part, open))] : [];
  });
}

/** Stranded for a night: the way out of the airport is through immigration. */
function stranded({ desk, answer }, open) {
  const list = node("ol", undefined, "todo");
  list.append(node("li", "Stay in the airport if you can. Ask the airline or the transfer desk before you pass immigration."));
  for (const { part, names } of together(answer?.answers || [], (item) => item.goingIn)) {
    if (!part.advice) continue;
    const line = node("li", `${names.join(", ")}: ${part.advice}`);
    line.append(sentences(part, open));
    list.append(line);
  }
  const banned = (answer?.answers || []).filter((item) => item.verdict === "no");
  for (const { item, label } of banned) list.append(node("li", `${SHORT.get(item)}: ${label}. Show it to an officer before you walk through.`));
  const waits = Math.max(0, ...(answer?.answers || []).map(({ apply }) => apply?.days || 0));
  if (waits) list.append(node("li", `A permission takes time. ${the(desk)[0].toUpperCase()}${the(desk).slice(1)} wants to be asked ${waits} days ahead.`));
  list.append(node("li", "If you go in with any of this, tell a customs officer before you walk through."));
  return [node("p", "A hotel in the city means going through immigration. Then the rules for entering apply."), node("h3", "What to do"), list, node("p", "The advice is ours. The sentences are official.", "note")];
}

/** How many things get another answer than before. */
export const changes = (stop, before) => (stop.answer?.answers || []).filter((item) => find(before?.[stop.desk], item.item) && find(before[stop.desk], item.item).verdict !== item.verdict).length;

/**
 * :param trip: { items, legs, stops: [{ desk, visit, answer }], day, cancelled }. `legs` is the route in words,
 * `day` the flight date, `on` the day whose rules count, and `cancelled` says how many answers changed when the first stop became a night.
 * :param options.before: Earlier answers by desk, to mark what changed. :param options.open: Show every sentence at once.
 */
export function resultOf({ items: packed, legs, stops: heard, day: flight = "", on = flight, cancelled = null }, { before = null, open = false } = {}) {
  const stops = heard.map((stop) => (stop.answer ? { ...stop, answer: { ...stop.answer, answers: stop.answer.answers.map((answer) => asOf(answer, on || today())) } } : stop));
  const rank = (id) => RANK.indexOf(worst(stops, id)?.verdict ?? "ask");
  const items = [...packed].sort((a, b) => rank(a) - rank(b));
  const table = node("div", undefined, "route");
  for (const id of items) {
    const line = node("details");
    line.open = open;
    const head = node("summary");
    head.append(node("strong", NAMES.get(id)));
    for (const { desk, answer } of stops) {
      const item = find(answer, id);
      const cell = node("span", undefined, "cell");
      cell.append(node("span", placeOf(desk), "place"), verdict(item));
      if (item?.verdict === "again" && item.note) cell.append(node("span", item.note, "note"));
      const was = find(before?.[desk], id);
      if (was && item && was.verdict !== item.verdict) cell.append(node("em", "changed"));
      head.append(cell);
    }
    line.append(head);
    for (const { desk, answer } of stops) {
      const item = find(answer, id);
      line.append(node("h3", placeOf(desk)), ...(item ? whole(item, answer.contact, on, placeOf(desk), answer.visit === "transit") : [node("p", "This desk gave no answer. Ask the embassy.")]));
    }
    table.append(line);
  }
  const only = items.length === 1 && stops.length === 1 && find(stops[0].answer, items[0]);
  // A desk that said nothing at all is named first. Silence is never read as a yes.
  const silent = stops.filter(({ answer }) => !answer?.answers?.length);
  const quiet = silent.map(({ desk, asked }) => node("p", `${the(desk)[0].toUpperCase()}${the(desk).slice(1)} ${asked === false ? "was not asked" : "did not answer"}. That does not mean anything is allowed there. Try again, or ask its embassy.`, "silent"));
  // One thing and one country need no table: the title has the answer, so its sentence comes next.
  const parts = [...quiet, ...(only ? whole(only, stops[0].answer.contact, on) : [freshness(stops.map((stop) => ({ ...stop, place: placeOf(stop.desk) }))), node("p", legs), table])];

  // Nobody can ask weeks ahead for a night they did not plan, so that stop has its own steps.
  const planned = cancelled ? stops.slice(1) : stops;
  if (cancelled) parts.splice(quiet.length + 1, 0, ...stranded(stops[0], open));
  parts.push(...askBy(planned, flight, open), ...bring(planned, open));
  const arrests = stops.filter(({ answer }) => answer?.arrests?.words);
  if (arrests.length) {
    parts.push(node("h3", "Could you really be arrested?"));
    for (const { answer } of arrests) parts.push(...(answer.arrests.note ? [node("p", answer.arrests.note)] : []), ...quote(answer.arrests), source(answer.arrests), ...airportButton("What are the penalties?", [answer.arrests]));
  }
  const title = cancelled ? `Flight cancelled: ${cancelled.changes || "no"} ${cancelled.changes === 1 ? "answer changes" : "answers change"}` : titleOf(stops, items);
  return { title, verdicts: items.map((id) => ({ ...worst(cancelled ? stops.slice(0, 1) : stops, id), item: id })).filter((answer) => answer.verdict), parts };
}

export const CARE = "Do not stop a medicine because of this page. Ask your pharmacist, and check with the embassy before you fly.";
