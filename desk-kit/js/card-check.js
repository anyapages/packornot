// Somebody brings a sentence to this desk and asks if it fits the trip. The desk compares it
// with its own rules for both trips and its latest check of the official page. A card supplies
// one question and one sentence. It never supplies a result, a link or a date.
//
// What counts is passport control, not the airport: a traveller with two tickets can go through
// it to collect a bag and check in again, and never leave the building.
import { button, node, quotation } from "./dom.js";
import { category, KINDS } from "./kinds.js";
import { checkPages } from "./live-check.js";
import { answer, pagesFor, readRequest } from "./rules-desk.js";
import { RULES } from "./rules.js";

const START = "#card=";
/** The oldest a check may be under an answer, the same ten minutes our server may keep a page. */
const FRESH_MS = 10 * 60 * 1000;
/** How long a set of checks may still be used, in milliseconds. */
export const freshFor = (checks) => FRESH_MS - 1000 * Math.max(0, ...Object.values(checks).map(({ live, age }) => (live ? age || 0 : 0)));
const LONGEST = { hash: 4000, request: 200, words: 640 };
const CHOICES = { enter: "Yes", transit: "No, I stay before passport control", unsure: "Not sure" };
const FOR = { transit: "This sentence is only for people who do not go through passport control.", enter: "This sentence is for people who go through passport control with it." };
/** The authority that says when a stop is a transit, and the day we read its page. No live check covers it. */
const TRANSIT = { singapore: { source: "Immigration & Checkpoints Authority, Singapore", url: "https://www.ica.gov.sg/information-and-e-services/entry-and-departure/entering-singapore/transit-through-singapore/visa-free-transit-facility", readAt: "30 December 2026" } };
// Marks that nobody can see, or that turn the reading direction of a line around.
const HIDDEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/;
const when = (iso) => `${new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}, ${iso.slice(11, 16)} UTC`;

/** The two texts of a card, or null. Everything else in it is dropped. */
export function readCard(hash) {
  if (typeof hash !== "string" || !hash.startsWith(START) || hash.length > LONGEST.hash) return null;
  let card;
  try { card = JSON.parse(decodeURIComponent(hash.slice(START.length))); } catch { return null; }
  const { request, words } = card || {};
  for (const [text, most] of [[request, LONGEST.request], [words, LONGEST.words]]) {
    if (typeof text !== "string" || !text.trim() || text.length > most || HIDDEN.test(text)) return null;
  }
  return { request, words };
}

/** The one thing a card is about, or null. The trip in the request is left out: a person chooses it. */
export function askedOf(card) {
  const { items, unknown, vague, told, wanted } = readRequest(card.request);
  return items.length === 1 && !unknown.length && !vague.length && !wanted ? { items, told } : null;
}

const even = (text) => text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
const settled = (found) => Boolean(found.words) && ["fine", "papers", "permission", "no"].includes(found.verdict);

/**
 * Does the sentence belong to the chosen trip?
 *
 * Whole sentences are compared, never parts: Singapore's advice for a layover begins with
 * nearly all of its transit sentence. Both rules must come from a check of the page now. A rule
 * from an older saved check settles nothing here.
 */
export function judge(card, visit, staying, leaving) {
  if (!Object.hasOwn(FOR, visit)) return "unsure";
  const [chosen, other] = visit === "transit" ? [staying, leaving] : [leaving, staying];
  const same = (found) => settled(found) && even(found.words) === even(card.words);
  if (!settled(chosen) || !chosen.live) return "unknown";
  if (same(chosen)) return "fits";
  // The other rule can't be read now, or depends on something nobody has said.
  if (["again", "asks"].includes(other.verdict) || (settled(other) && !other.live)) return "unknown";
  return same(other) ? "wrong-trip" : "not-ours";
}

function linkTo({ url, source }) {
  return Object.assign(node("a", source), { href: url, target: "_blank", rel: "noopener noreferrer" });
}
function sourceLine(found) {
  const line = node("p", undefined, "source");
  line.append(linkTo(found), ...(found.checkedAt ? [node("br"), `${found.live ? "Latest check of the official page" : "Saved check"}: ${when(found.checkedAt)}`] : []));
  return line;
}

/** The authority's own sentence about going through without the medicine, where a desk has one. */
function withoutIt({ goingIn }) {
  if (!goingIn?.words) return [];
  const more = node("details", undefined, "journal");
  more.append(node("summary", "Can you leave the medicine behind?"), node("p", goingIn.advice), node("blockquote", goingIn.words));
  return [more];
}

