// "Check your bag again", three days before the flight. The calendar file is made on this device
// and holds the country and the day, never what is in the bag: calendars are often shared.
import { button, node } from "./dom.js";
import { day, daysBefore, today } from "./words.js";

export const DAYS_BEFORE = 3;

const escaped = (text) => text.replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n");
/** A calendar line holds 75 bytes at most, and goes on after a line break and a space. */
function folded(line) {
  const parts = [""];
  for (const letter of line) {
    if (new TextEncoder().encode(parts.at(-1) + letter).length > (parts.length > 1 ? 74 : 75)) parts.push("");
    parts[parts.length - 1] += letter;
  }
  return parts.join("\r\n ");
}

/**
 * :param flight: The day of the flight, as 2027-02-03. :param where: The country, as said inside a sentence.
 * :param page: The address of this page, with nothing about the bag. :returns: The text of an .ics file.
 */
export function calendarFile({ flight, where, page, now = new Date() }) {
  const on = daysBefore(flight, DAYS_BEFORE);
  const plain = (iso) => iso.replaceAll("-", "");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Bag check//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT",
    `UID:check-again-${flight}-${plain(on)}@${new URL(page).hostname}`, `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, "")}`,
    `DTSTART;VALUE=DATE:${plain(on)}`, `DTEND;VALUE=DATE:${plain(daysBefore(on, -1))}`, "TRANSP:TRANSPARENT",
    `SUMMARY:${escaped("Check your bag again")}`,
    `DESCRIPTION:${escaped(`You fly to ${where} on ${day(flight)}. Rules change, so ask the desk again before you pack: ${page}`)}`, `URL:${page}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:PT9H", `DESCRIPTION:${escaped("Check your bag again")}`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR", "",
  ].map(folded).join("\r\n");
}

/** The day of the flight, and the reminder once there is one. :param onDay: Called with the new day. */
export function flightDay({ flight, where, onDay }) {
  const box = node("section", undefined, "flight");
  const label = node("label", "Day you fly", "flying");
  const date = Object.assign(node("input"), { type: "date", name: "flying", min: today(), value: flight, autocomplete: "off" });
  date.addEventListener("change", () => onDay(date.value));
  label.append(date, node("span", "The date stays on this device.", "note"));
  box.append(label);
  if (!flight) return box;
  const on = daysBefore(flight, DAYS_BEFORE);
  if (on <= today()) { box.append(node("p", "That is soon. Ask again on the day you pack.")); return box; }
  const save = button("Add reminder", "quiet", () => {
    const file = URL.createObjectURL(new Blob([calendarFile({ flight, where, page: new URL(location.pathname, location.href).href })], { type: "text/calendar" }));
    Object.assign(document.createElement("a"), { href: file, download: "check-your-bag-again.ics" }).click();
    setTimeout(() => URL.revokeObjectURL(file), 60000);
  });
  save.dataset.testid = "remind";
  box.append(save, node("p", `A calendar file for ${day(on)}, three days before you fly. It names the country and the day, not your bag.`, "note"));
  return box;
}
