#!/usr/bin/env node
// Run the page with a real model on this computer, several times, and count what happened.
//   ollama serve
//   node tools/build.mjs && node tools/try-model.mjs --model ministral-3:3b --tries 5
// A try counts as right when the desk's own code was asked about exactly the things in the
// bag, with the right kind of visit. The model's closing words are counted on their own: they
// are "retold right" when every verdict is in them as the desk gave it. The page shows the
// desk's result, not those words. When a desk's agent leaves something out, the page asks
// again, once, for what is missing. `requests` has every text sent, so both counts are shown.
// Every try is kept, also the wrong ones.
//
// A larger model behind a paid address, only after the account's owner has said yes:
//   node tools/try-model.mjs --model <name> --tries 20 --paid <https address> --key-file <file> --most-calls 160
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { Browser } from "../tests/cdp.mjs";
import { readSites, ROOT } from "./build.mjs";
import { responsesRoute } from "./responses-route.mjs";
import { serveAll } from "./serve.mjs";

const arg = (name, fallback) => { const at = process.argv.indexOf(name); return at > 0 ? process.argv[at + 1] : fallback; };
const model = arg("--model", "ministral-3:3b");
const tries = Number(arg("--tries", 5));
const endpoint = arg("--endpoint", "http://127.0.0.1:11434/v1/chat/completions");
if (!["127.0.0.1", "localhost"].includes(new URL(endpoint).hostname)) throw new Error("--endpoint is for a model on this computer.");
let calls = 0;
const paid = arg("--paid", "") && await responsesRoute({ url: arg("--paid"), keyFile: arg("--key-file"), model, mostCalls: Number(arg("--most-calls", 160)) });
async function router({ bodyText }) {
  calls += 1;
  if (paid) return paid({ bodyText });
  const answer = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...JSON.parse(bodyText), model }) });
  return { status: answer.status, headers: { "Content-Type": answer.headers.get("content-type") || "application/json", "Cache-Control": "no-store" }, body: await answer.text() };
}

const sites = await readSites();
// The page can fall back on its script when a model fails. Not here: that would count as the model.
const stop = await serveAll(sites, { router, instead: { "/js/steady-model.js": "export const keepAnswering = () => {};" } });
const browser = await Browser.start({ offline: true });
const QUIZ = ["codeine", "nicotine-patch", "pseudoephedrine", "paracetamol"];
const runs = [];
try {
  for (let n = 1; n <= tries; n += 1) {
    const page = await browser.page();
    // A small model is slow, so the script must not step in for it here.
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: "AbortSignal.timeout = () => new AbortController().signal;" });
    await page.goto(`${sites.traveller}/`);
    await page.waitFor(`!!document.querySelector('[data-testid="pick-codeine"]') && document.querySelector("#assistant-status").textContent === "Scripted"`, "page");
    const began = Date.now();
    calls = 0;
    await page.evaluate(`document.querySelector('[data-testid="pick-codeine"]').click()`);
    const requests = [];
    let outcome = "";
    for (;;) {
      const screen = await page.waitFor(`["consent", "answer", ""].includes(document.body.dataset.screen) ? document.body.dataset.screen || "stopped" : ""`, "a screen", 150000).catch(() => "too slow");
      if (screen !== "consent") { outcome = screen; break; }
      requests.push(await page.evaluate(`document.querySelector("#check blockquote").textContent`));
      await page.evaluate(`document.querySelector('[data-testid="yes"]').click()`);
    }
    const seconds = Math.round((Date.now() - began) / 1000);
    // The answer is on the page. Now let the model finish its own words.
    await page.waitFor(`import("./js/check.js").then(({ check }) => !check.running)`, "last words", 150000).catch(() => {});
    const { check } = await page.evaluate(`import("./js/check.js").then(({ check }) => ({ check: check.answers.singapore || null }))`);
    const items = check?.answers.map((answer) => answer.item) || [];
    const right = outcome === "answer" && check?.visit === "transit" && items.length === QUIZ.length && QUIZ.every((id) => items.includes(id));
    const reply = await page.evaluate(`[...document.querySelectorAll("#ns-msgs .ns-msg.bot")].at(-1)?.innerText || ""`);
    const plain = (text) => text.toLowerCase().replace(/[^a-z]+/g, " ");
    const retold = right && check.answers.every(({ name, label }) => plain(reply).includes(`${plain(name)}${plain(` ${label}`)}`.replace(/ +/g, " ").trim()));
    runs.push({ try: n, right, retold, outcome, requests, visit: check?.visit || "", items, modelCalls: calls, seconds, reply });
    console.log(`${right ? "right" : "WRONG"}${retold ? ", retold right" : ""} try ${n}: ${outcome}, ${check?.visit || "desk not reached"}, ${items.join(" ") || "nothing"}, ${runs.at(-1).seconds} s, asked ${requests.length === 1 ? "once" : `${requests.length} times`}`);
    await browser.send("Target.closeTarget", { targetId: page.targetId });
  }
} finally {
  await browser.stop();
  stop();
}
const summary = { model, day: new Date().toISOString().slice(0, 10), question: "Check my bag. Four things, staying in the airport in Singapore.", tries, right: runs.filter((run) => run.right).length, rightAtOnce: runs.filter((run) => run.right && run.requests.length === 1).length, retold: runs.filter((run) => run.retold).length, runs };
await mkdir(path.join(ROOT, "evidence/model-tries"), { recursive: true });
await writeFile(path.join(ROOT, `evidence/model-tries/${model.replace(/[^\w.-]/g, "-")}.json`), `${JSON.stringify(summary, null, 2)}\n`);
console.log(`${summary.right} of ${tries} right, ${summary.rightAtOnce} of them at once, ${summary.retold} retold right, with ${model}`);
process.exit();
