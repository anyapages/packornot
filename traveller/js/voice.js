// Recognition and playback are separate choices. No recording is stored here.
import { fieldButton } from "./photo.js";
import { button, node } from "./dom.js";

import { Speech } from "./chat-voice.js";

export class Voice extends Speech {
  constructor(check, search) {
    super(search, fieldButton("voice", "Say it", () => this.toggle()));
    this.check = check;
    document.querySelector(".field").append(this.press);
    const stop = () => { this.cancelInput(); this.quiet(); };
    const prior = check.onScreen;
    check.onScreen = (screen, title) => {
      stop();
      prior?.call(check, screen, title);
      if (screen === "result" || screen === "answer") this.controls();
    };
  }

  controls() {
    const root = this.check.root;
    const heading = root.querySelector("[data-ava-line]") || root.querySelector("h2");
    if (!heading) return;
    const read = (part, official) => {
      const label = official ? "Read source" : "Say it aloud";
      const press = button(label, "plain", () => {
        if (this.playing?.press === press) { this.quiet(); return; }
        this.play({ part, press, label, deviceOnly:official, status });
      });
      const status = node("output");
      press.dataset.testid = official ? "read-source" : "read-answer";
      part.after(press, status);
    };
    read(heading, false);
    const quote = root.querySelector("blockquote");
    if (quote) read(quote, true);
  }

}
