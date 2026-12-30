import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { ROOT, readSites } from "../tools/build.mjs";
import { repository, profiles } from "../tools/operator.mjs";
import { handler } from "./host.mjs";

const run = promisify(execFile);
const sites = Object.fromEntries(Object.keys(await readSites()).map(name => [name, "https://" + name + ".test"]));
const header = { key: "X-Robots-Tag", value: "noindex, nofollow" };

for (const one of [true, false]) test(`only the robots header changes in ${one ? "one project" : "41 projects"}`, async t => {
  assert.equal(Object.keys(sites).length, 41);
  const root = await mkdtemp(path.join(tmpdir(), "visibility-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const map = path.join(root, "sites.json");
  await writeFile(map, JSON.stringify(sites));
  const pack = (out, ...flags) => run(process.execPath, [
    path.join(ROOT, "tools/pack.mjs"), "--sites", map, "--out", out, ...flags, ...(one ? ["--one"] : []),
  ]);
  const quiet = path.join(root, "quiet"), listed = path.join(root, "listed");
  await assert.rejects(pack(quiet, "--quiet", "--listed"), { code: 2 });
  await pack(quiet, ...(one ? [] : ["--quiet"]));
  await pack(listed, "--listed");

  const files = async dir => (await readdir(dir, { recursive: true, withFileTypes: true }))
    .filter(f => f.isFile()).map(f => path.relative(dir, path.join(f.parentPath, f.name))).sort();
  const names = await files(quiet);
  assert.deepEqual(names, await files(listed));
  let configs = 0;
  for (const name of names) {
    assert.doesNotMatch(name, /(^|\/)sitemap/i);
    const a = await readFile(path.join(quiet, name));
    const b = await readFile(path.join(listed, name));
    assert.ok(!a.includes(repository) && !b.includes(repository), name);
    if (path.basename(name) !== "vercel.json") {
      assert.ok(a.equals(b), name);
      continue;
    }
    configs++;
    const config = JSON.parse(a);
    const all = config.headers.find(rule => rule.source === "/(.*)");
    assert.deepEqual(all.headers.pop(), header);
    assert.doesNotMatch(b.toString(), /x-robots-tag/i);
    assert.equal(JSON.stringify(config, null, 2) + "\n", b.toString(), name);
    // Only the small box and the desks' bridge may be put in a frame by another site.
    const headersAt = (address) => Object.fromEntries(config.headers.filter(({ source }) => new RegExp(`^${source}$`).test(address)).flatMap((rule) => rule.headers).map(({ key, value }) => [key, value]));
    for (const address of ["/", "/index.html", "/saved.html", "/privacy.html", "/terms.html", "/run-a-desk.html", "/desks.html", "/box.html.html", "/js/check.js"]) {
      const sent = headersAt(address);
      assert.match(sent["Content-Security-Policy"], /default-src 'self'.*frame-ancestors 'none'$/, address);
      assert.equal(sent["X-Frame-Options"], "DENY", address);
    }
    for (const address of ["/box.html", "/bridge/action-bridge.html"]) {
      const sent = headersAt(address);
      assert.match(sent["Content-Security-Policy"], /default-src 'self'/, address);
      assert.doesNotMatch(sent["Content-Security-Policy"], /frame-ancestors/, address);
      assert.equal(sent["X-Frame-Options"], undefined, address);
    }
  }
  assert.equal(configs, one ? 1 : 41);
  t.diagnostic(`${names.length} files compared, ${configs} hosting files changed only by the header`);

  const linked = path.join(root, "linked");
  await pack(linked, "--code-link");
  for (const name of await files(linked)) {
    const data = await readFile(path.join(linked, name));
    if (!/(^|\/)traveller\/[^/]+\.html$/.test(name) || !data.includes('class="legal-links"')) {
      assert.ok(!data.includes(repository), name);
      continue;
    }
    const html = data.toString();
    assert.equal(html.split(repository).length, 3, name);
    assert.ok(html.includes(`Sources and licences</a><a href="${repository}">Code</a><a href="${repository}/issues/new/choose">Report a problem</a>`), name);
  }
  for (const page of ["index", "run-a-desk"]) {
    const html = await readFile(path.join(linked, one ? "_sites" : "", "traveller", page + ".html"), "utf8");
    assert.ok(html.includes(`href="${repository}">Code</a>`));
    if (page === "index") for (const [, url] of profiles) assert.ok(html.includes(`href="${url}"`));
  }

  if (one) for (const dir of [quiet, listed]) {
    const serve = await handler(dir);
    const shared = names.filter(n => !n.startsWith("_sites/") && n.endsWith(".html")).map(n => "/" + n);
    for (const [site, origin] of Object.entries(sites)) {
      const prefix = "_sites/" + site + "/";
      const pages = names.filter(n => n.startsWith(prefix) && n.endsWith(".html")).map(n => "/" + n.slice(prefix.length));
      for (const url of ["/", ...shared, ...pages]) {
        const headers = {};
        const response = {
          setHeader(key, value) { headers[key] = value; },
          writeHead(status) { this.status = status; return this; },
          end() {},
        };
        await serve({ url, headers: { host: new URL(origin).host } }, response);
        assert.equal(response.status, 200, origin + url);
        assert.equal(headers[header.key], dir === quiet ? header.value : undefined, origin + url);
      }
    }
  }
});
