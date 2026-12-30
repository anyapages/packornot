// The answer to "do I need a visa?", as one card above the bag. The desk's own code picked it.
// This page never says that somebody can go in, and it cannot see appointment slots.
import { airportButton } from "./airport.js";
import { dates, link, quote, source } from "./answers.js";
import { button, node } from "./dom.js";
import { sentences } from "./result.js";
import { placeOf, trip } from "./trip.js";
import { day, daysBefore, monthsBefore, today } from "./words.js";

const names = new Map();
export const nameCountries = (countries) => { for (const { id, name } of countries) names.set(id, name); };
export const countryName = (code) => names.get(code) || code;

/** What the two-letter codes in a request mean. The desk is sent the codes alone. */
export const codesIn = ({ passport, home }) => [...new Set([passport, home])].filter(Boolean).map((code) => `${code} is ${countryName(code)}`).join(", ");

/**
 * When to apply, counted on this device from the day of arrival and the numbers in the rule.
 * Some countries only say one of the two.
 */
export function applyBetween(arrival, { months, days }, now = today()) {
  const [first, last] = [months ? monthsBefore(arrival, months) : "", days ? daysBefore(arrival, days) : ""];
  if (last && last < now) return `The last day to apply was ${day(last)}. Ask the visa office before you book anything.`;
  return [first > now ? `You can apply from ${day(first)}.` : first ? "You can apply now." : "", ...(last ? [`The last day is ${day(last)}.`] : [])].filter(Boolean).join(" ");
}

function dayField(says) {
  const label = node("label", "Day you arrive");
  const date = Object.assign(node("input"), { type: "date", name: "arrival", min: today(), value: trip.day, autocomplete: "off" });
  const line = node("p");
  line.setAttribute("role", "status");
  const count = () => { trip.day = date.value; line.textContent = says(date.value); };
  date.addEventListener("change", count);
  label.append(date);
  count();
  return [label, line];
}

function whenToApply(rule) {
  const box = node("div", undefined, "step");
  const span = [rule.months && `Apply ${rule.months} months before you arrive at the earliest`, rule.days && `${rule.days} days before at the latest`].filter(Boolean).join(", and ");
  box.append(node("h3", "When to apply"), ...dayField((date) => (date ? applyBetween(date, rule) : `${span[0].toUpperCase()}${span.slice(1)}. The date stays on this device.`)), sentences(rule));
  return box;
}

/** What to ask, in one piece, for a form, an e-mail or the phone. It is put together on this device. */
function question(desk, { passport, home }) {
  const words = `Does an ordinary passport from ${countryName(passport)} need a visa for a short tourist visit to ${placeOf(desk)}?${home ? ` I live in ${countryName(home)}.` : ""} If so, where do I apply, and how long before the trip?`;
  const box = node("div", undefined, "step");
  const copy = button("", "copy", async () => {
    await navigator.clipboard.writeText(words);
    copy.ariaLabel = "Copied";
    copy.dataset.done = "";
  });
  copy.ariaLabel = "Copy the question";
  copy.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="sheets" d="M9 9h11v11H9zM15 9V4H4v11h5"/><path class="tick" d="M5 13l4 4L19 7"/></svg>';
  const line = node("div", undefined, "question");
  line.append(node("p", words), copy);
  box.append(node("h3", "What to ask"), line);
  return box;
}

const fold = (title, parts) => {
  const box = node("details", undefined, "said");
  box.append(node("summary", title), ...parts);
  return box;
};

function wayTo(text, page) {
  const line = node("p", undefined, "apply");
  line.append(link(text, page.url), node("span", page.name));
  return line;
}

/** Sentences that go with the answer, those under one title together. */
function besides(more) {
  const parts = [];
  more.forEach((one, at) => {
    if (one.title !== more[at - 1]?.title) parts.push(node("h3", one.title));
    if (one.say) parts.push(node("p", one.say));
    parts.push(...quote(one), ...airportButton(one.title, [one]));
    if (one.url !== more[at + 1]?.url || one.title !== more[at + 1]?.title) parts.push(source(one));
  });
  return parts;
}

