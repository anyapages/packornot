// Things that airport security stops or lets through by a rule of its own: soft food, snow
// globes, breast milk, or a power bank in the wrong bag. This only finds them in what was typed; the
// official sentences are in airport-rules/liquids.json.

/** Words that show the question is about the bag on the plane, and not only about a country. */
const ON_BOARD = /\b(hand|carry|cabin|checked|check in|hold|suitcase|security|onboard|on ?board|(the|a|my) (plane|flight|airplane|aeroplane)|tsa)\b/i;

/** By the names used there: the words, the same in other writings, and `keep`, which leaves them for a desk too. The last ones count only `on board`. */
const THINGS = [
  ["syringe", /\b(?:syringes?|(?:medical|injection|hypodermic|insulin|pen) needles?)\b/gi, ""],
  ["insulin", /\b(?:insulin|insuline|inslin|humalog|novorapid|lantus)(?: pens?)?\b/gi, ""],
  ["medical", /\b(?:glucose monitors?|glucometers?|cgm|dexcom|medical equipment|glucagon emergency kit)\b/gi, ""],
  ["medicine", /\b(?:liquid (?:medicines?|medication|meds|paracetamol|antibiotics?)|cough syrup|prescription cream|medicated cream|inhalers?)\b/gi, "", "keep"],
  ["tools", /\b(?:work tools?|tools?|hammers?|screwdrivers?|drills?|saws?|chisels?|stanley knife)\b/gi, ""],
  ["knife", /\b(?:knives|knife|penknives|penknife|pocketknife)\b/gi, "", "keep"],
  ["cartridge", /\b(?:disposable|fixed[ -]cartridge) razors?\b/gi, ""],
  ["glue", /\b(?:super ?glue|glue|adhesives?)\b/gi, ""],
  ["stove", /\b(?:camping stoves?|camp stoves?|jetboil|stoves?)\b/gi, ""],
  ["instrument", /\b(?:violins?|cellos?|guitars?|harps?|trumpets?|harmonicas?|musical instruments?|flutes?|saxophones?)\b/gi, ""],
  ["poles", /\b(?:walking|hiking|trekking) poles?\b/gi, ""],
  ["straightener", /\bhair ?(?:straighteners?|dryers?)\b/gi, ""],
  ["breast-milk", /\b(pumped )?(breast ?-?milk|expressed milk|human milk)\b/gi, "母乳 母奶 นมแม่ น้ำนมแม่"],
  ["baby-food", /\b(baby|toddler|infant) (food|milk|formula|puree)s?\b|\bformula milk\b|\bmilk\b(?=.*\b(baby|toddler|infant|\d+ ?-?(mnth|month)s?( old)?)\b)|\b(baby|toddler|infant|\d+ ?-?(mnth|month)s?( old)?)\b(?=.*\bmilk\b)/gi, "婴儿食品 嬰兒食品 離乳食 อาหารเด็ก", "keep"],
  ["ice-pack", /\b(ice|freezer|gel|cool|cooling) ?-?(gel )?packs?\b/gi, "冰袋 保冷剤 เจลเย็น"],
  ["snow-globe", /\b(snow|water|glitter) ?-?globes?\b/gi, "雪花球 水晶雪球 スノードーム ลูกแก้วหิมะ"],
  ["spread", /\b(peanut|almond|cashew|nut|hazelnut)[ -]?butter\b|\b(chocolate|cheese|hazelnut|sandwich|yeast|maple) spreads?\b|\bspreads?\b|\b(jams?|marmalade|honey|maple syrup|vegemite|marmite|nutella|tahini|hummus|houmous)\b/gi, "花生酱 花生醬 果酱 果醬 蜂蜜 ピーナッツバター ジャム はちみつ 蜂蜜 เนยถั่ว แยม น้ำผึ้ง"],
  ["toothpaste", /\btooth ?-?paste\b/gi, "牙膏 歯磨き粉 ハミガキ ยาสีฟัน"],
  ["spray", /\b(sprays?|deodorants?|antiperspirants?|dry shampoo|(setting|hair|body|face|facial) ?-?sprays?|aerosols?|shaving (foam|cream))\b/gi, "除臭剂 除臭劑 デオドラント สเปรย์"],
  ["duty-free", /\bduty ?-?free\b(?=.*\b(alcohol|wines?|whiske?y|mist|vodka|gin|rum|champagne|liquor|spirits|perfumes?|bottles?|liquids?)\b)|\b(alcohol|wines?|whiske?y|mist|vodka|gin|rum|champagne|liquor|spirits|perfumes?|bottles?|liquids?)\b(?=.*\bduty ?-?free\b)/gi, "", "keep"],
  ["battery", /\bpower ?-?(banks?|packs?)\b|\bportable (charger|battery)s?\b|\b(spare |loose |18650 )?batter(y|ies)\b/gi, "", "keep", "on board"],
  ["vape", /\b(vapes?|vape pens?|e-?cig(arette)?s?|electronic cigarettes?)\b/gi, "", "keep", "on board"],
  ["solid-food", /\b(sandwich(es)?|snacks?|crisps|chips|biscuits|cookies)\b/gi, "", "keep", "on board"],
  ["sharp", /\b((small |nail )?scissors|(sewing |embroidery |knitting )needles?|seam rippers?)\b/gi, ""],
  ["razor", /\b(safety razors?|razor blades?)\b/gi, ""],
];

