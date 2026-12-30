// The step between an answer and a link: the sender sees everything that would be in it, and
// anything about their health is left out until they tick it.
import { button, node } from "./dom.js";
import { dare, firstTicks, LEAST, linkFor, MOST, personal } from "./friend.js";
import { fieldButton } from "./photo.js";

const names = (list) => new Intl.ListFormat("en-GB").format(list);

/**
 * :param game: What gameOf() found in the last answer. With `page`, the first screen itself is the game, so its address is the link.
 * :param options.where: The country, as said inside a sentence.
 * :param options.nameOf: The name of a thing, for its id. :param options.onBack: Go back to the answer.
 */
export function sendBag(game, { where, nameOf, onBack }) {
  const form = node("form", undefined, "send");
  const lines = (title, ids, more) => {
    const set = node("fieldset", undefined, "items");
    set.append(node("legend", title), ...more, ...ids.map((id) => {
      const label = node("label");
      label.append(Object.assign(node("input"), { type: "checkbox", name: "thing", value: id, checked: ticked.includes(id) }), node("span", nameOf(id)));
      return label;
    }));
    return set;
  };
  const ticked = firstTicks(game);
  const held = game.packed.filter(personal);
  if (!game.page) form.append(lines("From your bag", game.packed, held.length ? [node("p", "Medicines and other private things stay out until you tick them.", "note")] : []));
  if (game.among.length) form.append(lines("Hide it among", game.among, []));
  const told = node("p", "", "note");
  told.setAttribute("role", "status");
  const words = node("p", "", "dare");
  const link = Object.assign(node("input"), { type: "text", readOnly: true, ariaLabel: "The link" });
  link.addEventListener("focus", () => link.select());
  const copy = fieldButton("copy", "Copy the link", async () => {
    try { await navigator.clipboard.writeText(`${words.textContent} ${link.value}`); told.textContent = "Copied, with the question. Paste it to a friend."; } catch { link.focus(); told.textContent = "Your browser did not copy it. The link is selected, so copy it from there."; }
  });
  copy.dataset.testid = "copy";
  const field = node("div", undefined, "field");
  field.append(link, copy);
  const look = Object.assign(node("a", "See what they see"), { target: "_blank", rel: "noopener" });
  const row = node("div", undefined, "buttons");
  if (navigator.share) {
    const share = button("Send it", "primary", () => navigator.share({ text: words.textContent, url: link.value }).catch(() => {}));
    share.dataset.testid = "send";
    row.append(share);
  }
  row.append(button("Back to the answer", "quiet", onBack));
  const ready = node("div");
  const seen = node("p");
  seen.append(look);
  ready.append(words, field, seen, ...(game.page ? [] : [node("p", "The bag is inside the link itself. This page keeps no copy, and the answer is not in it.", "note")]));
  const change = (event) => {
    const boxes = [...form.querySelectorAll("[name=thing]")];
    let things = boxes.filter(({ checked }) => checked).map(({ value }) => value);
    const over = things.length > MOST;
    if (over) { event.target.checked = false; things = things.filter((id) => id !== event.target.value); }
    const count = things.filter((id) => game.banned.includes(id)).length;
    const open = Boolean(game.page) || (count > 0 && things.length >= LEAST);
    ready.hidden = !open;
    for (const press of row.querySelectorAll(".primary")) press.hidden = !open;
    told.textContent = over ? `${MOST} things make a fair guess. Untick one first.` : open ? "" : !count ? `Nothing to guess yet. The answer is ${names(game.banned.map((id) => nameOf(id).toLowerCase()))}. Tick it if your friend may see it.` : "Tick one more thing to hide it among.";
    words.textContent = game.page ? `One thing in this bag is banned in ${where}. Can you guess which?` : dare(count, where);
    link.value = look.href = game.page ? new URL(location.pathname, location.href).href : linkFor(location.href, { to: game.to, things });
  };
  form.addEventListener("change", change);
  form.addEventListener("submit", (event) => event.preventDefault());
  form.append(told, ready, row);
  change();
  return [node("h2", "Let a friend guess"), node("p", `They guess first. Then their own agent asks the desk for ${where}.`), form];
}
