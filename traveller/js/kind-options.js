import { find, plain } from "./find.js";
import { category, clash, itemLabel, KINDS, medicineQuestion, noRule, showRoutes } from "./kinds.js";
import { atSecurity, departure } from "./security.js";
import { handSize, inHold, liquid, nextQuestion } from "./bag-questions.js";
import { DESKS } from "./trip.js";

// Keep the other matches in the combobox. The follow-ups are native buttons
// outside the listbox so a choice never submits the whole bag.
export function showKinds(search, text, destination, parts) {
  document.body.toggleAttribute("data-unknown", true);
  const routes = [], options = [];
  const airport = departure(text, search.check.airports.values());
  for (const part of parts) {
    const { rest, things } = atSecurity(part);
    const found = find(rest, search.index);
    const country = found.countries[0] || destination;
    const items = found.items.length ? found.items : found.hits.filter(hit => hit.kind === "item" && hit.names.includes(plain(part)));
    const hold = inHold(part);
    const conflict = clash(part);
    const medicine = medicineQuestion(part);
    if (!conflict && parts.length > 1) {
      if (items.length) {
        options.push(country?.desk ? search.whole(items, country, part, { matched: found.matched, things: hold ? [] : things, airport: airport?.code }) : search.things(items));
        continue;
      }
      if (!hold && !medicine && (things.length || liquid.test(part))) {
        options.push({ ...search.liquids({ ...found, countries: country ? [country] : [], airport }, things, part), note: part });
        continue;
      }
    }
    if (!conflict && !medicine && !items.length && handSize(part)) {
      options.push({ ...search.liquids({ ...found, countries: country ? [country] : [], airport }, [], part), note: part });
    }
    const kind = medicine ? KINDS[1] : !conflict && category(part);
    routes.push({ text: part, kind: hold && [KINDS[2], KINDS[5]].includes(kind) ? "" : kind });
  }
  if (parts.length === 1 && !routes[0]?.kind) options.push(search.pictures(destination, search.unheld || text));
  search.show(options.map(option => ({ ...option, pick: true })));
  const desk = DESKS[destination?.desk];
  if (desk) showRoutes(search.told, routes, desk);
  else {
    const unknown = routes.filter(route => !route.kind);
    search.told.textContent = [
      unknown.length ? noRule(unknown.map(route => route.text)) : "",
      ...unknown.filter(route => handSize(route.text) && !clash(route.text)).map(route => nextQuestion(route.text)),
      ...routes.filter(route => route.kind).map(route => itemLabel(route.text) + " · " + route.kind + ". " + medicineQuestion(route.text)),
      "Choose a destination to check customs.",
    ].join(" ").trim();
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Destination for customs");
    select.append(Object.assign(document.createElement("option"), { value: "", textContent: "Destination" }));
    for (const [key, { place }] of Object.entries(DESKS))
      select.append(Object.assign(document.createElement("option"), { value: key, textContent: place }));
    select.onchange = () => {
      if (select.value) showKinds(search, text, search.index.find(entry => entry.desk === select.value), parts);
    };
    search.told.append(" ", select);
  }
}
