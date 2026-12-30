// Does a traveller go through passport control? That decides which rule counts, not the airport:
// changing planes can still lead through it. A wrong "no" could cost somebody their medicine, so
// "transit" needs plain words and nothing in the sentence that points the other way. Whatever
// could be read two ways is "unsure" and is asked back.
const NAMES = "(?:passport (?:controls?|checks?|desks?|inspections?|gates?|counters?|queues?|lines?)|e ?gates?|immigration|border (?:controls?|checks?))";
const CONTROL = new RegExp(`(?<= )${NAMES}(?= )`, "g");
const OUTSIDE = /(?<= )(?:leave|leaving|exit|exiting) (?:the )?(?:airport|terminal)(?= )/g;
const INSIDE = / only in the airport | (stay|staying|stays|remain|remaining|wait|waiting) (in|inside) the (?:airport|terminal) | inside the (?:airport|terminal) | transit | transiting | chang(?:e|ing) planes | airside /;
const INSIDES = / only in the airport | (?:stay|stays|staying|remain|remaining|wait|waiting) (?:(?:in|inside) (?:the )?(?:airport|terminal|transit area|transit zone|transit)|airside)(?: (?:the whole|the entire|all the|all of the) time)?(?: for (?:about |around )?(?:\d+|two|three|four|five|six|seven|eight|nine|ten) (?:hours?|hrs?|h|minutes?|mins?))? | inside the (?:airport|terminal) | (?:in )?transit(?:ing)? | chang(?:e|ing) planes | airside(?: (?:the whole|the entire|all the) time)?(?: for (?:about |around )?(?:\d+|two|three|four|five|six|seven|eight|nine|ten) (?:hours?|hrs?|h|minutes?|mins?))? /g;
/** Fine for somebody who says that they stay inside. */
const HOTEL = / (?:(?:sleep|sleeping|stay|staying|night|nap) )?(?:(?:at|in) )?(?:the |a )?transit hotel(?: (?:in|inside|at) (?:the )?(?:airport|terminal))?(?= )/g;
const FILL = "(?:(?:have|need|be|just|only|to|really|better|actually|still) )*";
/** "Do I need to stay airside?" asks about staying. It does not say that somebody will. */
const ASKED_STAY = new RegExp(` (?:do|does|must|should|shall|can|could|may|would|will) (?:i|we) ${FILL}(?:stay|remain|wait|airside|inside|in the (?:airport|terminal)|in transit) `);
/** "Do I need to clear immigration?" does not say that somebody will either. "Can I" goes with a plan, so it stays a crossing. */
const ASKED_CROSS = new RegExp(` (?:do|does|must|should|shall|would|will) (?:i|we) ${FILL}(?:(?:go|get|pass|clear|cross|do) )(?:through |past )?(?:the )?${NAMES} `);
/** Short names of a desk's own country. */
const ALSO = { uk: "kingdom", england: "kingdom", scotland: "kingdom", wales: "kingdom", us: "states", usa: "states", uae: "emirates", korea: "korea" };
const foreign = (word, here) => COUNTRY.has(word) && !EMPTY.has(word) && !here.split(" ").includes(word) && !here.split(" ").includes(ALSO[word]);
/** "To Japan" is only where the trip ends. */
const ENDS = / (?:to|from|for|of) (?:the )?\S+(?= )/g;
const abroad = (words, here) => words.replace(ENDS, " ").trim().split(" ").some((word) => foreign(word, here));
const CROSSED_THERE = [new RegExp(` (?:${NAMES}|(?:leave|leaving|exit|exiting) (?:the )?(?:airport|terminal)) (?:only |just )?(?:in|at|of) (?:the )?(\\S+) `), new RegExp(` (\\S+) ${NAMES} `)];
/** "Transiting Japan" and "clearing immigration in Australia" are about another desk's country, so this desk does not count them. A crossing counts unless it names that country itself. */
const stayThere = (words, here) => { const [, place] = / (?:airside|transit|transiting|airport|terminal|planes) (?:in |at )?(?:the )?(\S+) /.exec(words) || []; return foreign(place || "", here); };
/** "I clear immigration in Japan and in Singapore" */
const bothSides = (words, here) => Boolean(here) && new RegExp(` ${NAMES} .*(?:and|plus|then|or) (?:also )?(?:in|at) (?:the )?${here} `).test(words) && abroad(words, here);
const ours = (whole, here) => whole.split(/([.?!;,\n]+|\b(?:and|then|but)\b)/i).map((part) => {
  const words = spaced(part);
  // "Staying in Japan on my flight to Singapore" names Singapore only as the end of the trip.
  if ((words.replace(ENDS, " ").includes(` ${here} `) && !stayThere(words, here)) || !abroad(words, here) || [...words.matchAll(CONTROL)].length > 1) return part;
  if (words.search(CONTROL) >= 0 || words.search(OUTSIDE) >= 0) return CROSSED_THERE.some((there) => foreign(there.exec(words)?.[1] || "", here)) ? " " : part;
  return INSIDE.test(words) || STOP.test(words) ? " " : part;
}).join("");
/** "Is my connection airside?" and "is passport control required?" ask about the trip. Only a question about a thing goes with a plan. */
const ASKS = /^ (?:(?:and|but|so|ok|also|or) )*(?:(?:is|are|do|does|did|will|would|should|shall|must|can|could|may|might|am|is it|what|when|where|which|how|if|whether) (?!be |not |only |just |stay |staying |remain |leave |have |going |changing |transiting ))/;
const names = (words, known) => words.trim().split(" ").some((word) => known(word) && !EMPTY.has(word) && !(known.here || "").split(" ").includes(word));
/** "My luggage stays airside" and "I need airside permission" say nothing about where the traveller goes. Next to a stay, only these words are plain. */
const PLAIN_STAY = new Set("i we am are m re ll will be is it this just only simply the a an my our in on at from through via to and also but so for with while during there here whole entire time all have has ve got going then flight layover stopover connection hours hour hrs hr h minutes minute mins min about around short long quick yes no not transit airport".split(" "));
const WISH = / (?:need|needs|want|wants|hope|hoping|try|trying|like|prefer|should) (?:to )?(?:avoid|avoiding|skip|bypass|stay|remain|wait|be|not) /;
const BAGS_ONLY = / (?:my|our) (?!(?:whole|entire|airport|terminal|transit) )(?:\S+ ){1,2}?airside /;
const ABOUT_ELSE = / (?:my|our|the|his|her|their) (?!(?:whole|entire|airport|terminal|transit|layover|stopover|time) )(?:\S+ ){1,2}?(?:is|are|stay|stays|staying|remain|remains|will|in transit|transits?) /;
/** Another language puts the stay in the middle of "can I bring". */
const CARRY = / (?:can|could|may) (?:i|we) (?:bring|take|carry|pack) /;
const vagueStay = (whole, known) => String(whole).split(/[.?!;,\n]+/).map(spaced).some((words) => INSIDE.test(words) && !CARRY.test(words) && !names(words, known) && (ABOUT_ELSE.test(words) || BAGS_ONLY.test(words) || words.replace(PLAINLY_NOT, " ").replace(HOTEL, " ").replace(INSIDES, " ").replace(ENDS, " ").trim().split(" ").some((word) => word && EMPTY.has(word) && !PLAIN_STAY.has(word))));
/** "Passport control required?" */
const asksCrossing = (whole, known) => (String(whole).match(/[^.?!;,\n]+\?/g) || []).map(spaced).some((words) => (words.search(CONTROL) >= 0 || words.search(OUTSIDE) >= 0) && !names(words, known));
/** A stay and a crossing in one message: only "I will go through immigration" counts as a crossing. A past trip, another country's desk or an authority is asked back. */
const CROSSES = new RegExp(` (?:i|we|and|then|but) (?:(?:am|are|m|re|will|ll|have|need|must|be|to|also|then|going|plan|want|still|do) )*(?:go|going|pass|passing|get|clear|clearing|cross|crossing|do|doing) (?:(?:through|past|thru) )?(?:the )?${NAMES} `);
/** "Singapore for 4 days" is a trip, "codeine for 4 days" is an amount. */
const DAYS = "(?:\\d+|a|one|two|three|four|five|six|seven|few|couple of) (?:days?|nights?|weeks?|months?)";
const staysDays = (words, here) => Boolean(here) && new RegExp(` ${here} (?:for )?(?:about |around )?${DAYS} | ${DAYS} (?:in|at|around) (?:the )?${here} `).test(words);
const asksTrip = (whole, known) => asksCrossing(whole, known) || vagueStay(whole, known) || String(whole).split(/[.?!;,\n]+/).map(spaced).some((words) => ASKS.test(words) && !CARRY.test(words) && (INSIDE.test(words) || STOP.test(words) || words.search(CONTROL) >= 0 || words.search(OUTSIDE) >= 0) && !names(words, known));
/** A stay or a crossing in another country says nothing about this one, so a supplied visit does not settle it. */
export const aboutElsewhere = (whole, here) => Boolean(here) && ours(String(whole), here) !== String(whole);
const STOP = / (?:layover|stopover|stop over|connection|connecting|transfer|transferring|change planes|change flights|changing flights) /;
const GOING_IN = / (enter|entering|into|visit|visiting) | (bring|take|carry|fly|flying|travel|travelling|go|going) (.* )?to /;
/** The few ways to say it that leave nothing open. They are taken out before the rest is read. */
const NEVER = "(?:not|never|without|won t|don t)(?: (?:going|planning|intending|hoping) to)?";
const PLAINLY_NOT = new RegExp(` (?:(?:i|we) )?(?:(?:am|are|will|do|m|re|ll) )?(?:${NEVER} (?:(?:going|go|passing|pass|have to go|need to go|clear|clearing|cross|crossing) )?(?:through |past )?(?:the )?${NAMES}|(?:stay|staying|remain|remaining) before (?:the )?${NAMES}|${NEVER} (?:leave|leaving|exit|exiting) (?:the )?(?:airport|terminal)|${NEVER} (?:enter|entering) (?:the )?country|(?:skip|skipping|avoid|avoiding|bypass|bypassing) (?:the )?${NAMES})(?: (?:the whole|the entire|all the) time)?(?= )`, "g");
/** People leave out the apostrophe and shorten words. */
const SHORT = [[/ (won|don|doesn|didn|isn|aren|can|needn|wouldn|shouldn)t(?= )/g, " $1 t"], [/ im(?= )/g, " i m"], [/ were not(?= (?:leaving|going|staying|entering))/g, " we re not"], [/ gonna(?= )/g, " going to"], [/ thru(?= )/g, " through"], [/ (?:long|short|quick|hours?|hrs?|h|minutes?|mins?)(?= (?:layover|stopover|connection|transit) )/g, ""]];
/** "Not going into the city" is not a yes to going in, and it does not say that nobody crosses the line. */
const NOT_IN = / (?:not|no|never|without|(?:won|don) t) (?:\S+ ){0,3}?(?:enter|entering|into|visit|visiting) /;
const NOT = "not|no|never|without|cannot|(?:won|don|doesn|didn|isn|aren|can|needn|wouldn|shouldn) t";
const PERHAPS = "sure|unsure|know|if|whether|maybe|might|may|perhaps|possibly|probably|think|could|or|unless|until|except|but|then|later|after|afterwards|avoid|avoiding|before";
const DOUBT = new RegExp(` (?:${NOT}|${PERHAPS}) `);
const TURN = new RegExp(` (?:${PERHAPS}) `);
/** What can lead out of the airport on a stop, or says that somebody goes in. */
const ELSEWHERE = / (?:collect|collecting|pick up|picking up|pick|re check|re checking|recheck|rechecking|check in|checking in|checked in|self transfer|enter|entering|entry|visa|customs|landside|arrive|arriving|arrival|arrivals|stamped|claim|claiming|cross|crossing|border|downtown|home|live|airports|outdoors|hotel|hostel|motel|airbnb|guesthouse|guest house|apartment|flat|villa|resort|city|town|overnight|nights?|dinner|lunch|friends|shopping|museum|sightseeing|landside|(?:baggage|luggage|bags?|suitcases?) (?:re ?claim|claim|collection|collect|pick up|pickup|belt|carousel|hall)|out|outside) | (?:separate|two|2|different) (?:separate |different )?(?:tickets?|bookings?) /;

