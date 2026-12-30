// Keeps the no-key demo going when a site's scripted router cannot answer: the same script
// then runs in the visitor's browser. It never touches a model the visitor pays for. With a
// key set, an error from the visitor's provider is shown to them as it is.
import { DEMO_MODEL, scriptedReply } from "./demo-router.js";

const PATIENCE_MS = 6000;
let here = false;

function replyHere({ messages, tools, onContentDelta }) {
  const { content, toolCall } = scriptedReply({ messages, tools });
  if (content) onContentDelta?.(content);
  return {
    content: content || "",
    toolCalls: toolCall ? [{ id: `call_here_${messages.length}`, type: "function", function: { name: toolCall.name, arguments: JSON.stringify(toolCall.arguments) } }] : [],
    finishReason: toolCall ? "tool_calls" : "stop", usage: null, model: DEMO_MODEL,
  };
}

export function keepAnswering(Client) {
  const ask = Client.prototype.chat;
  Client.prototype.chat = async function chat(request) {
    if (!this.mock) return ask.call(this, request);
    // A question with a passport in it is never sent to this site's server, not even to the script there.
    if (here || request.messages?.some(({ role, content }) => role !== "system" && typeof content === "string" && /\b(passport|visa)\b/i.test(content))) return replyHere(request);
    const patience = AbortSignal.timeout(PATIENCE_MS);
    try {
      return await ask.call(this, { ...request, signal: request.signal ? AbortSignal.any([request.signal, patience]) : patience });
    } catch (error) {
      if (request.signal?.aborted) throw error;
    }
    here = true;
    return replyHere(request);
  };
}
