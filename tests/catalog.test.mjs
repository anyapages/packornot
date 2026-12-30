import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { readCountries, readSites, ROOT } from "../tools/build.mjs";
import { siteServer } from "../tools/serve.mjs";

const sites = await readSites();
const countries = await readCountries();
const file = "/.well-known/ai-catalog.json";

async function catalog(name) {
  const server = siteServer(path.join(ROOT, "dist", name));
  const { status, headers, body } = await new Promise(resolve => {
    server.emit("request", { method: "GET", url: file }, {
      writeHead(status, headers) { return { end: body => resolve({ status, headers, body }) }; },
    });
  });
  assert.equal(status, 200, name);
  assert.equal(headers["Content-Type"], "application/ai-catalog+json");
  assert.equal(headers["Access-Control-Allow-Origin"], "*");
  return JSON.parse(body);
}

// The subset of the 0.9 CDDL we publish. Reject extra members and inline data.
function validate(value, desks) {
  assert.deepEqual(Object.keys(value).sort(), ["entries", "specVersion"]);
  assert.equal(value.specVersion, "0.9");
  assert.ok(Array.isArray(value.entries));
  for (const e of value.entries) {
    assert.deepEqual(Object.keys(e).sort(), ["displayName", "identifier", "tags", "type", "url"]);
    assert.equal(e.type, "application/json");
    assert.equal(e.identifier, new URL(e.url).href);
    assert.ok(typeof e.displayName === "string" && e.displayName.length);
    assert.ok(Array.isArray(e.tags) && e.tags.every(t => typeof t === "string"));
  }
  assert.equal(new Set(value.entries.map(e => e.identifier)).size, value.entries.length);
  assert.deepEqual(value.entries.map(e => e.url).sort(),
    desks.map(d => sites[d.desk] + "/agent-manifest.json").sort(), "desk coverage");
}

test("all 41 catalogues match the schema and the actual manifest and network", async () => {
  assert.equal(countries.length, 40);
  const all = await catalog("traveller");
  validate(all, countries);
  for (const country of countries) {
    const { desk } = country;
    const self = await catalog(desk);
    validate(self, [country]);
    const [entry] = self.entries;
    assert.deepEqual(entry, all.entries.find(e => e.tags.includes(desk)));
    const read = async file => JSON.parse(await readFile(path.join(ROOT, "dist", desk, file)));
    const manifest = await read("agent-manifest.json");
    assert.equal(entry.displayName, manifest.brand);
    const [network] = manifest.networks;
    assert.ok(entry.tags.includes(network.name));
    const url = new URL(network.hocon, entry.url);
    assert.equal(url.origin, sites[desk]);
    const { tools } = await read(url.pathname);
    assert.ok(tools.some(t => t.name === network.front_man));
  }
});

test("a missing desk fails even when every remaining entry is valid", async () => {
  const all = await catalog("traveller");
  all.entries.pop();
  assert.throws(() => validate(all, countries), /desk coverage/);
});
