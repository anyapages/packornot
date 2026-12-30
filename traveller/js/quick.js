import { button, node } from "./dom.js";
import { entryFor, evidenceFor } from "./entry-core.js";
import { liquidsCard, sizeField } from "./liquids.js";
import { DESKS, VISA } from "./desks.js";
import { visaCard } from "./visa.js";
import { issuer } from "./issuer.js";
import { quote, source } from "./answers.js";
import { airportButton, savedCard } from "./airport.js";
import { focusQuickAnswer, quickEvidence } from "./phone.js";
import { isOld } from "./keep.js";
import { day } from "./words.js";
import { countryPicker } from "./country-picker.js";

const bags = { handbag: "Handbag", cabin: "Cabin bag", checked: "Suitcase" };
const shapes = {
  handbag: '<path d="M9 12Q9 2 16 2T23 12"/><path fill="#ff8863" d="M5 11H27L30 28H2Z"/><path d="M6 12Q16 25 26 12M15 19H17"/>',
  cabin: '<path d="M12 10V3H20V10M9 27V30M23 27V30"/><rect x="6" y="9" width="20" height="18" rx="4" fill="#ffcf4d"/><path d="M10 16H22V24H10Z"/>',
  checked: '<path d="M12 6V2H20V6M9 28V30M23 28V30"/><rect x="5" y="6" width="22" height="22" rx="4" fill="#9cc6e6"/><path d="M11 10V24M16 10V24M21 10V24"/>',
};

function panel(title) {
  const box = node("dialog", undefined, "quick");
  box.ariaLabel = title;
  const close = button("Close", "quiet", () => box.close());
  close.ariaLabel = "Close";
  box.append(close);
  box.addEventListener("close", () => box.remove());
  document.body.append(box);
  return box;
}

function tripDetails(label) {
  const edit = node("details", undefined, "edit-trip");
  const summary = node("summary");
  const action = node("strong", "Change");
  summary.append(label, action);
  edit.append(summary);
  edit.ontoggle = () => { action.textContent = edit.open ? "Done" : "Change"; };
  return edit;
}

function bottle(check, choice) {
  const box = panel("Liquids at security");
  const bag = node("p", undefined, "bag-label");
  box.append(bag);
  const form = node("form");
  form.autocomplete = "off";
  form.onsubmit = event => event.preventDefault();
  const places = new Map(check.airports);
  places.set("LHR", { ...places.get("LHR"), city: "Heathrow" });
  const airports = [...places.values()].map(({ code, city }) => [code, city]).sort((a, b) => a[1].localeCompare(b[1]));
  const result = node("div");
  result.ariaLive = "polite";
  const description = node("span");
  const edit = tripDetails(description);
  edit.append(form);
  let ml = 150;
  const draw = () => {
    const { from, via, to, kind } = form.elements;
    bag.textContent = bags[kind.value];
    const item = form.elements.namedItem("item");
    const out = [from.value, via.value].filter(Boolean).map(code => places.get(code));
    const home = places.get(to.value);
    const liquid = item.value ? item.selectedOptions[0].text : "bottle";
    description.textContent = (ml ? ml + " ml " : "") + liquid + ", " + out.map(place => place.city).join(" via ") + " to " + home.city;
    if (new Set([from.value, via.value, to.value]).size < 3) {
      result.replaceChildren(node("p", "Choose a different airport for each stop."));
      return;
    }
    const destination = home.country === "AU" ? "australia" : "";
    result.replaceChildren(liquidsCard({ compact: true, formatEvidence: quickEvidence, out, home, to: destination, ml, kind: kind.value, things: item.value ? [item.value] : [] }));
  };
  form.append(choice("Bag", "kind", [["handbag", "Handbag"], ["cabin", "Cabin bag"], ["checked", "Suitcase"]], check.kind),
    choice("Liquid", "item", [["", "Bottle"], ["duty-free", "Duty-free"], ["baby-food", "Baby milk"], ["spray", "Spray"]]),
    sizeField(ml, value => { ml = value; draw(); }),
    choice("From", "from", airports, "LHR"), choice("Change in", "via", [["", "Direct"], ...airports]), choice("To", "to", airports, "SYD"));
  form.onchange = event => {
    if (event.target.name === "kind") check.chooseBag(event.target.value);
    if (event.target.tagName === "SELECT") draw();
  };
  box.append(edit, result);
  box.showModal();
  draw();
  focusQuickAnswer(box);
}

