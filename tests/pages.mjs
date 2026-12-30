// Stand-ins for the official pages, made from the sentences in the rules files, so no test
// ever opens a real one. `site.pages` can be changed to play a page that moved on or broke.
import { createHash } from "node:crypto";
import { fingerprint, quotesOf } from "../live/official-pages.mjs";
import { bare, readable } from "../live/page-text.mjs";
import { readCountries, readLiquids } from "../tools/build.mjs";

const DATE = { customsGum: "Last updated on 24 February 2026", hsa: "Last updated on 23 October 2026 On this page", fda: "Last updated : 13 September 2024", canada: "Last updated: 14 October 2026 15:29 ET", embassy: "วันที่ปรับปรุงข้อมูล 27 Mar 2024", caac: "时间：2025-06-26 13:01", draft: "日期：2026-12-14 15:50", medicine: "Updated Oct 14, 2026", bag: "| 10 de noviembre de 2026", food: "| 25 de noviembre de 2026" };

export async function madeUpPages() {
  const countries = structuredClone(await readCountries());
  const liquids = await readLiquids();
  const pages = new Map();
  for (const country of [...countries, liquids]) for (const [key, source] of Object.entries(country.sources)) {
    // Nobody opens this page in a test either: the desk keeps the day a person read it.
    if (source.manual) continue;
    const words = quotesOf(country, key).flatMap(([, sentences]) => sentences);
    const [from, to] = [`List of ${country.desk} ${key} begins`, `List of ${country.desk} ${key} ends`];
    const body = source.same ? `file ${source.airline ? "for every desk" : country.desk} ${key}` : `<html><body><p>${source.dated ? DATE[key] : ""}</p><p>${from}</p>${words.map((text) => `<p>${text.replace(/&/g, "&amp;").replace(/(\S+)$/, "<b>$1</b>")}</p>`).join("")}<p>${to}</p></body></html>`;
    if (source.part) source.part = { from, to, same: fingerprint(bare(readable(body)), { from, to }) };
    if (source.same) source.same = createHash("sha256").update(body).digest("hex");
    // Two countries can quote the same page.
    const address = source.read || source.url;
    pages.set(address, source.same ? body : (pages.get(address) || "") + body);
  }
  const site = { pages, robots: "", opened: [], delay: 0, status: 200, weather: [{ icaoId: "WSSS", temp: 30.4, obsTime: 1798279200, wxString: "-RA", cover: "BKN" }] };
  site.fetch = async (address, { signal } = {}) => {
    const url = String(address);
    site.opened.push(url);
    if (url.endsWith("/robots.txt")) return new Response(site.robots, { status: site.robots ? 200 : 404 });
    if (url.startsWith("https://aviationweather.gov/")) return Response.json(site.weather);
    if (site.delay) await new Promise((resolve, reject) => { const timer = setTimeout(resolve, site.delay); signal?.addEventListener("abort", () => { clearTimeout(timer); reject(signal.reason); }); });
    return new Response(pages.get(url) ?? "Not found", { status: pages.has(url) ? site.status : 404 });
  };
  return { countries, site, liquids };
}
