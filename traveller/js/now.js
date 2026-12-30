// "Right now": what free official feeds say about this route at this moment. Our own server
// reads each feed once every ten minutes for everybody, so no feed learns about a trip. A
// feed that is down says so, and no line here says that a flight or a place is safe or open.
import { airportButton } from "./airport.js";
import { link } from "./answers.js";
import { node, quotation } from "./dom.js";
import { DESKS, the } from "./trip.js";
import { clock, day } from "./words.js";

const AGAINST = {
  avoid_all_travel_to_whole_country: "It advises against all travel there.",
  avoid_all_but_essential_travel_to_whole_country: "It advises against all but essential travel there.",
  avoid_all_travel_to_parts: "It advises against all travel to parts of the country.",
  avoid_all_but_essential_travel_to_parts: "It advises against all but essential travel to parts of the country.",
};
/** A traveller who did not ask about this does not get it from us. The page has it. */
const HARSH = /death|prison|execut/i;
const asked = new Map();

/** One feed, through our own server. */
export async function feed(name) {
  try {
    const answer = await fetch(new URL(`../live/${name}`, import.meta.url), { signal: AbortSignal.timeout(12000) });
    const body = await answer.json();
    if (body.state === "read" && Number.isFinite(Date.parse(body.readAt))) return body;
  } catch { /* said below */ }
  return null;
}

/** What changed in a country's travel advice, in the page's own words. */
export const changed = (says, proof) => (says && !HARSH.test(says) ? [...quotation({ words: says, ...proof }), ...airportButton(proof?.question, [{ words: says, ...proof }])] : []);

const LINES = {
  delays: ({ listed }, { code, city }) => {
    const mine = listed.filter((one) => one.code === code);
    return [node("p", mine.length ? `The aviation authority lists ${code}: ${mine.map(({ says, why }) => says + (why ? ` (${why})` : "")).join("; ")}.` : `The aviation authority lists no delay for ${code} in ${city}. Your flight can still be late.`)];
  },
  trains: ({ trouble, lines }) => (trouble.length
    ? [node("p", `Toei trains in Tokyo: ${trouble.length} of ${lines} lines report something.`), ...trouble.slice(0, 3).map(({ line, says }) => { const box = node("p", `${line}: `); box.append(Object.assign(node("span", says), { lang: "ja" })); return box; })]
    : [node("p", "Toei trains in Tokyo: no line reports a delay of 15 minutes or more. Other railways are not in this feed.")]),
  taxis: ({ near, all }) => [node("p", `Free taxis within about 2 km of Changi Airport: ${near.toLocaleString("en-GB")}, of ${all.toLocaleString("en-GB")} in the country. It counts cars, not the queue.`)],
  roads: ({ near, all }) => [node("p", `Road incidents within 30 km of Suvarnabhumi Airport: ${near}, of ${all} listed in the country.`)],
};
const FEEDS = {
  delays: { source: "US Federal Aviation Administration", url: "https://nasstatus.faa.gov/" },
  trains: { source: "Tokyo Metropolitan Bureau of Transportation, through the Public Transportation Open Data Center", licence: "CC BY 4.0", url: "https://www.kotsu.metro.tokyo.jp/eng/" },
  taxis: { source: "Singapore Land Transport Authority, data.gov.sg", licence: "Singapore Open Data Licence v1.0", url: "https://data.gov.sg/datasets/d_e25662f1a062dd046453926aa284ba64/view" },
  roads: { source: "iTIC Foundation, Thailand", licence: "CC BY 4.0", url: "https://itic.longdo.com/opendata/" },
};
const WHERE = { united_states: "delays", japan: "trains", singapore: "taxis", thailand: "roads" };

function lineFor(place) {
  const line = node("li");
  line.append(node("strong", place), node("p", "Reading the feed", "note"));
  return line;
}

function fill(line, parts, { source, url, licence = "" }, body) {
  const from = node("p", undefined, "source");
  from.append(link(source, url), `${licence ? `, ${licence}` : ""}. ${body ? `Read at ${clock(body.readAt)}${body.at && Date.parse(body.readAt) - Date.parse(body.at) < 864e5 ? `, its own time is ${clock(body.at)}` : ""}.` : "It did not answer, so we know nothing new here."}`);
  line.replaceChildren(line.firstChild, ...parts, from);
}

/** :param desks: The countries on the route, first to last. :param adviceOf: The name of a desk's country in the UK's travel advice. */
export function nowCard({ desks, adviceOf }) {
  const box = node("section", undefined, "now");
  box.dataset.testid = "now";
  const list = node("ul");
  const reads = desks.flatMap((desk) => {
    const place = the(desk)[0].toUpperCase() + the(desk).slice(1);
    const slug = adviceOf(desk);
    const todo = [];
    if (slug) todo.push({ name: `advice-${slug}`, line: lineFor(`${place}, travel advice`), from: { source: "UK Foreign Office, GOV.UK", licence: "Open Government Licence v3.0", url: `https://www.gov.uk/foreign-travel-advice/${slug}` }, words: ({ at, says, against, readAt, sha256 }, { url }) => [node("p", `Last changed on ${day(at)}. It is written for British travellers.${against.map((one) => (AGAINST[one] ? ` ${AGAINST[one]}` : "")).join("")}`), ...changed(says, { question: `What is the travel advice for ${place}?`, source: "UK Foreign Office, GOV.UK", url, checkedAt: readAt, sha256 })] });
    const name = WHERE[desk];
    if (name) todo.push({ name: `now-${name}`, line: lineFor(name === "delays" ? `${place}, airport delays` : `${place}, on the way out of the airport`), from: FEEDS[name], words: (body) => LINES[name](body, { code: DESKS[desk].airport, city: DESKS[desk].city }) });
    return todo;
  });
  for (const { name, line, from, words } of reads) {
    list.append(line);
    // One answer for as long as this page is open: the server keeps it for ten minutes as well.
    if (!asked.has(name)) asked.set(name, feed(name).then((body) => { if (!body) asked.delete(name); return body; }));
    asked.get(name).then((body) => fill(line, body ? words(body, from) : [], from, body));
  }
  // When nothing answers, one line says so.
  Promise.all(reads.map(({ name }) => asked.get(name))).then((all) => { if (all.length && !all.some(Boolean)) list.replaceChildren(node("li", "No live travel news answered just now.")); });
  box.append(node("h3", "Right now"), list, node("p", "News, not a promise. None of this says that a flight will leave or a place is safe.", "note"));
  return box;
}
