#!/usr/bin/env node
// Run Cognizant AI Lab's own check on every site, served locally. Set STAGE_GROUPS to run scripted checks in parallel.
//   node tools/stage1.mjs <path to a checkout of cognizant-ai-labs/agentic-web>
// It uses --local-site, so no AI key is used. A local pass says nothing about https or uptime.
// Run it again on the published addresses.
//   --model ministral-3:3b    let a model in Ollama on this computer answer the check's one real
//                             request. The sites then name their own router, which passes it on.
import { execFileSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { readSites, ROOT } from "./build.mjs";
import { serveAll } from "./serve.mjs";

const repo = process.argv[2];
if (!repo) {
  console.log("usage: node tools/stage1.mjs <path to a checkout of cognizant-ai-labs/agentic-web>");
  process.exit(2);
}
const version = existsSync(path.join(repo, ".git")) ? "commit " + execFileSync("git", ["-C", repo, "rev-parse", "HEAD"], { encoding: "utf8" }).trim()
  : "check_site.mjs SHA-256 " + createHash("sha256").update(await readFile(path.join(repo, "conformance/check_site.mjs"))).digest("hex");
const sites = await readSites();
const at = process.argv.indexOf("--model");
const model = at > 0 ? process.argv[at + 1] : "";
const more = process.argv.slice(3).filter((_, i) => !model || (i + 3 !== at && i + 3 !== at + 1));
let served = {};
let asked = 0;
if (model) {
  const cards = Object.fromEntries(await Promise.all(Object.keys(sites).map(async (name) => {
    const card = JSON.parse(await readFile(path.join(ROOT, "dist", name, "agent-manifest.json"), "utf8"));
    return [name, JSON.stringify({ ...card, llm_router: { base_url: card.llm_router.base_url } })];
  })));
  served = {
    instead: (name) => ({ "/agent-manifest.json": cards[name] }),
    router: async ({ bodyText }) => {
      asked += 1;
      const answer = await fetch("http://127.0.0.1:11434/v1/chat/completions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...JSON.parse(bodyText), model }) });
      return { status: answer.status, headers: { "Content-Type": answer.headers.get("content-type") || "application/json" }, body: await answer.text() };
    },
  };
  console.log(`The real request goes to ${model}, in Ollama on this computer.`);
}
let failed = 0;
const groups = model ? 1 : Number(process.env.STAGE_GROUPS || 1);
if (!Number.isInteger(groups) || groups < 1 || groups > 41) throw new Error("Choose 1 to 41 groups");
const stop = await serveAll(sites, served);
const queue = Object.entries(sites).values();
async function group() {
  for (const [name, origin] of queue) {
    let output = `\n=== ${name}: ${origin}/ (check at ${version})\n`;
    const code = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [path.join(repo, "conformance/check_site.mjs"), `${origin}/`, "--local-site", ...(model ? [] : ["--scripted-only"]), ...more], { cwd: repo });
      for (const stream of [child.stdout, child.stderr]) {
        stream.setEncoding("utf8").on("data", chunk => { output += chunk; });
      }
      child.on("error", reject).on("close", resolve);
    });
    console.log(output);
    if (code !== 0) failed += 1;
  }
}
try {
  await Promise.all(Array.from({ length: groups }, group));
} finally {
  stop();
}
if (model) console.log(`\n${model} answered ${asked} request(s) that the pages made.`);
console.log(failed ? `\n${failed} site(s) did not pass` : "\nPASS on every site");
process.exit(failed ? 1 : 0);
