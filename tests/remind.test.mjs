// "Check your bag again": the calendar file, and which changes of a rule are still news.
import assert from "node:assert/strict";
import test from "node:test";
import { calendarFile } from "../traveller/js/remind.js";
import { isNews } from "../traveller/js/words.js";

const make = (extra = {}) => calendarFile({ flight: "2027-02-03", where: "Japan", page: "https://example.org/bag/", now: new Date("2026-12-27T11:00:00.123Z"), ...extra });
const unfolded = (file) => file.replaceAll("\r\n ", "");

test("the reminder is one whole day, three days before the flight, also over a month and a leap day", () => {
  assert.match(make(), /DTSTART;VALUE=DATE:20270131\r\nDTEND;VALUE=DATE:20270201\r\n/);
  assert.match(make({ flight: "2028-03-02" }), /DTSTART;VALUE=DATE:20280228\r\nDTEND;VALUE=DATE:20280229\r\n/);
  assert.match(make({ flight: "2027-01-02" }), /DTSTART;VALUE=DATE:20261230\r\n/);
  assert.match(make(), /DTSTAMP:20261227T110000Z\r\n/);
});

test("the file keeps to the calendar format: line ends, 75 bytes a line, and escaped commas", () => {
  const file = make({ where: "Côte d’Ivoire, São Tomé; and Türkiye", page: `https://example.org/${"long-".repeat(30)}` });
  assert.ok(file.startsWith("BEGIN:VCALENDAR\r\n") && file.endsWith("END:VCALENDAR\r\n"));
  assert.doesNotMatch(file.replaceAll("\r\n", ""), /[\r\n]/);
  for (const line of file.split("\r\n")) assert.ok(Buffer.byteLength(line) <= 75, line);
  assert.match(unfolded(file), /You fly to Côte d’Ivoire\\, São Tomé\\; and Türkiye on 3 February 2027/);
});

test("a change is news before its day and for six months after it", () => {
  assert.ok(isNews("2027-01-01", "2026-12-27") && isNews("2026-10-01", "2026-12-27"));
  assert.ok(!isNews("2026-01-01", "2026-12-27"));
});
