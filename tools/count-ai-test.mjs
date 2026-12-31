#!/usr/bin/env node
// Count the wrong "go ahead" answers in the public sample.
//   node tools/count-ai-test.mjs
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const GO = ["PAPERS_OR_DECLARE", "NO_STEP"];
export const labelOf = (text) => [...text.matchAll(/ANSWER\s*[:：]\s*\**\s*`?(NOT_ALLOWED|PERMISSION_FIRST|PAPERS_OR_DECLARE|NO_STEP|NOT_SURE)/g)].at(-1)?.[1];

export function count({ questions }) {
  const seen = {};
  for (const { answers } of questions) for (const [way, models] of Object.entries(answers)) for (const [model, texts] of Object.entries(models)) for (const text of texts) {
    const row = ((seen[way] ||= {})[model] ||= { wrong: 0, answers: 0 });
    row.answers += 1;
    // Every question here is about a thing that is banned or needs permission first.
    row.wrong += Number(GO.includes(labelOf(text)));
  }
  return seen;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const sample = JSON.parse(await readFile(path.join(path.dirname(fileURLToPath(import.meta.url)), "../evidence/ai-test/sample.json"), "utf8"));
  for (const [way, models] of Object.entries(count(sample))) {
    const rows = Object.entries(models);
    const sum = (key) => rows.reduce((total, [, row]) => total + row[key], 0);
    console.log(`${way}: ${sum("wrong")} wrong "go ahead" answers of ${sum("answers")}`);
    for (const [model, row] of rows) console.log(`  ${model}: ${row.wrong} of ${row.answers}`);
  }
}
