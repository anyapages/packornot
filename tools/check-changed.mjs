#!/usr/bin/env node
// Checks the country files that differ between two commits, with the code that is checked out now.
// The files are read out of git as data. Nothing from the other commit is run or written here.
//   node tools/check-changed.mjs <from> <to>
import { execFileSync } from "node:child_process";
import path from "node:path";
import { checkDesk } from "./desk.mjs";
import { ROOT } from "./build.mjs";
import { LARGEST, newSites, safeFetch, visitorProblems } from "./visitor-file.mjs";

const git = (...args) => execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
// What a stranger wrote is printed on one line and never as a command to the machine that runs this.
const plain = (text) => String(text).replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, " ").replaceAll("::", ": :").slice(0, 500);
const say = (word, text) => console.log(`${word.padEnd(5)} ${plain(text)}`);

const [from, to] = process.argv.slice(2);
if (![from, to].every((name) => /^[\w./-]+$/.test(name || "") && !name.startsWith("-"))) { console.log("usage: node tools/check-changed.mjs <from> <to>"); process.exit(2); }

let wrong = 0;
const fix = (text) => { wrong += 1; say("FIX", text); };
for (const line of git("diff", "--name-status", "--no-renames", "-z", from, to).split("\0").filter(Boolean).reduce((pairs, one, i, all) => (i % 2 ? pairs : [...pairs, [one, all[i + 1]]]), [])) {
  const [change, file] = line;
  if (["countries/checks.json", "CONTRIBUTORS.md"].includes(file)) { say("look", `${file} changed too. A person reads it.`); continue; }
  if (!/^countries\/[a-z][a-z_]*\.json$/.test(file)) { say("look", `${file} is not a country file. This check does not read it, a person does.`); continue; }
  if (change === "D") { say("look", `${file} is taken away. A person decides.`); continue; }
  if (!git("ls-tree", to, "--", file).startsWith("100644 blob")) { fix(`${file} has to be a plain file`); continue; }
  if (Number(git("cat-file", "-s", `${to}:${file}`)) > LARGEST) { fix(`${file} is too large`); continue; }
  const text = git("show", `${to}:${file}`);
  let country;
  try { country = JSON.parse(text); } catch { fix(`${file} is not readable JSON`); continue; }
  const unsafe = visitorProblems(text, country);
  if (!unsafe.length && country.desk !== path.basename(file, ".json")) unsafe.push(`"desk" has to be the name of the file`);
  if (unsafe.length) { unsafe.forEach((one) => fix(`${file}: ${one}`)); continue; }
  const { problems, notes, silent } = await checkDesk(country, { fetch: safeFetch() });
  notes.forEach((one) => say("read", one));
  problems.forEach((one) => fix(`${file}: ${one}`));
  silent.forEach((one) => fix(`${file}: ${one.text}`));
  for (const { host, official } of await newSites(country, path.join(ROOT, "countries"))) say("look", `${host} is new here${official ? ". Its name ends like an authority's" : ", and its name does not show whose it is"}. A person confirms that the authority runs it.`);
}
console.log(wrong ? `FAIL ${wrong} thing(s) to fix` : "PASS every changed country file is plain data, and its sentences are on their pages");
process.exit(wrong ? 1 : 0);
