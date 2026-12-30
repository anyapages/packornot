// How times, dates and distances are said on this page.
export const day = (iso) => new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const clock = (when, timeZone) => new Date(when).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", ...(timeZone ? { timeZone } : {}) });
export const seconds = (ms) => (ms < 100 ? `${Math.max(1, Math.round(ms))} ms` : `${(ms / 1000).toFixed(1)} s`);
export const JUST_NOW_SECONDS = 5;

/** "just now, 10:31", "4 minutes ago, 10:27" or the day of a saved check. */
export function checked({ live, age, checkedAt }) {
  if (!checkedAt) return "";
  if (!live || age === null) return `${day(checkedAt)}, ${clock(checkedAt)}`;
  const minutes = Math.round(age / 60);
  return `${age < JUST_NOW_SECONDS ? "just now" : minutes < 1 ? `${age} seconds ago` : `${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`}, ${clock(checkedAt)}`;
}

/** The last day to ask, counted back from the flight. Nothing is added or guessed. */
export function daysBefore(flight, days) {
  const date = new Date(`${flight}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

const RECENT_DAYS = 183;
/** A change is news before its day and for six months after it. Then it is simply the rule. */
export const isNews = (from, now = today()) => from >= daysBefore(now, RECENT_DAYS);

/** The same day some months earlier. The 31st becomes the last day of a shorter month. */
export function monthsBefore(date, months) {
  const [year, month, dayOfMonth] = date.split("-").map(Number);
  const last = new Date(Date.UTC(year, month - months, 0, 12)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 - months, Math.min(dayOfMonth, last), 12)).toISOString().slice(0, 10);
}

/** Today, where this device is. */
export const today = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
