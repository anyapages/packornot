import { button, node } from "./dom.js";

// The runtime owns sign-in, the return address and all provider settings.
export function showModelStatus(engine, status, otari) {
  const panel = node("div", undefined, "model-choice");
  document.querySelector("#agent-app").before(panel);
  panel.append(status);
  // The runtime counts its actions here. Say in plain words what opening it shows.
  const actions = document.querySelector("#agent-app .ns-action-status summary");
  if (actions) {
    const label = "What this chat can do";
    const rename = () => { if (actions.textContent !== label) actions.textContent = label; };
    new MutationObserver(rename).observe(actions, { childList: true, characterData: true, subtree: true });
    rename();
  }
  // Nothing leaves until the traveller answers on the main page, so the chat says so.
  const bar = document.querySelector("#agent-app .ns-inputbar");
  if (bar) {
    const waiting = node("div", undefined, "chat-waiting");
    waiting.setAttribute("role", "status");
    waiting.append(node("strong", "Waiting for your yes. This question has not been sent."), button("Answer the question", "primary", () => {
      const heading = document.querySelector("#check h2");
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: "center" });
    }));
    bar.before(waiting);
  }
  if (engine.mockLLM) {
    status.textContent = "Scripted";
    const region = document.querySelector("#ns-connect-otari");
    if (region) {
      panel.append(button("Set up Otari", "quiet", () => {
        region.closest("details").open = true;
        region.focus({ preventScroll: true });
        region.scrollIntoView({ block: "center" });
      }));
    }
  } else {
    const ready = "Using your AI provider key.";
    status.textContent = ready;
    const endpoints = [otari.ROUTER, otari.EU_ROUTER].map(url => url + "/chat/completions");
    engine.trace.addEventListener("event", ({ detail: call }) => {
      if (call.kind === "run" && call.phase === "start") status.textContent = ready;
      if (call.kind !== "model_call" || call.phase !== "end") return;
      const answered = call.status === "ok" && call.verifiedReal && !call.mock &&
        endpoints.includes(call.endpoint) && call.contentChars > 0 && !call.toolCalls?.length &&
        typeof call.respModel === "string" && call.respModel.trim();
      status.textContent = answered ? `${call.respModel} answered through Otari.` : ready;
    });
  }
}
