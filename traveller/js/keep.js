// Keeps one result on this device, so it opens with no signal. Nothing is sent anywhere.
const KEY = "bag-result-1";
const OLDEST_CHECK_MS = 30 * 24 * 60 * 60 * 1000;

export const isOld = (checkedAt, now = Date.now()) => now - Date.parse(checkedAt) > OLDEST_CHECK_MS;

export async function keep(result) {
  // The passport, the country they live in and the day of the flight are left out on purpose.
  const { day, ...rest } = result;
  const stops = rest.stops.map(({ entry, answer, ...stop }) => { if (!answer) return { ...stop, answer }; const { entry: visa, ...bag } = answer; return { ...stop, answer: bag }; });
  localStorage.setItem(KEY, JSON.stringify({ ...rest, stops, keptAt: new Date().toISOString() }));
  return offlinePage();
}

export async function offlinePage() {
  if (!("serviceWorker" in navigator)) return false;
  await navigator.serviceWorker.register(new URL("../sw.js", import.meta.url));
  return Promise.race([
    navigator.serviceWorker.ready.then(() => true),
    new Promise(resolve => setTimeout(() => resolve(false), 8000)),
  ]);
}

export const throwAway = () => localStorage.removeItem(KEY);

/** The kept result. Its checks show their own day and time, and go out of date like any other. */
export function kept(now = Date.now()) {
  let result = null;
  try { result = JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; }
  if (!Array.isArray(result?.stops)) return null;
  for (const { answer } of result.stops) for (const item of answer?.answers || []) {
    item.age = null;
    if (item.checkedAt && isOld(item.checkedAt, now)) Object.assign(item, { verdict: "again", label: "Check again before you fly", words: "", lead: "", carry: "", note: "This check is more than 30 days old." });
  }
  return result;
}
