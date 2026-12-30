// Routing only. A broad category never establishes that a particular rule applies.
import { classes } from "./classes.js";
import { names } from "./item-names.js";
import { LINKS } from "./airport-links.js";
import { departure } from "./security.js";
import { SAME, ANY_MEAT, one } from "./everyday.js";
import { handSize, inHold, liquid, nextQuestion } from "./bag-questions.js";

export const QUESTION = "If it is:";
// Keep the full request in the tool record, but name just the item in the reply.
export function itemLabel(text) {
  const name = text.trim().replace(/^(?:entering the country|only in the airport):\s*/i, "")
    .replace(/^(?:can|may|could) I (?:bring|take|pack|carry) /i, "").replace(/^my /i, "")
    .replace(/\s+(?:to|into)\s+[^,;]+$/i, "").replace(/[.?!]+$/, "");
  return name || text.trim();
}
export const noRule = items => "We found no rule about " + items.map(itemLabel).join(", ") + ".";
export const KINDS = ["Food or plant", "Medicine", "Liquid, gel or spray", "Has a battery", "Tobacco or vape", "Sharp or a tool", "Something else"];

export function referral(text, kind, customs, airportCode) {
  if (!KINDS.includes(kind)) throw new TypeError("Unknown item kind");
  const [food, medicine, liquid, battery, tobacco, tool, other] = KINDS;
  const airport = departure(text, LINKS);
  const local = LINKS.find(link => link.code === airportCode);
  const [label, url] = inHold(text) && [liquid, tool].includes(kind) ? ["Check customs", customs] : {
    [food]: ["Check food and plant rules with customs", customs],
    [medicine]: ["Check medicines with customs", customs],
    [liquid]: airport ? ["Check liquids at " + airport.code, airport.url] : local ? ["If leaving from " + local.code, local.url] : ["Check liquids at departure (UK guidance)", "https://www.gov.uk/hand-luggage-restrictions/liquids"],
    [battery]: ["Check with your airline (IATA battery guidance)", "https://www.iata.org/en/youandiata/travelers/batteries"],
    [tobacco]: ["Check tobacco and vape rules with customs", customs],
    [tool]: airport ? ["Check security at " + airport.code, airport.url] : ["Check airport security at departure (UK guidance)", "https://www.gov.uk/hand-luggage-restrictions"],
    [other]: ["Check customs", customs],
  }[kind];
  // Fuels and lighters need a dangerous-goods contact as well as customs.
  const head = words(text.split(/\s+(?:to|into|from|via|in|through|on|for)\s+/i)[0]).at(-1);
  const conflict = clash(text);
  const security = kind === other && !conflict && (head === "lighter" || fuels.includes(head))
    ? { label: "Check dangerous goods (US FAA)", url: "https://www.faa.gov/hazmat/packsafe" + (head === "lighter" ? "/lighters" : "") } : null;
  const group = !conflict && classOf(text);
  const title = group && group.kind === kind ? group.title : kind;
  return { text, kind, title, label, url, security, say: noRule([text]) + ' No rule was confirmed. ' + title + '. ' + label + (url ? ' ' + url : '.') + (security ? ' ' + security.label + ' ' + security.url : '') };
}

// Commas inside a published name belong to that name.
// Preserve offsets so itemParts can return the traveller's original text.
const compounds = names.filter(name => name.includes(",")).map(name =>
  new RegExp("\\b" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/, /g, ",\\s*") + "\\b", "gi"));
export function protectNames(text) {
  for (const phrase of compounds) text = text.replace(phrase, match => match.replaceAll(",", " "));
  return text;
}

