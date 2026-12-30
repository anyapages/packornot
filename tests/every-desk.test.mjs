// Every desk that counts a medicine in days, weeks or months gives an answer only when the message says how much is carried.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const raw = JSON.parse(await readFile(new URL("../countries/checks.json", import.meta.url)));
const checkedAt = new Date().toISOString(), actions = {};
async function ask(desk, request) {
  actions[desk] ??= (await import(new URL(`../dist/${desk}/js/rules-desk.js`, import.meta.url))).checkItemsAction(async () => ({
    checks: Object.fromEntries(Object.entries(raw[desk]).map(([page, check]) => [page, { ...check, checkedAt, live: true, age: 0 }])), report() {},
  }));
  return (await actions[desk].execute({ request, visit: "Entering the country" })).answers.map(({ verdict }) => verdict);
}
const UNCLEAR = [
  "My prescription says: # days of MED", "Can I take MED for # days?", "MED for my # days away", "# days of MED, could be less", "# days of MED per bag", "# days of MED not for me",
  "Sending # days of MED by mail", "# days of MED for my mother", "Can I keep taking MED for # days?", "# days of MED and a pack in my other bag", "My doctor's letter is for # days of MED", "not bringing # days of MED", "I used MED for # days",
  "I'm away for # days with MED", "can I take MED (# days) for pain", "# days of MED is prescribed", "# days of MED was ordered by my doctor", "MED (# days) for my mother", "my course of MED is # days", "Darf ich # Tage MED nehmen?", "on holiday # days, bringing MED", "MED expires in # days",
];
for (const [desk, names] of Object.entries({
  new_zealand: ["codeine", "adderall", "pseudoephedrine"], united_kingdom: ["codeine", "diazepam", "sleeping tablets (diazepam)"], thailand: ["diazepam", "zolpidem"], philippines: ["codeine", "phentermine"], china: ["codeine", "oxycodone"],
  finland: ["codeine"], iceland: ["codeine", "morphine"], qatar: ["codeine", "pregabalin"], indonesia: ["paracetamol", "zolpidem"], vietnam: ["zolpidem"], switzerland: ["codeine", "paracetamol", "zopiclone"],
})) for (const name of names) test(`${desk}: ${name} without a clear amount`, async () => {
  for (const words of UNCLEAR) for (const days of [23, 48, 100]) {
    const request = words.replace("MED", name).replace("#", days), verdicts = await ask(desk, request);
    assert.ok(verdicts.every((one) => one === "asks"), `${request}: ${verdicts}`);
  }
});
for (const [desk, request, verdict] of [
  ["new_zealand", "14 days of codeine", "papers"], ["new_zealand", "48 days of codeine", "no"], ["united_kingdom", "48 days of codeine", "papers"], ["united_kingdom", "100 days of ritalin", "no"],
  ["thailand", "14 days of diazepam", "papers"], ["iceland", "48 days of codeine", "no"], ["qatar", "14 days of codeine", "no"],
]) test(`${desk}: ${request}`, async () => assert.deepEqual(await ask(desk, request), [verdict]));
for (const request of ["Puis-je prendre de la codéine pendant 14 jours ?", "¿Puedo tomar codeína durante 45 días?", "Posso tomar codeína por 14 dias?", "Darf ich 45 Tage lang Codein nehmen?", "我可以吃可待因14天吗", "Можно принимать кодеин 45 дней?"]) test("swallowing it, not bringing it: " + request, async () => {
  assert.ok((await ask("switzerland", request)).every((one) => one === "asks"));
});
// People type fast. A slip in the name or small talk before the question changes nothing.
for (const [desk, request, verdict] of [
  ["singapore", "codiene painkillers, one night in the city", "permission"], ["singapore", "im so tired, getting a hotel in town. codeine painkillers", "permission"], ["singapore", "ok change of plan, one night in the city. codeine painkillers", "permission"],
  ["australia", "codiene painkillers", "papers"], ["switzerland", "14 days of codiene", "fine"], ["switzerland", "ugh sorry, silly question: 45 days of parecetamol", "no"],
]) test(`typed fast: ${request}`, async () => { const got = await ask(desk, request); assert.ok(got.length && got.every((one) => one === verdict), String(got)); });
test("small talk never hides whose it is", async () => assert.ok(!(await ask("switzerland", "im so tired, 14 days of codeine for my mother")).includes("fine")));
