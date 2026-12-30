// The desk's rules as a plain list, from the same file its agent reads. The page checks them
// on the official pages when it opens, like any answer this desk gives.
import { node, quotation } from "./dom.js";
import { checkPages } from "./live-check.js";
import { RULES, SAVED } from "./rules.js";
import { answer, pagesFor } from "./rules-desk.js";

/** A card after the # leaves the address at once. The rest of this page does not wait for it. */
function takeCard() {
  const { hash } = location;
  if (!hash.startsWith("#card=")) return;
  history.replaceState(null, "", location.pathname + location.search);
  import("./card-check.js").then(({ openCard }) => openCard(hash));
}
takeCard();
addEventListener("hashchange", takeCard);

const list = document.querySelector("#rules");
const ids = RULES.items.map((item) => item.id);
const visits = [["enter", "Going through immigration"], ["transit", "Staying in the airport"]];
const day = (iso) => new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const clock = (iso) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

function show(checks) {
  const open = new Set([...list.querySelectorAll("details[open]")].map((row) => row.dataset.item));
  const answers = visits.map(([visit, title]) => [title, answer({ items: ids, visit }, checks).answers]);
  list.replaceChildren(...RULES.items.map((item, index) => {
    const row = node("details");
    row.dataset.item = item.id;
    row.open = open.has(item.id);
    const head = node("summary");
    head.append(node("strong", item.name));
    for (const [title, found] of answers) {
      const mark = node("span", found[index].label, "verdict");
      mark.dataset.verdict = found[index].verdict;
      const cell = node("span", undefined, "cell");
      cell.append(node("span", title.startsWith("Staying") ? "In the airport" : "Entering", "place"), mark);
      head.append(cell);
    }
    row.append(head);
    for (const [title, found] of answers) {
      const { question, changes = [], by, words, translation, note, url, source, pageDate, checkedAt, live, file } = found[index];
      row.append(node("h3", title));
      row.append(...quotation(found[index]));
      if (words && translation) row.append(node("p", `Our translation: ${translation}`, "ours"));
      if (question) row.append(node("p", `It asks: ${question.ask} ${question.options.map(({ say }) => say).join(", ")}.`));
      if (note) row.append(node("p", note));
      for (const change of changes.filter(({ say }) => say)) {
        const line = node("p", undefined, "source");
        line.append(Object.assign(node("a", change.source), { href: change.url }));
        row.append(node("p", `From ${day(change.from)}${change.airline ? ", airline rule (IATA)" : ""}: ${change.say}. ${change.note}`), ...quotation(change), line);
      }
      if (!url) continue;
      const line = node("p", undefined, "source");
      line.append(Object.assign(node("a", source), { href: url }), ...(by ? [node("br"), `Another country says this: it is advice from ${by}.`] : []), node("br"), pageDate ? `Page last updated: ${day(pageDate)}` : file ? "No date printed on the document" : "The official page gives no date");
      if (checkedAt) line.append(node("br"), `We last checked: ${day(checkedAt)}, ${clock(checkedAt)}${live ? "" : " (saved check)"}`);
      if (file) line.append(node("br"), "This is a document. We check that it is unchanged since we read it, not each sentence.");
      row.append(line);
    }
    return row;
  }));
}

/** Who needs a visa: one line for each rule, with the passports it is for. */
function showEntry(checks) {
  const box = document.querySelector("#entry");
  const { rules = {}, passports = {}, other } = RULES.entry || {};
  const region = new Intl.DisplayNames(["en-GB"], { type: "region" });
  const open = new Set([...box.querySelectorAll("details[open]")].map((row) => row.dataset.rule));
  box.hidden = !RULES.entry;
  if (!RULES.entry) return;
  box.replaceChildren(node("h3", "Visas, for tourism with an ordinary passport"), ...Object.keys(rules).map((key) => {
    const codes = Object.keys(passports).filter((code) => passports[code] === key);
    const entry = answer({ items: [], visit: "enter", passport: codes[0] || "ZZ" }, checks).entry;
    const { label, permission, words, translation, note, basis, onlyIf, otherwise, condition, url, source, checkedAt } = entry;
    const row = node("details");
    row.dataset.rule = key;
    row.open = open.has(key);
    const head = node("summary");
    head.append(node("strong", permission ? `${label}, ${permission}` : label), node("span", other === key ? "Every other passport" : `${codes.length} ${codes.length === 1 ? "passport" : "passports"}`, "note"));
    const line = node("p", undefined, "source");
    if (url) line.append(Object.assign(node("a", source), { href: url }), ...(checkedAt ? [node("br"), `We last checked: ${day(checkedAt)}, ${clock(checkedAt)}`] : []));
    const asks = onlyIf ? [node("p", `${onlyIf} If not: ${otherwise.toLowerCase()}.`), ...quotation(condition || {})] : [];
    row.append(head, ...asks, ...(basis ? [node("p", basis)] : []), ...quotation(entry), ...(words && translation ? [node("p", `Our translation: ${translation}`, "ours")] : []), ...(note ? [node("p", note)] : []), line, ...(codes.length ? [node("p", codes.map((code) => region.of(code)).sort((a, b) => a.localeCompare(b, "en")).join(", "))] : []));
    return row;
  }));
  if (rules[other]) return;
  // What the desk says to every passport that no rule above is for. It is never an empty list.
  const { label, note } = answer({ items: [], visit: "enter", passport: "ZZ" }, checks).entry;
  const row = node("p", undefined, "rest");
  const { name, url } = RULES.entry.apply || {};
  row.append(node("strong", label), node("br"), node("span", Object.keys(rules).length ? "Every other passport" : "Every passport", "note"), node("br"), note || "This needs an answer from the authority itself. Ask before you book.", ...(url ? [node("br"), Object.assign(node("a", name || "The authority"), { href: url })] : []));
  box.append(row);
}

const saved = Object.fromEntries(Object.entries(SAVED).map(([key, check]) => [key, { ...check, live: false }]));
showEntry(saved);
show(saved);
const all = [...new Set([...visits.flatMap(([visit]) => pagesFor({ items: ids, visit })), ...Object.keys(RULES.entry ? RULES.sources : {}).filter((key) => key.startsWith("entry_"))])];
const { checks } = await checkPages(all);
show(checks);
showEntry(checks);