/** Every word around one line that can be crossed is plain, or it is open. "" when the line is not named. */
function crossing(text, line) {
  const said = [...text.matchAll(line)].map(({ 0: name, index }) => {
    const before = ` ${text.slice(0, index).trim().split(" ").slice(-8).join(" ")} `;
    const after = `${text.slice(index + name.length).split(" ").slice(0, 5).join(" ")} `;
    return / (?:cleared|passed|went|crossed|spoke|talked|wrote|asked|exempt|(?:bags?|luggage|baggage|suitcases?)) (?:\S+ ){0,2}$/.test(before) || DOUBT.test(before.replace(/ (?:but|then|after) /g, " ")) || /^(?:is|are|was) | (?:not|no|never|isn t|unnecessary|waived|skipped|required|needed|told|says|if|unless|until|when|optional|maybe|or) /.test(after.replace(/ (?:but|and|then) .*$/, " ")) ? "open" : "yes";
  });
  return said.includes("open") ? "open" : said[0] || "";
}

/** "To Australia via Singapore": the trip ends in another country, and the stop is open. */
const onward = (words, here) => [...words.matchAll(/ to (?:the )?(\S+)(?= )/g)].some(([, word]) => foreign(word, here)) && !words.includes(` to ${here} `) && !words.includes(` to the ${here} `);
/** "I clear immigration in Sydney": a place this desk does not know is not taken for its own. */
const crossedElsewhere = (words, known) => [...words.matchAll(new RegExp(` ${NAMES} (?:in|at) (?:the )?(\\S+)(?= )`, "g"))].some(([, word]) => !known(word) && !/^(?:airport|terminal|end|evening|morning|afternoon|night|\d.*)$/.test(word));

