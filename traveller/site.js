import { mountChatVoice } from "./js/chat-voice.js";
// Mounts the assistant and the scene side by side, and hands both to the check. Adapted from
// the agentify-website skill's templates/site.js (cognizant-ai-labs/agentic-web, Apache-2.0).
import { mountPowerBank } from "./js/power-bank.js";
import { check } from "./js/check.js";
import { hearDesks, watchDesks } from "./js/desk-answers.js";
import { Guide } from "./js/guide.js";
import { Photo } from "./js/photo.js";
import { now, readWeather } from "./js/place.js";
import { Search } from "./js/search.js";
import { showModelStatus } from "./js/model-status.js";
import { keepAnswering } from "./js/steady-model.js";
import { DESKS, LONGEST_REQUEST } from "./js/trip.js";
import { clearTyped, showTyped } from "./js/typed.js";
import { Voice } from "./js/voice.js";

const status = document.querySelector("#assistant-status");
const base = new URL("./", import.meta.url).href;

async function mountScene() {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  try {
    const { BagScene } = await import("./js/scene.js");
    const scene = new BagScene({ box: document.querySelector("#scene"), canvas: document.querySelector("#scene canvas"), labels: document.querySelector("#places"), onPick: (id) => check.pick(id), onCountry: (number) => check.world.choose(number), placeNote: now, calm });
    await scene.start();
    return scene;
  } catch (error) {
    // No 3D here. The list of the bag stands on its own.
    document.body.dataset.flat = "true";
    console.warn("The scene is unavailable", error);
    return null;
  }
}

async function mountAssistant() {
  const { boot } = await import("./runtime/index.js");
  const { LlmClient } = await import("./runtime/llm.js");
  keepAnswering(LlmClient);
  hearDesks(LlmClient, (answer) => (check.active ? check.hear(answer) : showTyped(answer, ({ item }) => check.ask({ items: [item], to: answer.desk }))));
  watchDesks((step) => check.step(step));
  const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
  document.querySelector("#ns-input").dataset.agentCheck = "input";
  document.querySelector("#ns-send").dataset.agentCheck = "send";
  engine.trace.addEventListener("event", ({ detail }) => { if (detail.kind === "run" && detail.phase === "start") clearTyped(); });
  const inChat = engine.onConsent;
  // The card shows 140 characters. A longer request is not sent, so nobody agrees to words
  // they could not read.
  engine.onConsent = (info) => {
    if (String(info.requestText || "").length > LONGEST_REQUEST) throw new Error(`Nothing was sent. Keep the request to ${LONGEST_REQUEST} characters.`);
    if (check.running) return check.askConsent(info);
    // Keep the runtime decision and cost estimate. Name only a known, exact peer.
    const origin = info.peerOrigin.includes("://") ? info.peerOrigin : `${location.protocol}//${info.peerOrigin}`;
    const desk = Object.values(DESKS).find(candidate => candidate.origin === origin);
    if (!desk) return "decline";
    const decision = inChat({ ...info, peerLabel: desk.place + "’s desk" });
    const address = document.querySelector("#ns-msgs .ns-consent:last-child .ns-consent-sub");
    if (address) address.textContent = address.textContent.replace(info.peerOrigin, "Separate website");
    return decision;
  };
  mountChatVoice();
  const messages = document.querySelector("#ns-msgs");
  if (messages) Object.assign(messages, { tabIndex: 0, ariaLabel: "Conversation", role: messages.role || "log" });
  const greeting = document.querySelector("#ns-msgs .ns-msg.bot");
  if (greeting) greeting.textContent = "Tell me what you are carrying and where. I ask each country's own desk.";
  showModelStatus(engine, status, (await import("./runtime/otari-connect.js")).OtariConnect);
  return engine;
}

const assistant = mountAssistant().catch((error) => {
  status.textContent = "The assistant could not load. Reload the page to try again.";
  console.error("Assistant startup failed", error);
  return null;
});
const [scene, airports] = await Promise.all([mountScene(), fetch(new URL("map/airports.json", base)).then((answer) => answer.json())]);
check.start(document.querySelector("#check"), scene, airports);
mountPowerBank();
document.querySelector("#tour").addEventListener("click", () => check.around.ask());
document.querySelector("#stop-example").addEventListener("click", () => {
  check.ask({ airport: "LHR", items: ["codeine"], stop: "singapore", visit: "enter", to: "australia" });
});
document.querySelector("#pack-mine").addEventListener("click", () => check.showBag());
const search = new Search(check);
new Photo(check);
new Voice(check, search);
new Guide();
// On a wide screen the words start under the search field, however tall it is right now.
const top = document.querySelector(".top");
new ResizeObserver(() => document.documentElement.style.setProperty("--top", `${top.offsetHeight}px`)).observe(top);
readWeather().then(() => scene?.tellPlaces());
const engine = await assistant;
if (engine) check.attach(engine);
else check.unavailable();

const flight = document.querySelector(".flight");
if (flight && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    flight.classList.add("arriving");
  });
  observer.observe(flight);
}
