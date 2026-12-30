// A desk asks back when its own rule depends on something the request did not say. Your agent
// knows only what you told it. It passes on one answer, and these are the words that go.
import { airportButton } from "./airport.js";
import { quote, source as from } from "./answers.js";
import { button, node } from "./dom.js";
import { look } from "./look.js";
import { byAmount } from "./said.js";
import { recipient, deskName } from "./talk.js";

/** Answers that mean something else on every list, so they are never used for another desk. */
const HERE_ONLY = ["none of these", "not sure"];

/**
 * What the traveller already said about this thing, when it settles this question too.
 * :param sentence: The question they typed. "Beef sandwich" has already said what is in it.
 */
export function knownAnswer(question, facts = [], sentence = "") {
  const { options } = question;
  const text = / (no|not|without|free) /.test(` ${sentence.toLowerCase()} `) ? "" : ` ${sentence.toLowerCase().replace(/[^\p{L}\p{N}%]+/gu, " ")} `;
  const said = options.filter(({ say, also }) => !HERE_ONLY.includes(say) && [say, ...also].some((name) => facts.includes(name) || text.includes(` ${name.toLowerCase()} `))).map(({ say }) => say);
  // "A 20-day supply" has answered "How many days?".
  return said.length || !sentence ? said : (byAmount(question, sentence) || []).map(({ say }) => say);
}

/**
 * :param options.request: Gives the whole text for the desk, with these answers in it.
 * :param options.onTell: Called with the answers the traveller chose.
 */
export function askBack({ desk, question, example, ...said }, { request, onTell }) {
  const reason = node("p", undefined, "source");
  reason.append("It asks because of this sentence: ");
  const box = node("div", undefined, "why");
  box.append(reason, ...quote(said), from(said), ...airportButton(question.ask, [said]));
  const note = node("p", [question.help, recipient(desk)].filter(Boolean).join(" "), "note");
  const row = node("div", undefined, "choices");
  if (!question.many) {
    row.append(...question.options.map(({ say }) => {
      const press = button(say, "quiet", () => onTell([say]));
      press.dataset.say = say;
      return press;
    }));
    return [...look(question.look, example), note, row, node("p", `One press sends “${request(["your answer"])}”, with that answer in it and nothing else.`, "note"), ...(said.words ? [box] : [])];
  }
  // Several can be true at once, so these are ticked and then sent together.
  row.setAttribute("role", "group");
  row.ariaLabel = question.ask;
  const form = node("form");
  const send = button(`Tell ${deskName(desk)}`, "primary", () => {});
  send.type = "submit";
  send.dataset.testid = "tell";
  const all = node("p", "", "note");
  all.setAttribute("role", "status");
  const chosen = () => [...row.querySelectorAll(":checked")].map(({ value }) => value);
  row.append(...question.options.map(({ say }) => {
    const label = node("label");
    const tick = Object.assign(node("input"), { type: "checkbox", value: say });
    tick.dataset.say = say;
    tick.addEventListener("change", () => {
      if (tick.checked) for (const other of row.querySelectorAll(":checked")) if (other !== tick && (HERE_ONLY.includes(say) || HERE_ONLY.includes(other.value))) other.checked = false;
      all.textContent = chosen().length ? `It will send: “${request(chosen())}”` : "";
    });
    label.append(tick, node("span", say));
    return label;
  }));
  form.append(note, row, all, send);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (chosen().length) onTell(chosen());
    else all.textContent = "Tick at least one first. “Not sure” is fine.";
  });
  return [...look(question.look, example), form, ...(said.words ? [box] : [])];
}
