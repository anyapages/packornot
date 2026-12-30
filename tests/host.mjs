import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
const TYPES = { ".svg": "image/svg+xml", ".txt": "text/plain", ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".woff2": "font/woff2" };
/** One rule's address, such as /live/:source or /:file*, as a pattern. */
const pattern = (source) => new RegExp(`^${source.replaceAll(".json", "\\.json").replace(/:(\w+)(\*?)/g, (_, name, all) => `(?<${name}>${all ? ".*" : "[^/]+"})`)}$`);
export async function handler(folder) {
  const settings = JSON.parse(await readFile(path.join(folder, "vercel.json"), "utf8"));
  const functions = { "/api/demo-router": await import(pathToFileURL(path.join(folder, "api/demo-router.mjs"))), "/api/live": await import(pathToFileURL(path.join(folder, "api/live.mjs"))) };
  return async (req, res) => {
    const url = new URL(req.url, `https://${req.headers.host}`);
    const fits = ({ source, has = [] }) => (has.every(({ value }) => value === url.hostname) ? pattern(source).exec(url.pathname) : null);
    let contentType;
    for (const rule of settings.headers) if (fits(rule)) for (const { key, value } of rule.headers) {
      res.setHeader(key, value);
      if (key.toLowerCase() === "content-type") contentType = value;
    }
    const away = (settings.redirects || []).find(fits);
    if (away) return res.writeHead(307, { Location: away.destination }).end();
    const file = (pathname) => path.join(folder, path.normalize(decodeURIComponent(pathname)));
    const send = async (pathname) => { const body = await readFile(file(pathname)); res.writeHead(200, { "Content-Type": contentType || TYPES[path.extname(pathname)] || "application/octet-stream" }).end(body); };
    try {
      // The host looks for a file first, and for a rule after that. The first rule that fits is used.
      const pathname = url.pathname === "/" ? "/index.html" : url.pathname;
      if (await stat(file(pathname)).then((at) => at.isFile(), () => false)) return await send(pathname);
      const rule = settings.rewrites.find(fits);
      if (!rule) throw new Error("no rule");
      const found = fits(rule).groups || {};
      const to = new URL(rule.destination.replace(/:(\w+)\*?/g, (_, name) => found[name]), url);
      if (!functions[to.pathname]) return await send(to.pathname);
      const parts = [];
      for await (const part of req) parts.push(part);
      const answer = await functions[to.pathname][req.method](new Request(to, { method: req.method, ...(req.method === "POST" ? { body: Buffer.concat(parts) } : {}) }));
      for (const [name, value] of answer.headers) res.setHeader(name, value);
      res.writeHead(answer.status).end(await answer.text());
    } catch { if (!res.headersSent) res.writeHead(404, {"Content-Type":"text/html; charset=utf-8"});
      res.end(await readFile(path.join(folder, "404.html"))); }
  };
}
