// The trip on this page: what is in the bag and where it goes. This site holds no country's
// rules. It only knows how to ask each desk about its own.
import { AI_TRIES, DESKS, MORE } from "./desks.js";
import { ITEMS as USUAL } from "./items.js";

export { AI_TRIES, DESKS };
/** Everything that can be packed: the usual things, then what single desks have a rule for. */
export const ITEMS = [...USUAL, ...MORE];
export const USUAL_ITEMS = USUAL.length;
export const LONGEST_REQUEST = 140;
const ARTICLE = ["uae", "united_kingdom", "united_states", "philippines"];
const SHORT_PLACE = { uae: "UAE", united_kingdom: "UK", united_states: "US" };
/** A country's short name, for narrow places. */
export const placeOf = (desk) => SHORT_PLACE[desk] || DESKS[desk].place;
/** The same inside a sentence: "the UAE", "Japan". */
export const the = (desk) => `${ARTICLE.includes(desk) ? "the " : ""}${placeOf(desk)}`;
/** What a desk is asked about: the thing's own words, as they are sent. */
export const asSent = (id) => (id === "nicotine-patch" ? "nicotine gum or patches" : id.replaceAll("-", " "));
const VISITS = { transit: "Only in the airport", enter: "Entering the country" };

// Summarise the runtime's pending message. Only catalogue-only requests warrant
// the privacy promise. Keep unexpected model wording visible verbatim.
const catalogue = new Set(ITEMS.map(({ id }) => asSent(id)));
export function disclosure(desk, text, openingBag) {
  const place = the(desk);
  const label = place[0].toUpperCase() + place.slice(1) + " sees: ";
  const visit = Object.keys(VISITS).find(key => text.startsWith(VISITS[key] + ": "));
  if (!visit || !text.endsWith("?")) return label + text;
  const contents = text.slice(VISITS[visit].length + 2, -1);
  const simple = contents.split(", ").every(item => catalogue.has(item));
  const stay = visit === "transit" ? "changing planes only" : "entering the country";
  // Use Ava’s visible bag label for her example. The exact ingredient remains in the draft.
  const item = simple && openingBag && Object.hasOwn(openingBag, contents)
    ? openingBag[contents].text.toLowerCase() : contents;
  return label + item + ", " + stay + "." + (simple ? " Not your name or passport." : "");
}

class Trip {
  items = [];
  from = "DUB";
  /** A desk, or empty when the traveller flies straight there. */
  stop = "";
  /** "transit" when they wait inside the airport, "enter" when they go out. */
  visit = "transit";
  to = "china";
  airportOnly = false;
  /** The day of the flight, when the traveller gives one. It is never sent to a desk. */
  day = "";
  /** A day or month the traveller typed in a question. Like \`day\`, it is only used on this device. */
  said = "";
  get when() { return this.day || this.said; }
  /** What a desk asked about and the traveller answered, by desk and then by thing. No other desk is told. */
  told = {};
  /** Only the passport country goes to an entry desk. Residence stays local. */
  passport = "";
  home = "";
  /** The first screen's trip is made up, so nothing of the traveller's goes with it. */
  example = true;

  /** Nobody flies from a city to the same city. The first of these that is not on the route takes over. */
  start() {
    const taken = this.desks.map(({ desk }) => DESKS[desk].airport);
    if (taken.includes(this.from)) this.from = ["DUB", "LHR", "JFK"].find((code) => !taken.includes(code));
  }

  /** Each desk on the route, in order, with how the traveller passes through. */
  get desks() {
    const stops = [...(this.stop ? [{ desk: this.stop, visit: this.visit }] : []), { desk: this.to, visit: this.airportOnly ? "transit" : "enter" }];
    return stops.map((stop) => (stop.visit === "enter" && this.passport && !this.example ? { ...stop, entry: true } : stop));
  }

  /** The whole text a desk is sent. It has to fit on the card the traveller agrees to. */
  request({ desk, visit, entry = false, items = this.items, told = this.told[desk] }) {
    const papers = entry ? [`passport ${this.passport}`] : [];
    const detail = (id) => (told?.[id]?.length ? ` (${told[id].join(", ")})` : "");
    return `${VISITS[visit]}: ${[...papers, ...items.map((id) => asSent(id) + detail(id))].join(", ")}?`;
  }

  /** Is there room on that card for all of this? */
  fits(items) { return ["transit", "enter"].every((visit) => this.request({ visit, items, entry: visit === "enter" && Boolean(this.passport) }).length <= LONGEST_REQUEST); }

  /** The message a press on the page sends: which desks to ask, and the exact words for each. */
  message(desks = this.desks) {
    return desks.map((entry) => `Ask ${DESKS[entry.desk].tool}: “${this.request(entry)}”`).join(" Then ");
  }

  read() {
    return {
      items: [...this.items],
      route: this.desks.map(({ desk, visit }) => `${DESKS[desk].place}, ${visit === "transit" ? "staying in the airport" : "entering the country"}`),
      ask: this.desks.map((entry) => ({ tool: DESKS[entry.desk].tool, request: this.request(entry) })),
    };
  }
}

export const trip = new Trip();
