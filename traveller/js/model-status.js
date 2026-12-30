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
    if (engine.runTurn) handleCredit(engine);
    const ready = "Using your AI provider key.";
    status.textContent = ready;
    const endpoints = [otari.ROUTER, otari.EU_ROUTER].map(url => url + "/chat/completions");
    engine.trace.addEventListener("event", ({ detail: call }) => {
      if (engine.mockLLM) return;
      if (call.kind === "run" && call.phase === "start") {
        engine.credit = null;
        document.querySelector(".credit-choices")?.remove();
        status.setAttribute("aria-live", "polite");
        status.textContent = ready;
      }
      const credit = creditNotice(call, otari);
      if (credit) {
        engine.credit = credit;
        // The conversation log or the focused answer announces the message.
        status.setAttribute("aria-live", "off");
        status.textContent = credit.message;
        const badge = document.querySelector(".ns-llmbadge");
        if (badge) badge.title = credit.message;
      }
      if (engine.credit) return;
      if (call.kind !== "model_call" || call.phase !== "end") return;
      const answered = call.status === "ok" && call.verifiedReal && !call.mock &&
        endpoints.includes(call.endpoint) && call.contentChars > 0 && !call.toolCalls?.length &&
        typeof call.respModel === "string" && call.respModel.trim();
      status.textContent = answered ? `${call.respModel} answered through Otari.` : ready;
    });
  }
}

// All clients for this conversation, including cached desks, share its trace.
const local = new WeakSet();
export const usesScript = trace => local.has(trace);

export function creditNotice(call, otari) {
  if (call.kind !== "model_call" || call.phase !== "end" || call.httpStatus !== 402) return null;
  const known = [otari.ROUTER, otari.EU_ROUTER].some(base => call.endpoint === base + "/chat/completions");
  return {
    message: known ? "Your Otari account has no credit yet." : "Your provider account has no credit yet.",
    url: known ? otari.KEYS_PAGE_URL : null,
  };
}

export function creditChoices(engine, retry) {
  const { url } = engine.credit;
  const choices = node("div", undefined, "credit-choices");
  if (url) {
    const link = node("a", "Open your Otari account");
    Object.assign(link, { href: url, target: "_blank", rel: "noopener noreferrer" });
    choices.append(link);
  }
  choices.append(button("Ask again without AI", "primary", () => {
    local.add(engine.trace);
    engine.mockLLM = true;
    // A filled model field triggers a provider lookup before each send.
    // Leave the saved profile intact for the next page load.
    document.querySelector("#ns-model").value = "";
    engine.credit = null;
    choices.remove();
    document.querySelector("#assistant-status").textContent = "Scripted";
    const badge = document.querySelector(".ns-llmbadge");
    if (badge) Object.assign(badge, { className: "ns-llmbadge mock", textContent: "Scripted", title: "" });
    retry();
  }));
  return choices;
}

function handleCredit(engine) {
  const run = engine.runTurn.bind(engine);
  engine.runTurn = async (question, options) => {
    try {
      return await run(question, options);
    } catch (error) {
      if (!engine.credit) throw error;
      // Guided questions have their own focused answer while chat is inert.
      const messages = document.querySelector("#ns-msgs");
      if (!messages.closest("[inert]")) {
        const bubble = node("div", engine.credit.message, "ns-msg bot");
        bubble.append(creditChoices(engine, () => {
          const input = document.querySelector("#ns-input");
          input.value = question;
          input.dispatchEvent(new Event("input", { bubbles: true }));
          document.querySelector("#ns-send").click();
        }));
        messages.append(bubble);
        messages.scrollTop = messages.scrollHeight;
      }
      return { text: "" };
    }
  };
}
