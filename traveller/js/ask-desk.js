// This page's own code asks a desk through Cognizant AI Lab's action bridge, with no AI model between.
import { ActionBridgeClient } from "../runtime/action-transport.js";
import { clean } from "./desk-answers.js";
import { DESKS } from "./trip.js";

const PATIENCE_MS = 15000;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** One desk's own answer, or null when its site stays silent. */
export async function askDesk(desk, request) {
  const client = new ActionBridgeClient(new URL("bridge/action-bridge.html", `${DESKS[desk].origin}/`).href, DESKS[desk].place);
  try {
    const requestId = crypto.randomUUID();
    const read = client.connect().then(() => client.request("execute", { name: "check_items", args: { request, visit: "Entering the country" }, requestId, slyData: {} }));
    read.catch(() => {});
    const result = await Promise.race([read, wait(PATIENCE_MS).then(() => { throw new Error("silent"); })]);
    return entryReply(result, desk, requestId);
  } catch {
    return null;
  } finally {
    client.dispose();
  }
}

/** The box and the world trip both ask about entering the country. */
export function entryReply(result, desk, requestId) {
  return result?.desk === desk && result.visit === "enter" && result.requestId === requestId && Array.isArray(result.answers) ? clean(result) : null;
}
