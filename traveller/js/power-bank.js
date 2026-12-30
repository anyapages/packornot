import { bankShare, bankSize, LIMITS } from "./bank-size.js";
import { button, node } from "./dom.js";
import { today } from "./words.js";

function source(url, label = "Read the IATA page") {
  return Object.assign(node("a", label), { href: url, target: "_blank", rel: "noopener" });
}

function calculator() {
  const panel = node("section", undefined, "bank-size");
  const label = node("label", "mAh on the label");
  label.htmlFor = "bank-number";
  const input = Object.assign(node("input"), { id: label.htmlFor, inputMode: "numeric", autocomplete: "off" });
  const units = button("My label says Wh", "plain", () => {
    picks.hidden = !picks.hidden;
    input.inputMode = picks.hidden ? "decimal" : "numeric";
    label.textContent = picks.hidden ? "Wh on the label" : "mAh on the label";
    units.textContent = picks.hidden ? "My label says mAh" : "My label says Wh";
    input.value = "";
    draw();
    input.focus();
  });
  const row = node("div", undefined, "bank-units");
  row.append(label, units);
  const picks = node("div", undefined, "bank-picks");
  for (const size of [10000, 20000, 27000, 30000, 40000]) {
    const value = size.toLocaleString("en-GB");
    picks.append(button(value, "quiet", () => {
      input.value = value;
      draw();
    }));
  }
  const answer = node("div");
  const announcement = node("div", undefined, "unseen");
  announcement.setAttribute("role", "status");
  announcement.setAttribute("aria-atomic", "true");
  const evidence = node("details");
  const feedback = node("p", undefined, "note");
  feedback.setAttribute("role", "status");
  let text, timer, pause;
  const send = button("Send to a friend", "primary", async () => {
    const message = text;
    if (navigator.share) {
      try {
        await navigator.share({ text: message });
        return;
      } catch (error) {
        if (error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(message);
      if (message !== text) return;
      feedback.textContent = "Copied";
      clearTimeout(timer);
      timer = setTimeout(() => { feedback.textContent = ""; }, 2000);
    } catch {
      feedback.textContent = "Copy this message: " + message;
    }
  });

  function draw() {
    const result = bankSize(input.value, picks.hidden ? "Wh" : "mAh", today());
    text = bankShare(result);
    for (const pick of picks.children) pick.setAttribute("aria-pressed", String(pick.textContent === input.value.trim()));
    clearTimeout(timer);
    feedback.textContent = "";
    // Display each edit immediately and read the complete number after typing pauses.
    clearTimeout(pause);
    pause = setTimeout(() => {
      announcement.textContent = [...answer.children].map(part => part.textContent).join(" ");
    }, 350);
    send.hidden = evidence.hidden = !text;
    evidence.open = false;
    if (!text) {
      answer.replaceChildren(...(result.error ? [node("p", result.error)] : []), ...(result.url ? [source(result.url)] : []));
      return;
    }
    const parts = [node("h2", result.title, result.allowed ? "" : "bank-no"), node("p", result.detail)];
    evidence.replaceChildren(node("summary", "Official sentence"), node("blockquote", result.words), source(result.url));
    if (result.allowed) {
      const china = node("blockquote", LIMITS.china.words);
      china.lang = "zh";
      parts.push(node("p", LIMITS.words));
      evidence.append(node("blockquote", LIMITS.two.words), source(LIMITS.two.url), china,
        node("p", "Our translation: " + LIMITS.china.translation), source(LIMITS.china.url, "Read China’s notice"));
    }
    if (result.approval) {
      parts.push(node("p", "Flying before then? Ask your airline to approve it."));
      evidence.append(node("blockquote", result.approval.words), source(result.approval.url));
    }
    if (result.refusedBefore) parts.push(node("p", "It can’t fly before then either."));
    answer.replaceChildren(...parts);
  }

  input.addEventListener("input", draw);
  panel.append(row, input, picks, answer, announcement, evidence, send, feedback);
  draw();
  return panel;
}

export function mountPowerBank() {
  const hash = "#power-bank";
  const home = location.pathname + location.search;
  const logo = document.querySelector(".top .name");
  const back = Object.assign(node("a", undefined, "name"), { href: home, ariaLabel: "Back to the opening screen" });
  back.append(...logo.cloneNode(true).childNodes);
  back.onclick = event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.back();
  };
  const title = document.querySelector(".intro h1");
  const heading = Object.assign(node("h1", "Can my power bank fly?"), { tabIndex: -1 });
  let panel;
  function route() {
    if (location.hash === hash) {
      if (panel) return;
      if (document.body.dataset.screen !== "opening") return location.reload();
      history.replaceState({ bank: true }, "", hash);
      document.body.dataset.bank = "";
      logo.replaceWith(back);
      title.replaceWith(heading);
      panel = calculator();
      document.querySelector("#check").before(panel);
      heading.focus({ preventScroll: true });
    } else if (panel) {
      delete document.body.dataset.bank;
      back.replaceWith(logo);
      heading.replaceWith(title);
      panel.remove();
      panel = null;
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    } else return;
    window.scrollTo(0, 0);
  }
  // Give a shared link the same Back destination as a visit from the opening screen.
  if (location.hash === hash && !history.state?.bank) {
    history.replaceState(null, "", home);
    history.pushState({ bank: true }, "", hash);
  }
  addEventListener("hashchange", route);
  route();
}
