// A country file from somebody we do not know: what it may hold, and where it may lead.
//   node --test tests/visitor-file.test.mjs
import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { buildDesk, ROOT } from "../tools/build.mjs";
import { starter } from "../tools/desk.mjs";
import { isPublic, LARGEST, linkProblems, newSites, plainPattern, safeFetch, visitorProblems } from "../tools/visitor-file.mjs";

const folder = path.join(ROOT, "countries");
const smallest = JSON.parse(await readFile(path.join(ROOT, "examples/smallest-desk.json"), "utf8"));
const look = (change) => { const country = structuredClone(smallest); change(country); return visitorProblems(JSON.stringify(country), country).join("\n"); };

test("every file we have, and the example, passes the rules for a stranger's file", async () => {
  assert.equal(look(() => {}), "");
  for (const name of (await readdir(folder)).filter((name) => name.endsWith(".json") && name !== "checks.json")) {
    const text = await readFile(path.join(folder, name), "utf8");
    assert.deepEqual(visitorProblems(text, JSON.parse(text)), [], name);
  }
});

test("anything that is not plain data is refused, and the field is named", () => {
  assert.match(look((c) => { c.script = "x"; }), /^script is not a field we know/);
  assert.match(look((c) => { c.rules.nicotine.html = "x"; }), /rules\.nicotine\.html is not a field/);
  assert.match(look((c) => { c.rules["__proto__x"] = {}; }), /rules\.__proto__x is not a field/);
  assert.match(look((c) => { c.items[0].name = "<img src=x>"; }), /items\[1\]\.name has a mark/);
  assert.match(look((c) => { c.items[0].name = "Vape\u202eepaV"; }), /items\[1\]\.name has a mark/, "text that turns the reading direction");
  assert.match(look((c) => { c.rules.nicotine.note = "javascript:alert(1)"; }), /rules\.nicotine\.note has a mark/);
  assert.match(look((c) => { c.city = null; }), /city is empty/);
  const large = JSON.stringify({ city: "x".repeat(LARGEST) });
  assert.match(visitorProblems(large, JSON.parse(large))[0], /larger than/);
});

test("a file that is only started says what is left to write", () => {
  const made = starter({ name: "Côte d’Ivoire", id: "CI" });
  assert.equal(made.desk, "cote_divoire");
  const left = visitorProblems(JSON.stringify(made), made);
  assert.ok(left.length > 10 && left.every((one) => one.includes("is not filled in yet")), left.join("\n"));
});

test("a file for an EU country comes with its airport and the EU's food rule", async () => {
  const read = async (file) => JSON.parse(await readFile(new URL(`../${file}`, import.meta.url), "utf8"));
  const [airports, shared] = [await read("traveller/map/airports.json"), await read("countries/ireland.json")];
  const made = starter({ name: "Portugal", id: "PT" }, { airports, shared });
  assert.deepEqual([made.city, made.airport.code, made.airport.icao, made.airport.lat], ["Lisbon", "LIS", "LPPT", 38.7813]);
  assert.equal(made.rules.meat.words, shared.rules.meat.words);
  assert.equal(visitorProblems(JSON.stringify(made), made).length, 4, "who makes the rules, and three lines about whom to ask");
  Object.assign(made, { authority: "Customs", contact: { name: "Customs", who: "customs", url: "https://customs.example.org/" } });
  assert.deepEqual(visitorProblems(JSON.stringify(made), made), []);
  const folder = await mkdtemp(path.join(os.tmpdir(), "desk-"));
  await buildDesk({ country: made, checks: {}, folder });
  assert.match(await readFile(path.join(folder, "js/rules.js"), "utf8"), /"customs": "https:\/\/customs\.example\.org\/"/, "a new country opens, and sends other questions to its contact");
  await rm(folder, { recursive: true, force: true });
  const brazil = starter({ name: "Brazil", id: "BR" }, { airports, shared });
  assert.equal(brazil.airport.icao, "SBGR");
  assert.match(brazil.rules.meat.words, /^WRITE/, "the EU's rule is not Brazil's");
});

test("a link is a plain https address of a public website", () => {
  for (const good of ["https://www.gov.uk/x", "https://fda.moph.go.th/a?b=1"]) assert.deepEqual(linkProblems(good), []);
  for (const bad of ["http://www.gov.uk/", "https://127.0.0.1/", "https://[::1]/", "https://2130706433/", "https://0x7f.1/", "https://localhost/", "https://router.local/", "https://a:b@www.gov.uk/", "https://www.gov.uk:8443/", "file:///etc/passwd", "x"]) assert.equal(linkProblems(bad).length, 1, bad);
  assert.match(look((c) => { c.sources.hsa.url = "https://169.254.169.254/latest"; }), /sources\.hsa\.url is not a public website/);
});

test("no step on the way to a page may be on a private network", async () => {
  for (const address of ["127.0.0.1", "10.0.0.1", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "::ffff:127.0.0.1", "fe80::1", "fd00::1", "64:ff9b::7f00:1", "2002:7f00:1::"]) assert.equal(isPublic(address), false, address);
  for (const address of ["151.101.0.144", "2a04:4e42::144"]) assert.equal(isPublic(address), true, address);
  const homes = { "good.gov.uk": "151.101.0.144", "inside.gov.uk": "10.0.0.8" };
  const opened = [];
  const get = safeFetch({
    resolve: async (host) => [{ address: homes[host] }],
    fetch: async (at) => { opened.push(at); return at.endsWith("/away") ? new Response("", { status: 302, headers: { location: "https://inside.gov.uk/" } }) : at.endsWith("/next") ? new Response("", { status: 301, headers: { location: "/page" } }) : new Response("words"); },
  });
  assert.equal(await (await get("https://good.gov.uk/next")).text(), "words");
  await assert.rejects(get("https://good.gov.uk/away"), /inside\.gov\.uk is not on the public internet/);
  await assert.rejects(get("https://inside.gov.uk/"), /not on the public internet/);
  assert.deepEqual(opened, ["https://good.gov.uk/next", "https://good.gov.uk/page", "https://good.gov.uk/away"], "the private one was never opened");
});

test("a pattern for the date can never be slow", () => {
  for (const good of ["Last updated on (\\d{1,2} \\w+ \\d{4}) On this page", "Page updated: [\\d.:apm]+ (\\d{1,2} \\w+ \\d{4})"]) assert.ok(plainPattern(good), good);
  for (const bad of ["(a+)+$", "(.*)*x", "((a))", "(a|a)+", ".*.*.*(\\d+)", "no group"]) assert.ok(!plainPattern(bad), bad);
  assert.match(look((c) => { c.sources.hsa.dated = "(a+)+$"; }), /sources\.hsa\.dated has to be simple/);
});

test("a site that is new to us is named, and its ending is only a hint", async () => {
  const sites = await newSites({ a: "https://www.gov.uk/x", b: "https://sante.gouv.ci/y", c: "https://gov.example.com/z" }, folder);
  assert.deepEqual(sites, [{ host: "sante.gouv.ci", official: true }, { host: "gov.example.com", official: false }]);
});
