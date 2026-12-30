// Asks this desk's own server to open the official pages now. When it cannot, the last check
// supplies the date for a warning. Every step is reported as it happens, to this page and to
// the page that holds the bridge: public facts about official pages, nothing about a visitor.
import { RULES, SAVED } from "./rules.js";

const PATIENCE_MS = 12000;
const live = new URL("../live/", import.meta.url);

function report(step) {
  const detail = { kind: "bag-desk-step", desk: RULES.desk, at: Date.now(), ...step };
  dispatchEvent(new CustomEvent("bag-desk-step", { detail }));
  if (parent !== window) parent.postMessage(detail, "*");
}

const saved = (key, last, why) => ({ ...(last || SAVED[key]), live: false, why });

async function look(key) {
  const { name, url, manual } = RULES.sources[key];
  const page = { source: key, name, host: new URL(url).host };
  const began = performance.now();
  // A page that only a person may open keeps the day a person read it.
  if (manual) return [key, saved(key, null, "")];
  report({ step: "opening", ...page });
  let check;
  try {
    const answer = await fetch(new URL(key, live), { signal: AbortSignal.timeout(PATIENCE_MS) });
    if (!answer.ok) throw new Error(`status ${answer.status}`);
    const seen = await answer.json();
    // How old the answer is by the server's own clock, so a wrong clock here does not matter.
    const sent = Date.parse(answer.headers.get("Date")) || Date.now();
    check = seen.state === "read" ? { ...seen, live: true, age: Math.max(0, Math.round((sent - Date.parse(seen.checkedAt)) / 1000)) } : saved(key, seen.last, seen.why);
  } catch (error) {
    check = saved(key, null, error.name === "TimeoutError" ? "was too slow" : "did not answer");
  }
  report({ step: check.live ? "read" : "saved", ...page, tookMs: Math.round(performance.now() - began), age: check.live ? check.age : null, checkedAt: check.checkedAt, why: check.why || "" });
  return [key, check];
}

/** Checks for each source key, all at once. */
export async function checkPages(keys) {
  const checks = Object.fromEntries(await Promise.all(keys.map(async (key) => {
    const [, check] = await look(key);
    return [key, { check, at: performance.now() }];
  })).then((all) => all.map(([key, { check, at }]) => [key, check.live ? { ...check, age: check.age + Math.ceil((performance.now() - at) / 1000) } : check])));
  return { checks, report };
}
