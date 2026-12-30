// What the traveller's agent and a country's desk say to each other, line by line. The agent's
// lines are the exact words that were sent. The desk's lines are what its own code returned.
import { node } from "./dom.js";
import { say } from "./say.js";
import { the } from "./trip.js";

export const deskName = (desk) => `${the(desk)[0].toUpperCase()}${the(desk).slice(1)}'s desk`;
export const recipient = (desk) => `Your question goes to the desk for ${the(desk)}, not to the government.`;
const MOST = 4;

export class Talk {
  list = Object.assign(node("ol", undefined, "talk"), { ariaLabel: "What the two agents say" });

  line(who, name, texts, id = "") {
    const line = node("li");
    line.dataset.who = who;
    const words = node("div", undefined, "words");
    if (id) words.id = id;
    words.append(...texts.map((text) => node("p", text)));
    line.append(node("b", name), words);
    this.list.append(line);
    return line;
  }

  /** :param text: Every word of the request, as it is sent. */
  agent(text) { return this.line("agent", "Your AI agent", [text]); }

  desk({ desk, answers, entry = null }) {
    const open = answers.filter(({ question }) => question);
    const done = answers.length - open.length;
    // While something is open, the question matters. The settled answers are shown whole in the result.
    const texts = open.length
      ? [...(done ? [`${done} ${done === 1 ? "thing is" : "things are"} settled.`] : []), ...open.map(({ name, question }) => (answers.length > 1 ? `${name}: ${question.ask}` : question.ask))]
      : answers.map(({ name, label }) => (answers.length > 1 ? `${name}: ${label}` : label));
    if (entry) texts.unshift(answers.length ? `Passport: ${entry.label}` : entry.label);
    const rest = texts.length - MOST;
    const shown = rest > 1 ? [...texts.slice(0, MOST), `And ${rest} more`] : texts;
    say(`${deskName(desk)}: ${shown.map((text) => text.replace(/\.$/, "")).join(". ")}`);
    return this.line("desk", deskName(desk), shown);
  }
}

/** The words that wait for a yes, in the same shape as the lines that were sent. */
export function draft(text) {
  const talk = new Talk();
  talk.line("agent", "Your AI agent sends", [text], "sent").dataset.draft = "true";
  return talk.list;
}
