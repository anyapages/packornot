// The packed upload folders over https, each on its own made-up host name, with the host's
// headers and functions. It says nothing about the real host.
//   node tests/https.e2e.mjs          one folder for each site
//   node tests/https.e2e.mjs --one    every site in one folder, as one project
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:https";
import os from "node:os";
import path from "node:path";

import { pack } from "../tools/pack.mjs";
import { readSites, ROOT } from "../tools/build.mjs";
import { Browser } from "./cdp.mjs";
import { madeUpPages } from "./pages.mjs";

import { handler } from "./host.mjs";
const names = Object.keys(await readSites());
const temp = await mkdtemp(path.join(os.tmpdir(), "bag-https-"));
const sites = Object.fromEntries(names.map((name) => [name, `https://${name}.test`]));
const one = process.argv.includes("--one");
const folders = await pack({ sites, out: path.join(temp, "out"), one });
execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=check", "-keyout", path.join(temp, "key.pem"), "-out", path.join(temp, "cert.pem")], { stdio: "ignore" });
const tls = { key: await readFile(path.join(temp, "key.pem")), cert: await readFile(path.join(temp, "cert.pem")) };
// The functions run as they are. Only the internet is replaced. The two lists that are files
// cannot be copied here, so what rests on them is expected to say "check again".
const { site } = await madeUpPages();
globalThis.fetch = site.fetch;

const pipe = process.argv.includes("--pipe");
const servers = await Promise.all(folders.map(async (folder) => {
  const server = createServer(tls, await handler(folder));
  if (!pipe) await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return server;
}));

const browser = pipe
  ? await (await import("./pipe-browser.mjs")).pipeBrowser(new Map(names.map((name,i) => [name+".test", servers[one ? 0 : i]])),tls)
  : await Browser.start({ httpsHosts: Object.fromEntries(names.map((name, i) => [`${name}.test`, servers[one ? 0 : i].address().port])) });
const problems = [];
browser.on((message) => {
  if (message.method === "Runtime.exceptionThrown") problems.push(message.params.exceptionDetails.exception?.description);
  if (message.method === "Log.entryAdded" && /Content Security Policy/.test(message.params.entry.text)) problems.push(message.params.entry.text);
});
try {
  const page = await browser.page();
  await page.send("Log.enable");
  const click = async (selector) => { await page.waitFor(`!!document.querySelector('${selector}')`, selector); await page.evaluate(`document.querySelector('${selector}').click()`); };
  await page.goto("https://traveller.test/");
  await page.waitFor(`document.body.dataset.screen`, "first screen");
  await click(".explore"); await click('[data-testid="game"]');
  await page.evaluate(`document.querySelector("#where").click()`);
  await click('[data-testid="own-trip"]');
  for (const [name, value] of [["to", "japan"], ["stop", "singapore"], ["control", "transit"]]) await page.evaluate(`(() => { const box = document.querySelector("[name=${name}]"); box.value = "${value}"; box.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  for (const id of ["nicotine-patch", "paracetamol"]) await click(`[value="${id}"]`);
  await click('[data-testid="check"]');
  for (const place of ["Singapore", "Japan"]) {
    await page.waitFor(`document.querySelector("#check").innerText.includes("Shall I ask ${place}?")`, place);
    await click('[data-testid="yes"]');
  }
  await page.waitFor(`document.body.dataset.screen === "result"`, "result");
  const text = await page.evaluate(`document.querySelector("#check").innerText`);
  assert.equal(await page.evaluate('document.querySelector("#check h2").textContent'), "1 of your 2 is not allowed");
  assert.match(text, /Singapore, checked\s*just now/);
  await click('[data-testid="save"]');
  await page.waitFor(`document.body.innerText.includes("opens without signal")`, "saved page");
  for (const name of names) {
    const [type, entries] = await page.evaluate(`fetch("https://${name}.test/.well-known/ai-catalog.json", { credentials: "omit" })
      .then(async r => [r.headers.get("content-type"), (await r.json()).entries])`);
    assert.equal(type, "application/ai-catalog+json", name);
    const desks = name === "traveller" ? names.filter(key => key !== name) : [name];
    assert.deepEqual(entries.map(e => e.url).sort(), desks.map(key => sites[key] + "/agent-manifest.json").sort());
  }
  if (one) {
    // Every address gives its own site, and nobody else's.
    for (const name of names) {
      const [status, card] = await page.evaluate(`fetch("https://${name}.test/agent-manifest.json", { credentials: "omit" }).then(async (answer) => [answer.status, await answer.text()])`);
      assert.equal(status, 200, name);
      assert.ok(card.includes(name === "traveller" ? "bag_check" : `${name}_desk`), name);
    }
    await page.goto("https://japan.test/_sites/italy/index.html");
    assert.match(await page.evaluate("document.title"), /Japan/);
  }
  assert.deepEqual(problems, []);
  if (pipe) console.log("Browser interception with Node TLS over in-memory sockets");
  console.log(`PASS the packed sites work over https, with their headers and functions, each on its own host name${one ? ", from one folder" : ""}`);
} catch (error) {
  console.log(`FAIL ${error.stack}`, problems);
  process.exitCode = 1;
} finally {
  await browser.stop();
  for (const server of servers) { server.close(); server.closeAllConnections(); }
  await rm(temp, { recursive: true, force: true });
}
process.exit();
