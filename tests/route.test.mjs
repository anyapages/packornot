import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { responsesRoute } from "../tools/responses-route.mjs";

test("the paid route translates both ways, keeps to its limit and stops at a refusal", async () => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "route-"));
  await writeFile(path.join(folder, "key"), "made-up-key\n");
  const sent = [];
  const output = [{ type: "reasoning", id: "r1" }, { type: "function_call", call_id: "c1", name: "japan_desk", arguments: "{}" }];
  let status = 200;
  const route = await responsesRoute({ url: "https://models.test/responses", keyFile: path.join(folder, "key"), model: "large", mostCalls: 3, fetch: async (url, options) => { sent.push(JSON.parse(options.body)); return Response.json({ output }, { status }); } });
  const messages = [{ role: "system", content: "Rules." }, { role: "user", content: "Check my bag." }];
  const tools = [{ type: "function", function: { name: "japan_desk", description: "Japan", parameters: {} } }];
  const reply = await route({ bodyText: JSON.stringify({ messages, tools }) });
  assert.match(reply.body, /"tool_calls":\[\{"index":0,"id":"c1".*japan_desk/);
  assert.deepEqual(sent[0].input, [{ role: "user", content: "Check my bag." }]);
  assert.equal(sent[0].instructions, "Rules.");
  await route({ bodyText: JSON.stringify({ messages: [...messages, { role: "assistant", tool_calls: [{ id: "c1", function: { name: "japan_desk", arguments: "{}" } }] }, { role: "tool", tool_call_id: "c1", content: "ok" }] }) });
  assert.deepEqual(sent[1].input.slice(1), [...output, { type: "function_call_output", call_id: "c1", output: "ok" }]);
  status = 402;
  assert.equal((await route({ bodyText: JSON.stringify({ messages }) })).status, 402);
  assert.equal((await route({ bodyText: JSON.stringify({ messages }) })).status, 503);
  assert.equal(sent.length, 3);
  await rm(folder, { recursive: true, force: true });
});
