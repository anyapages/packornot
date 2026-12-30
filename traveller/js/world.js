// Your bag meets the world: one thing, and what every country's desk said about it at its last
// check. A country without a desk is left blank. The map never says that something is fine
// everywhere, and a live answer still comes only from the desk.
import { link } from "./answers.js";
import { button, node } from "./dom.js";
import { changed, feed } from "./now.js";
import { ITEMS, placeOf, the, USUAL_ITEMS } from "./trip.js";
import { checked, clock, day } from "./words.js";

const EMBASSIES = "https://www.gov.uk/government/publications/foreign-embassies-in-the-uk";
/** What the colours and patterns mean. The place in this list is the number the map is given. */
export const LEVELS = ["No desk yet, so no answer", "Not allowed", "Permit needed", "Papers needed", "It depends on a detail", "Its page allows it, within limits", "No rule confirmed, so ask", "Could not be checked just now"];
const VERDICTS = { no: 1, permission: 2, papers: 3, asks: 4, fine: 5, ask: 6, again: 7 };
export const levelOf = (verdict) => VERDICTS[verdict];
const EU = "AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK".split(" ");
const AREAS = { EU, EEA: [...EU, "IS", "LI", "NO"] };
/**
 * Some bans have exceptions for where a thing comes from: "not allowed from outside the EU". For a
 * bag from inside, that is no plain ban and no yes either. :param from: A two-letter code, or nothing.
 */
export const standing = ({ verdict, exceptFrom = [] }, from) => (verdict === "no" && exceptFrom.some((area) => area === "some" || (AREAS[area] || [area]).includes(from)) ? "asks" : verdict);
/** With fewer firm answers than this, one thing would leave the map nearly empty. */
const ENOUGH = 5;

export class World {
  loading = null;
  /** Answers that came back while this page was open, by desk and then by thing. */
  live = {};

  constructor(check) { this.check = check; }

  load() {
    this.loading ||= Promise.all(["countries", "atlas"].map((name) => fetch(new URL(`../map/${name}.json`, import.meta.url)).then((answer) => answer.json()))).then(([{ countries, incb }, atlas]) => Object.assign(this, { countries, incb, atlas }));
    return this.loading;
  }

  /** The number of a desk's country on the map. */
  numberOf(desk) { return 1 + (this.countries?.findIndex((country) => country.desk === desk) ?? -1); }

  /** Desks that have a rule for a thing. */
  desksFor(item) { return Object.keys(this.atlas || {}).filter((desk) => this.atlas[desk][item]); }

  hear({ desk, visit, answers }) {
    if (visit === "enter") for (const answer of answers) (this.live[desk] ||= {})[answer.item] = answer;
  }

  /** What we know about this thing in one country: { level, says, checkedAt, live }. */
  about({ desk }, item = this.item) {
    if (!desk) return { level: 0, says: "No desk yet" };
    const now = this.live[desk]?.[item];
    const from = this.check.startsIn();
    if (now) return { level: levelOf(standing(now, from)), says: now.label, checkedAt: now.checkedAt, live: now.live };
    const kept = this.atlas[desk][item];
    return kept ? { level: levelOf(standing({ verdict: kept.enter, exceptFrom: kept.exceptFrom }, from)), says: kept.says, checkedAt: kept.checkedAt, transit: kept.transitSays } : { level: 6, says: "No rule here, so ask" };
  }

