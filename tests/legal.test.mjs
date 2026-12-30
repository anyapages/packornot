import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import vm from "node:vm";
import { build, readSites, readCountries, ROOT } from "../tools/build.mjs";
import { operator } from "../tools/legal.mjs";
import { OWNER, CONTACT } from "../tools/operator.mjs";

const sites = await readSites();
const out = await mkdtemp(path.join(tmpdir(), "bag-legal-"));
test.after(() => rm(out, { recursive: true, force: true }));
await build({ sites, countries: await readCountries(), out });
const read = file => readFile(path.join(out, "traveller", file), "utf8");
const privacy = await read("privacy.html"), sources = await read("sources.html");

const starter = privacy.includes("data-starter");
const contact = operator(sites).CONTACT;

test("public addresses require operator details", () => {
  if (!OWNER.trim() || !CONTACT.trim()) {
    for (const scheme of ["http", "https"]) assert.throws(() => operator({ ...sites, japan: scheme + "://example.org" }), /OWNER and CONTACT/);
  }
});

test("word limits, NOTICE and links from all sites", async () => {
  for (const [html, limit] of [[privacy,450],[await read("terms.html"),350]]) {
    const words = html.replace(/<[^>]*>/g, " ").trim().split(/\s+/);
    assert.ok(words.length < limit, String(words.length));
  }
  assert.ok(sources.includes((await readFile(path.join(ROOT,"NOTICE"),"utf8")).replaceAll("&","&amp;").replaceAll('"',"&quot;")));
  assert.equal(Object.keys(sites).length, 41);
  for (const site of Object.keys(sites)) {
    const html = await readFile(path.join(out,site,"index.html"),"utf8");
    for (const file of ["privacy","terms","sources"])
      assert.ok(html.slice(html.indexOf("<footer")).includes('href="' + (site === "traveller" ? "" : sites.traveller + "/") + file + '.html"'), site);
  }
});

test("every storage write and outside host is disclosed", async () => {
  const keys = new Set(), hosts = new Set();
  for (const folder of ["traveller","desk-kit","live","countries","entry-rules","airline-rules","airport-rules","vendor/agentify-website/runtime","vendor/look","vendor/three"]) {
    const dir = path.join(ROOT, folder);
    for (const file of await readdir(dir,{recursive:true})) {
      if (!/\.(?:m?js|html|json|css)$/.test(file)) continue;
      const code = await readFile(path.join(dir,file),"utf8");
      for (const [url] of code.matchAll(/https?:\/\/[\w.-]+/gi)) {
        const host = new URL(url).hostname;
        if (/\.[a-z]+$/.test(host)) {
          hosts.add(host);
          if (!starter && folder === "live") assert.ok(privacy.includes(host), host);
        }
      }
      const constants = new Map([...code.matchAll(/(?:const|static) (\w+) = ["']([^"']+)["']/g)].map(([,name,value]) => [name,value]));
      for (const [,expr] of code.matchAll(/\.setItem\(([^,]+)/g)) {
        const key = expr.startsWith("this._linkKey(") ? code.match(/return `([^`$]+)\$\{base\}/)?.[1] :
          expr.match(/^["']([^"']+)["']$/)?.[1] || constants.get(expr.split(".").at(-1));
        assert.ok(key, file + " " + expr);
        keys.add(key);
      }
      if (code.includes("document.cookie =")) keys.add(constants.get("COOKIE_NAME") || code.match(/document.cookie = "([^=]+)/)?.[1]);
      if (code.includes("caches.open(NAME)")) keys.add(constants.get("NAME"));
    }
  }
  assert.ok(keys.size >= 13 && hosts.size > 150);
  if (!starter) for (const key of keys) assert.ok(key && privacy.includes(key), key);
  for (const host of hosts) assert.ok(sources.includes(host), host);
});

test("offline navigation returns each legal page and deletion script from its own cache entry", async () => {
  const handlers = {}, files = new Set(), base = "https://guide.test/";
  vm.runInNewContext(await read("sw.js"), {
    URL, self: {location: base+"sw.js", addEventListener(type, fn) { handlers[type] = fn; }, skipWaiting() {}},
    fetch: async () => { throw Error("offline"); },
    caches: {
      open: async () => ({addAll: async list => { for (const file of list) { await read(file); files.add(base+file); } }}),
      match: async request => { const url = request.url || request; assert.ok(files.has(url), url); return url; },
    },
  });
  let result;
  handlers.install({waitUntil(promise) { result = promise; }});
  await result;
  for (const file of ["privacy.html","terms.html","sources.html","desks.html","delete.js","styles.css",""]) {
    handlers.fetch({request:{method:"GET", mode:file && !file.endsWith(".html") ? "same-origin" : "navigate", url:base+file}, respondWith(promise) { result = promise; }});
    assert.equal(await result, base+(file || "saved.html"));
  }
});

test("contact and profile links appear only in their intended locations", async () => {
  const { profiles, credit } = await import("../tools/operator.mjs");
  const home = await read("index.html");
  assert.ok(home.slice(home.indexOf("<footer")).includes(credit));
  if (starter) {
    for (const html of [privacy, await read("terms.html")]) assert.match(html, /write your own/);
  } else {
    assert.match(privacy, /<h1>Private by design<\/h1>\s*<ul/);
    assert.equal(privacy.match(/<details><summary>Technical details<\/summary>/g)?.length, 3);
  }
  for (const html of [privacy, await read("terms.html")]) {
    assert.ok(html.includes('href="mailto:' + contact + '"'));
    assert.ok(!html.split("<body")[0].includes(contact));
    assert.ok(!html.split("<footer")[1].includes(contact));
  }
  for (const [label, url] of profiles) {
    const link = `href="${url}" target="_blank" rel="me noopener">${label}</a>`;
    for (const html of [home, privacy]) assert.equal(html.split(link).length, 2);
    for (const site of Object.keys(sites).filter(name => name !== "traveller"))
      assert.ok(!(await readFile(path.join(out,site,"index.html"),"utf8")).includes(url));
  }
  for (const file of await readdir(out, { recursive: true })) {
    if (!/\.(?:json|html|js|webmanifest)$/.test(file) || /^traveller\/(terms|privacy)\.html$/.test(file)) continue;
    assert.ok(!(await readFile(path.join(out,file),"utf8")).includes(contact), file);
  }
});
