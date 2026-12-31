#!/usr/bin/env node
// Make the folders to upload for https hosting on Vercel. Uploads nothing.
//   node tools/pack.mjs --one --sites <file like sites.json, with https addresses> --out <new folder>
//     one project with every address in it. The address picks the site, and files that are the
//     same on every site are there once.
//   node tools/pack.mjs --sites <...> --out <new folder>
//     one folder, and so one project, for each site.
// Each folder has its files, its headers and its small server functions: the scripted model
// for visitors with no key, and the live read (a desk opens its official pages, the
// traveller's site reads the weather, the airports' pages and free official feeds). No function holds a key or keeps anything about a
// visitor. It stops if an agent file still names this computer or a plain http address.
import { checkPublic } from "./share.mjs";
import { createHash } from "node:crypto";
import { cp, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build, readAdvice, readCountries, readLiquids, ROOT } from "./build.mjs";

const POLICY = [
  "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
  // Visitors choose their own AI provider, and the traveller's page reads the desks' agent files.
  "connect-src 'self' https:", "frame-src https:", "worker-src 'self' blob:", "object-src 'none'", "base-uri 'self'", "form-action 'self'",
].join("; ");
/** Other sites may put the small box and the desks' bridge in a frame. Every other page refuses one. */
const open = [{ key: "Access-Control-Allow-Origin", value: "*" }];
// Include the header on all paths, including shared files and host rewrites.
function hostSettings(quiet = true) {
  const robots = quiet ? [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] : [];
  return {
    rewrites: [{ source: "/demo-router/v1/chat/completions", destination: "/api/demo-router" }, { source: "/live/:source", destination: "/api/live?source=:source" }],
    headers: [
      { source: "/(.*)", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }, { key: "Referrer-Policy", value: "no-referrer" }, ...robots] },
      { source: "/((?!box\\.html$|bridge/).*)", headers: [{ key: "Content-Security-Policy", value: `${POLICY}; frame-ancestors 'none'` }, { key: "X-Frame-Options", value: "DENY" }] },
      { source: "/(box\\.html|bridge/.*)", headers: [{ key: "Content-Security-Policy", value: POLICY }] },
      { source: "/(.*).json", headers: open },
      { source: "/.well-known/ai-catalog.json", headers: [{ key: "Content-Type", value: "application/ai-catalog+json" }] },
      { source: "/runtime/(.*)", headers: open },
      { source: "/bridge/(.*)", headers: open },
    ],
    // Close to the travellers and to most of the official pages.
    regions: ["dub1"],
    functions: { "api/*.mjs": { maxDuration: 20 } },
  };
}

export const HOST_SETTINGS = hostSettings();

const ROUTER = `import { handleDemoRouter } from "../js/demo-router.js";

// The scripted model for visitors with no AI key. It keeps nothing and calls nothing.
async function answer(request) {
  const { status, headers, body } = handleDemoRouter({ method: request.method, bodyText: request.method === "POST" ? await request.text() : "" });
  return new Response(body, { status, headers });
}

export { answer as GET, answer as POST };
`;
const LIVE = (body) => `${body}
// The host's cache shares one answer between visitors. Each running server also keeps its own.
export function GET(request) {
  const url = new URL(request.url);
  return answer(new Request(new URL(\`/live/\${encodeURIComponent(url.searchParams.get("source") || url.pathname.split("/").at(-1))}\`, url)));
}
`;

const PACKAGE = `${JSON.stringify({ private: true, type: "module", engines: { node: ">=22" } }, null, 2)}\n`;

async function filesIn(folder, base = "") {
  const entries = await readdir(path.join(folder, base), { withFileTypes: true });
  return (await Promise.all(entries.map((entry) => (entry.isDirectory() ? filesIn(folder, path.join(base, entry.name)) : [path.join(base, entry.name)])))).flat();
}

/** Where each site's own files are, so that /js/rules.js on Japan's address is Japan's file. */
const INSIDE = "_sites";

const ONE_LIVE = `import { ADVICE, AIRPORTS, COUNTRIES, LIQUIDS } from "./_live/countries.mjs";
import { liveCheck } from "./_live/official-pages.mjs";
import { travellerLive } from "./_live/traveller.mjs";

// One function for every site. It answers for the sites in this list, and for the pages in their files.
const answers = new Map();
// A document that every desk quotes is opened once for all of them.
const shelf = new Map();
function answerOf(site) {
  if (!answers.has(site)) answers.set(site, site === "traveller" ? travellerLive({ countries: Object.values(COUNTRIES), airports: AIRPORTS, liquids: LIQUIDS, advice: ADVICE }) : liveCheck({ country: COUNTRIES[site], shelf }));
  return answers.get(site);
}
// The host's cache shares one answer between visitors. Each running server also keeps its own.
export function GET(request) {
  const url = new URL(request.url);
  const site = url.searchParams.get("site") || "";
  if (site !== "traveller" && !Object.hasOwn(COUNTRIES, site)) return new Response("Not found", { status: 404 });
  return answerOf(site)(new Request(new URL(\`/live/\${encodeURIComponent(url.searchParams.get("source") || "")}\`, url)));
}
`;

