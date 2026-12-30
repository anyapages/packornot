// Every answer a desk offers is one it understands. Run after node tools/build.mjs.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const checks = JSON.parse(await readFile(new URL("../countries/checks.json", import.meta.url), "utf8"));
const checkedAt = new Date().toISOString();
let pressed = 0;

for (const id of Object.keys(checks).filter((name) => name !== "airports")) test(`${id} understands every answer it offers`, async () => {
  const [rules, { RULES }] = await Promise.all(["rules-desk.js", "rules.js"].map((name) => import(new URL(`../dist/${id}/js/${name}`, import.meta.url))));
  const read = Object.fromEntries(Object.entries(checks[id]).map(([key, check]) => [key, { ...check, checkedAt, live: true, age: 0 }]));
  const action = rules.checkItemsAction(async () => ({ checks: read, report() {} }));
  for (const item of RULES.items) for (const [way, visit] of [["enter", "Entering the country"], ["transit", "Only in the airport"]]) {
    if (!item[way]?.startsWith("?")) continue;
    for (const { say } of RULES.questions[item[way].slice(1)].options) {
      const request = `${visit}: ${item.name.toLowerCase()} (${say})`;
      const result = await action.execute({ request, visit });
      assert.doesNotMatch(result.say, /may have misread/, request);
      assert.ok(result.answers.length || result.routes?.length || result.followUp, `${request}: ${result.say}`);
      pressed++;
    }
  }
});

test("the desks do offer answers to press", () => assert.ok(pressed > 50, `${pressed}`));
