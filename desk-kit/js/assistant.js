import { mountChatVoice } from "./chat-voice.js";
// Mounts the desk's agent in its own page. When another site calls this desk, the same
// published network runs in that visitor's browser instead.
import { showModelStatus } from "./model-status.js";
import { keepAnswering } from "./steady-model.js";

const status = document.querySelector("#assistant-status");
const base = new URL("../", import.meta.url).href;
try {
  const { boot } = await import("../runtime/index.js");
  keepAnswering((await import("../runtime/llm.js")).LlmClient);
  const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
  mountChatVoice();
  const messages = document.querySelector("#ns-msgs");
  if (messages) Object.assign(messages, { tabIndex: 0, ariaLabel: "Conversation", role: messages.role || "log" });
  showModelStatus(engine, status, (await import("../runtime/otari-connect.js")).OtariConnect);
  const greeting = document.querySelector("#ns-msgs .ns-msg.bot");
  if (greeting && engine.mockLLM) greeting.textContent = "What are you carrying? Say if you are staying inside the airport.";
} catch (error) {
  status.textContent = "The desk's agent could not load. The rules below still work.";
  console.error("Assistant startup failed", error);
}
