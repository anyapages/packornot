import { AIRLINE, bankChanges, voltage } from "./lead.js";
import { wattHours } from "./said.js";
import { day } from "./words.js";

const format = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 6 });
const official = "https://www.iata.org/contentassets/852fbcbda9c540b893adee66e9ad81ad/dgr-68-en-significant-changes.pdf";

function labelSize(raw, unit) {
  const value = unit === "mAh" && /^\d{1,3}[.,]\d{3}$/.test(raw) ? raw.replace(/[.,]/, "") : raw;
  if (!(unit === "mAh" ? /^\d{1,6}$/ : /^\d{1,6}([.,]\d{1,6})?$/).test(value)) return null;
  return Number(value.replace(",", "."));
}

const validDay = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().startsWith(value);

function hasSource(airline, rule) {
  const url = airline?.sources?.[rule?.source]?.url;
  return typeof rule?.words === "string" && rule.words.trim() && typeof url === "string" &&
    url.startsWith("https://www.iata.org/") && validDay(rule.from);
}

export function bankSize(raw, unit, today, airline = AIRLINE) {
  const limit = airline?.changes?.banks2027;
  const approval = airline?.changes?.bankApproval;
  const unavailable = { error: "We can’t read the saved airline rule.", url: official };
  if (!hasSource(airline, limit) || !Number.isFinite(limit.over?.wh) || limit.over.wh <= 0 ||
      limit.over.verdict !== "no" || !hasSource(airline, approval) || !validDay(approval.until) ||
      !Number.isFinite(approval.range?.above) || !Number.isFinite(approval.range?.through) ||
      approval.range.through <= approval.range.above || approval.from > approval.until) return unavailable;

  const input = String(raw).trim();
  if (!input) return {};
  const size = labelSize(input, unit);
  if (!size) return { error: "Check the number on the label." };
  const capacity = unit === "mAh" ? `${size} mAh at ${voltage}` : `${input.replace(",", ".")} Wh`;
  const wh = wattHours(capacity);
  if (!wh) return unavailable;
  try {
    const future = bankChanges(limit.from, airline, capacity).banks2027;
    if (!future) return unavailable;
    const allowed = future.verdict !== "no";
    const earlier = !allowed && today < limit.from && bankChanges(today, airline, capacity).bankApproval;
    const date = day(limit.from);
    const amount = unit === "mAh" ? `${format.format(size)} mAh is about ${format.format(wh)} Wh at ${voltage}` : `${format.format(wh)} Wh`;
    return {
      allowed, date, words: limit.words, url: airline.sources[limit.source].url,
      title: allowed ? "Yes, in your cabin bag." : `Not from ${date}.`,
      detail: `${amount}. The limit is ${limit.over.wh} Wh.`,
      refusedBefore: today < limit.from && wh > approval.range.through,
      approval: earlier ? { words: earlier.words, url: airline.sources[earlier.source].url } : null,
    };
  } catch {
    return unavailable;
  }
}

/** Two limits the size on the label does not answer. IATA sets the first, China’s aviation authority the second. */
export const LIMITS = {
  words: "Two at most for each person. Flights inside China also need a CCC mark on it.",
  two: { words: "Passengers and crew are limited to no more than 2 power banks", url: official },
  china: {
    words: "自6月28日起禁止旅客携带没有3C标识、3C标识不清晰、被召回型号或批次的充电宝乘坐境内航班。",
    translation: "From 28 June passengers may not take a power bank with no 3C (CCC) mark, an unclear 3C mark, or a recalled model or batch on flights inside China.",
    url: "https://www.caac.gov.cn/xwzx/mhyw/art/2025/art_912097263.html",
  },
};

export function bankShare(answer) {
  if (typeof answer.allowed !== "boolean") return "";
  const result = answer.allowed ? "Mine is within the airline size limit." : `Mine can't fly from ${answer.date.replace(/ \d{4}$/, "")}.`;
  return `${result} Check yours: https://packornot.vercel.app/#power-bank`;
}
