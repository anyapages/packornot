// Exercise the shipped runtime without navigating or opening a socket.
import test from "node:test";
import assert from "node:assert/strict";
import { OtariConnect } from "../vendor/agentify-website/runtime/otari-connect.js";
import { TraceBus } from "../vendor/agentify-website/runtime/trace.js";
import { LlmClient } from "../vendor/agentify-website/runtime/llm.js";
import { creditNotice, showModelStatus } from "../traveller/js/model-status.js";

function storage() {
  const data = new Map();
  return { data, getItem: k => data.get(k) ?? null, setItem: (k,v) => data.set(k,v), removeItem: k => data.delete(k) };
}

function element() {
  return { children: [], setAttribute() {}, append(...nodes) { this.children.push(...nodes); }, before(node) { this.panel = node; },
    addEventListener(type, handler) { this[type] = handler; } };
}

for (const region of ["us", "eu"]) test(`Otari ${region} decline, return and reported model`, async t => {
  const key = `otk_v1_${region}_local_fixture_only`;
  const site = new URL("https://bag.test/?trip=1#bag");
  const addresses = [], logs = [];
  for (const level of ["log", "info", "warn", "error", "debug"]) {
    t.mock.method(console, level, (...args) => logs.push(args));
  }
  site.assign = url => addresses.push(url);
  const app = element(), settings = {};
  const choice = { closest: () => settings, focus() { this.focused = true; }, scrollIntoView() {}, before() {} };
  const globals = {
    MutationObserver: class { observe() {} },
    location: site, history: { replaceState(_, __, address) { addresses.push(address); site.href = new URL(address, site); } },
    document: { createElement: element, querySelector: s => s === "#agent-app" ? app : choice },
    localStorage: storage(), sessionStorage: storage(),
  };
  for (const [name, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => old ? Object.defineProperty(globalThis, name, old) : delete globalThis[name]);
  }
  const server = OtariConnect.signInFor(region);
  const router = region === "eu" ? OtariConnect.EU_ROUTER : OtariConnect.ROUTER;
  let swaps = 0, model;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    addresses.push(url);
    if (url === server.token) {
      assert.equal(options.body.get("code"), "local-code");
      swaps++;
      return Response.json({ access_token: key });
    }
    assert.ok([router, "https://other.test/v1"].some(base => url === base + "/chat/completions"));
    const chunk = { model, choices: [{ delta: { content: "Answer" }, finish_reason: "stop" }] };
    return new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`);
  });
  async function back(answer) {
    await OtariConnect.start(region);
    const auth = new URL(addresses.at(-1));
    assert.equal(auth.origin, server.issuer);
    assert.ok(auth.searchParams.get("limit"));
    site.search = new URLSearchParams({ state: auth.searchParams.get("state"), iss: auth.origin, ...answer });
    addresses.push(site.href);
    const outcome = await OtariConnect.finish();
    assert.equal(site.href, "https://bag.test/?trip=1#bag");
    return outcome;
  }
  assert.equal((await back({ error: "access_denied" })).status, "cancelled");
  assert.equal(swaps, 0);
  assert.equal(localStorage.data.size, 0);
  const status = element();
  showModelStatus({ mockLLM: true }, status, OtariConnect);
  const button = app.panel.children.find(n => n.click);
  assert.equal(button.textContent, "Set up Otari");
  button.click();
  assert.ok(settings.open && choice.focused);
  assert.equal((await back({ code: "local-code" })).status, "connected");
  assert.equal(swaps, 1);
  assert.equal(sessionStorage.getItem("nsweb-byok-router"), router);
  const trace = new TraceBus();
  showModelStatus({ trace, mockLLM: false }, status, OtariConnect);
  assert.ok(!app.panel.children.some(n => n.click));
  const client = new LlmClient({ baseUrl: router, apiKey: key, trace, mock: false });
  for (model of ["reported-model", undefined, "neuro-san-mock-browser"]) {
    await client.chat({ model: OtariConnect.MODEL, messages: [] });
    assert.equal(status.textContent, model === "reported-model" ? "reported-model answered through Otari." : "Using your AI provider key.");
  }
  const other = new LlmClient({ baseUrl: "https://other.test/v1", apiKey: "other-fixture", trace, mock: false });
  model = "another-model";
  await other.chat({ model, messages: [] });
  assert.equal(status.textContent, "Using your AI provider key.");
  assert.ok(!JSON.stringify([addresses, trace.events, app, logs]).includes(key));
  const holding = store => [...store.data].filter(([,v]) => v.includes(key)).map(([k]) => k).sort();
  assert.deepEqual(holding(localStorage), ["nsweb-byok-profiles-v1"]);
  assert.deepEqual(holding(sessionStorage), ["nsweb-byok-key", "nsweb-byok-tab-key"]);
});

test("Only a completed 402 shows credit choices and only Otari gets an account link", () => {
  const call = { kind: "model_call", phase: "end", httpStatus: 402 };
  for (const base of [OtariConnect.ROUTER, OtariConnect.EU_ROUTER]) {
    const endpoint = base + "/chat/completions";
    assert.deepEqual(creditNotice({ ...call, endpoint }, OtariConnect), {
      message: "Your Otari account has no credit yet.", url: "https://otari.ai/dashboard#/keys",
    });
  }
  assert.deepEqual(creditNotice({ ...call, endpoint: "https://other.test/chat/completions" }, OtariConnect),
    { message: "Your provider account has no credit yet.", url: null });
  assert.equal(creditNotice({ ...call, httpStatus: 429 }, OtariConnect), null);
  assert.equal(creditNotice({ ...call, phase: "update" }, OtariConnect), null);
});
