// The saved result. It needs no assistant, no scene and no signal.
import { openCard, savedCard } from "./airport.js";
import { button, node } from "./dom.js";
import { issuer } from "./issuer.js";
import { kept } from "./keep.js";
import { liquidsCard } from "./liquids.js";
import { CARE, resultOf } from "./result.js";
import { clock, day } from "./words.js";

window.addEventListener("hashchange", () => location.reload());
const root = document.querySelector("#check");
const result = kept();
const card = savedCard();
if (card && location.hash !== "#bag") openCard(root, card, issuer.question);
else if (location.hash === "#airport" || location.hash === "#online") root.replaceChildren(node("h1", "No airport card saved"));
else if (!result) root.replaceChildren(node("h1", "Nothing saved yet"), node("p", "Check a bag first, then press Save."));
else {
  const { title, parts } = resultOf(result, { open: true });
  const state = node("p", "", "note");
  state.setAttribute("role", "status");
  const row = node("div", undefined, "buttons");
  if (card) row.append(Object.assign(node("a", "Airport card"), { href: "#airport" }));
  row.append(button("Print", "quiet", () => print()));
  root.replaceChildren(node("h1", title), ...parts, ...(result.liquids && !result.cancelled ? [liquidsCard(result.liquids)] : []), node("p", `Saved ${day(result.keptAt)}, ${clock(result.keptAt)}. ${CARE}`, "note"), state, row);
  const names = await globalThis.caches?.keys().catch(() => []);
  if (names?.some((name) => name.startsWith("bag-"))) state.textContent = "Saved on this device. This page opens without signal.";
}
