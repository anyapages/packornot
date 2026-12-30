// The small box for other websites. It stands in a frame, so none of this code runs in the page
// that shows it. It asks one desk about one thing, and only after a yes to the exact words.
import { whole } from "./answers.js";
import { askBack } from "./ask-back.js";
import { askDesk } from "./ask-desk.js";
import { answersTo } from "./desk-answers.js";
import { button, node } from "./dom.js";
import { recipient, deskName } from "./talk.js";
import { DESKS, ITEMS, the, trip, USUAL_ITEMS } from "./trip.js";
import { asOf } from "./when.js";
import { today } from "./words.js";

const form = document.querySelector("form");
const root = document.querySelector("#check");
const { thing, to } = form.elements;
const option = (value, text) => Object.assign(node("option", text), { value });
for (const [label, items] of [["What people ask about most", ITEMS.slice(0, USUAL_ITEMS)], ["Everything else", ITEMS.slice(USUAL_ITEMS)]]) {
  const group = Object.assign(node("optgroup"), { label });
  group.append(...items.map(({ id, name }) => option(id, name)));
  thing.append(group);
}
to.append(...Object.entries(DESKS).map(([id, { place }]) => option(id, place)));
// The page around the box may choose what it starts with. A name we do not know changes nothing.
const wish = new URLSearchParams(location.search);
if (ITEMS.some(({ id }) => id === wish.get("thing"))) thing.value = wish.get("thing");
if (Object.hasOwn(DESKS, wish.get("to") || "")) to.value = wish.get("to");

const show = (...parts) => {
  root.replaceChildren(...parts);
  const heading = root.querySelector("h2");
  if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); root.scrollIntoView({ block: "start" }); }
};
const row = (...parts) => { const line = node("div", undefined, "buttons"); line.append(...parts); return line; };

/** Only the newest question may write in the box. */
let turn = 0;
function start(told = []) {
  const mine = turn += 1;
  const [desk, item] = [to.value, thing.value];
  const request = (says) => trip.request({ desk, visit: "enter", items: [item], told: { [item]: says } });
  const send = async (says) => {
    const text = request(says);
    show(node("h2", `Asking ${the(desk)}`), node("p", "Its own site opens the official page now."));
    const heard = await askDesk(desk, text);
    if (mine !== turn) return;
    const [answer] = heard ? answersTo([item], heard).map((one) => asOf(one, today())) : [];
    if (!answer) { show(node("h2", `${deskName(desk)} did not answer`), node("p", "That does not mean it is allowed. Try again, or ask the embassy."), row(button("Try again", "quiet", () => send(says)))); return; }
    if (answer.question) { show(node("h2", `${deskName(desk)} asks back`), node("p", answer.question.ask), ...askBack({ desk, ...answer }, { request: (more) => request([...says, ...more]), onTell: (more) => send([...says, ...more]) })); return; }
    show(node("h2", `${answer.name} to ${the(desk)}: ${answer.label[0].toLowerCase()}${answer.label.slice(1)}`), ...whole(answer, heard.contact, "", the(desk)));
  };
  const yes = button("Yes, ask", "primary", () => send(told));
  yes.dataset.testid = "yes";
  show(node("h2", `Shall I ask ${the(desk)}?`), node("p", `${recipient(desk)} Only the words below are sent.`), node("p", request(told), "words"), row(yes, button("No", "quiet", () => { turn += 1; show(); })));
}
form.addEventListener("submit", (event) => { event.preventDefault(); start(); });
form.addEventListener("change", () => { turn += 1; show(); });
