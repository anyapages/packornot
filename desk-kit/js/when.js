// Rules that change on a day. A desk gives the rule of today and says what comes, with its date.
// The day of a trip stays on the traveller's device, so the page picks the rule for that day
// itself. A request that names a day or a month has said it, and then the desk picks.
const MONTHS = "january february march april may june july august september october november december".split(" ");
const MONTH = `(${MONTHS.map((name) => (name.length > 4 ? `${name}|${name.slice(0, 3)}${name === "september" ? "|sept" : ""}` : name)).join("|")})`;
const two = (n) => String(n).padStart(2, "0");
const lastOf = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** The day a text names, or "". A month alone stands for its last day, when every change in it has begun. */
export function dayIn(text, now = Date.now()) {
  const say = ` ${String(text).toLowerCase().replace(/[^\p{L}\p{N}-]+/gu, " ").trim()} `;
  const iso = / (20\d\d)-(\d\d)-(\d\d) /.exec(say);
  if (iso) return Number(iso[2]) >= 1 && Number(iso[2]) <= 12 && Number(iso[3]) >= 1 && Number(iso[3]) <= lastOf(Number(iso[1]), Number(iso[2])) ? iso.slice(1).join("-") : "";
  const before = new RegExp(` (?:(\\d{1,2})(?:st|nd|rd|th)? (?:of )?)?${MONTH}(?: (\\d{1,2})(?:st|nd|rd|th)?)?(?: (20\\d\\d))? `).exec(say);
  if (!before) return "";
  const [whole, first, name, second, written] = before;
  // "May I bring" is no month.
  if (name === "may" && !first && !second && !written && !/ (in|during|this|next|by|of) may $/.test(say.slice(0, before.index + whole.length))) return "";
  const month = 1 + MONTHS.findIndex((one) => one.startsWith(name.slice(0, 3)));
  const today = new Date(now);
  const year = Number(written) || today.getUTCFullYear() + Number(month < today.getUTCMonth() + 1);
  const most = lastOf(year, month);
  const day = Number(first || second) || most;
  return day <= most ? `${year}-${two(month)}-${two(day)}` : "";
}

export const isoDay = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

// Temporary notes only appear within their dates. Permanent changes can be shown ahead of time.
export const inWindow = ({ from, until }, day) => !until || (from <= day && day <= until);

const STRICT = ["no", "again", "permission", "ask", "asks", "papers", "fine"];

/**
 * An answer as it stands on one day. A change that has begun by then takes over when it is
 * stricter, and the answer keeps what it was in `was`. A change never makes an answer milder.
 */
export function asOf(answer, day) {
  const now = (answer?.changes || []).filter(({ from, verdict }) => verdict && day && from <= day).sort((a, b) => STRICT.indexOf(a.verdict) - STRICT.indexOf(b.verdict))[0];
  if (!now || answer.was || STRICT.indexOf(now.verdict) >= STRICT.indexOf(answer.verdict)) return answer;
  // When the airline says no, there is nothing left to ask.
  const { question, open, openAt, means, ...rest } = answer;
  return { ...rest, ...(question && now.verdict !== "no" ? { question } : {}), ...(open && now.verdict === "ask" ? { open, openAt, means } : {}), verdict: now.verdict, label: now.label, was: { verdict: answer.verdict, label: answer.label } };
}