/** The words of a text with one space around each, as the patterns here read them. */
export const spaced = (text) => ` ${String(text).toLowerCase().replace(/[^\p{L}\p{N}%]+/gu, " ").replace(/(\d)n\b/g, "$1 nights").replace(/(\d)(?=(?:nights?|days?|weeks?|months?)\b)/g, "$1 ").trim()} `;

const SUPPLY = / (?:for )?(?:a|an|\d+|one|two|three|four|five|six) (?:day|week|month)s? (?:supply|of) /g;
/** Words that say nothing about where somebody goes. "Take" and "bring" stand with the thing that is taken. */
const SIZE = / (?:up to|under|over|at least|more than|\d+ to|less than|about) /g;
const EMPTY = new Set("a an the my our some any few i we am are m re is be it this these that of with in on at from via through by and also only just as for can do does need needs approval permission allowed legal ok okay please thanks hello hi hey what about bring bringing take taking carry carrying have has got pack packing packed flight flying plane during while me myself personal use own prescription prescribed doctor doctors letter box original packet packaging tablet tablets pill pills capsule capsules medicine medication mg ml g wh mah hand cabin bag luggage layover stopover connection connecting zone area airport there will ll way".split(" "));
/** A list names things. As soon as somebody writes a sentence, each of its words has to be understood. */
const SENTENCE = / (?:i|we|he|she|they|my|our|me|am|is|are|was|be|will|ll|must|have|has|had|need|needs|want|get|go|goes|going|do|does|then|but|because|so|when|while|there|to|into|after|before|through|via|past|layover|stopover|connection|transit|transiting|transfer|stay|staying|sleep|sleeping|spend|spending|visit|visiting|meet|meeting) /;
const COUNTRY = (() => {
  const words = new Set("uk us usa uae england scotland wales korea holland".split(" "));
  try {
    const names = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
    const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
    for (const a of letters) for (const b of letters) for (const word of spaced(names.of(a + b) || "").trim().split(" ")) if (word.length > 2) words.add(word);
  } catch { /* No names here: a country is a word like any other, and the desk asks. */ }
  return words;
})();
/** A caller's "Only in the airport" stands only next to words that are all understood: "codeine. Meeting friends" is asked back. */
export const saysMore = (whole, known) => WISH.test(spaced(whole)) || staysDays(spaced(whole), known.here) || asksTrip(whole, known) || strange(spaced(whole).replace(SIZE, " "), known.detail || known);
/** Is there a word left that nobody here understands? :param known: says if a word belongs to a thing or a place. */
const strange = (text, known) => text.replace(SUPPLY, " ").trim().split(" ").some((word) => word && !EMPTY.has(word) && !COUNTRY.has(word) && !/^\d/.test(word) && !known(word));

