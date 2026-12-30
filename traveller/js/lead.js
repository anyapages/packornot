import { changeFor, wattHours } from "./said.js";
import { asOf, inWindow } from "./when.js";

export const { AIRLINE } = await import("./airline.js").catch(() => ({}));

export const bag = { codeine: { text: "Painkillers" }, "power-bank": { text: "Power bank" } };
export const leadTrip = () => ({ items: ["codeine"], from: "LHR", to: "australia", stop: "singapore", visit: "transit", example: true });
export const voltage = "3.7 V";
const capacity = `30,000 mAh at ${voltage}`;
export const cabin = `Power bank (cabin bag), ${capacity} (≈${wattHours(capacity)} Wh)`;

// Only the tablets go into trip.items. Apply the same capacity and date checks locally.
export function bankChanges(day, airline, size) {
  const item = airline.items.find(({ id }) => id === "power-bank");
  const changes = {};
  for (const key of item.changes) {
    const change = airline.changes[key];
    if (inWindow(change, day)) changes[key] = changeFor(change, item, `one power bank ${size}`);
  }
  return changes;
}

export function bankOn(day, airline = AIRLINE) {
  if (!airline) return { text: "The saved airline rule could not load." };
  const item = airline.items.find(({ id }) => id === "power-bank");
  const changes = Object.values(bankChanges(day, airline, capacity)).filter(Boolean);
  const answer = asOf({ ...airline.rules[item.enter], changes }, day);
  const rule = changes.find((change) => answer.was
    ? change.from <= day && change.label === answer.label
    : change.range && change.from <= day);
  if (!rule) return { text: answer.label };
  return { text: answer.was ? answer.label : rule.say, words: rule.words, url: airline.sources[rule.source].url };
}
