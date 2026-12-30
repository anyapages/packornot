// Says one short thing to a screen reader, without moving the reader's place. Each thing is
// said once. Nothing here is ever the only place where something is shown.
import { node } from "./dom.js";

const log = globalThis.document?.querySelector("#say");

export function say(text) {
  if (log && log.lastChild?.textContent !== text) log.append(node("p", text));
}

/** Forget what was said, before something new begins. */
export const quiet = () => log?.replaceChildren();
