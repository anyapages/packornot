import { usesScript } from "./model-status.js";
import { DEMO_MODEL, scriptedReply } from "./demo-router.js";

function replyHere({ messages, tools, onContentDelta }) {
  const { content, toolCall } = scriptedReply({ messages, tools });
  if (content) onContentDelta?.(content);
  return {
    content: content || "",
    toolCalls: toolCall ? [{ id: `call_here_${messages.length}`, type: "function", function: { name: toolCall.name, arguments: JSON.stringify(toolCall.arguments) } }] : [],
    finishReason: toolCall ? "tool_calls" : "stop", usage: null, model: DEMO_MODEL,
  };
}

/**
 * The script answers in this browser. What is in the bag reaches nobody before the traveller has
 * seen the question and said yes, not even this site's own server. A connected model is asked as usual.
 */
export function keepAnswering(Client) {
  const ask = Client.prototype.chat;
  Client.prototype.chat = async function chat(request) {
    return this.mock || usesScript(this.trace) ? replyHere(request) : ask.call(this, request);
  };
}
