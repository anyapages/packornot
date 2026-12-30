// The time and the weather at each stop, for the names on the map. They never touch an answer,
// and the page works without them.
import { DESKS } from "./trip.js";
import { clock } from "./words.js";

let weather = {};

/** Airport weather reports, read by this site's own server. Missing ones are simply not shown. */
export async function readWeather() {
  try {
    const answer = await fetch(new URL("../live/weather", import.meta.url), { signal: AbortSignal.timeout(10000) });
    if (answer.ok) weather = await answer.json();
  } catch { /* no weather today */ }
}

/** "18:31, 29 °C" for the name of a place in the scene. */
export function now(desk) {
  const report = weather[desk];
  return `${clock(Date.now(), DESKS[desk].timeZone)}${report ? `, ${report.celsius} °C` : ""}`;
}