/** What the page says for one choice. The first part is the heading. */
export function resultOf(card, visit, staying, leaving) {
  const result = judge(card, visit, staying, leaving);
  if (result === "unsure") {
    const transit = TRANSIT[RULES.desk];
    const line = node("p", undefined, "source");
    if (transit) line.append("When it counts as transit: ", linkTo(transit), node("br"), `Read ${transit.readAt}`);
    return [node("h2", "Ask your airline first"),
      node("p", "Ask: “Do I go through passport control before my next flight, or to collect my bag?” Don’t rely on this sentence until you know."),
      ...(transit ? [line] : [])];
  }
  const [chosen, other] = visit === "transit" ? [staying, leaving] : [leaving, staying];
  const from = chosen.url ? [sourceLine(chosen)] : [];
  if (result === "fits") {
    return [node("h2", "Yes, this sentence fits"), node("p", chosen.label), ...(visit === "transit" ? [node("p", "Check again if a delay, a bag or a hotel takes you through passport control.")] : []), ...from, ...withoutIt(leaving)];
  }
  if (result === "wrong-trip") {
    const [words, ...proof] = quotation(chosen);
    return [
      node("h2", "Right words, wrong trip"),
      node("p", FOR[visit === "transit" ? "enter" : "transit"]),
      node("h3", `${visit === "transit" ? "Before" : "Through"} passport control: ${chosen.label[0].toLowerCase()}${chosen.label.slice(1)}`), words,
      ...(chosen.apply?.words ? [node("blockquote", chosen.apply.words)] : []), ...from, ...withoutIt(leaving), ...proof,
    ];
  }
  if (result === "not-ours") return [node("h2", "Not this desk’s sentence"), node("p", "It is not our answer for either trip. Read the official page."), ...from];
  const open = [chosen, other].find((found) => !settled(found) || !found.live);
  return [node("h2", "We can’t tell right now"), node("p", open.note || "Read the official page before you fly."),
    ...(settled(chosen) && !chosen.live ? [node("p", `Our saved check said: ${chosen.label[0].toLowerCase()}${chosen.label.slice(1)}.`)] : []), ...from];
}

/** Turn the top of the desk into the check. With a card that can't be read, the desk stays as it is. */
export async function openCard(hash) {
  const box = document.querySelector("#card-check");
  const title = document.querySelector("h1");
  const lead = document.querySelector(".lead");
  const card = readCard(hash);
  const asked = card && askedOf(card);
  title.dataset.desk ||= title.textContent;
  title.textContent = asked ? "Does this sentence fit your trip?" : title.dataset.desk;
  document.querySelector("main").toggleAttribute("data-card", Boolean(asked));
  lead.hidden = Boolean(asked);
  box.hidden = false;
  if (!asked) return box.replaceChildren(node("p", "We couldn’t read that card. Ask the desk below."));

  const { name } = RULES.items.find(({ id }) => id === asked.items[0]);
  const visits = Object.keys(CHOICES);
  const trips = ["transit", "enter"].map((visit) => ({ ...asked, visit }));
  const result = node("div", undefined, "card-result");
  result.setAttribute("role", "status");
  let checks = null;
  let old = 0;
  let choice = "";
  const buttons = visits.map((visit) => button(CHOICES[visit], "quiet", () => { choice = visit; show(); }));
  const row = node("div", undefined, "buttons");
  row.append(...buttons);
  const question = node("p", `Will you go through passport control in ${RULES.country} with ${category(name) === KINDS[1] ? "this medicine" : "this"}?`, "card-question");
  question.id = "card-question";
  row.setAttribute("role", "group");
  row.setAttribute("aria-labelledby", question.id);

  function show(again = false) {
    if (checks && Date.now() >= old) return renew();
    buttons.forEach((one, i) => {
      one.disabled = !checks;
      one.className = visits[i] === choice ? "primary" : "quiet";
      one.setAttribute("aria-pressed", String(visits[i] === choice));
    });
    if (!checks) return choice ? result.replaceChildren(node("p", "Checking the official page")) : undefined;
    result.replaceChildren(...resultOf(card, choice, ...trips.map((trip) => answer(trip, checks).answers[0])));
    // A renewed check changes the words in place and leaves the reader where they are.
    if (again) return;
    const heading = result.querySelector("h2");
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    if (heading.getBoundingClientRect().bottom > innerHeight * 0.75) question.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  for (const one of buttons) one.setAttribute("aria-pressed", "false");
  box.replaceChildren(node("p", name, "card-item"), node("blockquote", card.words), question,
    node("p", "Say yes even if you only go through to collect a bag, see the city or sleep at a hotel."), row,
    node("p", "Unofficial desk. It checks the words and the trip, not the person or the bag.", "note"), result);
  scrollTo(0, 0);
  const pages = [...new Set(trips.flatMap(pagesFor))];
  let timer = 0;
  const read = async (again = false) => {
    const found = (await checkPages(pages)).checks;
    // A copy that is already too old is no check of the page now.
    const left = freshFor(found);
    checks = left > 0 ? found : Object.fromEntries(Object.entries(found).map(([key, check]) => [key, { ...check, live: false, why: "gave an old copy" }]));
    const wait = left > 0 ? left : 30000;
    old = Date.now() + wait;
    clearTimeout(timer);
    timer = setTimeout(renew, wait);
    if (choice) show(again);
  };
  /** An open card never answers from a check that has grown old. It reads the page again first. */
  function renew() {
    if (!box.contains(row)) return document.removeEventListener("visibilitychange", renew);
    if (!checks || Date.now() < old) return;
    checks = null;
    show(true);
    read(true);
  }
  document.addEventListener("visibilitychange", renew);
  await read();
}
