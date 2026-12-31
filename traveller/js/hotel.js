import { airportButton } from "./airport.js";
import { node, button } from "./dom.js";
import { isOld } from "./keep.js";
import { day } from "./words.js";
import { transit, entry, australia } from "./example.js";

function proof(place, answer) {
  const details = node("details", undefined, "journal");
  const source = node("a", answer.source);
  source.href = answer.url;
  const summary = node("summary");
  const label = isOld(answer.checkedAt) ? "Check again before you fly" : answer.label.trim();
  const line = node("span", place + " · ");
  line.append(node("span", label, "hotel-label"));
  line.append(node("small", "Saved check, " + day(answer.checkedAt)));
  summary.append(line);
  details.append(summary, node("blockquote", answer.words));
  if (answer.apply?.words) details.append(node("blockquote", answer.apply.words));
  details.append(source, ...airportButton(`Can I take codeine painkillers ${answer === transit ? "through" : "into"} ${place}?`, [answer, answer.apply]));
  return details;
}

export function hotel() {
  const main = node("main", undefined, "wrap desk hotel");
  const home = node("a", "Pack or Not");
  home.href = "/";
  const ava = node("img");
  Object.assign(ava, { src: "/ava.svg", alt: "Ava with her suitcase" });
  const result = node("section");
  const full = node("a", "Ask both desks yourself");
  full.href = "/";
  main.append(ava, home, node("h1", "Painkillers in Singapore"),
    node("p", "Ava is flying to Sydney. Her painkillers contain a controlled substance."),
    node("p", "No AI model needed for this one", "note"),
    result, full);
  document.body.removeAttribute("data-opening");
  document.body.className = "";
  document.body.replaceChildren(main, document.querySelector("footer"));
  function show(enter, focus) {
    const singapore = enter ? entry : transit;
    const stale = isOld(singapore.checkedAt);
    const title = node("h2", stale ? "Check again before you fly" : enter ? "Singapore changed its answer" : "Changing planes");
    title.tabIndex = -1;
    result.replaceChildren(title,
      node("p", stale ? "The Singapore check is over 30 days old." : enter ? "Ava leaves the airport for a hotel. She needs approval. Apply at least 2 weeks before arrival." :
        "Ava stays in the transit zone. She needs no approval in Singapore."),
      button(enter ? "Return to transit" : "Leave the airport", "primary", () => show(!enter, true)),
      node("p", isOld(australia.checkedAt) ? "Australia · Check again before you fly" : enter ? "Australia’s answer stayed the same. Carry a prescription or a doctor’s letter." :
        "Australia asks for a prescription or a doctor’s letter."),
      proof("Singapore", singapore), proof("Australia", australia));
    if (focus) title.focus();
  }
  show(false, false);
}