  /** :param item: The thing to light the map with. */
  async show(item = this.item || this.check.lastItem) {
    await this.load();
    const firm = this.desksFor(item).filter((desk) => !["ask", "again"].includes(this.atlas[desk][item].enter)).length;
    this.item = firm >= ENOUGH || (item && this.item === item) ? item : "vape";
    this.card = node("div", undefined, "country");
    this.card.setAttribute("aria-live", "polite");
    this.key = node("ul", undefined, "levels");
    this.table = node("details", undefined, "journal atlas");
    this.latest = node("details", undefined, "journal latest");
    const pick = node("select");
    pick.name = "thing";
    const desks = Object.keys(this.atlas).length;
    for (const [label, items] of [["What people ask about most", ITEMS.slice(0, USUAL_ITEMS)], ["Everything else", ITEMS.slice(USUAL_ITEMS)]]) {
      const group = Object.assign(node("optgroup"), { label });
      group.append(...items.map(({ id, name }) => { const count = this.desksFor(id).length; return Object.assign(node("option", count < desks ? `${name} (${count})` : name), { value: id, selected: id === this.item }); }));
      pick.append(group);
    }
    pick.addEventListener("change", () => { this.item = pick.value; this.paint(); this.choose(this.number); });
    const which = node("label", "One thing");
    which.append(pick);
    const trail = node("div", undefined, "trail");
    trail.append(which);
    const row = node("div", undefined, "buttons");
    const more = node("p", `${desks} countries so far. `);
    const add = Object.assign(node("a", "Is yours missing?"), { href: "run-a-desk.html" });
    more.append(add);
    const round = button("Compare countries", "primary", () => this.check.around.ask(this.check.packed));
    round.dataset.testid = "around";
    row.append(round, button("Pack my bag", "quiet", () => this.check.showBag()));
    this.check.tag();
    this.check.show([node("h2", "Your bag meets the world"), trail, node("p", this.check.scene ? "Tap a country, or type its name at the top." : "Type a country's name at the top."), this.card, row, this.key, more, this.table, this.latest], { screen: "world" });
    // The map is the answer here, so it comes into view first.
    scrollTo({ top: 0 });
    this.number = 0;
    this.paint();
    this.hearNews();
  }

  /** Countries whose travel advice the UK changed last: a dot on the map, and the same as a list. */
  async hearNews() {
    this.newsFeed ||= feed("now-advice");
    const body = await this.newsFeed;
    if (!body) { this.newsFeed = null; this.latest.replaceChildren(node("summary", "New travel advice"), node("p", "GOV.UK did not answer, so we know nothing new here.")); return; }
    this.news = new Map(body.changes.map((change) => [change.slug, change]).reverse());
    const list = node("ul");
    const places = [];
    for (const [i, country] of this.countries.entries()) {
      if (!this.news.has(country.advice)) continue;
      places.push({ country, number: i + 1, at: this.news.get(country.advice).at });
    }
    places.sort((a, b) => b.at.localeCompare(a.at));
    for (const { country, number, at } of places) { const line = node("li"); line.append(button(country.name, "plain", () => this.choose(number)), ` ${day(at)}`); list.append(line); }
    const from = node("p", undefined, "source");
    from.append(link("UK Foreign Office, GOV.UK", "https://www.gov.uk/foreign-travel-advice"), `, Open Government Licence v3.0. Read at ${clock(body.readAt)}. A country that is not here is not safer: its advice is only older.`);
    this.latest.replaceChildren(node("summary", `New travel advice: ${places.length} countries with a dot`), list, from);
    this.check.scene?.setNews(places.map(({ country }) => country).filter(({ lat }) => Number.isFinite(lat)));
  }

