// Turning an official page into text we can search, and finding the date it states itself.
const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', apos: "'", ndash: "–", mdash: "—", middot: "·", bull: "•", iexcl: "¡", iquest: "¿",
  aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", ntilde: "ñ", uuml: "ü", Aacute: "Á", Eacute: "É", Iacute: "Í", Oacute: "Ó", Uacute: "Ú", Ntilde: "Ñ" };
// French and Spanish months that do not begin like the English ones.
const OTHER_MONTHS = { "fév": 1, avr: 3, abr: 3, mai: 4, jui: 5, "aoû": 7, ago: 7, "déc": 11, dic: 11, ene: 0 };
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** The words of a page, with one space between them. */
export function readable(html) {
  return html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " ")
    .replace(/&#x([0-9a-f]{1,6});/gi, (whole, code) => letter(parseInt(code, 16), whole)).replace(/&#(\d{1,7});/g, (whole, code) => letter(Number(code), whole))
    .replace(/&(\w+);/g, (whole, name) => NAMED[name] ?? whole).replace(/\s+/g, " ").trim();
}

function letter(code, whole) { return code <= 0x10ffff ? String.fromCodePoint(code) : whole; }

/** Some pages keep their text as data for their own script. This opens it, so it reads like the rest. */
export const opened = (html) => html.replace(/&quot;/g, '"').replace(/\\u([0-9a-f]{4})/gi, (whole, code) => String.fromCharCode(parseInt(code, 16))).replace(/\\[ntr]/g, " ").replace(/<\/?script[^>]*>/gi, " ");

/** Text for comparing: plain quotation marks and no spaces, since markup moves spaces about. */
export const bare = (text) => text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, "");

/**
 * A full date as 2026-10-23, written as "23 October 2026", "October 23, 2026", "2026-10-23",
 * "23.10.2026", "23/10/2026", "23 octobre 2026" or "23 de octubre de 2026". Empty when it is not a real day, or when nobody can tell the
 * day from the month, as in 04/05/2026.
 */
export function isoDay(text) {
  const plain = String(text).trim().replace(/(\d)(st|nd|rd|th)\b/i, "$1").replace(/[\u200e\u200f]/g, "").replace(/ de /g, " ");
  const named = (word) => { const start = word.slice(0, 3).toLowerCase(); return /^juil/i.test(word) ? 6 : OTHER_MONTHS[start] ?? MONTHS.indexOf(start); };
  let [day, at, year] = [0, -1, 0];
  let part;
  if ((part = /^(\d{1,2})[ -](\p{L}+)\.?,?[ -](\d{4})$/u.exec(plain))) [day, at, year] = [part[1], named(part[2]), part[3]];
  else if ((part = /^(\p{L}+)\.? (\d{1,2}),? (\d{4})$/u.exec(plain))) [day, at, year] = [part[2], named(part[1]), part[3]];
  else if ((part = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})\.?$/.exec(plain))) [day, at, year] = [part[3], part[2] - 1, part[1]];
  else if ((part = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(plain))) [day, at, year] = [part[1], part[2] - 1, part[3]];
  else if ((part = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(plain))) {
    const [a, b] = [Number(part[1]), Number(part[2])];
    if (a > 12 || a === b) [day, at, year] = [a, b - 1, part[3]];
    else if (b > 12) [day, at, year] = [b, a - 1, part[3]];
  }
  const date = new Date(Date.UTC(Number(year), at, Number(day)));
  return at >= 0 && at < 12 && date.getUTCDate() === Number(day) ? date.toISOString().slice(0, 10) : "";
}

/** The date a page states for itself. It is never guessed from a header, a file name or hidden data. */
export function statedDay(source, text) {
  if (source.stated) return isoDay(source.stated);
  return source.dated ? isoDay(new RegExp(source.dated, "u").exec(text)?.[1] || "") : "";
}
