import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const read = file => readFile(new URL("../" + file, import.meta.url), "utf8");

test("declining the developer example never loads the desk client", async () => {
  const page = await read("examples/ask-a-desk.html");
  const script = page.split('// Ask\n')[1].split('// Show')[0];
  assert.ok(script.includes('const desk = "http://localhost:4914";'));
  const elements = [], requests = [];
  const document = { createElement: tag => ({ tag }), body: { append: (...ui) => elements.push(...ui) } };
  runInNewContext(script, { document }, { importModuleDynamically: url => requests.push(url) });
  const [prompt, yes, no, result] = elements;
  assert.equal(prompt.textContent, "Ask Japan’s desk on its own website? This sends “Entering the country: vape, paracetamol?”");
  assert.equal(yes.textContent, "Yes, ask");
  assert.equal(no.textContent, "No");
  await no.onclick();
  assert.ok(yes.disabled && no.disabled);
  assert.equal(result.textContent, "Nothing sent.");
  assert.deepEqual(requests, []);
});
