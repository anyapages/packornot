// For questions typed in the chat. The words in the chat are the AI model's, and a model can
// repeat an answer wrongly. So what the desk's code returned is put under them, with its
// sentence and dates.
import { verdict, whole } from "./answers.js";
import { button, node } from "./dom.js";
import { showRoutes } from "./kinds.js";
import { DESKS, the } from "./trip.js";
import { visaCard } from "./visa.js";

const said = document.querySelector("#said");

export const clearTyped = () => said.replaceChildren();

export function showTyped({ desk, answers, contact, vague, entry, routes = [] }, onQuestion) {
  showRoutes(said, routes, DESKS[desk]);
  if (vague.length) said.append(node("p", `“${vague.join("”, “")}” can be many different medicines. Ask again with the active ingredient printed on the box.`));
  if (entry) said.append(visaCard(desk, entry));
  if (!answers.length) return;
  const table = node("div", undefined, "route");
  for (const answer of answers) {
    const line = node("details");
    line.open = answers.length === 1;
    const head = node("summary");
    const cell = node("span", undefined, "cell");
    cell.append(verdict(answer));
    head.append(node("strong", answer.name), cell);
    line.append(head, ...whole(answer, contact));
    if (answer.question) line.append(button("Answer its question", "quiet", () => onQuestion(answer)));
    table.append(line);
  }
  // A second lookup for the same items replaces the outstanding question.
  const key = JSON.stringify([desk, answers.map(answer => answer.item)]);
  const previous = [...said.children].find(child => child.dataset.lookup === key);
  table.dataset.lookup = key;
  if (previous) previous.replaceWith(table);
  else said.append(node("h3", `What ${the(desk)}'s desk answered`), table);
}
