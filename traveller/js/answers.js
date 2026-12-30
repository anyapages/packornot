// How an answer looks: the authority's sentence, its link, and two dates that are never
// mixed. One is the date the official page states for itself. The other is when a desk last
// found the sentence on that page.
import { airportButton } from "./airport.js";
import { node, quotation } from "./dom.js";
import { checked, day, daysBefore, isNews, today } from "./words.js";

export const RANK = ["no", "again", "permission", "asks", "papers", "ask", "fine"];

export function link(text, url) {
  const element = node("a", text);
  Object.assign(element, { href: url, target: "_blank", rel: "noopener" });
  return element;
}

export function verdict(answer) {
  const mark = node("span", answer ? answer.label : "No answer", "verdict");
  mark.dataset.verdict = answer ? answer.verdict : "ask";
  return mark;
}

/** The two dates, side by side and never mixed. The check comes first: it is what people cannot find elsewhere. */
export function dates(answer) {
  const list = node("dl", undefined, "dates");
  const pair = (name, value, tone) => {
    const box = node("div");
    if (tone) box.dataset.tone = tone;
    box.append(node("dt", name), node("dd", value));
    list.append(box);
  };
  if (answer.checkedAt) pair(answer.live ? "We last checked" : "Saved check", checked(answer), answer.live ? "live" : "saved");
  pair("Page last updated", answer.pageDate ? day(answer.pageDate) : answer.file ? "No date printed on the document" : "The official page gives no date");
  if (!answer.live && answer.saved) list.append(node("p", `The page ${answer.saved} when we asked just now.`));
  return list;
}

/** Both dates for each country at the top of a result, readable at a glance. */
export function freshness(stops) {
  const list = node("dl", undefined, "dates");
  for (const { place, answer } of stops) {
    const seen = (answer?.answers || []).filter(({ checkedAt }) => checkedAt);
    if (!seen.length) continue;
    // The oldest check speaks for the country.
    const oldest = seen.sort((a, b) => Number(a.live) - Number(b.live) || Date.parse(a.checkedAt) - Date.parse(b.checkedAt))[0];
    const box = node("div");
    box.dataset.tone = oldest.live ? "live" : "saved";
    const days = seen.map(({ pageDate }) => pageDate).filter(Boolean).sort();
    box.append(node("dt", `${place}, ${oldest.live ? "checked" : "saved check"}`), node("dd", checked(oldest)), node("dt", "Page last updated"), node("dd", days.length ? day(days.at(-1)) : "Its pages give no date"));
    list.append(box);
  }
  return list;
}

export function source(answer) {
  const line = node("p", undefined, "source");
  if (answer.url) line.append(link(answer.source, answer.url));
  if (answer.url && answer.file) line.append(". A document. We check that it is unchanged since we read it, not each sentence.");
  if (answer.url && answer.by) line.append(node("br"), `Another country says this: it is advice from ${answer.by}.`);
  if (answer.url && answer.airline) line.append(node("br"), "IATA is the association of airlines.");
  return line;
}

/**
 * What changes for this thing on a day, or has just changed. The rule for the traveller's own day
 * is picked here, on this device: the date is never sent.
 * :param on: The day of the trip, or "" when nobody has said.
 */
export function changesOf(answer, on = "") {
  const tripDay = on || today();
  // Keep the decisive limit visible even when it is too old for the news list.
  const visible = (change) => {
    if (answer.was && answer.verdict === "no" && change.airline) return change.label === answer.label;
    if (change.until) return change.from <= tripDay && tripDay <= change.until;
    return isNews(change.from) || (change.airline && change.verdict);
  };
  return (answer.changes || []).filter(visible).map((change) => {
    const box = node("section", undefined, "change");
    box.dataset.testid = "change-note";
    const began = change.from <= today();
    const counts = began || (on && on >= change.from);
    const who = change.airline ? "Airline rule (IATA), not a country’s law: " : "";
    const title = node("h3");
    title.append(node("time", day(change.from).split(" ").slice(0, 2).join(" ")), began ? " The rule has changed" : " The rule changes");
    title.querySelector("time").dateTime = change.from;
    box.append(title);
    if (change.say) {
      // The two rules side by side, each with its days, so nobody has to work out which one counts.
      const capital = (text) => `${text[0].toUpperCase()}${text.slice(1)}`;
      const pair = node("dl", undefined, "pair");
      const line = (when, rule) => { const one = node("div"); one.append(node("dt", when), node("dd", rule)); pair.append(one); };
      const last = day(daysBefore(change.from, 1));
      if (began && change.before) line(`Until ${last}`, capital(change.before));
      if (!began && !answer.question) line(`Now, until ${last}`, (answer.was || answer).label);
      line(`From ${day(change.from)}`, `${who}${who ? change.say : capital(change.say)}`);
      box.append(pair);
    } else box.append(node("p", `${who}the document has changed since we read it. Open it before you fly.`));
    if (change.say && !began) box.append(node("p", !on ? "If you fly before that day, today’s rule counts." : counts ? `You fly on ${day(on)}, so the new rule counts.` : `You fly on ${day(on)}, before it starts.`));
    if (answer.was && answer.words && change.airline) box.append(node("p", `The country’s own page still says: ${answer.was.label.toLowerCase()}. The two differ, so ask your airline before you pack it.`));
    if (change.note) box.append(node("p", change.note));
    const more = node("details", undefined, "said");
    more.append(node("summary", "Official sentence"), ...quote(change), ...airportButton(`What changes for ${answer.name || "this item"}?`, [change]));
    box.append(source(change), more);
    return box;
  });
}

/** The authority's words, and beside them our own translation when they are in another language. */
export function quote(answer) {
  const parts = quotation(answer);
  if (answer.words && answer.translation) {
    const line = node("p", undefined, "ours");
    line.append(node("b", "Our translation: "), answer.translation);
    parts.push(line);
  }
  return parts;
}

/** Everything one desk said about one thing. */
export function whole(answer, contact, on = "", place = "", transit = false) {
  const parts = answer.was ? changesOf(answer, on) : [];
  if (answer.question) parts.push(node("p", `It asks: ${answer.question.ask}`));
  if (answer.url && answer.verdict !== "again") parts.push(dates(answer));
  parts.push(...quote(answer));
  if (answer.url) parts.push(source(answer), ...airportButton(
    `Can I bring ${answer.name || "this item"}${place ? (transit ? " through " : " to ") + place : ""}?`, [answer, answer.apply]));
  if (answer.cabin) parts.push(node("p", "Keep it in your cabin bag, not in the hold."));
  const said = [answer.note, answer.apply && (answer.apply.days ? `Ask for it at least ${answer.apply.days} days before you fly.` : "Ask for it before you fly.")].filter(Boolean).join(" ");
  if (said) parts.push(node("p", said));
  if (answer.verdict === "ask" && !answer.changes?.some((part) => part.until && part.words)) parts.push(node("p", "We could not confirm a rule that settles it. That does not mean it is allowed, or that you need a permit."));
  // The desk names who can settle it. A health office is the wrong one to ask about a drone.
  if (answer.verdict === "ask" && answer.open) {
    const line = node("p", "Ask ", "source");
    line.append(answer.openAt ? link(answer.open, answer.openAt) : answer.open, ".");
    parts.push(line);
  } else if (["ask", "again"].includes(answer.verdict) && contact?.url) {
    const line = node("p", "Ask: ", "source");
    line.append(link(contact.name, contact.url));
    parts.push(line);
  }
  if (!answer.was) parts.push(...changesOf(answer, on));
  return parts;
}
