// What the traveller's own site reads for everybody: the weather at the airports, what an
// airport's own page says about liquids, and what free official feeds say right now. It opens
// only these named pages, and learns nothing about a trip but a code of an airport or country.
import { rightNow } from "./now.mjs";
import { liveCheck, OfficialPages, quotesOf, sentenceHash, sentenceHashes } from "./official-pages.mjs";
import { weather } from "./weather.mjs";

// Index public pages only. The browser compares the saved words locally, so the
// question, passport and chosen quotation never form part of the request.
function cardChecks(books, options) {
  const sources = new Map();
  for (const country of books) {
    const reader = new OfficialPages({ ...options, country });
    for (const [key, page] of Object.entries(country.sources)) {
      if (page.manual) continue;
      const id = sentenceHash(page.url);
      const quotes = quotesOf(country, key);
      if (!quotes.length) continue;
      if (!sources.has(id)) sources.set(id, []);
      const group = sources.get(id);
      // Desks often share the same list or airline document.
      if (!group.some(one => one.key === key && JSON.stringify(one.quotes) === JSON.stringify(quotes)))
        group.push({ reader, key, quotes });
    }
  }
  return async id => {
    const entries = sources.get(id);
    if (!entries) return Response.json({ state: "unread" });
    const results = await Promise.all(entries.map(async ({ reader, key, quotes }) => {
      const check = await reader.read(key);
      if (check.state !== "read") return null;
      return check.same ? sentenceHashes(quotes.filter(([name]) => check.found.includes(name))) : [];
    }));
    return Response.json(results.includes(null) ? { state: "unread" } :
      { state: "read", hashes: results.flat() }, { headers: { "Cache-Control": "no-store" } });
  };
}

export function travellerLive({ airports, liquids, advice, countries = [], ...options }) {
  let cards;
  const [sky, pages, feeds] = [weather({ airports, ...options }), liveCheck({ country: liquids, ...options }), rightNow({ advice, ...options })];
  return (request) => {
    const { pathname } = new URL(request.url);
    if (request.method === "GET" && pathname.startsWith("/live/card-")) {
      cards ||= cardChecks([liquids, ...countries], options);
      return cards(pathname.slice("/live/card-".length));
    }
    return /\/(now|advice)-[a-z-]+$/.test(pathname) ? feeds(request) : pathname.endsWith("/weather") ? sky(request) : pages(request);
  };
}
