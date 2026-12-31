// A country list you can type into. The select stays behind it and holds the value.
import { node } from "./dom.js";
import { NATIONALITIES, PLACES } from "./names.js";

const plain = text => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
let count = 0;

/** Countries whose name, code, everyday name, main city or nationality starts with what was typed. */
export function findCountries(options, typed, codeOf = value => value) {
  const wanted = plain(typed);
  if (!wanted) return options.map(option => ({ ...option, also: "" }));
  const found = [];
  for (const option of options) {
    const name = plain(option.text);
    const code = codeOf(option.value) || "";
    const also = [...(PLACES[code] || []), ...(NATIONALITIES[code] || [])].find(other => plain(other).startsWith(wanted)) || "";
    const rank = name === wanted || code.toLowerCase() === wanted || (also && plain(also) === wanted) ? 0 :
      name.startsWith(wanted) ? 1 : ` ${name}`.includes(` ${wanted}`) ? 2 : also ? 3 : -1;
    if (rank >= 0) found.push({ ...option, rank, also: rank === 3 || (rank === 0 && name !== wanted) ? also : "" });
  }
  return found.sort((a, b) => a.rank - b.rank || a.text.localeCompare(b.text));
}

export function countryPicker(label, select, { placeholder = "Type a country", codeOf, optional = false, inline = false } = {}) {
  const id = `country-${count += 1}`;
  const wrap = node("div", undefined, "country-picker");
  const input = Object.assign(node("input"), { id, type: "text", autocomplete: "off", spellcheck: false, placeholder, enterKeyHint: "done" });
  const list = Object.assign(node("ul"), { id: `${id}-list`, hidden: true });
  input.setAttribute("autocapitalize", "off");
  for (const [name, value] of [["role", "combobox"], ["aria-autocomplete", "list"], ["aria-expanded", "false"], ["aria-controls", list.id]]) input.setAttribute(name, value);
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", label);
  select.hidden = true;
  const choices = () => [...select.options].filter(({ value, disabled }) => value && !disabled).map(({ value, text }) => ({ value, text }));
  let shown = [], active = -1;

  const chosen = () => { input.value = select.value ? select.selectedOptions[0].text : ""; };
  const close = () => {
    list.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  };
  const mark = index => {
    active = index;
    [...list.children].forEach((row, at) => row.setAttribute("aria-selected", String(at === index)));
    const row = shown.length ? list.children[index] : null;
    if (!row) return input.removeAttribute("aria-activedescendant");
    input.setAttribute("aria-activedescendant", row.id);
    list.scrollTop = Math.max(0, row.offsetTop - list.clientHeight / 2);
  };
  const take = option => {
    const changed = select.value !== option.value;
    select.value = option.value;
    chosen();
    close();
    // Choosing what is already shown is a choice too.
    select.dispatchEvent(new Event("picked"));
    if (changed) select.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const open = typed => {
    shown = findCountries(choices(), typed, codeOf);
    list.replaceChildren(...(shown.length ? shown.map((option, at) => {
      const row = Object.assign(node("li", option.text), { id: `${id}-${at}` });
      row.setAttribute("role", "option");
      if (option.also) row.append(node("span", option.also));
      row.onpointerdown = event => event.preventDefault();
      row.onclick = () => take(option);
      return row;
    }) : [node("li", "No country with that name", "none")]));
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
    // Near the bottom of a phone the matches would open under the keyboard.
    const seen = globalThis.visualViewport?.height || innerHeight;
    if (list.getBoundingClientRect().bottom > seen) input.scrollIntoView({ block: "start" });
    mark(typed ? 0 : shown.findIndex(({ value }) => value === select.value));
  };

  input.onclick = () => { if (list.hidden) { input.select(); open(""); } };
  input.oninput = () => open(input.value);
  // Only the finished choice on the select counts as a change.
  input.addEventListener("change", event => event.stopPropagation());
  input.onkeydown = event => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (list.hidden) open("");
      else if (shown.length) mark((active + (event.key === "ArrowDown" ? 1 : active < 0 ? 0 : -1) + shown.length) % shown.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (!list.hidden && shown[active]) take(shown[active]);
    } else if (event.key === "Escape" && !list.hidden) {
      event.preventDefault();
      event.stopPropagation();
      chosen();
      close();
    }
  };
  input.onblur = () => {
    if (optional && select.value && !input.value.trim()) take({ value: "" });
    chosen();
    close();
  };
  select.addEventListener("change", chosen);
  chosen();
  if (inline) input.ariaLabel = label;
  else wrap.append(Object.assign(node("label", label), { htmlFor: id }));
  wrap.append(input, list);
  if (inline) {
    // The line keeps its words. Only the menu becomes a field.
    const old = select.closest("label");
    const words = node("span", old.firstChild.textContent);
    old.replaceWith(words);
    words.append(wrap);
  }
  wrap.append(select);
  return Object.assign(wrap, { input, show: chosen });
}
