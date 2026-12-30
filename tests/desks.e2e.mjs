// Opens every desk's own page once: its rules are listed, a visa answer is never an empty
// list, and no page has an error.
//   node tools/build.mjs && node tests/desks.e2e.mjs
import assert from "node:assert/strict";
import { stand } from "./stand.mjs";

const { sites, browser, problems, stop } = await stand();
let opened = 0;
try {
  for (const [desk, origin] of Object.entries(sites)) {
    if (desk === "traveller") continue;
    const page = await browser.page();
    await page.goto(`${origin}/`);
    await page.waitFor(`document.querySelectorAll("#rules details").length > 3 && (document.querySelector("#entry")?.hidden !== false || document.querySelectorAll("#entry details, #entry .rest").length)`, desk, 20000).catch((error) => assert.fail(`${error.message}. ${problems.join("; ")}`));
    assert.ok(!/undefined|\[object/.test(await page.evaluate(`document.body.innerText`)), desk);
    opened += 1;
  }
  assert.deepEqual(problems, []);
  console.log(`PASS ${opened} desk pages list their rules, without an error`);
} finally {
  await stop();
}
