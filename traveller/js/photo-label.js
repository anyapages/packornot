// Only literal ingredient names on the active line. Never use brands or fuzzy matches.
export const ingredients = ["codeine", "pseudoephedrine", "lisdexamfetamine", "amphetamine",
  "methylphenidate", "zolpidem", "paracetamol", "tramadol", "tadalafil", "pregabalin",
  "dextromethorphan", "metamizole", "cbd", "nicotine-patch"];

export const privatePhoto = "Let's not use this one";
const multiple = "Show just one label at a time.";
const conflict = "The numbers don’t agree. Which is right?";

export function bankLabel(mah, volts, wh) {
  const product = mah && volts ? Number((mah * volts / 1000).toFixed(8)) : null;
  if (wh && product && product !== wh) return { error: conflict };
  const value = wh || product;
  if (!(value > 0 && value <= 10000)) return { error: "Check the Wh or enter mAh and cell voltage." };
  const basis = product ? `${mah} mAh × ${volts} V ÷ 1,000 = ${value} Wh`
    : [mah && mah + " mAh", volts && volts + " V", value + " Wh"].filter(Boolean).join(" · ");
  return { kind: "bank", mah, volts, wh, value, basis };
}

export function suggestion(text) {
  if (/passport|passeport|pasaporte|reisepass|nationality|surname|date of birth|<<|\b(card|credit|debit|visa|mastercard|cvv|expiry|iban)\b|(?:\d[ -]?){12,}/i.test(text)) return { error: privatePhoto };
  const active = [...text.matchAll(/\b(?:active (?:ingredients?|substance)|each (?:film-coated )?(?:tablet|capsule|piece) contains)\b[\s:.-]*([^\n]+)/gi)];
  const drug = active.length || /\b(?:medicine|syrup|tablets?|capsules?|dose|dosage|take|injection|prescription)\b|\d\s*mg\b/i.test(text);
  const bank = /power\s*bank|portable charger|\d\s*(?:mah|wh)\b/i.test(text);
  const bottle = /\b(?:shampoo|tube|bottle|lotion|toothpaste|perfume|conditioner|mouthwash|shower gel|water)\b/i.test(text);
  if (bank && (drug || bottle || /\d\s*ml\b/i.test(text)) || active.length > 1 || (text.match(/power\s*bank/gi) || []).length > 1) return { error: multiple };
  if (drug) {
    if (!active.length) return null;
    const line = active[0][1].toLowerCase().trim().replace(/^\d+(?:[.,]\d+)?\s*(?:mg|g|mcg)\s+/, "");
    if (/^nicotine \d+ mg( \(as resinate\))?$/.test(line) && /\b(chewing gum|patch)\b/i.test(text))
      return { kind: "medicine", value: "nicotine-patch" };
    const value = ingredients.find(name => line === name || line.startsWith(name + " "));
    if (value && /^(?:\s+(?:phosphate|hemihydrate|hydrochloride|hydrobromide|tartrate|mesilate|dimesylate))*(?:\s+\d+(?:[.,]\d+)?\s*(?:mg|g|mcg|%)(?: in \d+(?:\s*ml)?)?)?\.?$/.test(line.slice(value.length))) return { kind: "medicine", value };
    return { error: "Show one active ingredient on the box." };
  }
  // Keep alternative readings together until the printed energy can settle them.
  const numbers = { mah: [], v: [], wh: [], ml: [] };
  for (const line of text.split("\n")) {
    for (const match of line.matchAll(/(?<![\w.,-])(\d+(?:[., \u00a0\u202f]\d+)*)\s*(mah|v|wh|ml)\b/gi)) {
      const [, raw, unit] = match;
      const key = unit.toLowerCase();
      if (key === "v" && /\b(input|output|usb|out|in)\b/i.test(line.slice(0, match.index))) continue;
      const parts = raw.split(/[.,\s]/);
      const options = [];
      if (parts.length === 1) options.push(Number(raw));
      else if (parts.length === 2) {
        const [whole, fraction] = parts;
        const grouped = fraction.length === 3 && whole.length <= 3 && Number(whole) > 0;
        if (grouped) options.push(Number(whole + fraction));
        // A whole-thousand mAh rating is commonly grouped with either punctuation.
        if (/[.,]/.test(raw) && !(grouped && key === "mah" && fraction === "000"))
          options.push(Number(whole + "." + fraction));
      }
      if (!options.length || options.includes(0)) return { error: conflict };
      const previous = numbers[key];
      if (previous.length && String(previous) !== String(options)) return { error: conflict };
      numbers[key] = options;
    }
  }
  const { mah, v, wh, ml } = numbers;
  if (bank) {
    if ([mah,v,wh].some(group => group.length > 1)) {
      const matches = [];
      for (const m of mah) for (const voltage of v) for (const energy of wh) {
        const label = bankLabel(m, voltage, energy);
        if (!label.error) matches.push(label);
      }
      return matches.length === 1 ? matches[0] : { error: conflict };
    }
    if (!wh.length && (!mah.length || !v.length)) return null;
    return bankLabel(mah[0], v[0], wh[0]);
  }
  if (ml.length > 1) return { error: conflict };
  if (bottle && ml.length && !/\/\s*\d|\bper\b/i.test(text)) return { kind: "bottle", value: ml[0] };
  return null;
}

export function agree(first, next) {
  return first.kind === next.kind && first.value === next.value &&
    ["mah", "volts", "wh"].every(key => first[key] == null || next[key] == null || first[key] === next[key]);
}
