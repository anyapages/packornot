#!/usr/bin/env node
// How long a live answer takes, measured in the page in Chrome. For each country the page asks
// about everything it knows, so every official page that country rests on is opened. Five
// rounds, a minute apart: 20 answers read from the official pages, each repeated once from
// the shared result. The model's turns are the script, so this is the time of the check and
// not of an AI model.
//   node tools/build.mjs && node tools/time-live.mjs
// It opens each official page once a round. Then 200 visitors ask at once, on made-up pages.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { Browser } from "../tests/cdp.mjs";
import { madeUpPages } from "../tests/pages.mjs";
import { liveCheck } from "../live/official-pages.mjs";
import { readSites, ROOT } from "./build.mjs";
import { serveAll } from "./serve.mjs";

const arg = (name, fallback) => { const at = process.argv.indexOf(name); return at > 0 ? Number(process.argv[at + 1]) : fallback; };
const ROUNDS = arg("--rounds", 5);
const GAP_MS = arg("--gap", 60) * 1000;
const sites = await readSites();
const DESKS = Object.keys(sites).filter((name) => name !== "traveller");
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// Between rounds the shared result is made to run out, instead of waiting ten minutes.
let ahead = 0;
let opened = 0;
const stop = await serveAll(sites, { liveOptions: { now: () => Date.now() + ahead, fetch: (...request) => { opened += 1; return fetch(...request); } } });
const browser = await Browser.start({ offline: true });

/** Seconds from the press on "Yes, ask" to the desk's answer in the page. */
async function ask(desk) {
  const page = await browser.page();
  await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await page.goto(`${sites.traveller}/`);
  await page.waitFor(`!!document.querySelector('[data-testid="own-trip"]') && document.querySelector("#assistant-status").textContent === "Scripted"`, "page");
  const before = opened;
  await page.evaluate(`(() => {
    document.querySelector('[data-testid="own-trip"]').click();
    for (const [name, value] of [["stop", ""], ["to", "${desk}"]]) { const box = document.querySelector("[name=" + name + "]"); box.value = value; box.dispatchEvent(new Event("change", { bubbles: true })); }
    for (const box of document.querySelectorAll("[name=item]")) box.click();
    document.querySelector('[data-testid="check"]').click();
  })()`);
  await page.waitFor(`!!document.querySelector('[data-testid="yes"]')`, "question");
  const took = await page.evaluate(`import("./js/check.js").then(({ check }) => new Promise((resolve) => {
    const began = performance.now();
    const look = () => (check.answers["${desk}"] ? resolve({ ms: Math.round(performance.now() - began), live: check.answers["${desk}"].answers.every((item) => item.live || !item.checkedAt), again: check.answers["${desk}"].answers.filter((item) => item.verdict === "again").length }) : setTimeout(look, 5));
    document.querySelector('[data-testid="yes"]').click();
    look();
  }))`);
  await browser.send("Target.closeTarget", { targetId: page.targetId });
  return { desk, ...took, opened: opened - before };
}

const runs = [];
try {
  for (let round = 1; round <= ROUNDS; round += 1) {
    if (round > 1) { await pause(GAP_MS); ahead += 11 * 60 * 1000; }
    for (const desk of DESKS) for (const kind of ["read now", "shared"]) {
      const run = { round, kind, ...await ask(desk) };
      runs.push(run);
      console.log(`${run.desk.padEnd(10)} ${kind.padEnd(8)} ${(run.ms / 1000).toFixed(2)} s, ${run.opened} requests to official sites, ${run.live ? "live" : "saved check used"}${run.again ? `, ${run.again} to check again` : ""}`);
    }
  }
} finally {
  await browser.stop();
  stop();
}

const spread = (list) => { const sorted = [...list].sort((a, b) => a - b); const at = (share) => sorted[Math.min(sorted.length - 1, Math.ceil(share * sorted.length) - 1)]; return { runs: sorted.length, fastest: sorted[0] / 1000, middle: at(0.5) / 1000, nineOfTen: at(0.9) / 1000, slowest: sorted.at(-1) / 1000 }; };
const of = (kind, desk) => runs.filter((run) => run.kind === kind && (!desk || run.desk === desk)).map(({ ms }) => ms);

const { countries, site } = await madeUpPages();
site.delay = 300;
const answer = liveCheck({ country: countries[0], fetch: site.fetch });
const [key, { url }] = Object.entries(countries[0].sources)[0];
const began = performance.now();
const crowd = await Promise.all(Array.from({ length: 200 }, () => answer(new Request(`http://localhost/live/${key}`)).then((reply) => reply.json())));
const load = { visitors: 200, answered: crowd.filter(({ state }) => state === "read").length, timesThePageWasOpened: site.opened.filter((address) => address === url).length, pageMadeToTakeSeconds: 0.3, seconds: Math.round(performance.now() - began) / 1000 };

const summary = {
  measured: new Date().toISOString(), where: "One laptop, Chrome, home internet, all sites on this computer. A hosted copy will differ.",
  what: "From the press on Yes, ask, to the desk's answer in the page. Every rule of that country is checked. The model's turns are the script.",
  secondsReadNow: { all: spread(of("read now")), ...Object.fromEntries(DESKS.map((desk) => [desk, spread(of("read now", desk))])) },
  secondsShared: spread(of("shared")), answersFromSavedChecks: runs.filter(({ live }) => !live).length, crowdOnMadeUpPages: load, runs,
};
await writeFile(path.join(ROOT, "evidence/live-times.json"), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify({ ...summary, runs: undefined }, null, 2));
process.exit();
