// Lets tools/try-model.mjs use a larger open model behind a paid "responses" address. The page
// speaks "chat completions", so each request and reply is translated here and nothing in them
// is reworded. One call at a time, a fixed limit on calls, and it stops at the first refusal.
import { readFile } from "node:fs/promises";

export async function responsesRoute({ url, keyFile, model, mostCalls, fetch: get = fetch }) {
  const key = (await readFile(keyFile, "utf8")).trim();
  const known = new Map();
  let calls = 0;
  let line = Promise.resolve();
  const items = (messages) => messages.flatMap((message) => {
    if (message.role === "tool") return [{ type: "function_call_output", call_id: message.tool_call_id, output: message.content }];
    // The model gets its own earlier output back as it wrote it.
    const own = known.get(message.tool_calls?.[0]?.id);
    if (own) return own;
    return [...(message.content ? [{ role: message.role, content: message.content }] : []), ...(message.tool_calls || []).map((call) => ({ type: "function_call", call_id: call.id, name: call.function.name, arguments: call.function.arguments }))];
  });
  const fail = (status, message) => ({ status, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ error: { message } }) });

  async function ask(bodyText) {
    if (calls >= mostCalls) return fail(503, "The limit on calls is reached");
    calls += 1;
    const { messages, tools } = JSON.parse(bodyText);
    const system = messages.filter(({ role }) => role === "system").map(({ content }) => content).join("\n\n");
    const answer = await get(url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, "User-Agent": "research-client/1.0" }, body: JSON.stringify({
      model, instructions: system, input: items(messages.filter(({ role }) => role !== "system")), max_output_tokens: 8000,
      ...(tools?.length ? { tools: tools.map(({ function: tool }) => ({ type: "function", name: tool.name, description: tool.description, parameters: tool.parameters })) } : {}),
    }) });
    if (!answer.ok) {
      if ([401, 402, 403].includes(answer.status)) calls = mostCalls;
      return fail(answer.status, `The service said ${answer.status}`);
    }
    const { output = [] } = await answer.json();
    const text = output.filter(({ type }) => type === "message").flatMap(({ content }) => content || []).map((part) => part.text || "").join("");
    const made = output.filter(({ type }) => type === "function_call");
    if (made.length) known.set(made[0].call_id, output);
    const chunk = (delta, reason = null) => `data: ${JSON.stringify({ object: "chat.completion.chunk", model, choices: [{ index: 0, delta, finish_reason: reason }] })}\n\n`;
    const body = [chunk({ role: "assistant", content: text }), ...made.map((call, index) => chunk({ tool_calls: [{ index, id: call.call_id, type: "function", function: { name: call.name, arguments: call.arguments } }] })), chunk({}, made.length ? "tool_calls" : "stop"), "data: [DONE]\n\n"].join("");
    return { status: 200, headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store" }, body };
  }
  return ({ bodyText }) => {
    const mine = line.then(() => ask(bodyText));
    line = mine.catch(() => {});
    return mine;
  };
}
