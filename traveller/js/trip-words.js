// Words that describe the trip and not the thing in the bag: "beach holiday", "for my parents",
// "on two separate tickets". They are taken out before the thing is looked up, so they never
// hide a rule. What they say about the route or the packet is given back.

const SEPARATE = [
  /(?:\b(?:i|we)(?:['’]ve| have| booked| am| are|['’]m)? )?(?:\b(?:on|with|using) )?\b(?:(?:two|2) (?:(?:separate|different) )?|separate |different )(?:tickets?|bookings?)\b/gi,
  /\b(?:to )?(?:collect|collecting|pick(?:ing)? up|re-?check(?:ing)?) (?:my |our |the )?(?:bags?|luggage|suitcases?)\b/gi,
];
const SELF_TRANSFER = /\bself[ -]?transfer(?:ring)?(?=\s|$)/gi;
const CITY = /\b(?:(?:want(?:ing)?|plan(?:ning)?|hope|hoping|time) to |will |to )?(?:go(?:ing)? (?:out )?(?:in)?to|visit(?:ing)?|see(?:ing)?|explor(?:e|ing)) (?:the |a )?(?:city|town|centre|center)\b/gi;
const LENGTH = /\b(?:a )?(?:long |short |overnight |\d+[ -]?(?:hours?|hrs?|h) )+(?=(?:layover|stopover|stop|connection|transit)\b)/gi;
const INSIDE = /\b(?:i am |i['’]m |we are |we['’]re )?(?:only )?(?:stay(?:ing)?|remain(?:ing)?) (?:in|inside|at) (?:the )?(?:airport|terminal|transit (?:zone|area))\b/gi;
const PACKET = [
  /\b(?:(?:is|are) )?(?:without|not in|no|out of|lost) (?:the |its |their |my |an? )?(?:original )?(?:box(?:es)?|packag(?:e|es|ing)|packets?|containers?)\b/gi,
  /\b(?:in|inside) (?:an? |my |the )?(?:weekly )?(?:pill|tablet|medicine)[ -]?(?:organi[sz]ers?|box(?:es)?|cases?)\b/gi,
];
const MEDICINE = /\b(?:medicines?|medication|meds?|tablets?|pills?|capsules?|prescription|painkillers?|codeine|ibuprofen|paracetamol|\w+(?:amine|pam|dol))\b/i;
const PEOPLE = "(?:parents|mum|mom|mother|dad|father|family|kids|children|wife|husband|partner|grandparents|grandma|grandad|friends?|sister|brother|relatives)";
const HOLIDAY = /\b(?:(?:for|on|during) )?(?:(?:a|an|my|our|the) )?(?:(?:beach|family|summer|winter|ski|city|short|work|business|school) )+(?:holidays?|vacation|trip|break)\b/gi;

const tidy = (text) => text.replace(/\s+/g, " ").replace(/\s+([,;?.!])/g, "$1").replace(/([,;])(?:\s*[,;])+/g, "$1")
  .replace(/^(?:[\s,;]|and\b|but\b)+|(?:[\s,;]|\band|\bbut)+$/gi, "").trim();

/**
 * :returns: { text, city, separate, inside, unboxed }. `city` means they leave the airport where they change
 * planes, and `separate` that two bookings may make them do so. `inside` means
 * they said they stay in the airport. `unboxed` means the medicine is not in its own packet.
 */
export function tripWords(input) {
  let text = String(input);
  const drop = (pattern, by = " ") => { const before = text; text = text.replace(pattern, by); return text !== before; };
  const separate = [drop(SELF_TRANSFER, "change"), ...SEPARATE.map((pattern) => drop(pattern))].some(Boolean);
  const city = drop(CITY);
  drop(LENGTH);
  const inside = drop(INSIDE);
  const unboxed = MEDICINE.test(text) && PACKET.map((pattern) => drop(pattern)).some(Boolean);
  // "Tablets" in a box can only be medicine here, never a computer.
  if (unboxed) drop(/^\s*(?:(?:my|our|some|the) )?(?:tablets?|pills?|capsules?)\b/i, "medicine");
  drop(HOLIDAY);
  drop(new RegExp(`\\b(?:to|for) (?:my|our) ${PEOPLE}(?: (?:in|to)\\b)`, "gi"), "to");
  drop(new RegExp(`\\bfor (?:my|our) ${PEOPLE}\\b`, "gi"));
  drop(/\bfood (?:gifts?|presents?)\b/gi, "food");
  drop(/^(?:i['’]m |i am |we are |we['’]re )?(?:(?:bringing|taking|carrying) (?:back |home )*|(?:returning|coming|heading|flying|going) (?:back |home )+)/i, "");
  drop(/ (?:back|home)(?= (?:to|from|into|in)\b|[?.!]*$)/gi, "");
  // Nothing was about the trip: keep every character as it was typed.
  return { text: text === String(input) ? text : tidy(text), city, separate, inside, unboxed };
}

/** "Vape Bali" asks about a vape going to Bali. Turkey after a food is the bird. */
export function withTo(text, index) {
  const words = String(text).trim().split(/\s+/);
  for (let at = 1; at < words.length; at += 1) {
    const [thing, place] = [words.slice(0, at), words.slice(at)].map((some) => some.join(" ").toLowerCase().replace(/[?.!]+$/, ""));
    if (place === "turkey" || !index.some(({ kind, names }) => kind === "country" && names.includes(place))) continue;
    if (index.some(({ kind, names }) => kind === "item" && (names.includes(thing) || names.includes(thing.replace(/s$/, ""))))) return `${words.slice(0, at).join(" ")} to ${words.slice(at).join(" ")}`;
  }
  return text;
}
