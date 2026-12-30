// A bag sent to a friend: what may go in the link, what may never, and what a broken link does.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import { pathToFileURL } from "node:url";
import { build, readCountries, readSites, ROOT } from "../tools/build.mjs";
import { bannedIn, dare, firstTicks, gameOf, isLink, LEAST, linkFor, MOST, personal, readLink, riddle } from "../traveller/js/friend.js";

const countries = await readCountries();
const out = await mkdtemp(path.join(tmpdir(), "bag-friend-"));
await build({ sites: await readSites(path.join(ROOT, "sites.json"), countries), countries, out });
after(() => rm(out, { recursive: true, force: true }));
const atlas = JSON.parse(await readFile(path.join(out, "traveller/map/atlas.json"), "utf8"));
const { DESKS, ITEMS, the } = await import(pathToFileURL(path.join(out, "traveller/js/trip.js")));
const known = { desks: DESKS, items: ITEMS.map(({ id }) => id) };
const PAGE = "https://example.org/bag/?model=x#old";
const said = (to, ids, change = {}) => ids.map((item) => ({ item, verdict: atlas[to][item]?.enter, ...change[item] }));

test("a link holds a country and things, in an order that gives nothing away, and reads back the same", () => {
  const link = linkFor(PAGE, { to: "japan", things: ["vape", "amphetamine", "power-bank"] });
  assert.equal(link, "https://example.org/bag/#bag=japan.amphetamine.power-bank.vape");
  assert.deepEqual(readLink(new URL(link).hash, known), { to: "japan", things: ["amphetamine", "power-bank", "vape"] });
});

test("a link from a stranger is matched against known names, and anything else is broken", () => {
  for (const bad of ["#bag=", "#bag=japan", "#bag=japan.vape", "#bag=japan.vape.vape", "#bag=atlantis.vape.fruit", "#bag=japan.vape.<img src=x>", "#bag=constructor.vape.fruit", "#bag=__proto__.vape.fruit", "#bag=japan.vape.toString", "#bag=japan.vape.fruit.meat.eggs.snacks", `#bag=japan.${"vape.".repeat(80)}`, "#bag=japan.vape%2Efruit"]) assert.equal(readLink(bad, known), null, bad);
  assert.ok(isLink("#bag=") && !isLink("#about") && !isLink(""));
  assert.equal(readLink("#about", known), null);
});

test("medicines and other private things are never in a link before the sender ticks them", () => {
  // Every medicine and health thing the desks themselves treat as one.
  const source = readFileSync(path.join(ROOT, "desk-kit/js/rules-desk.js"), "utf8");
  const listed = [...source.matchAll(/const (?:GROUPS|HEALTH|MEDICINE) = [^;]+;/g)].flatMap(([line]) => [...line.matchAll(/"([a-z-]+)"/g)].map(([, id]) => id));
  assert.ok(listed.length > 18);
  for (const id of [...listed, "adult-magazines", "cash", "pet", "a-new-thing"]) assert.ok(personal(id), id);
  for (const { id, name } of ITEMS) if (/medicine|tablet|pill|painkiller|drug|cannabis|cbd|antidepress|lens/i.test(name) && id !== "laptop") assert.ok(personal(id), id);
  const game = gameOf({ to: "senegal", answers: said("senegal", ["codeine", "power-bank", "vape", "zolpidem"]), rules: atlas.senegal });
  assert.deepEqual(game.banned, ["codeine", "zolpidem"]);
  assert.ok(!firstTicks(game).some(personal));
  assert.ok(firstTicks(game).length < MOST, "there is room to tick the one to guess");
});

test("no plain no, no game", () => {
  assert.equal(gameOf({ to: "morocco", answers: said("morocco", ["vape", "power-bank"]), rules: atlas.morocco }), null);
  // The desk said no only after the traveller told it something. That stays on this device.
  assert.equal(gameOf({ to: "china", answers: said("china", ["power-bank"], { "power-bank": { verdict: "no", told: ["no CCC mark"] } }), rules: atlas.china }), null);
  // The desk and our last check do not agree, so the friend could find nothing.
  assert.equal(gameOf({ to: "japan", answers: said("japan", ["paracetamol"], { paracetamol: { verdict: "no" } }), rules: atlas.japan }), null);
  assert.deepEqual(bannedIn(atlas.singapore, ["vape", "paracetamol", "toString"]), ["vape"]);
  assert.equal(gameOf({ to: "japan", answers: [], rules: undefined }), null);
});

test("every country with a plain ban makes a game that its own link opens again", () => {
  let games = 0;
  for (const [to, rules] of Object.entries(atlas)) for (const item of bannedIn(rules, Object.keys(rules))) {
    const game = gameOf({ to, answers: said(to, [item]), rules });
    assert.ok(game.among.length >= 2, `${to} has nothing to hide ${item} among`);
    const things = [...new Set([item, ...firstTicks(game)])];
    assert.ok(things.length > LEAST && things.length <= MOST, `${to} ${item}`);
    assert.equal(bannedIn(rules, things).length, 1, `${to} ${item}: one thing to find`);
    assert.deepEqual(readLink(new URL(linkFor(PAGE, { to, things })).hash, known), { to, things: [...things].sort() });
    for (const text of [dare(1, the(to)), dare(2, the(to)), riddle(1, the(to)), riddle(2, the(to))]) assert.doesNotMatch(text, /undefined|safe|fine|\ballowed to\b/i);
    games += 1;
  }
  assert.ok(games > 60);
});
