// What free official feeds say at this moment: changes in travel advice, delays at airports in
// the United States, Tokyo's Toei trains, Singapore's free taxis and Thai road incidents. Each
// feed is read once every ten minutes for everybody. A feed that is down says so. Nothing here
// says that a flight or a place is safe or open.
import { sentenceHash, AGENT, KEEP_MS, PATIENCE_MS } from "./official-pages.mjs";
import { Robots } from "./robots.mjs";

const FAILED_KEEP_MS = 60 * 1000;
const LARGEST = 3 * 1024 * 1024;
const GOV = "https://www.gov.uk";
const text = (html = "") => html.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code))).replace(/&(lt|gt|quot|apos|nbsp);/g, (_, name) => ({ lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " })[name]).replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const part = (xml, tag) => new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(xml)?.[1] || "";
const parts = (xml, tag) => [...xml.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "g"))].map(([, inside]) => inside);
const moment = (value) => { const at = Date.parse(value); if (!Number.isFinite(at)) throw new Error("no time in the data"); return new Date(at).toISOString(); };

function kilometres(a, b) {
  const [x, y, z, w] = [a.lat, b.lat, a.lon, b.lon].map((degrees) => (degrees * Math.PI) / 180);
  return 6371 * Math.acos(Math.min(1, Math.sin(x) * Math.sin(y) + Math.cos(x) * Math.cos(y) * Math.cos(w - z)));
}

/** The last changes in the UK's travel advice, for the whole world. */
export function changesIn(xml) {
  return parts(xml, "entry").map((entry) => ({ slug: /foreign-travel-advice\/([a-z-]+)#/.exec(part(entry, "id"))?.[1] || "", at: moment(part(entry, "updated")), says: text(text(part(entry, "summary"))) })).filter(({ slug }) => slug);
}

/** One country's advice: when it changed last, what changed, and any warning against going. */
export function adviceIn(page) {
  const { details } = page;
  return { at: moment(details.updated_at || page.public_updated_at), says: text(details.change_description), against: (details.alert_status || []).filter((one) => /^avoid_[a-z_]+$/.test(one)) };
}

/** Airports in the United States that the aviation authority lists with a delay. */
export function delaysIn(xml) {
  const listed = [];
  const add = (code, says, why) => { if (/^[A-Z]{3}$/.test(code)) listed.push({ code, says: text(says), why: text(why) }); };
  for (const one of parts(xml, "Ground_Delay")) add(part(one, "ARPT"), `flights to it are held on the ground, ${part(one, "Avg")} on average`, part(one, "Reason"));
  for (const one of parts(xml, "Program")) add(part(one, "ARPT"), `flights to it are stopped on the ground until ${part(one, "End_Time")}`, part(one, "Reason"));
  for (const one of parts(xml, "Delay")) add(part(one, "ARPT"), `${/Type="Arrival"/.test(one) ? "arrivals" : "departures"} are delayed ${part(one, "Min")} to ${part(one, "Max")}`, part(one, "Reason"));
  // Most notices here are about private or military aircraft: "CLSD TO". Those are left out.
  for (const one of parts(xml, "Airport")) if (/ AD AP CLSD (?!TO )/.test(part(one, "Reason"))) add(part(one, "ARPT"), "listed as closed", "");
  return { at: moment(part(xml, "Update_Time")), listed };
}

const LINE = { Asakusa: "Asakusa line", Mita: "Mita line", Shinjuku: "Shinjuku line", Oedo: "Oedo line", Arakawa: "Tokyo Sakura Tram", NipporiToneri: "Nippori-Toneri Liner" };
const ON_TIME = "15分以上の遅延はありません";

/** Toei's trains in Tokyo. Anything but its usual sentence is given in its own Japanese words. */
export function trainsIn(list) {
  const lines = list.map((one) => ({ line: LINE[one["odpt:railway"]?.split(".").at(-1)] || "", says: text(one["odpt:trainInformationText"]?.ja), at: moment(one["dc:date"]) })).filter(({ line, says }) => line && says);
  if (!lines.length) throw new Error("no lines in the data");
  return { at: lines.map(({ at }) => at).sort()[0], lines: lines.length, trouble: lines.filter(({ says }) => !says.normalize("NFKC").includes(ON_TIME)).map(({ line, says }) => ({ line, says })) };
}

const NEAR = { changi: { lat: 1.3573, lon: 103.988 }, suvarnabhumi: { lat: 13.6929, lon: 100.7507 } };

export function taxisIn({ features: [{ geometry, properties }] }) {
  return { at: moment(properties.timestamp), near: geometry.coordinates.filter(([lon, lat]) => Number.isFinite(lat) && kilometres({ lat, lon }, NEAR.changi) <= 2).length, all: properties.taxi_count };
}

export function roadsIn(list, now) {
  const running = list.filter(({ stop }) => !stop || Date.parse(`${stop.replace(" ", "T")}+07:00`) > now);
  return { at: moment(`${list.map(({ start }) => start).sort().at(-1).replace(" ", "T")}+07:00`), near: running.filter(({ latitude, longitude }) => kilometres({ lat: Number(latitude), lon: Number(longitude) }, NEAR.suvarnabhumi) <= 30).length, all: running.length };
}

const FEEDS = {
  advice: { url: `${GOV}/foreign-travel-advice.atom`, read: (body) => ({ changes: changesIn(body) }) },
  delays: { url: "https://nasstatus.faa.gov/api/airport-status-information", read: delaysIn },
  trains: { url: "https://api-public.odpt.org/api/v4/odpt:TrainInformation?odpt:operator=odpt.Operator:Toei", read: (body) => trainsIn(JSON.parse(body)) },
  taxis: { url: "https://api.data.gov.sg/v1/transport/taxi-availability", read: (body) => taxisIn(JSON.parse(body)) },
  roads: { url: "https://event.longdo.com/feed/json", read: (body, now) => roadsIn(JSON.parse(body), now) },
};

/** Answers GET /live/now-<feed> and /live/advice-<country>. :param advice: Names of the countries the UK has a page for. */
export function rightNow({ advice, fetch: get = fetch, now = Date.now, patience = PATIENCE_MS }) {
  const kept = new Map();
  const robots = new Robots({ get, now, agent: AGENT });
  const known = new Set(advice);

  async function open({ url, read }) {
    try {
      const signal = AbortSignal.timeout(patience);
      if (!await robots.may(new URL(url), signal)) throw new Error("refused");
      const answer = await get(url, { headers: { "User-Agent": `${AGENT}/1.0` }, redirect: "error", signal });
      if (answer.status !== 200) throw new Error(`status ${answer.status}`);
      const body = await answer.text();
      if (body.length > LARGEST) throw new Error("too large");
      const data = read(body, now());
      if (data.says) data.sha256 = sentenceHash(data.says);
      return { state: "read", readAt: new Date(now()).toISOString(), ...data };
    } catch {
      return { state: "unread" };
    }
  }

  return async (request) => {
    const asked = new URL(request.url).pathname.split("/").at(-1);
    const [slug, name] = [asked.replace(/^advice-/, ""), asked.replace(/^now-/, "")];
    const feed = asked !== slug && known.has(slug) ? { url: `${GOV}/api/content/foreign-travel-advice/${slug}`, read: (body) => adviceIn(JSON.parse(body)) } : asked !== name && Object.hasOwn(FEEDS, name) ? FEEDS[name] : null;
    if (request.method !== "GET" || !feed) return Response.json({ error: "Unknown feed" }, { status: 404 });
    let entry = kept.get(feed.url);
    if (!entry || (entry.until && entry.until < now())) {
      const fresh = { until: 0 };
      fresh.answer = open(feed).then((answer) => { fresh.until = now() + (answer.state === "read" ? KEEP_MS : FAILED_KEEP_MS); return answer; });
      kept.set(feed.url, entry = fresh);
    }
    const answer = await entry.answer;
    const left = Math.max(1, Math.floor((entry.until - now()) / 1000));
    return Response.json(answer, { headers: { "Cache-Control": `public, max-age=0, s-maxage=${left}`, "X-Content-Type-Options": "nosniff" } });
  };
}
