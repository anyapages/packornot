#!/usr/bin/env node
// How long the live site takes to ask all 40 desks about one bag, on the page's own clock.
//   node tools/time-tour.mjs --runs 3 --gap 660
// Desks share a page they have read for ten minutes, so a gap of 660 seconds makes each run
// open the official pages again. Every run is added to evidence/tour-times.json, slow ones too.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Browser } from "../tests/cdp.mjs";

const arg = (name, fallback) => { const at = process.argv.indexOf(name); return at > 0 ? Number(process.argv[at + 1]) : fallback; };
const SITE = "https://packornot.vercel.app/";
const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "../evidence/tour-times.json");
const log = JSON.parse(await readFile(file, "utf8").catch(() => '{"runs":[]}'));
const runs = arg("--runs", 3);
const gap = arg("--gap", 660);

const press = (words) => `(() => { const it = [...document.querySelectorAll("button")].find((one) => one.innerText.trim().startsWith(${JSON.stringify(words)}) && one.offsetParent); it?.click(); return !!it; })()`;
for (let run = 1; run <= runs; run += 1) {
  if (run > 1) await new Promise((resolve) => setTimeout(resolve, gap * 1000));
  const browser = await Browser.start();
  try {
    const page = await browser.page();
    const started = new Date().toISOString();
    await page.goto(SITE);
    await page.waitFor(press("40 countries"), "the 40 countries button", 45000);
    await page.waitFor(press("Yes, ask all 40"), "the question", 45000);
    await page.waitFor(`/One yes, 40 sites asked/.test(document.body.innerText)`, "the result", 240000);
    const words = await page.evaluate("document.body.innerText");
    const number = (pattern) => Number(words.match(pattern)?.[1] || 0);
    const result = {
      started, seconds: number(/sites asked, (\d+) seconds/), readNow: number(/(\d+) desks read an official page/), savedCheck: number(/(\d+) answered from a saved check/),
      noRule: number(/(\d+) found no rule/), couldNotRead: words.match(/[^\n]*could not be read[^\n]*/)?.[0].trim() || "",
    };
    log.runs.push(result);
    console.log(JSON.stringify(result));
    await writeFile(file, `${JSON.stringify({ site: SITE, bag: "codeine, zolpidem, vape", clock: "The page's own, from the yes to the last answer.", ...log }, null, 2)}\n`);
  } finally { await browser.stop(); }
}
