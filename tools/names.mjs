import { OWNER, CONTACT, credit, profiles, repository } from "./operator.mjs";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const artworkCredit = (await readFile(new URL("../NOTICE", import.meta.url), "utf8"))
  .match(/^is copyright .+ and is not covered by the code licence\.$/m)?.[0];
const holder = (await readFile(new URL("../NOTICE", import.meta.url), "utf8")).match(/^Copyright \d{4} .+$/m)?.[0];
const LENGTH = 4;
const KEPT_OUT = new Set(["33939d07e25f54e6432ad3b382e8d3d9e68522b6c3ef868f5c00410308fb6805"]);
const SKIP = new Set(["node_modules", ".git", "dist", "vendor"]);
const TEXT = /\.(js|mjs|json|html|css|md|txt|py|yml)$|^(NOTICE|LICENSE|\.gitignore)$/;
const seen = new Map();

const isKeptOut = (letters) => {
  if (!seen.has(letters)) seen.set(letters, KEPT_OUT.has(createHash("sha256").update(letters).digest("hex")));
  return seen.get(letters);
};

export function namesIn(text, file = "") {
  const allowed = [];
  if (holder && (file === "NOTICE" || /(^|\/)traveller\/sources\.html$/.test(file))) allowed.push(holder);
  if (artworkCredit && (file === "NOTICE" || /(^|\/)traveller\/sources\.html$/.test(file))) allowed.push(artworkCredit);
  if (file === "tools/operator.mjs" || /(^|\/)traveller\/[^/]+\.html$/.test(file)) allowed.push(repository);
  if (file === "NOTICE" || file === "tools/operator.mjs" || /(^|\/)traveller\/(privacy|terms|sources)\.html$/.test(file)) allowed.push(OWNER);
  if (file === "tools/operator.mjs" || /(^|\/)traveller\/(privacy|terms)\.html$/.test(file)) allowed.push(CONTACT);
  if (file === "tools/operator.mjs" || file === "evidence/screen-reader-script.txt" || /(^|\/)traveller\/index\.html$/.test(file)) allowed.push(credit);
  if (file === "tools/operator.mjs" || /(^|\/)traveller\/(index|privacy)\.html$/.test(file)) allowed.push(...profiles.map(([, url]) => url));
  for (const value of allowed) if (value) text = text.replaceAll(value, "");

  for (const [word] of text.toLowerCase().matchAll(/[a-z]+/g)) for (let at = 0; at + LENGTH <= word.length; at += 1) if (isKeptOut(word.slice(at, at + LENGTH))) return true;
  return false;
}

/** Files under a folder that carry a name, in their text or in their own file name. */
export async function filesWithNames(folder, base = "") {
  const found = [];
  for (const entry of await readdir(path.join(folder, base), { withFileTypes: true })) {
    const file = path.join(base, entry.name);
    if (SKIP.has(entry.name) || /^BRIEF-[^/]+\.md$|^review-\d+$/.test(file)) continue;
    if (namesIn(entry.name)) found.push(file);
    if (entry.isDirectory()) found.push(...await filesWithNames(folder, file));
    else if (TEXT.test(entry.name) && namesIn(await readFile(path.join(folder, file), "utf8"), file)) found.push(file);
  }
  return found;
}

export async function refuseNames(folder) {
  const found = await filesWithNames(folder);
  if (found.length) throw new Error(`A person's name is back in: ${found.join(", ")}`);
}