/**
 * :param known: Says if a word belongs to a thing or a place, so that it says nothing about the trip. Its `detail` does the same for what may stand in brackets, and `here` is the name of the desk's own country.
 * :returns: "enter", "transit", "unsure" when the words leave it open, or "" when they say nothing.
 */
export function visitIn(whole, known = () => false) {
  // The form writes the visit first. What a desk was told about a thing stands in brackets and is not about the trip.
  const [, chosen = "", list = ""] = /^\s*(only in the airport|entering the country)\s*:([\s\S]*)$/i.exec(whole) || [];
  if (/^entering/i.test(chosen)) return "enter";
  if (chosen) {
    const told = [...list.matchAll(/\(([^()]*)\)/g)].map(([, words]) => spaced(words));
    // Brackets hold details of a thing. Any other word in them could be about the trip.
    if (told.some((words) => words.search(CONTROL) >= 0 || strange(words.replace(SIZE, " "), known.detail || known))) return "unsure";
    // A sentence of its own after the list has to be understood: "co-codamol. Dinner with friends".
    if (list.replace(/\([^()]*\)/g, " ").split(/[.!?\n]+/).slice(1).some((part) => strange(spaced(part).replace(SIZE, " "), known.detail || known))) return "unsure";
    if (staysDays(spaced(list), known.here)) return "unsure";
    const things = spaced(list.replace(/\([^()]*\)/g, " "));
    if (crossing(things, CONTROL) || crossing(things, OUTSIDE) || ELSEWHERE.test(things)) return "unsure";
    return SENTENCE.test(things) && strange(things, known) ? "unsure" : "transit";
  }
  let text = SHORT.reduce((words, [from, to]) => words.replace(from, to), spaced(known.here ? ours(String(whole), known.here) : whole)).replace(/ +/g, " ");
  if (ASKED_CROSS.test(text) || WISH.test(text) || bothSides(spaced(whole), known.here) || asksTrip(whole, known)) return "unsure";
  if (known.airport) text = text.replace(new RegExp(` (?:at|in|inside) (?:the )?(?:${known.airport})(?: airport)?(?= )`, "g"), "");
  // "Not entering Singapore" counts at Singapore's own desk only.
  if (known.here) text = text.replace(new RegExp(` (enter|entering) (?:the )?${known.here}(?= )`, "g"), " $1 the country");
  const plainlyNot = text.search(PLAINLY_NOT) >= 0;
  const rest = ` ${text.replace(PLAINLY_NOT, " ").trim().replace(/ +/g, " ")} `;
  const control = crossing(rest, CONTROL), outside = crossing(rest, OUTSIDE);
  if (control === "open" || (outside === "open" && control !== "yes")) return "unsure";
  if (control === "yes" && known.here && crossedElsewhere(rest, known)) return "unsure";
  const crosses = CROSSES.test(rest);
  if (control === "yes" && (plainlyNot || INSIDE.test(rest)) && !crosses) return "unsure";
  if (known.here && staysDays(text, known.here) && (plainlyNot || INSIDE.test(rest)) && !control) return "unsure";
  if (control === "yes" || outside === "yes") return plainlyNot && control !== "yes" ? "unsure" : "enter";
  // A transit hotel can stand on either side of passport control.
  const inside = INSIDE.test(rest.replace(HOTEL, " "));
  if (!plainlyNot && !inside && !(STOP.test(rest) && ELSEWHERE.test(rest))) return NOT_IN.test(rest) || (known.here && onward(rest, known.here)) || / to change (?:flights|planes) /.test(rest) ? "unsure" : GOING_IN.test(rest) ? "enter" : "";
  if (ASKED_STAY.test(text)) return "unsure";
  if (DOUBT.test(rest) || TURN.test(rest) || ELSEWHERE.test(rest.replace(HOTEL, " "))) return "unsure";
  // Plain words are left. "To Singapore" is the end of a trip and "to Australia" is not, and only the desk knows which it is.
  return strange(rest.replace(HOTEL, " ").replace(INSIDES, " ").replace(/ to /g, " "), known) ? "unsure" : "transit";
}

