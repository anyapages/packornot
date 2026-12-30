// A country file from somebody we do not know is only data, and this is what keeps it so.
// It refuses a field we do not use, text that could be code, and a link that is not a plain
// https address. The pages it names are opened through safeFetch, which never reaches a private
// network. A site that is new to us is listed, because only a person can say whose it is.
import { lookup } from "node:dns/promises";
import { readdir, readFile } from "node:fs/promises";
import net from "node:net";
import path from "node:path";

export const LARGEST = 100 * 1024;
const TEXT = 4000;
const fields = (names) => new Set(names.split(" "));
const LOCAL = fields("source lang words");
/** Every field a country file can have. "*" stands for a name the writer chooses. */
const SHAPE = {
  "": fields("desk country code city airport authority contact sources rules questions papers items arrests goingIn changes"),
  airport: fields("code icao timeZone lat lon"),
  contact: fields("name who url medicines"),
  "sources.*": fields("name url read by same stated dated data part manual readAt"),
  "sources.*.part": fields("from to same"),
  "rules.*": fields("verdict label source words also note bring exceptFrom needs apply translation cabin who"),
  "rules.*.apply": fields("source words days months translation local"),
  "rules.*.apply.local": LOCAL,
  "questions.*": fields("ask help source words options many translation note look"),
  "questions.*.options": fields("say enter also transit"),
  "papers.*": fields("name source words local translation"),
  "papers.*.local": LOCAL,
  "changes.*": fields("from before say source words also note translation verdict label over more"),
  "changes.*.over": fields("grams wh verdict label"),
  "changes.*.more": fields("grams wh verdict label"),
  items: fields("id name aliases enter transit arrests named namedIn note needs changes"),
  arrests: fields("source words note also translation"),
  goingIn: fields("rule source advice words"),
};
const NAMED = new Set(["sources", "rules", "questions", "papers", "changes"]);
const NAME = /^[a-z][A-Za-z0-9_-]{0,39}$/;

/** Endings that authorities use. It is a hint for the person who looks, never a proof. */
const OFFICIAL = /(^|\.)((gov|mil|int|europa\.eu|admin\.ch)|(gov|gob|gub|gouv|govt|mil)\.[a-z]{2}|go\.(jp|kr|id|th|ke|tz|ug|cr))$/;

/** Every problem with one file from outside, in plain words, before any page is opened. */
export function visitorProblems(text, country) {
  if (Buffer.byteLength(text) > LARGEST) return [`The file is larger than ${LARGEST / 1024} KB`];
  const problems = [];
  const walk = (value, shape, at) => {
    if (typeof value === "string") {
      if (value.length > TEXT) problems.push(`${at} is longer than ${TEXT} characters`);
      if (/[<>`]|[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]|\$\{|javascript:/iu.test(value)) problems.push(`${at} has a mark that does not belong in plain text, such as < or a line break`);
      if (/^WRITE:/.test(value)) problems.push(`${at} is not filled in yet. ${value}`);
      else if (["url", "read"].includes(at.split(".").at(-1))) problems.push(...linkProblems(value).map((why) => `${at} ${why}`));
    } else if (Array.isArray(value)) value.forEach((one, i) => walk(one, shape, `${at}[${i + 1}]`));
    else if (value && typeof value === "object") {
      for (const [key, inside] of Object.entries(value)) {
        const named = NAMED.has(shape);
        const here = at ? `${at}.${key}` : key;
        if (named ? !NAME.test(key) : !SHAPE[shape]?.has(key)) { problems.push(`${here} is not a field we know. All of them are in countries/README.md`); continue; }
        walk(inside, named ? `${shape}.*` : shape ? `${shape}.${key}` : key, here);
      }
    } else if (!["number", "boolean"].includes(typeof value)) problems.push(`${at} is empty`);
  };
  walk(country, "", "");
  for (const [key, source] of Object.entries(country.sources || {})) if (source?.dated && !plainPattern(source.dated)) problems.push(`sources.${key}.dated has to be simple: the words before the date, then the date in one pair of brackets, such as "Last updated (\\\\d{1,2} \\\\w+ \\\\d{4})"`);
  return problems;
}

/** A pattern somebody else wrote may never be slow: one group, nothing repeated inside a repeat. */
export function plainPattern(pattern) {
  const open = String(pattern).replace(/\\./g, "x").replace(/\[[^\]]*\]/g, "x");
  return pattern.length <= 160 && (open.match(/\(/g) || []).length === 1 && !/\)[*+?{]/.test(open) && !open.includes("|") && (open.match(/[*+]|\{\d+,\}/g) || []).length <= 2;
}

export function linkProblems(address) {
  let url;
  try { url = new URL(address); } catch { return ["is not a web address"]; }
  if (url.protocol !== "https:") return ["needs an https address"];
  if (url.username || url.password || url.port) return ["may not have a password or a port"];
  if (net.isIP(url.hostname.replace(/[[\]]/g, "")) || !url.hostname.includes(".") || /\.(local|internal|localhost|test|example|invalid|onion)$/.test(url.hostname)) return ["is not a public website"];
  return [];
}

/** Every site a file links to that no file we have read yet uses, and whether its ending is an authority's. */
export async function newSites(country, folder, own = "") {
  const known = new Set();
  for (const name of (await readdir(folder)).filter((name) => name.endsWith(".json") && name !== "checks.json" && path.resolve(folder, name) !== path.resolve(own || "/"))) {
    for (const [, host] of (await readFile(path.join(folder, name), "utf8")).matchAll(/"https:\/\/([^/"]+)/g)) known.add(host);
  }
  const used = new Set([...JSON.stringify(country).matchAll(/"https:\/\/([^/"]+)/g)].map(([, host]) => host));
  return [...used].filter((host) => !known.has(host)).map((host) => ({ host, official: OFFICIAL.test(host) }));
}

const PRIVATE = new net.BlockList();
for (const [address, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3]]) PRIVATE.addSubnet(address, bits, "ipv4");
// Of the newer addresses only 2000::/3 is the public internet. The tunnels inside it can hold an old private one.
const PUBLIC6 = new net.BlockList();
PUBLIC6.addSubnet("2000::", 3, "ipv6");
for (const [address, bits] of [["2001::", 32], ["2002::", 16], ["2001:db8::", 32]]) PRIVATE.addSubnet(address, bits, "ipv6");

export function isPublic(address) {
  if (net.isIPv4(address)) return !PRIVATE.check(address, "ipv4");
  return net.isIPv6(address) && PUBLIC6.check(address, "ipv6") && !PRIVATE.check(address, "ipv6");
}

/** Like fetch, but every step of the way has to be a public https address. */
export function safeFetch({ fetch: get = fetch, resolve = (host) => lookup(host, { all: true }) } = {}) {
  return async (address, options = {}) => {
    let at = String(address);
    for (let step = 0; step < 6; step += 1) {
      const url = new URL(at);
      const [why] = linkProblems(at);
      if (why) throw new Error(`${url.hostname} ${why}`);
      const found = await resolve(url.hostname);
      if (!found.length || !found.every((one) => isPublic(one.address))) throw new Error(`${url.hostname} is not on the public internet`);
      const answer = await get(at, { ...options, redirect: "manual" });
      const next = [301, 302, 303, 307, 308].includes(answer.status) && answer.headers.get("location");
      if (!next) return answer;
      await answer.body?.cancel();
      at = new URL(next, at).href;
    }
    throw new Error("too many steps");
  };
}
