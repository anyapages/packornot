// "Show me how": four short steps on the real page. It never opens by itself. It follows what
// the traveller really does, so it never presses yes for them. It stands where the search
// field is, and gives the place back at the last step.
import { button, node } from "./dom.js";

const STEPS = [
  "Pick the thing you think is banned. Your agent will ask the desk for that country here.",
  "Nothing is sent yet. The box holds every word I will send. You decide.",
  "The sentence is the authority's own. The first date is our check. The second is the date on its page.",
  "Now yours. Type a country, a medicine or a whole question.",
];
const ASKING = "Its rule depends on something your agent does not know. So it asks, and you say.";
const WAITING = "Now its own site opens the official page and looks for the sentence.";

export class Guide {
  step = 0;

  constructor() {
    this.form = document.querySelector(".top form");
    this.card = document.querySelector("#guide");
    this.start = document.querySelector("#show-me");
    this.count = node("p", "", "note");
    this.text = node("p", "", "step-text");
    this.text.setAttribute("role", "status");
    this.next = button("Next", "quiet", () => (this.step === 3 ? this.go(4) : this.end()));
    this.skip = button("Skip", "plain", () => this.end());
    const row = node("div", undefined, "buttons");
    row.append(this.next, this.skip);
    this.card.append(this.count, this.text, row);
    this.start.addEventListener("click", () => { this.go(1); this.card.focus(); });
    addEventListener("keydown", (event) => { if (event.key === "Escape" && this.step) this.end(); });
    new MutationObserver(() => this.follow(document.body.dataset.screen)).observe(document.body, { attributeFilter: ["data-screen"] });
  }

  go(step) {
    this.step = step;
    document.body.dataset.guide = step;
    this.card.hidden = false;
    this.form.hidden = step < 4;
    this.count.textContent = `${step} of ${STEPS.length}`;
    this.text.textContent = STEPS[step - 1];
    this.next.hidden = step < 3;
    this.next.textContent = step === 4 ? "Done" : "Next";
    this.skip.hidden = step === 4;
    if (step === 4) document.querySelector("#where").focus();
  }

  /** The page moved on because of what the traveller did. */
  follow(screen) {
    if (!this.step || this.step === 4) return;
    if (screen === "consent") this.go(2);
    else if (screen === "working") { if (this.step === 2) this.text.textContent = WAITING; }
    // After a no there is no sentence to explain, so the last step comes next.
    else if (screen === "asks") this.text.textContent = ASKING;
    else if (["answer", "result"].includes(screen)) this.go(document.querySelector("#check .dates") ? 3 : 4);
    else if (screen !== "question") this.end();
  }

  end() {
    const inside = this.card.contains(document.activeElement);
    this.step = 0;
    delete document.body.dataset.guide;
    this.card.hidden = true;
    this.form.hidden = false;
    if (inside) (this.start.checkVisibility() ? this.start : document.querySelector("#where")).focus();
  }
}