/**
 * :param desk: Who answered. :param entry: Its answer, see desk-kit/js/entry.js.
 * :param brief: There is a bag below this card, so when and where to book is folded away.
 */
export function visaCard(desk, entry, { brief = false, sourceFirst = false } = {}) {
  const card = node("section", undefined, "visa");
  card.dataset.testid = "visa-card";
  const title = node("h2", entry.basis ? entry.label : `${placeOf(desk)}: ${entry.label[0].toLowerCase()}${entry.label.slice(1)}`);
  card.ariaLabel = "Visa";
  const who = node("p", `${countryName(entry.passport)} passport${entry.home ? `, living in ${countryName(entry.home)}` : ""}`, "who");
  card.append(...(sourceFirst ? [title, who] : [who, title]), node("p", "For tourism, with an ordinary passport."));
  if (entry.permission) card.append(node("p", `It is called ${entry.permission}.${entry.stay ? ` With it, a visit of ${entry.stay}.` : ""}`));
  // A condition is half of the answer, so it stands above everything else.
  if (entry.onlyIf) {
    const only = node("div", undefined, "step");
    only.append(node("h3", "The condition"), node("p", `${entry.onlyIf}${entry.otherwise ? ` If not: ${entry.otherwise.toLowerCase()}.` : ""}`), ...(entry.condition ? quote(entry.condition) : []));
    card.append(only);
  }
  if (entry.basis) card.append(node("p", entry.basis));
  if (entry.until) {
    const ends = node("div", undefined, "step");
    ends.append(node("h3", `This rule ends on ${day(entry.until)}`), ...dayField((date) => (!date ? "After that day, ask first. The date stays on this device." : date > entry.until ? "You arrive after it ends, so do not use this answer. Ask first." : "You arrive before it ends.")));
    card.append(ends);
  }
  if (entry.ended) card.append(node("p", `${entry.note} It ended on ${day(entry.ended)}.`));
  if (entry.url) card.append(...(entry.verdict === "again" ? [] : [dates(entry)]), ...(sourceFirst ? [source(entry)] : []), ...quote(entry), ...(entry.line ? [node("p", `On the official page, look under “${entry.line}”.`)] : []), ...(sourceFirst ? [] : [source(entry)]));
  card.append(...airportButton(`Do I need a visa for a short tourist visit to ${placeOf(desk)} with an ordinary passport?`,
    [entry, entry.condition, ...(entry.more || []).filter(one => !["How long it takes", "The list can change"].includes(one.title))],
    entry.passport && countryName(entry.passport)));
  if (entry.note && !entry.ended) card.append(node("p", entry.note));
  if (entry.home && !["ask", "again"].includes(entry.verdict)) card.append(node("p", `A residence permit from ${countryName(entry.home)} can change this. The sentence above is about the passport alone.`));
  if (entry.verdict === "ask") card.append(question(desk, entry));
  if (entry.apply) card.append(wayTo(entry.verdict === "ask" ? "Ask here" : entry.basis ? "Check here" : entry.verdict === "online" ? "Where to ask for it" : "Where to apply", entry.apply));
  if (entry.centres) card.append(wayTo("Find an official visa centre", entry.centres));
  const booking = [
    ...(entry.window ? [whenToApply(entry.window)] : []),
    ...(entry.verdict === "visa" ? [node("p", "Slots are only shown on the official booking page. This page cannot see them.")] : []),
    ...(entry.tip ? [node("p", "Is somebody selling you a slot?"), ...quote(entry.tip), source(entry.tip), ...airportButton("What should I know about visa appointments?", [entry.tip])] : []),
  ];
  card.append(...(brief && booking.length ? [fold("When to apply, and slots", booking)] : booking));
  if (entry.more?.length) card.append(fold("More from the authority", besides(entry.more)));
  card.append(node("p", "The border officer decides who comes in.", "note"));
  return card;
}
