// The live list of what is happening: one line for each real event, with its measured time.
// Nothing here waits or is played back. A line appears when the thing it names begins. A
// screen reader hears each line once, see say.js.
import { node } from "./dom.js";
import { say } from "./say.js";
import { the } from "./trip.js";
import { checked, JUST_NOW_SECONDS, seconds } from "./words.js";

export class Steps {
  /** :param quietly: The desk was asked before. What it does was said then, so now only its answer is. */
  constructor(desk, { quietly = false } = {}) {
    this.desk = desk;
    this.quietly = quietly;
    this.said = new Set();
    this.began = performance.now();
    this.list = node("ol", undefined, "steps");
    this.pages = new Map();
    this.line("open", `Asking ${the(desk)}'s own site`);
  }

  /** Two pages of one site give the same line twice. It is said once. */
  say(text) {
    if (!this.quietly && !this.said.has(text)) say(text);
    this.said.add(text);
  }

  line(state, text, time = "") {
    this.say(text);
    const line = node("li");
    line.dataset.state = state;
    line.append(node("span", text), node("span", time, "took"));
    this.list.append(line);
    return line;
  }

  settle(line, state, text, time = "") {
    if (state !== "open") this.say(text);
    line.dataset.state = state;
    line.firstChild.textContent = text;
    line.lastChild.textContent = time;
  }

  /** One step sent by the desk's own code, see watchDesks(). */
  add(step) {
    // The answer can overtake the last steps by a moment. Anything later belongs to a question typed in the chat.
    if (step.desk !== this.desk || (this.last && performance.now() - this.ended > 2000)) return;
    if (step.step === "opening") {
      if (!this.pages.size) this.settle(this.list.firstChild, "done", "Its site has the question", seconds(performance.now() - this.began));
      const line = this.line("open", `Opening ${step.host}`);
      this.pages.set(step.source, line);
      setTimeout(() => { if (line.dataset.state === "open" && !this.last) this.settle(line, "open", `Still waiting for ${step.host}`); }, 4000);
    }
    const line = this.pages.get(step.source);
    if (step.step === "read" && line) {
      if (step.age < JUST_NOW_SECONDS) this.settle(line, "done", `Read ${step.host}`, seconds(step.tookMs));
      else this.settle(line, "done", `${step.host} was read ${checked({ ...step, live: true })}`);
    }
    if (step.step === "saved" && line) this.settle(line, "saved", `${step.host} ${step.why}. Using our check of ${checked({ ...step, live: false })}`);
    if (step.step === "answered") {
      const all = step.kept === step.of;
      const line = this.line(all ? "done" : "saved", all ? "The sentences are still there" : `${step.of - step.kept} of ${step.of} must be checked again`);
      if (this.last) this.list.insertBefore(line, this.last);
    }
  }

  end(answered) {
    this.ended = performance.now();
    this.last = this.line(answered ? "done" : "saved", answered ? "Answer back" : "No answer came back", seconds(performance.now() - this.began));
  }
}
