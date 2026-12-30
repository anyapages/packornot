// The last weather report from each airport on the route, from the US National Weather
// Service's Aviation Weather Center. Public data, one request for all airports every ten minutes.
import { AGENT, KEEP_MS, PATIENCE_MS } from "./official-pages.mjs";

const SERVICE = "https://aviationweather.gov/api/data/metar?format=json&ids=";
const FAILED_KEEP_MS = 60 * 1000;
const SKY = { CLR: "clear", SKC: "clear", CAVOK: "clear", NSC: "clear", NCD: "clear", FEW: "mostly clear", SCT: "some cloud", BKN: "cloudy", OVC: "overcast", VV: "fog" };
const EVENTS = [[/TS/, "thunderstorm"], [/SN|SG|PL/, "snow"], [/RA|DZ/, "rain"], [/FG/, "fog"], [/HZ|FU|DU|SA/, "haze"], [/BR/, "mist"]];

/** One report in plain words, or null when it lacks a temperature or a time. */
export function plainReport(report) {
  if (!Number.isFinite(report?.temp) || !Number.isFinite(report?.obsTime)) return null;
  const event = EVENTS.find(([mark]) => mark.test(report.wxString || ""))?.[1];
  return { celsius: Math.round(report.temp), sky: event || SKY[report.cover] || "", readAt: new Date(report.obsTime * 1000).toISOString() };
}

export function weather({ airports, fetch: get = fetch, now = Date.now, patience = PATIENCE_MS }) {
  let kept = null;
  async function open() {
    const answer = await get(SERVICE + Object.values(airports).join(","), { headers: { "User-Agent": `${AGENT}/1.0` }, signal: AbortSignal.timeout(patience) });
    if (!answer.ok) throw new Error(`status ${answer.status}`);
    const reports = await answer.json();
    return Object.fromEntries(Object.entries(airports).map(([desk, icao]) => [desk, plainReport(reports.find((report) => report.icaoId === icao))]));
  }
  return async () => {
    if (!kept || (kept.until && kept.until < now())) {
      const entry = { until: 0 };
      entry.reports = open().then((reports) => { entry.until = now() + KEEP_MS; return reports; }, () => { entry.until = now() + FAILED_KEEP_MS; return {}; });
      kept = entry;
    }
    return Response.json(await kept.reports, { headers: { "Cache-Control": "public, max-age=0, s-maxage=300", "X-Content-Type-Options": "nosniff" } });
  };
}
