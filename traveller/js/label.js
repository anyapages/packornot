// Treat printed values as suggestions. An output voltage is not a cell voltage.
export function readLabel(text) {
  // Grouped mAh is common. Do not guess whether 1,000 Wh means one or a thousand.
  const grouped = text.replace(/(\d{1,3})[ ,](\d{3})(?=\s*mAh\b)/gi, "$1$2");
  if (/\d[ ,]\d{3}\s*(?:wh|ml|v)\b/i.test(grouped)) return null;
  const clean = grouped.replace(/(\d),(\d)/g, "$1.$2");
  const values = unit => [...new Set([...clean.matchAll(new RegExp("(?<![\\d.\\-])(\\d+(?:\\.\\d+)?)\\s*" + unit + "\\b", "gi"))].map(m => Number(m[1])))];
  const [wh, mah, ml] = ["wh", "mah", "ml"].map(values);
  if (/\b(power\s*bank|portable charger)\b/i.test(clean)) {
    const volts = clean.split(/\r?\n/).filter(line => /\b(nominal|cell|battery)\b/i.test(line) && !/\b(input|output|usb)\b/i.test(line)).join("\n");
    const v = [...new Set([...volts.matchAll(/\b(\d+(?:\.\d+)?)\s*V\b/gi)].map(m => Number(m[1])))];
    const derived = mah.length === 1 && v.length === 1 && mah[0] * v[0] / 1000;
    if (wh.length > 1 || (derived && wh.length && Math.abs(derived - wh[0]) > 0.01)) return null;
    const value = wh[0] ?? derived;
    if (value > 0 && value <= 10000) return { kind: "bank", value: wh[0] ?? Number(value.toFixed(6)), basis: wh.length ? "" : mah[0] + " mAh × " + v[0] + " V ÷ 1,000" };
  } else if (ml.length === 1 && ml[0] > 0 && /\b(shampoo|conditioner|lotion|perfume|water|shower gel|mouthwash)\b/i.test(clean) && !/\b(mg|dose|medicine|syrup|prescription|injection)\b/i.test(clean)) {
    return { kind: "bottle", value: ml[0] };
  }
  return null;
}
