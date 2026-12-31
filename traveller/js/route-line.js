// "From Dublin to Japan with a Ghana passport": the trip in one line, with three lists
// that find a place from a few letters. What is chosen stays in this page's memory. It is never in the page
// address and never stored. A desk hears of a passport only as a two-letter code, after a yes.
import { button, node } from "./dom.js";
import { DESKS, the, trip } from "./trip.js";
import { countryName } from "./visa.js";
import { countryPicker } from "./country-picker.js";

/** Places on the map whose people travel on another country's passport. */
const NO_PASSPORT = new Set("AX AS AI AW AC BM BQ IO VG KY CX CC CK CW EH FK FO GF PF TF GI GL GP GU GG HM IM JE MQ YT MS MP NC NU NF PN PR RE BL SH MF PM SX SJ TA TK TC VI WF".split(" "));

export class RouteLine {
  /** :param check: The check beside the scene. It does what is chosen here. */
  constructor(check, { airports, countries }) {
    this.check = check;
    this.form = document.querySelector("#trip");
    const [from, to, passport, home] = ["from", "to", "passport", "home"].map((name) => this.form.elements[name]);
    Object.assign(this, { from, to, passport, home, more: this.form.querySelector(".more-trip") });
    const add = (select, options) => select.append(...options.map(([value, text]) => Object.assign(node("option", text), { value })));
    const byName = (a, b) => a[1].localeCompare(b[1], "en");
    const all = countries.map(({ id }) => [id, countryName(id)]).sort(byName);
    add(from, [...airports.values()].map(({ code, city }) => [code, city]).sort(byName));
    add(to, Object.entries(DESKS).map(([id, { place }]) => [id, place]));
    add(passport, all.filter(([code]) => !NO_PASSPORT.has(code)));
    add(home, all);
    const cities = { placeholder: "City", inline: true };
    this.pickers = [
      countryPicker("From", from, cities),
      countryPicker("To", to, { placeholder: "Country", inline: true, codeOf: desk => DESKS[desk].code }),
      countryPicker("Passport", passport, { placeholder: "Optional", inline: true, optional: true }),
      countryPicker("I live in", home, { placeholder: "Optional", inline: true, optional: true }),
    ];
    this.visa = button("", "quiet", () => check.visa());
    this.visa.dataset.testid = "visa";
    this.bag = button("", "plain", () => check.showBag());
    this.forget = button("Forget my trip", "plain", () => check.forgetTrip());
    this.forget.dataset.testid = "forget";
    this.form.querySelector(".buttons").append(this.visa, this.bag, this.forget);
    // A choice made here during a sample bag belongs to the traveller's own trip.
    for (const event of ["picked", "change"]) {
      to.addEventListener(event, () => { if (check.waiting) Object.assign(check.waiting, { to: to.value, stop: "", visit: "", airportOnly: false }); });
      from.addEventListener(event, () => { if (check.waiting) check.waiting.from = from.value; });
    }
    this.form.addEventListener("change", () => this.changed());
    this.form.addEventListener("submit", (event) => { event.preventDefault(); if (this.passport.value) check.visa(); });
    this.show();
  }

  /** The line says what is on the page: the example's trip first, then the traveller's own. */
  show() {
    const { from, to } = trip;
    Object.assign(this.from, { value: from });
    Object.assign(this.to, { value: to });
    for (const option of this.from.options) option.disabled = option.value === DESKS[this.to.value]?.airport;
    this.word();
  }

  word() {
    this.visa.textContent = "Check visa";
    this.bag.textContent = "Pack my bag";
    this.visa.hidden = !this.passport.value;
    // Where someone lives matters only once a passport is named.
    for (const part of [this.pickers[3].parentElement, this.more.querySelector(".note")]) part.hidden = !this.passport.value;
    this.bag.hidden = document.body.dataset.screen === "bag";
    // The width of the word that is chosen, so the line reads like a sentence.
    for (const [at, select] of [this.from, this.to, this.passport, this.home].entries()) {
      this.pickers[at].show();
      this.pickers[at].style.setProperty("--letters", select.selectedOptions[0]?.value ? select.selectedOptions[0].textContent.length : 7);
    }
  }

  /** Nobody flies from a city to itself. */
  part() {
    for (const option of this.from.options) option.disabled = option.value === DESKS[this.to.value].airport;
    if (this.from.selectedOptions[0]?.disabled) this.from.value = ["DUB", "LHR", "JFK"].find((code) => code !== DESKS[this.to.value].airport);
  }

  /** The traveller's own two ends of the trip, back on the line. */
  put({ from, to }) {
    Object.assign(this.from, { value: from });
    Object.assign(this.to, { value: to });
    this.part();
  }

  changed() {
    this.more.hidden = false;
    this.part();
    // While a bag is being packed the line is that bag's trip. Anywhere else nothing moves before a press.
    if (document.body.dataset.screen === "bag") this.check.reroute();
    this.word();
  }

  /** What the line says now, for the traveller's own trip. */
  take() { Object.assign(trip, { from: this.from.value, to: this.to.value, passport: this.passport.value, home: this.passport.value ? this.home.value : "" }); }

  /** Go to the passport list, for someone who asked about a visa without naming one. */
  ask({ to = "", passport = "", home = "" } = {}) {
    if (to) this.to.value = to;
    if (passport) this.passport.value = passport;
    if (home) this.home.value = home;
    this.changed();
    if (to && this.passport.value) { this.check.visa(); return; }
    this.pickers[2].input.focus();
    this.pickers[2].input.click();
  }
}
