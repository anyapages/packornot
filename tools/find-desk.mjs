#!/usr/bin/env node
// An independent caller. With no URL, replay the built sites offline.
import { openCaller } from "./offline-caller.mjs";

async function ask({ catalog, desk }) {
  async function read(url) {
    const response = await fetch(url, { credentials: "omit", redirect: "error" });
    if (!response.ok) throw Error(`${url}: HTTP ${response.status}`);
    return response.json();
  }
  const { specVersion, entries } = await read(catalog);
  if (specVersion !== "0.9") throw Error("Expected AI Catalog 0.9");
  const entry = entries.find(e => e.tags?.includes(desk) && e.tags.includes(desk + "_desk") && e.type === "application/json");
  if (!entry) throw Error(`No desk for ${desk}`);
  const manifest = await read(entry.url);
  const local = path => {
    const url = new URL(path, entry.url);
    if (url.origin !== new URL(entry.url).origin) throw Error("Wrong desk origin");
    return url.href;
  };
  const network = manifest.networks.find(n => entry.tags.includes(n.name));
  if (!network || !manifest.actions?.agentTools.includes("check_items")) throw Error("Missing desk action");
  const { tools } = await read(local(network.hocon));
  if (!tools.find(t => t.name === network.front_man)?.tools.includes("website_check_items"))
    throw Error("Network cannot check items");

  const { ActionBridgeClient } = await import(local("/runtime/action-transport.js"));
  const bridge = new ActionBridgeClient(local(manifest.actions.bridge), manifest.brand);
  try {
    await bridge.connect();
    const visit = "Entering the country";
    const request = `${visit}: Adderall?`;
    const { answers } = await bridge.request("execute", {
      name: "check_items", args: { request, visit }, requestId: crypto.randomUUID(), slyData: {},
    });
    const answer = answers.find(a => a.words);
    if (!answer) throw Error("Desk returned no official words");
    return [manifest.brand, request, answer.words, answer.url, answer.checkedAt].join("\n");
  } finally { bridge.dispose(); }
}

const desk = process.argv[2]?.toLowerCase();
if (!/^[a-z_]+$/.test(desk || "")) throw Error("Usage: node tools/find-desk.mjs japan");
const { page, browser, catalog } = await openCaller(process.argv[3]);
try {
  if (!process.argv[3]) console.log("Offline replay of saved checks");
  console.log(await page.evaluate(ask, { catalog, desk }));
} finally { await browser.close(); }
