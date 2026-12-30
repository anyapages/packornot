#!/usr/bin/env node
// Serve every built site on this computer, each on the address in sites.json, so each is its
// own origin. Local use only.
//   node tools/build.mjs && node tools/serve.mjs
import { readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEMO_ROUTER_PATH, handleDemoRouter } from "../traveller/js/demo-router.js";
import { liveCheck } from "../live/official-pages.mjs";
import { travellerLive } from "../live/traveller.mjs";
import { readAdvice, readCountries, readLiquids, readSites, ROOT } from "./build.mjs";

const TYPES = { ".ico": "image/x-icon", ".webmanifest": "application/manifest+json", ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json; charset=utf-8", ".css": "text/css; charset=utf-8", ".woff2": "font/woff2", ".wasm": "application/wasm", ".txt": "text/plain; charset=utf-8" };
const AGENT_FILES = /^\/(runtime|bridge)\/|(^|\/)(agent-manifest\.json|links\.json|agent-mcp\.json|[\w-]+\.network\.json|\.well-known\/.+\.json)$/;
const MAX_POST_BYTES = 1024 * 1024;

async function readBody(req) {
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > MAX_POST_BYTES) throw new Error("too large");
    parts.push(part);
  }
  return Buffer.concat(parts).toString("utf8");
}

/** What each site answers under /live/: a desk opens its own official pages, the traveller's site reads the weather, the airports' pages and the free feeds. */
export function liveRoutes(countries, { liquids, advice, ...options }) {
  const shelf = new Map();
  const airports = Object.fromEntries(countries.map((country) => [country.desk, country.airport.icao]));
  return Object.fromEntries([["traveller", travellerLive({ airports, countries, liquids, advice, ...options })], ...countries.map((country) => [country.desk, liveCheck({ country, shelf, ...options })])]);
}

/** A server for one built site. :param onRequest: called with each path, for tests.
 *  :param router: answers the model requests, the script unless tools/try-model.mjs sets one.
 *  :param live: answers /live/, see liveRoutes(). :param instead: other text for some paths, for tests. */
export function siteServer(root, { onRequest = null, router = handleDemoRouter, live = null, instead = {} } = {}) {
  return createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
      onRequest?.(pathname);
      const contentType = pathname === "/.well-known/ai-catalog.json"
        ? "application/ai-catalog+json" : TYPES[path.extname(pathname)];
      if (pathname === DEMO_ROUTER_PATH) {
        const answer = await router({ method: req.method, bodyText: req.method === "POST" ? await readBody(req) : "" });
        res.writeHead(answer.status, answer.headers).end(answer.body);
        return;
      }
      if (Object.hasOwn(instead, pathname)) {
        res.writeHead(200, { "Content-Type": contentType, ...(AGENT_FILES.test(pathname) ? { "Access-Control-Allow-Origin": "*" } : {}) }).end(instead[pathname]);
        return;
      }
      if (live && pathname.startsWith("/live/")) {
        const answer = await live(new Request(`http://localhost${req.url}`, { method: req.method }));
        res.writeHead(answer.status, Object.fromEntries(answer.headers)).end(await answer.text());
        return;
      }
      let file = path.normalize(path.join(root, pathname));
      if (file !== root && !file.startsWith(root + path.sep) && file !== root + path.sep) throw new Error("outside");
      if ((await stat(file)).isDirectory()) file = path.join(file, "index.html");
      const body = await readFile(file);
      res.writeHead(200, { "Content-Type": contentType || TYPES[path.extname(file)] || "application/octet-stream", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store", ...(AGENT_FILES.test(pathname) ? { "Access-Control-Allow-Origin": "*" } : {}) }).end(body);
    } catch {
      const missing = await readFile(path.join(root,"404.html")).catch(() => "Not found");
      res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" }).end(missing);
    }
  });
}

export async function serveAll(sites, options = {}) {
  const servers = [];
  const { liveOptions, countries = await readCountries(), ...rest } = options;
  const live = liveRoutes(countries, { liquids: await readLiquids(), advice: await readAdvice(), ...liveOptions });
  for (const [name, origin] of Object.entries(sites)) {
    const server = siteServer(path.join(ROOT, "dist", name), { ...rest, live: live[name], instead: typeof rest.instead === "function" ? rest.instead(name) : rest.instead });
    await new Promise((resolve, reject) => server.once("error", reject).listen(Number(new URL(origin).port), "127.0.0.1", resolve));
    servers.push(server);
  }
  return () => servers.forEach((server) => { server.close(); server.closeAllConnections(); });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const sites = await readSites();
  await serveAll(sites);
  console.log(`Open ${sites.traveller}/`);
  for (const [name, origin] of Object.entries(sites).slice(1)) console.log(`${name}: ${origin}/`);
}