async function passport(check, choice) {
  const box = panel("Do I need a visa?");
  const note = node("p", "Your passport stays on this device.", "note");
  const question = node("h2", "Do I need a visa?");
  box.append(question, note);
  box.classList.add("visa-box");
  box.showModal();
  focusQuickAnswer(box);
  try {
    const [{ default: books }] = await Promise.all([import("./visas.js"), check.world.load()]);
    const destinations = Object.keys(books).map(id => [id, DESKS[id].place]);
    const visiting = choice("Visiting", "destination", [["", ""], ...destinations], "").querySelector("select");
    const select = check.line.passport.cloneNode(true);
    select.name = "localPassport";
    select.removeAttribute("id");
    select.value = "";
    const to = countryPicker("Visiting", visiting, { codeOf: desk => DESKS[desk].code });
    const who = countryPicker("Your passport", select);
    const result = node("div");
    result.ariaLive = "polite";
    const faq = node("details", undefined, "said");
    faq.append(node("summary", "Does it matter which country issued my Schengen visa?"),
      ...quote(issuer), source(issuer), node("p", "Checked " + day(issuer.checkedAt)),
      ...airportButton(issuer.question, [issuer]));
    const description = node("span", "Trip details");
    const edit = tripDetails(description);
    const summary = edit.querySelector("summary");
    edit.append(to, who, note);
    edit.open = true;
    summary.hidden = true;
    box.append(edit, result, faq);
    if (!matchMedia("(pointer: coarse)").matches) to.input.focus();
    box.onchange = event => {
      if (event.target.tagName !== "SELECT") return;
      result.replaceChildren();
      const ready = Boolean(visiting.value && select.value);
      question.hidden = ready;
      summary.hidden = !ready;
      description.textContent = ready ? select.selectedOptions[0].text + " to " + visiting.selectedOptions[0].text : "Trip details";
      if (!ready) {
        (visiting.value ? who : to).input.focus();
        return;
      }
      edit.open = false;
      const desk = visiting.value;
      const book = books[desk];
      const entry = entryFor(book).entryAnswer({ passport: select.value, visit: "enter" }, book.saved,
        { ...evidenceFor(book, new Map(book.hashes)), now: Date.now() });
      const card = visaCard(desk, entry, { sourceFirst: true });
      if (!entry.url) {
        const page = entry.apply || book.entry.apply;
        const id = Object.keys(book.sources).find(key => book.sources[key].url === page.url);
        const date = book.saved[id]?.checkedAt;
        if (!entry.apply) card.append(Object.assign(node("a", page.name), { href: page.url, rel: "noopener", target: "_blank" }));
        card.append(node("p", date ? "Page checked " + day(date) : "No saved check date for this page.", "note"));
      }
      quickEvidence(card, entry);
      result.append(card);
      const answer = card.querySelector("h2");
      answer.tabIndex = -1;
      answer.focus({ preventScroll: true });
      box.scrollTop = 0;
    };
  } catch {
    note.textContent = "The saved visa rules could not load. Please try again.";
  }
}

/** The gum rule was put on the page when the site was made, with the day it was checked. */
function chewingGum(saved) {
  const box = panel("Chewing gum in Singapore");
  const title = node("h2", saved.querySelector("summary").textContent);
  const rule = [...saved.cloneNode(true).childNodes].filter(part => part.nodeName !== "SUMMARY");
  box.append(title, ...(isOld(saved.dataset.checked) ? [node("p", "Check again before you fly", "next-step")] : []), ...rule);
  box.showModal();
  focusQuickAnswer(box);
}

export function quickChecks(check, choice, more) {
  check.kind ||= "checked";
  const picker = node("div", undefined, "bag-picker");
  picker.setAttribute("role", "group");
  picker.ariaLabel = "Choose your bag";
  const name = node("span");
  picker.append(name);
  check.chooseBag = kind => {
    name.textContent = bags[kind];
    check.kind = kind;
    for (const option of picker.children) if (option !== name) option.setAttribute("aria-pressed", option.dataset.bag === kind);
    const ava = document.querySelector(".hook img");
    ava.src = "ava.svg" + (kind === "checked" ? "" : "#" + kind);
    ava.alt = "Ava with her " + bags[kind].toLowerCase();
    check.scene?.chooseBag(kind);
  };
  for (const [kind, label] of Object.entries(bags)) {
    const option = button("", "", () => check.chooseBag(kind));
    option.dataset.bag = kind;
    option.title = option.ariaLabel = label;
    option.innerHTML = `<svg viewBox="0 0 32 32" width="26" height="26" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${shapes[kind]}</svg>`;
    picker.append(option);
  }
  document.querySelector(".bag-picker")?.remove();
  document.querySelector(".top").append(picker);
  check.chooseBag(check.kind);
  const links = node("div", undefined, "quick-links");
  links.append(button("Check my bag", "plain explore", () => check.explore()));
  more.append(button("150 ml bottle?", "plain", () => bottle(check, choice)));
  if (VISA) {
    const visa = button("Do I need a visa?", "plain", () => passport(check, choice));
    // Fetch the rules as the pointer or focus arrives, so the box opens full.
    for (const type of ["pointerenter", "focus"]) visa.addEventListener(type, () => { import("./visas.js").catch(() => {}); }, { once: true });
    links.append(visa);
  }
  const gum = document.querySelector("#another").content.querySelector(".gum");
  if (gum) links.append(button("Chewing gum?", "plain chewing", () => chewingGum(gum)));
  links.append(button(`${Object.keys(DESKS).length} countries`, "plain compare", () => {
    check.leaveOpening();
    check.around.ask();
  }));
  if (savedCard()) more.append(Object.assign(node("a", "Airport card"), { href: "saved.html#airport" }));
  return links;
}