/** Spaces in a pattern also stand for the punctuation somebody typed there. */
const typed = (pattern) => pattern.source.replaceAll(" ", "[\\s'\u2019,.;:!?-]+");
const LEAD = "(?:[\\s'\u2019,.;:!?-]+(?:i|we|am|are|will|be|m|re|ll|only|just|but|and|while|on|with|during|a|an|\\d+(?=[\\s-]*(?:hours?|hrs?|h|layover|stopover|connection)\\b)|long|short|quick|hours?|hrs?|h))*";
const TRIP = new RegExp(`${LEAD}(?:${[PLAINLY_NOT, HOTEL, INSIDES, / (?:layover|stopover|connection|transfer) /].map((one) => `(?:${typed(one)})`).join("|")})(?:[\\s,]*(?:there|only)(?![\\p{L}\\p{N}]))?`, "giu");
/** "Just a layover" and "flight change" leave open if somebody goes out. */
export const onlyStops = (whole) => / (?:flights?|planes?|airports?|terminals?|gates?|layovers?|stopovers?|stop over|stop|stopping|connect|connects|connections?|connecting|transfers?|transferring) /.test(spaced(whole)) && !INSIDE.test(spaced(whole));
/** The things alone, for a message that says plainly that somebody stays inside. */
export function withoutStay(whole) {
  let text = ` ${whole} `.replace(/\b(won|don)t\b/gi, "$1't").replace(/\bgonna\b/gi, "going to").replace(/\bim\b/gi, "I'm");
  for (let before = ""; before !== text;) { before = text; text = text.replace(TRIP, " . "); }
  return text.replace(/(?:\s*[.,;:]\s*)+(?=[?!])/g, "").replace(/([?!])(?:\s*[.,;:])+/g, "$1").replace(/(?:\s*[.,;:]){2,}/g, ".").replace(/^[\s.,;:?!]+|[\s.,;:]+$/g, "").replace(/\s+([.,;:?!])/g, "$1").replace(/\s+/g, " ");
}