/**
 * :returns: { things, rest }. `rest` is the text without them, so peanut butter is never taken
 * for butter and breast milk never for a dairy product that a country bans.
 */
export function atSecurity(text, desk = false, customsNames) {
  const things = [];
  let rest = String(text)
    .replace(/\bcigarette[ -](?=lighters?\b)/gi, "")
    .replace(/\b(?:butter chicken|buttermilk pancakes|egg rolls?|milk chocolate|egg noodles?|cheese crackers?|apple (?:airpods?|ipad|macbook|iphone)|apple cider vinegar|fruit snacks?|milk powder for (?:a |my )?baby)\b/gi, phrase => /chicken/i.test(phrase) ? "chicken" : /chocolate|noodle|cracker|snack/i.test(phrase) ? phrase.split(" ").at(-1) : " ")
    .replace(/\bcbd (?:face|hand|skin) cream\b/gi, "cbd cream")
    .replace(/\b(?:water filters?|rice cookers?|laptop chargers?|sterilising tablets?|glucose tablets?|(?:soy|soya|oat|almond|cashew|rice|coconut|plant)[ -]milk|(?:apple|orange|mango|pineapple|grape|fruit) juice concentrate|(?:egg|milk|meat)[ -]free|(?:butter|cheese) (?:knife|knives)|(?:cocoa|shea|sunflower|seed|cookie) butter|(?:apple|tomato|chilli|fruit) sauce|(?:hand|rash|skin|face) cream|cream for skin|body butter|fruit knife|knife for fruit|for sandwiches|save money|in (?:my |a )?handbag)\b/gi,
      phrase => /kni(?:fe|ves)/i.test(phrase) ? "knife" : " ");
  if (/\bmilk powder for (?:a |my )?baby\b/i.test(text)) things.push("baby-food");
  if (/\b(?:liquid|syrup|cream)\b/i.test(text) && /\b(?:doctor|medicines?|medication|prescribed|prescription|antibiotics?)\b/i.test(text)) things.push("medicine");
  for (const [id, words, abroad, keep, where] of THINGS) {
    if (id === "sharp" && /\b(insulin|hypodermic|injection|medical)\b/i.test(text)) continue;
    if (where && !ON_BOARD.test(text)) continue;
    const names = abroad.split(" ").filter((name) => name && rest.includes(name));
    if (!names.length && !rest.match(words)) continue;
    if (!things.includes(id)) things.push(id);
    if (keep || (desk && !["spread", "breast-milk", "spray"].includes(id))) continue;
    if (desk && id === "spread") {
      rest = rest.replace(/\b(?:peanut|almond|cashew|nut|hazelnut)[ -]?butter\b|\bcheese spread\b/gi, " ");
      continue;
    }
    // Keep an explicit customs name while still recording the security check.
    rest = rest.replace(words, (match, ...args) =>
      id === "spray" && customsNames?.has("nicotine spray") && /\bnicotine $/i.test(rest.slice(0, args.at(-2))) ? match : " ");
    for (const name of names) rest = rest.replaceAll(name, " ");
  }
  if (things.includes("baby-food")) rest = rest.replace(/\b(?:baby|infant|toddler|formula) milk\b|\bmilk(?= for (?:my |the |a )?(?:baby|toddler|infant|\d+ ?-?months?))\b/gi,
    match => customsNames?.has(match.toLowerCase()) && match.includes(" ") ? match : " ");
  return { things, rest };
}

// Only identify an airport when the words actually describe departure.
export function departure(text, airports) {
  const match = /\b(?:from|out of|departing|leaving)\s+([^,;?!]+)/i.exec(text);
  if (!match) return;
  const start = match[1].toLowerCase().split(/\s+(?:to|via|for)\s+/)[0].trim();
  const names = {LHR:"heathrow", FCO:"fiumicino", SIN:"changi"};
  return [...airports].find(({code,city}) => [code, names[code], city].some(name =>
    name && (start === name.toLowerCase() || start.startsWith(name.toLowerCase() + " "))));
}