  /** Colour the map, and say the same in words beside it. */
  paint() {
    const known = this.countries.map((country) => this.about(country));
    this.key.replaceChildren(...[1, 2, 3, 4, 5, 6, 7, 0].map((level) => {
      const line = node("li");
      line.dataset.level = level;
      const count = known.filter((one) => one.level === level).length;
      line.append(...(level ? [node("strong", `${count}`)] : []), node("span", LEVELS[level]));
      line.hidden = !count;
      return line;
    }));
    const rows = this.countries.map((country, i) => ({ country, number: i + 1, ...known[i] })).filter(({ country }) => country.desk);
    const table = node("table");
    const [head, body] = [node("thead"), node("tbody")];
    const fill = (sorted) => body.replaceChildren(...sorted.map(({ country, number, says, checkedAt }) => {
      const line = node("tr");
      const first = node("th");
      first.scope = "row";
      first.append(button(country.name, "plain", () => this.choose(number)));
      line.append(first, node("td", says), node("td", checkedAt ? day(checkedAt) : ""));
      return line;
    }));
    const top = node("tr");
    const byName = (a, b) => a.country.name.localeCompare(b.country.name, "en");
    const order = { Country: byName, Answer: (a, b) => a.level - b.level || byName(a, b), Checked: (a, b) => (b.checkedAt || "").localeCompare(a.checkedAt || "") };
    for (const [name, sort] of Object.entries(order)) {
      const cell = node("th");
      cell.scope = "col";
      cell.append(button(name, "plain", () => { for (const other of top.children) other.removeAttribute("aria-sort"); cell.ariaSort = name === "Checked" ? "descending" : "ascending"; fill([...rows].sort(sort)); }));
      if (name === "Answer") cell.ariaSort = "ascending";
      top.append(cell);
    }
    head.append(top);
    table.append(head, body);
    fill(rows.sort(order.Answer));
    const note = node("p", "These are each desk's own answers from its last saved check, for going into the country. Press a country to ask its desk now.", "note");
    this.table.replaceChildren(node("summary", `All ${rows.length} answers as a list`), note, table);
    this.check.scene?.showWorld([0, ...known.map(({ level }) => level)], this.countries.map((country) => (country.desk ? { ...country, name: placeOf(country.desk) } : country)));
  }

  close() { this.check.scene?.showWorld(null); }

  choose(number) {
    const country = this.countries?.[number - 1];
    if (document.body.dataset.screen !== "world") return;
    this.number = country ? number : 0;
    if (!country) { this.card.replaceChildren(); return; }
    const thing = ITEMS.find(({ id }) => id === this.item);
    const { level, says, checkedAt, live, transit } = this.about(country);
    const parts = [node("h3", country.name)];
    if (country.desk) {
      const mark = node("p", `${thing.name}: ${says[0].toLowerCase()}${says.slice(1)}`, "verdict");
      if (level === 1) mark.dataset.verdict = "no";
      parts.push(mark);
      if (transit) parts.push(node("p", `Only in the airport: ${transit[0].toLowerCase()}${transit.slice(1)}`));
      if (checkedAt) parts.push(node("p", live ? `Its desk read the page ${checked({ live, age: Math.round((Date.now() - Date.parse(checkedAt)) / 1000), checkedAt })}.` : `From its last saved check, ${day(checkedAt)}.`, "note"));
      const rule = Boolean(this.atlas[country.desk][this.item]);
      const go = rule ? button(`Ask ${the(country.desk)}`, "primary", () => this.check.ask({ items: [this.item], to: country.desk })) : button("Pack my bag", "primary", () => this.check.showBag({ to: country.desk }));
      go.dataset.testid = "go";
      parts.push(go);
    } else {
      parts.push(node("p", "No desk yet, so we hold no rule. That does not mean it is allowed."));
      if (country.incb === "sent") {
        const line = node("p");
        line.append(link("Its own document about medicines", country.document), ` was sent to the UN's drug control board in ${country.year}. We have not checked it.`);
        parts.push(line);
      }
      const ask = node("p", "Ask before you fly: ");
      ask.append(country.advice ? link(`UK Foreign Office advice for ${country.name}`, `https://www.gov.uk/foreign-travel-advice/${country.advice}`) : link("Foreign embassies in the UK", EMBASSIES));
      const add = node("p");
      const guide = node("a", "Add this country");
      guide.href = "run-a-desk.html";
      add.append(guide);
      parts.push(ask, add);
    }
    const change = this.news?.get(country.advice);
    if (change) {
      const line = node("p", "", "note");
      line.append(link("The UK’s travel advice", `https://www.gov.uk/foreign-travel-advice/${country.advice}`), ` changed on ${day(change.at)}.`);
      parts.push(line, ...changed(change.says));
    }
    this.card.replaceChildren(...parts);
    this.check.scene?.visit(number, Number.isFinite(country.lat) ? country : null);
  }
}