export function noteOnly(value) {
  const text = value.trim();
  return /^(?:[([{]|(?:with(?:out)?|in|for|from|to|via|on|by|flying (?:from|out of|to)|departing|leaving from|packed|packing|kept|stored|sealed|unopened|refrigerated|chilled|prescribed|prescription|rx|doctor|pharmacy|original|labelled|belonging|personal use|hand luggage|checked bag|carry[- ]on|my (?:own|wife|husband|child|son|daughter|mother|father)\b)\b)/i.test(text)
    || /^(?:(?:x\s*)?\d+(?:[.,]\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|a few)(?:\s*(?:x|mg|mcg|g|kg|ml|cl|l|oz|wh|units?|packs?|boxes|bottles?|pieces?|tabs?|tablets?|caps?|capsules?|pills?|days?|weeks?|months?|supply|each|only|total|left|spares?))*[.?!]*$/i.test(text);
}

// Words that name no item. "A refill", "my old packet" and "what is left from last month" are more of the thing before them.
const NAMES_NOTHING = new Set(("a an the my our his her their its your this that these those another other others second third extra more additional spare few some any couple bit little lot lots several half whole rest last first next new old opened open unopened loose separate different same small big full empty "
  + "one two three four five six seven eight nine ten eleven twelve fifteen twenty thirty dozen "
  + "box boxes pack packs packet packets strip strips blister blisters bottle bottles tablet tablets pill pills capsule capsules dose doses supply supplies refill refills backup buffer reserve reserves leftover leftovers top-up "
  + "day days week weeks wk wks month months mth mths year years what whats is are was were left remaining from of for in on at with as well too also just about maybe case later before over home it them has have had got i we he she they me him us wife husband partner mum mom dad mother father son daughter child friend emergency emergencies delay delays bag suitcase handbag luggage pocket").split(" "));
const CONTAINERS = /\b(?:box(?:es)?|packs?|packets?|strips?|blisters?|bottles?|tablets?|pills?|capsules?|doses?|suppl(?:y|ies)|refills?|backups?|buffer|reserves?|leftovers?|top-up|days?|weeks?|wks?|months?|mths?|left|same|some|few|more|extra|rest|others?)\b/i;
function namesNothing(tail) {
  const said = tail.split(/[,;\n+&.?!]|\b(?:and|plus|to|into)\b/i)[0].toLowerCase().replace(/[’']/g, "").match(/[\p{L}\p{N}-]+/gu) || [];
  return said.length > 0 && CONTAINERS.test(said.join(" ")) && said.every(word => NAMES_NOTHING.has(word) || /^\d+(?:d|wks?|mths?)?$/.test(word));
}

// Split lists outside details in brackets. Keep decimals, quantities and named combinations intact.
export function itemParts(text) {
  const parts = [];
  let start = 0, depth = 0;
  for (const match of protectNames(text).matchAll(/[()\[\]{}]|\b(?:food and drink|cough and cold|ham and cheese|cold and flu|paracetamol and codeine|and|plus)\b|[+&;,\n]/gi)) {
    const { index: at, 0: join } = match;
    if ("([{".includes(join)) { depth++; continue; }
    if (")]}".includes(join)) { depth = Math.max(0, depth - 1); continue; }
    if (depth || join.includes(" ") || (join === "+" && !text[at+1]) || (join === "," && /\d/.test(text[at-1]) && /\d/.test(text[at+1]))) continue;
    const tail = text.slice(at + join.length).trim();
    if (join === "," && /^or\b/i.test(tail)) continue;
    if (namesNothing(tail)) continue;
    if (noteOnly(tail.split(/[,;\n+&]|\band\b/i)[0])) continue;
    if (!tail || /^(?:without|no|not|neither)\b/i.test(tail)) continue;
    // "2 in my carry-on and 1 in my bag" counts the same thing twice. It names nothing new.
    if (/^(?:about |another )?(?:[$€£] ?)?(?:\d[\d,. ]*|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|another|a second)(?: ?(?:k|thousand|grand|hundred))? ?(?:more |days? |days’ )?(?:in|inside|with|for|on|at)\b/i.test(tail)) continue;
    // "plus a few extra days", "and some spare tablets", "plus 2 wks extra": more of the same, however it is counted.
    if (/^(?:(?:about|around|maybe|perhaps|another|a|an|the|some|any|few|couple|of|further|several|many|one|two|three|four|five|six|seven|eight|nine|ten|\d+) )*(?:(?:spare|extra|more|additional|other|leftover) )*(?:days?|wks?|weeks?|fortnights?|mths?|months?|yrs?|years?)\b/i.test(tail)) continue;
    if (/^(?:(?:about|maybe|another|a|an|the|some|few|couple|of|several|\d+|one|two|three|four|five) )*(?:spare|extra|more|additional|leftover)\b(?: (?:tablets?|pills?|capsules?|packs?|packets?|box(?:es)?|bottles?|cartons?|cans?|ones?|doses?|strips?|cigarettes?|cash|money))?(?! (?:of|\p{L}))/iu.test(tail) || /^(?:(?:another|a|some|few|couple|of|several) )+(?:spare|extra|more|additional|leftover) (?:tablets?|pills?|capsules?|packs?|packets?|box(?:es)?|bottles?|cartons?|cans?|doses?|strips?)\b/i.test(tail)) continue;
    // "and some extra to Switzerland", "and a bit more", "and another box".
    if (/^(?:(?:about|maybe|perhaps|possibly|just|spare|extra|more|additional|another|a|an|the|my|some|any|few|bit|little|couple|lot|of|several|\d+|one|two|three|four|five) )*(?:spares?|extras?|more|additional|leftovers?|reserves?|box(?:es)?|packs?|packets?|strips?|doses?|tablets?|pills?|capsules?)(?=$|[.?!]| (?:in|for|with|to|into|at|on|just|as|if|too|from|left)\b)/i.test(tail)) continue;
    // "plus a few for emergencies", "and some for my wife", "plus a backup", "plus a blister pack", "plus 2wks".
    if (/^(?:(?:about|maybe|perhaps|just|another|a|an|the|my|spare|extra|small|little|emergency) )*(?:few|some|couple|bit|little|buffer|backups?|back-up|reserves?|top-up|(?:blister|emergency) (?:packs?|strips?|supply)|blisters?|supply)(?=$|[.?!]| (?:in|for|with|to|into|at|on|just|as|if|too|from|left)\b)/i.test(tail) || /^(?:about |another |maybe |an extra )*\d+ ?(?:d|days?|wks?|weeks?|mths?|months?)\b/i.test(tail)) continue;
    // "plus 20 days just in case" and "and a month in my suitcase" say more about the thing before them.
    if (/^(?:about |another |a further )?(?:\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten|fourteen|fifteen|twenty|thirty)[- ](?:more |extra )?(?:days?|weeks?|fortnights?|months?|years?)\b/i.test(tail)) continue;
    if (/^(?:a|an|one|my|another)? ?(?:spares?|more|extra)(?: (?:one|bottle|packs?|packets?|box|carton|can))?(?=$|[.?!]| (?:in|for|with|to|into|at|on)\b)/i.test(tail)) continue;
    if (/^(?:copy of|another \d+[- ](?:day|week|month)|\d+ spares?\b)/i.test(tail)) continue;
    if (join === "," && /^(?:the .+ ones?|and|in|for|to|from|via|with|only|it|is|i|can|worth|original|prescribed|each|still|must|doctor|was|maybe|copy of|[\d.]+\s*(?:ml|g|kg|bottles?|jars?|tabs?|sheets?|days?|weeks?|months?))\b/i.test(tail)) continue;
    const part = text.slice(start, at).trim();
    if (!parts.length && /^\d+(?:[.,]\d+)?$/.test(part)) continue;
    if (part) parts.push(part);
    start = at + join.length;
  }
  // After a supply of medicine for so many days, a part that names no known thing may be more of that medicine:
  // "plus what's in my pill organiser". It stays with the supply, and the desk asks.
  const kept = [];
  for (const part of [...parts, text.slice(start).trim()].filter(Boolean)) {
    const before = kept.at(-1);
    // "I have a spare strip, plus 30 days of codeine": the strip is codeine too, as far as anyone can tell.
    const opening = before?.replace(/^(?:(?:hi|hello|so|well|i|i['’]?ve|i['’]?m|we|we['’]?ve|have|got|also|can|may|could|take|bring|carry|taking|bringing|carrying|there['’]?s|there is)[ ,]+)+/i, "");
    if (before && (onlyMore(opening) || namesNothing(opening) || (/\b(?:days?|weeks?|months?)['’]?s?(?: (?:worth|supply))? of \p{L}/iu.test(part) && ((!clash(before) && !category(before)) || /\b(?:(?:some|few|more|others?)(?= (?:in|at|from|left|with|on|already)\b|$)|pills?|tablets?|capsules?|strips?|organi[sz]er)\b/i.test(opening)))) && LASTS.test(part) && category(part) === KINDS[1]) { kept[kept.length - 1] = `${before} plus ${part}`; continue; }
    if (before && LASTS.test(before) && category(before) === KINDS[1] && (/\b(?:pill|tablet|medicine) ?(?:box|case|organi[sz]er|tin|bag|pot)\b/i.test(part) || onlyMore(part) || (!clash(part) && !category(part)))) kept[kept.length - 1] = `${before} plus ${part}`;
    else kept.push(part);
  }
  return kept;
}
// "The old prescription's tablets" are medicine, but no other medicine by name.
const onlyMore = (part) => {
  const said = part.split(/\b(?:to|into)\b/i)[0].toLowerCase().replace(/[’']s?\b/g, "").match(/[\p{L}\p{N}-]+/gu) || [];
  return said.length > 0 && said.every(word => NAMES_NOTHING.has(word) || /^(?:prescriptions?|medicines?|medications?|meds|painkillers?|tabs|caps)$/.test(word));
};
const LASTS = /\b(?:\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten|fourteen|fifteen|twenty|thirty)[- ]?(?:days?|d|wks?|weeks?|fortnights?|mths?|months?)\b/i;

const food = new Set(["fruit","meat","cheese","eggs","fish","snacks","alcohol","flowers","seeds"].flatMap(id => [one(id), ...SAME[id]]).concat(ANY_MEAT, "butter", "cream", "honey", "jam", "coffee", "tea", "juice", "water", "sugar", "rice", "bread", "food", "milk", "chocolate", "salt", "pepper", "oil", "soup", "sauce"));
// Only menu routing is shared across countries. These terms never become aliases
// for a restricted substance, a specific meat, a spare battery or a power bank.
for (const name of "goat goose plant rapeseed soybean flax linseed emmentaler gruyere sbrinz bergkase appenzell edam tilsit kashkaval jarlsberg pecorino provolone maasdam asiago caciocavallo montasio ragusano danbo fontina havarti taleggio kefalograviera kasseri".split(" ")) food.add(name);
const tools = "chisel drill screwdriver hammer plier wrench spanner crowbar blowtorch corkscrew scissor tweezer clipper".split(" ");
const tobacco = [...SAME.cigarettes, ...SAME.vape, "vape", "cigarillo"];
const valuables = ["cash", "coin", "gold", "bullion", "nugget", "banknote"];
const electronics = ["laptop", "battery", "drone", ...SAME.drone];
const fuels = "fuel petrol diesel biodiesel bioethanol lpg biogas kerosene".split(" ");
const content = new Set([...fuels, ...food, ...tools, ...tobacco, ...valuables, ...electronics, "perfume", "shampoo", "liquid", "gel", "medicine", "pill", "tablet", "lighter"]);
const words = text => (text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").match(/[\p{L}\p{N}]+/gu) || []).map(one);

const named = new Set(names.map(name => words(name).join(" ")));
const longest = Math.max(...[...named].map(name => name.split(" ").length));
const form = /^(?:tab|cap|med|pill|tablet|capsule|medicine|medication|painkiller|mg|mcg|ml|brand|rx|prescribed|prescription|packaged|sealed|stored|refrigerated|kept)$/;

// Only protect the actual phrase. An accessory after it still changes the head.
function recognised(tokens, end) {
  for (let start = Math.max(0, end - longest); start < end; start++) {
    if (named.has(tokens.slice(start, end).join(" "))) return start;
  }
  return -1;
}

// A contents word modifying an unfamiliar noun is insufficient evidence.
// Keep quantities, travel context and known descriptions of the contents.
export function clash(text) {
  const tokens = words(protectNames(text).replace(/[,;!?+&()[\]{}]/g, " and "));
  if (!tokens.some(word => content.has(word) || medicines.has(word) || named.has(word))) return false;
  // Cases, prints and other accessories do not inherit their contents' rules.
  if (/\b(?:cases?|covers?|holders?|pouches?|sleeves?|labels?|posters?|stickers?|replicas?|keyrings?|organisers?|organizers?)\s+for\b/i.test(text)) return true;
  const protectedWords = new Set();
  for (let end = tokens.length; end > 0; end--) {
    if (/^(?:case|cover|holder|pouch|sleeve|label|poster|sticker|keyring|organiser|organizer|costume|replica)$/.test(tokens[end]) && recognised(tokens, end) >= 0) return true;
    if (end < tokens.length && !form.test(tokens[end]) && !form.test(tokens[end+1]) && !/^(?:\d|and$|for$|with$|in$|from$|to$|into$|via$|by$|on$)/.test(tokens[end])) continue;
    const start = recognised(tokens, end);
    if (start >= 0) for (let i = start; i < end; i++) protectedWords.add(i);
  }
  // The head may also precede the contents or decoration.
  const container = /\b(?:bottles?|flasks?|jars?|jugs?|mugs?|holders?|cases?|containers?|boxes|box|bags?|pouches?|cutters?|graters?|peelers?|slicers?)\s+for\b/i.exec(text);
  if (container && !words(text.slice(0, container.index)).some(word => content.has(word)) && words(text.slice(container.index + container[0].length)).some(word => content.has(word) && !form.test(word))) return true;
  if (/\b(?:shirts?|clothes|jackets?|hats?|socks?|scarves|dress(?:es)?|shoes?|stickers?|prints?|pictures?)\s+(?:of|with|showing|featuring)\b/i.test(text)) return true;
  if (tokens.some((word, i) => !protectedWords.has(i) && /^(?:toy|pretend|replica|imitation|plush|stuffed|printed|shaped|patterned|scented|empty|costume|novelty|model|fake)$/.test(word))) return true;
  return tokens.some((w, i) => {
    if (protectedWords.has(i) || (form.test(w) && protectedWords.size && i < Math.min(...protectedWords))) return false;
    const next = tokens[i + 1];
    if (form.test(next) && (medicines.has(w) || form.test(w))) return false;
    if (medicines.has(w) && /^(?:cold|flu|allergy|pain|sleeping)$/.test(next) && /^(?:tablet|medicine|pill|capsule)$/.test(tokens[i+2])) return false;
    if ((w === "liquid" || w === "medicine") && (medicines.has(next) || /^(?:antibiotic|cream|medicine|medication|paracetamol|gel|soap)$/.test(next))) return false;
    if ((!content.has(w) && !medicines.has(w)) || !next || /^\d/.test(next)) return false;
    if (/^(?:has|have|contain|allowed|arriving|travelling|traveling|flying|going|transit|transiting|layover|stopover|connecting|changing|not|lol|fine|okay|ok|in|on|to|from|into|by|at|for|of|through|via|with|without|and|or|but|that|which|a|an|i|it|my|can|is|are|do|does|will|only|each|per|worth|about|as|please|pl|out|over|under|bought|made|weighing|packed|checked|carry|hand|cabin|supply|x\d*)$/.test(next)) return false;
    if (next === "bottle") return tokens[i-1] === "hot" || !/\b(?:refill|filled|full|contains?|\d+\s*(?:ml|liters?|litres?|l))\b/i.test(text);
    if (/^(?:jar|pack|packet|tin|tube|pouch|carton|canister|box|bag)$/.test(next)) return !/\d/.test(text);
    if (w === "water" && next === "filter") return false;
    if (w === "gold" && valuables.includes(next)) return false;
    if ((next === "lighter" && w === "cigarette") || (w === "lighter" && next === "fuel")) return false;
    if (food.has(w) && food.has(next)) return false;
    if (w === "rice" && next === "cooker") return false;
    if (w === "laptop" && next === "charger") return false;

    if (/^(?:syringe|gummy|injection|mg|mcg|curry|dumpling|spread|powder|concentrate|based|free|product|paste|noodle|cake|sandwich|chocolate|sauce|jam|jerky|pen|patch|gum|bank|paper|bar|liquid|juice|syrup|spray|day|mini|minis|device|stick|seed|tablet|capsule|pill)$/.test(next)) return (food.has(w) && /^(tablet|capsule|pill|pen|patch|bank|paper|device|stick)$/.test(next));
    return true;
  });
}

function subject(text) {
  return text.replace(/\([^()]*\)|\[[^\]]*\]/g, " ").split(/[,;]|\s+(?:to|into|from|via|in|through|on|for|with)\s+/i)[0].replace(/\s+\d+(?:[.,]\d+)?\s*(?:ml|cl|mg|kg|g|oz|l|pieces?)?\s*$/i, "").trim();
}

const vocabulary = new Map();
for (const [title, index, list] of classes) {
  for (const name of list.split("|")) {
    const key = words(name).join(" ");
    if (!vocabulary.has(key)) vocabulary.set(key, { title, kind: KINDS[index] });
  }
}

// Match the head, longest first. Never pass these words to a rule matcher.
export function classOf(text) {
  const tokens = words(subject(text));
  for (let size = Math.min(4, tokens.length); size; size--) {
    const group = vocabulary.get(tokens.slice(-size).join(" "));
    if (group) return group;
  }
}

// Reuse whole classes from the desk vocabulary even where a desk has no specific rule.
export function category(text) {
  const tokens = words(subject(text));
  const last = tokens.at(-1);
  if (last === "lighter" || fuels.includes(last)) return KINDS[6];
  if (medicineQuestion(text) || tokens.some(word => medicines.has(word)) || /^(?:tab|cap|med|capsule|pill|inhaler|suppository|ointment)$/.test(last) || last === "tablet" && tokens.some(word => !/^(?:a|an|tablet|my|some|the|bring|take|can|i|carry|pack|\d+)$/.test(word))) return KINDS[1];
  if (food.has(last) && !SAME.alcohol.includes(last) && !["water", "oil", "cream", "sauce", "juice", "jam"].includes(last)) return KINDS[0];
  if (tobacco.includes(last)) return KINDS[4];
  if (tools.includes(last) || /\b(?:nail files?|drill bits?)$/i.test(text)) return KINDS[5];
  if (valuables.includes(last)) return KINDS[6];
  if (electronics.includes(last) || /\b(?:mobile phones?|mp3 players?|tablet devices?)$/i.test(text)) return KINDS[3];
  return classOf(text)?.kind || "";
}

// Adapted Medicines A to Z index, OGL v3.0, see NOTICE. Each row stores a
// common ending followed by the stems observed with it. Match reconstructed
// whole names only. A made-up word with a familiar suffix is still unknown.
const medicines = new Set(`
triptyline ami nor
ithromycin az clar
ocobalamin cyan hydrox
agliflozin dap emp
italopram c esc
meprazole eso o
lodipine am fe
vastatin ator pra rosu sim
peridone dom ris
oprazole lans pant
agliptin lin sit
aglutide lir sem
salazine me sulfa
icillin amox phenoxymethylpen
trozole anas le
oprolol bis met
esartan cand irb
imazole carb clotr
cycline doxy lyme
oxetine dul flu par
oprost bimat latan
rizine ceti cinna
azepam clon di lor
odeine c dihydroc
oxaban ed rivar
dipine lercani nife
ramide lope metoclop
sartan lo val
dazole meben metroni
zapine mirta olan
stine acriva betahi
azole aripipr flucon
nolol ate propra
azide bendroflumethi glicl
amine benzyd chlorphen diphenhydr thi
amide brinzol indap
idine chlorhex clon ranit
adine fexofen lorat
opril lisin perind
odone oxyc traz
azine prochlorper prometh
rine azathiop mebeve pseudoephed
pine carbamaze quetia
acin ciproflox solifen
sone clobeta hydrocorti
osin doxaz tamsul
pril enala rami
xine levothyro venlafa
line sertra varenic
afil silden tadal
lone tibo zopic
tin aloglip gabapen nysta
rin aspi warfa
ide bumetan finaster furosem tirzepat
ine carbociste colchic cycliz hydroxychloroqu lamotrig memant morph terbinaf tolterod
lol carvedi sota
xin cefale digo
ole dipyridam ropinir
ate docus methotrex methylphenid topiram
one epleren methad spironolact
lin flucloxacil insu pregaba
oin isotretin nitrofurant
nin melato oxybuty
`.trim().split("\n").flatMap(row => {
  const [ending, ...stems] = row.split(" ");
  return stems.map(stem => stem + ending);
}));

// These are cues for a follow-up only. Never assign a drug or a dose by suffix.
// Require a stem (April, statin and codone alone do not qualify) and a whole name.
const drugName = /^[a-z]{2,}(?:xaban|pril|statin|sartan|olol|prazole|cillin|mycin|azepam|codone|dipine|gliptin|gliflozin|glutide|cycline|oxacin|zepam|zolam)$/i;
export function medicineQuestion(text) {
  const subjectWords = words(subject(text));
  const last = subjectWords.at(-1);
  if (/^(?:case|bottle|holder|organiser|organizer|box|poster|cover|sticker|costume|label)$/.test(last)) return "";
  if (/\b(?:blood[ -]thinners?|(?:water|heart|blood[ -]pressure|bp)[ -](?:pills?|tablets?|meds?|medicines?|medication))\b/i.test(text))
    return "What active ingredient is printed on the medicine packet?";
  if (subjectWords.some(word => medicines.has(word) || drugName.test(word)))
    return "How many days’ supply of this medicine are you carrying, and is it for your own use?";
  return "";
}

const shortNames = ["Food", "Medicine", "Liquid", "Battery", "", "", "Something else"];
export function kindsFor(text, ids, airport) {
  const has = (...items) => items.some(id => ids.includes(id));
  const available = [
    has("food","home-made-food","meat","fruit","snacks","cheese","eggs","fish","sandwich","jerky","pork","cereals","baby-formula"),
    has("prescription-medicine","codeine","paracetamol","cold-medicine","painkillers","adhd-medicine"),
    !inHold(text) && Boolean(departure(text, LINKS) || LINKS.some(link => link.code === airport)),
    has("spare-batteries","power-bank"), false, false, true,
  ];
  return KINDS.filter((_, i) => available[i]);
}

export function followUp(kind, text) {
  if (kind === KINDS[0]) return "What food is it, what does it contain and where was it made?";
  if (kind === KINDS[1]) return medicineQuestion(text) || "What active ingredient is printed on the medicine packet?";
  if (kind === KINDS[2] && !inHold(text)) return "How many ml does each container hold, and which airport are you leaving from?";
  if (kind === KINDS[3]) return "Is it a spare battery, a power bank or fitted in a device, and what is its Wh rating?";
  return "";
}

// Rebuild every link from local data. A choice can ask for more detail,
// but cannot turn an unfamiliar name into a confirmed rule.
export function showRoutes(parent, routes, desk) {
  if (!routes.length) return;
  const { customs, ids, airport } = desk;
  const link = (href, textContent) => Object.assign(document.createElement("a"), { href, textContent, referrerPolicy: "no-referrer" });
  const button = (textContent, onclick) => Object.assign(document.createElement("button"), { type: "button", textContent, onclick });
  const block = document.createElement("span");
  block.className = "no-rule";
  const unknown = routes.filter(route => !route.kind);
  if (unknown.length) block.append(noRule(unknown.map(route => route.text)), " ", link(customs, "Check customs"));
  for (const { text, kind } of routes) {
    const name = itemLabel(text);
    const row = document.createElement("span");
    row.setAttribute("aria-live", "polite");
    const choose = () => {
      row.replaceChildren(routes.length > 1 || kind ? name + " · " : "", QUESTION + " ");
      for (const value of kindsFor(text, ids, airport)) {
        const label = shortNames[KINDS.indexOf(value)];
        row.append(button(label, () => { answer(value); row.querySelector?.("button")?.focus(); }), " ");
      }
    };
    const answer = value => {
      const route = referral(text, value, customs, airport);
      const prompt = followUp(value, text);
      row.replaceChildren(name + " · " + route.title + ". ", prompt || (kind ? "" : "Check the customs link above."), " ");
      if (kind || route.url !== customs) row.append(link(route.url, route.label), " ");
      if (route.security) row.append(link(route.security.url, route.security.label));
      row.append(button("Change", () => { choose(); row.querySelector?.("button")?.focus(); }));
    };
    if (kind) answer(kind);
    else {
      choose();
      if (handSize(text) && !clash(text) && !liquid.test(text)) row.append(" ", nextQuestion(text));
    }
    block.append(row);
  }
  parent.append(block);
}