/** The host picks the site. A file that exists is served as it is, so what every site shares needs no rule. */
export function oneProjectSettings(sites, quiet = true) {
  const settings = hostSettings(quiet);
  const has = (origin) => [{ type: "host", value: new URL(origin).host }];
  return {
    ...settings,
    // Nobody opens one site's files on another site's address.
    redirects: [{ source: `/${INSIDE}/(.*)`, destination: "/", permanent: false }],
    rewrites: [settings.rewrites[0], ...Object.entries(sites).flatMap(([name, origin]) => [
      { source: "/live/:source", has: has(origin), destination: `/api/live?site=${name}&source=:source` },
      { source: "/", has: has(origin), destination: `/${INSIDE}/${name}/index.html` },
      { source: "/:file*", has: has(origin), destination: `/${INSIDE}/${name}/:file*` },
    ])],
  };
}

/** Every site in one folder. */
async function packOne({ sites, out, countries, names, airports, quiet }) {
  const inside = path.join(out, INSIDE);
  const sum = async (file) => createHash("sha256").update(await readFile(file)).digest("hex");
  for (const file of await filesIn(path.join(inside, names[0]))) {
    const same = await Promise.all(names.map((name) => sum(path.join(inside, name, file)).catch(() => name)));
    if (new Set(same).size !== 1) continue;
    await mkdir(path.dirname(path.join(out, file)), { recursive: true });
    await rename(path.join(inside, names[0], file), path.join(out, file));
    for (const name of names.slice(1)) await rm(path.join(inside, name, file));
  }
  await cp(path.join(ROOT, "live"), path.join(out, "api/_live"), { recursive: true });
  await writeFile(path.join(out, "api/_live/countries.mjs"), `// Made by tools/pack.mjs from countries/.\nexport const AIRPORTS = ${JSON.stringify(airports)};\nexport const LIQUIDS = ${JSON.stringify(await readLiquids())};\nexport const ADVICE = ${JSON.stringify(await readAdvice())};\nexport const COUNTRIES = ${JSON.stringify(Object.fromEntries(countries.map((country) => [country.desk, country])))};\n`);
  await writeFile(path.join(out, "api/demo-router.mjs"), ROUTER);
  await writeFile(path.join(out, "api/live.mjs"), ONE_LIVE);
  await writeFile(path.join(out, "vercel.json"), `${JSON.stringify(oneProjectSettings(sites, quiet), null, 2)}\n`);
  await writeFile(path.join(out, "package.json"), PACKAGE);
}

export async function pack({ sites, out, one = false, quiet = true, codeLink = false }) {
  for (const [name, origin] of Object.entries(sites)) if (new URL(origin).origin !== origin || !origin.startsWith("https://")) throw new Error(`${name} needs an https address without a path`);
  if (new Set(Object.values(sites)).size !== Object.keys(sites).length) throw new Error("Each site needs its own address");
  if (Object.values(sites).some(value => /localhost|127\.0\.0\.1/i.test(value))) throw Error("Local address in public build");
  await mkdir(out, { recursive: true });
  if ((await readdir(out)).length) throw new Error(`${out} is not empty`);
  const countries = await readCountries();
  const expected = new Set(["traveller", ...countries.map(c => c.desk)]);
  if (Object.keys(sites).length !== expected.size || Object.keys(sites).some(key => !expected.has(key))) throw Error("Expected one address per site");
  const into = one ? path.join(out, INSIDE) : out;
  const names = await build({ sites, countries, out: into, codeLink });
  const airports = Object.fromEntries(countries.map((country) => [country.desk, country.airport.icao]));
  for (const name of names) {
    const folder = path.join(into, name);
    if (!one) {
      await cp(path.join(ROOT, "live"), path.join(folder, "api/_live"), { recursive: true });
      await writeFile(path.join(folder, "api/demo-router.mjs"), ROUTER);
      await writeFile(path.join(folder, "api/live.mjs"), LIVE(name === "traveller"
        ? `import { travellerLive } from "./_live/traveller.mjs";\n\nconst answer = travellerLive({ countries: ${JSON.stringify(countries)}, airports: ${JSON.stringify(airports)}, liquids: ${JSON.stringify(await readLiquids())}, advice: ${JSON.stringify(await readAdvice())} });\n`
        : `import { RULES } from "../js/rules.js";\nimport { liveCheck } from "./_live/official-pages.mjs";\n\nconst answer = liveCheck({ country: RULES });\n`));
      await writeFile(path.join(folder, "vercel.json"), `${JSON.stringify(hostSettings(quiet), null, 2)}\n`);
      await writeFile(path.join(folder, "package.json"), PACKAGE);
    }
    for (const file of await filesIn(folder)) {
      if (/^(runtime|three|look|api)\//.test(file) || !/\.(json|js|html)$/.test(file)) continue;
      // The name of the SVG format looks like an address. Nothing is ever fetched from it.
      if (/http:\/\/(?!www\.w3\.org\/2000\/svg")|localhost|127\.0\.0\.1/.test(await readFile(path.join(folder, file), "utf8"))) throw new Error(`${name}/${file} names this computer or a plain http address`);
    }
  }
  if (one) await packOne({ sites, out, countries, names, airports, quiet });
  await checkPublic(out);
  return one ? [out] : names.map((name) => path.join(out, name));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : "");
  const quiet = !process.argv.includes("--listed");
  const codeLink = process.argv.includes("--code-link");
  if ((!quiet && process.argv.includes("--quiet")) || !arg("--sites") || !arg("--out")) {
    console.log("usage: node tools/pack.mjs [--one] [--quiet | --listed] [--code-link] --sites <sites file with https addresses> --out <new folder>");
    process.exit(2);
  }
  console.log(`PASS packed\n${(await pack({ quiet, codeLink, sites: JSON.parse(await readFile(arg("--sites"), "utf8")), out: path.resolve(arg("--out")), one: process.argv.includes("--one") })).join("\n")}`);
}
