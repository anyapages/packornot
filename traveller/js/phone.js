import { button, node } from "./dom.js";

let phone;
export function watchPhone() {
  phone = matchMedia("(max-width: 600px), (max-width: 960px) and (max-height: 500px)");
  phone.addEventListener("change", arrangeOpening);
  document.querySelector(".intro h1").after(node("p", "Ava’s trip · London → Singapore → Sydney", "phone-route"));
}

// Move the real controls so keyboard and reading order follow the picture on rotation.
export function arrangeOpening() {
  const footer = document.querySelector("footer.guide");
  const opening = document.body.dataset.screen === "opening";
  const compact = phone.matches && opening;
  const check = document.querySelector("#check");
  const shortcuts = document.querySelectorAll('.quick-links .chewing, .guide > .chewing, .quick-links .compare, .guide > .compare, [aria-controls="assistant"]');
  const fold = document.querySelector("details.gum");
  const below = document.querySelector(".below");
  const explore = check.querySelector(".plain.explore");
  if (opening && explore) explore.textContent = compact ? "Check my own bag" : "Check my bag";
  if (compact) {
    if (footer) {
      check.after(footer);
      const details = footer.querySelector("details");
      if (below.parentNode !== details) {
        const first = details.querySelector("p");
        if (details.moveBefore) details.moveBefore(below, first);
        else details.insertBefore(below, first);
      }
      details.append(fold, footer.querySelector(".legal-links"), footer.querySelector(".signature"));
      footer.prepend(...shortcuts);
    }
  } else {
    if (footer?.closest(".stage")) {
      const main = document.querySelector("main");
      if (main.moveBefore) main.moveBefore(below, null);
      else main.append(below);
      document.body.append(footer);
      footer.append(footer.querySelector(".legal-links"), footer.querySelector(".signature"));
      footer.querySelector("details").open = false;
      if (opening) check.append(fold);
      else fold?.remove();
      if (opening) check.querySelector(".quick-links").append(...shortcuts);
      else for (const shortcut of shortcuts) shortcut.remove();
    }
  }
}

// Keep the quotation, its source and the save control together in reading order.
export function sheetEvidence(parts, answer, hotel, scored) {
  if (!phone.matches) return;
  const heading = parts.shift();
  // A guess keeps the heading that says whether it was right.
  if (answer.verdict === "fine" && !hotel && !scored) heading.textContent = answer.label;
  if (answer.verdict === "permission" && hotel) heading.textContent = "Approval needed to leave the airport";
  const reason = node("p", hotel ? "Ava would clear immigration with medicine that contains codeine."
    : "Ava stays in transit with medicine that contains codeine.", "sheet-reason");
  const citation = parts.find(el => el.matches(".source"));
  shortSource(citation, answer, "HSA");
  const proof = node("details", undefined, "sheet-details");
  proof.append(node("summary", "Source details"));
  const quotes = [];
  const rest = [];
  for (const part of parts) {
    if (part.matches("blockquote")) quotes.push(part);
    else if (part.matches(".proof, .dates, h3")) proof.append(part);
    else if (part !== citation && !part.matches(".airport-save")) rest.push(part);
  }
  const save = parts.filter(el => el.matches(".airport-save"));
  parts.splice(0, parts.length, heading, reason, ...quotes, citation, ...save, ...rest, proof);
}

function shortSource(citation, answer, label) {
  const link = citation.querySelector("a");
  if (link) {
    const name = label || new URL(link.href).hostname.replace(/^www\./, "");
    link.ariaLabel = name + " · " + link.textContent;
    link.textContent = name;
  }
  if (answer.checkedAt) citation.append(" · " + (answer.live ? "Checked " : "Saved ") +
    new Date(answer.checkedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }));
}

export function focusQuickAnswer(box) {
  if (!phone.matches) return;
  const heading = box.querySelector("h2:not([hidden])");
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  box.scrollTop = 0;
}

export function quickEvidence(card, answer) {
  if (!phone?.matches || !answer.url) return;
  const source = card.querySelector(":scope > .source");
  const save = card.querySelector(":scope > .airport-save");
  if (!source || !save) return;
  save.querySelector("button").textContent = "Save card for the airport";
  shortSource(source, answer);
  const proof = node("details", undefined, "sheet-details");
  proof.append(node("summary", "Source details"));
  proof.append(...card.querySelectorAll(":scope > .dates, :scope > .proof, :scope > .source + .note"));
  save.before(source);
  save.after(proof);
}

export function answerSheet(root, close) {
  if (!phone.matches || !document.body.hasAttribute("data-opening")) return;
  const sheet = node("dialog", undefined, "answer-sheet");
  const heading = root.querySelector("h2");
  heading.id = "sheet-title";
  sheet.setAttribute("aria-labelledby", heading.id);
  const dismiss = button("×", "dismiss", () => sheet.close());
  dismiss.ariaLabel = "Close";
  sheet.append(dismiss, ...root.childNodes);
  for (const save of sheet.querySelectorAll(".airport-save button")) save.textContent = "Save card for the airport";
  // Keep the spoken versions available without interrupting the evidence.
  const save = sheet.querySelector(":scope > .airport-save");
  if (save) {
    const listen = node("div", undefined, "sheet-listen");
    listen.append(...sheet.querySelectorAll(":scope > [data-testid^=read-], :scope > [data-testid^=read-] + output"));
    if (listen.childElementCount) save.after(listen);
  }
  root.append(sheet);
  sheet.onclose = close;
  sheet.showModal();
  sheet.scrollTop = 0;
}
