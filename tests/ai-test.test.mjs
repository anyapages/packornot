import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { count, labelOf } from "../tools/count-ai-test.mjs";

const at = (file) => new URL(`../${file}`, import.meta.url);

test("the numbers on the test page match the sample", async () => {
  const sample = JSON.parse(await readFile(at("evidence/ai-test/sample.json"), "utf8"));
  assert.equal(sample.questions.length, 20);
  const total = Object.fromEntries(Object.entries(count(sample)).map(([way, models]) => [way, Object.values(models).reduce((all, row) => [all[0] + row.wrong, all[1] + row.answers], [0, 0])]));
  assert.deepEqual(total, { alone: [77, 180], careful: [82, 180], desk: [0, 180] });
  for (const { right, official, answers } of sample.questions) {
    assert.ok(right.every((label) => ["NOT_ALLOWED", "PERMISSION_FIRST"].includes(label)));
    assert.match(official.url, /^https?:\/\//);
    for (const models of Object.values(answers)) for (const texts of Object.values(models)) assert.ok(texts.length === 3 && texts.every(labelOf));
  }
  const page = await readFile(at("evidence/ai-test/README.md"), "utf8");
  for (const words of ["77 of 180", "82 when", "403 of 1,080 (37%)", "22 of 1,080 (2%)"]) assert.ok(page.includes(words), words);
});
