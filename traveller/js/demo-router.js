// The no-key demo model: a fixed script behind an OpenAI-compatible address.
//
// THIS IS NOT AN AI MODEL. With no key, the runtime still loads every site's agents, asks
// before it contacts a desk and calls the desk's own code. Only the model's turns come from
// here. It keeps nothing, reads no key, and never decides what is allowed: it copies what a
// desk's code returned. A visitor who adds a key never reaches this file.
export const DEMO_MODEL = "scripted-demo-1";
export const DEMO_ROUTER_PATH = "/demo-router/v1/chat/completions";
export const LABEL = "Scripted";
const MAX_BODY_BYTES = 512 * 1024;

const textOf = (content) => (typeof content === "string" ? content : Array.isArray(content) ? content.map((part) => part?.text || "").join("") : "");
const parse = (text) => { try { return JSON.parse(text); } catch { return null; } };
const call = (name, args) => ({ content: "", toolCall: { name, arguments: args } });
const say = (text) => ({ content: text, toolCall: null });

/** What another agent said: the runtime wraps its words in a small envelope. */
function spoken(content) {
  const wrapped = parse(content);
  return wrapped?.cruse && typeof wrapped.text === "string" ? wrapped.text : content;
}

/** The visitor's last message, and the calls made since then with their results. */
function turnOf(messages) {
  const start = messages.findLastIndex((message) => message.role === "user");
  const calls = [];
  for (const message of messages.slice(start + 1)) {
    if (message.role === "assistant") for (const item of message.tool_calls || []) calls.push({ id: item.id, name: item.function?.name });
    else if (message.role === "tool") {
      const made = calls.find((item) => item.id === message.tool_call_id && item.result === undefined);
      if (made) made.result = spoken(textOf(message.content));
    }
  }
  return { userText: start < 0 ? "" : textOf(messages[start].content), calls };
}

const resultOf = (made) => { const receipt = parse(made?.result || ""); return receipt?.status === "succeeded" ? receipt.result : null; };

/** The desks this script may ask, by the names in its own instructions: "Japan (Tokyo, Osaka) is japan_desk". */
function desksIn(instructions, names) {
  const desks = new Map();
  for (const [, country, others, name] of instructions.matchAll(/([^;.:()]+) \(([^)]*)\) is (\w+_desk)/g)) if (names.includes(name)) desks.set(name, { country: country.trim(), words: [country.trim(), ...others.split(", ")] });
  return desks;
}

/** Where a sentence names a place, as a whole word. Short names such as UK count only in capitals. */
const placeIn = (text, words) => Math.min(...words.map((word) => { const at = text.search(new RegExp(`(?<!\\p{L})${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\p{L})`, word.length < 4 ? "u" : "iu")); return at < 0 ? Infinity : at; }));

/** The page's agent: use the words it was given or read the trip, ask each desk once, pass on what they said. */
function assistant({ userText, calls }, desks) {
  const given = new Map([...userText.matchAll(/(\w+_desk): “([^”]+)”/g)].map(([, name, request]) => [name, request]));
  if (!given.size && /\bbag\b|\btrip\b/i.test(userText)) {
    const made = calls.find((item) => item.name === "website_get_trip");
    if (!made) return call("website_get_trip", {});
    for (const { tool, request } of resultOf(made)?.ask || []) given.set(tool, request);
  }
  // "A Ghana passport" and "living in Ireland" are about the traveller, not the place they go to.
  const going = userText.replace(/\b(?:living|live) in [^,.?]+|\p{L}+ passport|passport from \p{L}+/giu, " ");
  if (!given.size) for (const [name] of [...desks].map(([name, { words }]) => [name, placeIn(going, words)]).filter(([, at]) => at < Infinity).sort((a, b) => a[1] - b[1]).slice(0, 3)) given.set(name, userText.slice(0, 140));
  const wanted = [...given].filter(([name]) => desks.has(name));
  if (!wanted.length) return say(`Name what you are carrying and a country I can ask: ${[...desks.values()].map(({ country }) => country).join(", ")}. ${LABEL}`);
  const next = wanted.find(([name]) => !calls.some((made) => made.name === name));
  if (next) return call(next[0], { request: next[1] });
  const parts = wanted.map(([name]) => {
    const answer = calls.find((made) => made.name === name)?.result || "";
    return !answer || /^(The user declined|Skipped|Error)/.test(answer) ? `${desks.get(name).country} was not asked, or did not answer.` : `${desks.get(name).country}\n${answer}`;
  });
  return say(`${parts.join("\n\n")}\n\n${LABEL}`);
}

/** A desk's agent: pass the request to the desk's code, then repeat what it said. */
function desk({ userText, calls }, tool) {
  const made = calls.find((item) => item.name === tool);
  return made ? say(resultOf(made)?.say || "I could not look that up.") : call(tool, { request: userText, visit: /in the airport|transit|changing planes/i.test(userText) ? "Only in the airport" : "Entering the country" });
}

export function scriptedReply(body) {
  const tools = (Array.isArray(body?.tools) ? body.tools : []).map((tool) => tool?.function).filter((tool) => tool?.name);
  const names = tools.map((tool) => tool.name);
  const messages = Array.isArray(body?.messages) ? body.messages : [];
  const turn = turnOf(messages);
  if (names.includes("website_get_trip")) return assistant(turn, desksIn(messages.filter(({ role }) => role === "system").map(({ content }) => textOf(content)).join("\n"), names));
  if (names.includes("website_check_items")) return desk(turn, "website_check_items");
  return say(`I can check what is in a bag. ${LABEL}`);
}

/** Answer one request. Takes and returns plain values, so any server can host it. */
export function handleDemoRouter({ method, bodyText }) {
  const base = { "X-Nsdeploy-LLM-Route": "mock", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  const json = { ...base, "Content-Type": "application/json; charset=utf-8" };
  const fail = (status, message) => ({ status, headers: json, body: JSON.stringify({ error: { message, type: "demo_router" } }) });
  if (method !== "POST") return fail(405, "The demo router accepts POST only.");
  if (typeof bodyText !== "string" || new TextEncoder().encode(bodyText).length > MAX_BODY_BYTES) return fail(413, "Request too large for the demo router.");
  const body = parse(bodyText);
  if (!Array.isArray(body?.messages)) return fail(400, "Expected a chat completions body with messages.");
  const reply = scriptedReply(body);
  const id = `chatcmpl-demo-${body.messages.length}-${Date.now().toString(36)}`;
  const made = reply.toolCall ? [{ id: `call_${id.slice(14)}`, type: "function", function: { name: reply.toolCall.name, arguments: JSON.stringify(reply.toolCall.arguments) } }] : null;
  const finish = made ? "tool_calls" : "stop";
  if (!body.stream) {
    const message = { role: "assistant", content: reply.content, ...(made ? { tool_calls: made } : {}) };
    return { status: 200, headers: json, body: JSON.stringify({ id, object: "chat.completion", created: 0, model: DEMO_MODEL, choices: [{ index: 0, message, finish_reason: finish }], usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 } }) };
  }
  const chunk = (delta, reason = null) => `data: ${JSON.stringify({ id, object: "chat.completion.chunk", created: 0, model: DEMO_MODEL, choices: [{ index: 0, delta, finish_reason: reason }] })}\n\n`;
  const out = chunk({ role: "assistant", content: reply.content }) + (made ? chunk({ tool_calls: made.map((item, index) => ({ index, ...item })) }) : "") + chunk({}, finish);
  return { status: 200, headers: { ...base, "Content-Type": "text/event-stream; charset=utf-8" }, body: `${out}data: [DONE]\n\n` };
}
