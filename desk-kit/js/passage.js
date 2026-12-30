// Does a traveller go through passport control? That decides which rule counts, not the airport:
// changing planes can still lead through it. A wrong "no" could cost somebody their medicine, so
// "transit" needs plain words and nothing in the sentence that points the other way. Whatever
// could be read two ways is "unsure" and is asked back.
const NAMES = "(?:passport (?:controls?|checks?|desks?|inspections?|gates?|counters?|queues?|lines?)|e ?gates?|immigration|border (?:controls?|checks?))";
const CONTROL = new RegExp(`(?<= )${NAMES}(?= )`, "g");
const OUTSIDE = /(?<= )(?:leave|leaving|exit|exiting) (?:the )?(?:airport|terminal)(?= )/g;
const INSIDE = / only in the airport | (stay|staying|stays|remain|remaining|wait|waiting) (in|inside) the airport | inside the airport | transit | transiting | changing planes | airside /;
const INSIDES = / only in the airport | (?:stay|staying|remain|remaining|wait|waiting) (?:in|inside) the (?:airport|terminal|transit area|transit zone) | inside the airport | (?:in )?transit(?:ing)? | changing planes | airside /g;
const STOP = / (?:layover|stopover|stop over|connection|connecting|transfer|transferring|change planes|changing flights) /;
const GOING_IN = / (enter|entering|into|visit|visiting) | (bring|take|carry|fly|flying|travel|travelling|go|going) (.* )?to /;
/** The few ways to say it that leave nothing open. They are taken out before the rest is read. */
const PLAINLY_NOT = new RegExp(` (?:(?:i|we) )?(?:(?:am|are|will|do|m|re|ll) )?(?:(?:not|never|without|won t|don t) (?:(?:going|go|passing|pass|have to go|need to go) )?(?:through |past )?(?:the )?${NAMES}|(?:stay|staying|remain|remaining) before (?:the )?${NAMES}|(?:not|never|without|won t|don t) (?:leave|leaving|exit|exiting) (?:the )?(?:airport|terminal))(?= )`, "g");
const NOT = "not|no|never|without|cannot|(?:won|don|doesn|didn|isn|aren|can|needn|wouldn|shouldn) t";
const PERHAPS = "sure|unsure|know|if|whether|maybe|might|may|perhaps|possibly|probably|think|could|or|unless|until|except|but|then|later|after|afterwards|avoid|avoiding|before";
const DOUBT = new RegExp(` (?:${NOT}|${PERHAPS}) `);
const TURN = new RegExp(` (?:${PERHAPS}) `);
/** What can lead out of the airport on a stop, or says that somebody goes in. */
const ELSEWHERE = / (?:collect|collecting|pick up|picking up|pick|re check|re checking|recheck|rechecking|check in|checking in|checked in|self transfer|enter|entering|entry|visa|customs|landside|arrive|arriving|arrival|arrivals|stamped|claim|claiming|cross|crossing|border|downtown|home|live|airports|outdoors|hotel|city|town|overnight|sightseeing|out|outside) | (?:separate|two|2|different) (?:separate |different )?(?:tickets?|bookings?) /;

/** Every word around one line that can be crossed is plain, or it is open. "" when the line is not named. */
function crossing(text, line) {
  const said = [...text.matchAll(line)].map(({ 0: name, index }) => {
    const before = ` ${text.slice(0, index).trim().split(" ").slice(-8).join(" ")} `;
    const after = `${text.slice(index + name.length).split(" ").slice(0, 5).join(" ")} `;
    return DOUBT.test(before.replace(/ (?:but|then|after) /g, " ")) || / (?:not|no|never|isn t|unnecessary|optional|maybe|or) /.test(after.replace(/ (?:but|and|then) .*$/, " ")) ? "open" : "yes";
  });
  return said.includes("open") ? "open" : said[0] || "";
}

/** The words of a text with one space around each, as the patterns here read them. */
export const spaced = (text) => ` ${String(text).toLowerCase().replace(/[^\p{L}\p{N}%]+/gu, " ").trim()} `;

const SUPPLY = / (?:for )?(?:a|an|\d+|one|two|three|four|five|six) (?:day|week|month)s? (?:supply|of) /g;
/** Words that say nothing about where somebody goes. "Take" and "bring" stand with the thing that is taken. */
const SIZE = / (?:up to|under|over|at least|more than|\d+ to|less than|about) /g;
const EMPTY = new Set("a an the my our some any few i we am are m re is be it this these that of with in on at from via through by and also only just as for can do does need needs approval permission allowed legal ok okay please thanks hello hi hey what about bring bringing take taking carry carrying have has got pack packing packed flight flying plane during while me myself personal use own prescription prescribed doctor doctors letter box original packet packaging tablet tablets pill pills capsule capsules medicine medication mg ml g wh mah hand cabin bag luggage layover stopover connection connecting zone area airport short long quick".split(" "));
/** A list names things. As soon as somebody writes a sentence, each of its words has to be understood. */
const SENTENCE = / (?:i|we|he|she|they|my|our|me|am|is|are|was|be|will|ll|must|have|has|had|need|needs|want|get|go|goes|going|do|does|then|but|because|so|when|while|there|to|into|after|before|through|via|past|layover|stopover|connection|transit|transiting|transfer) /;
const COUNTRY = (() => {
  const words = new Set("uk us usa uae england scotland wales korea holland".split(" "));
  try {
    const names = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
    const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
    for (const a of letters) for (const b of letters) for (const word of spaced(names.of(a + b) || "").trim().split(" ")) if (word.length > 2) words.add(word);
  } catch { /* No names here: a country is a word like any other, and the desk asks. */ }
  return words;
})();
/** Is there a word left that nobody here understands? :param known: says if a word belongs to a thing or a place. */
const strange = (text, known) => text.replace(SUPPLY, " ").trim().split(" ").some((word) => word && !EMPTY.has(word) && !COUNTRY.has(word) && !/^\d/.test(word) && !known(word));

/**
 * :param known: Says if a word belongs to a thing or a place, so that it says nothing about the trip. Its `detail` does the same for what may stand in brackets.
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
    const things = spaced(list.replace(/\([^()]*\)/g, " "));
    if (crossing(things, CONTROL) || crossing(things, OUTSIDE) || ELSEWHERE.test(things)) return "unsure";
    return SENTENCE.test(things) && strange(things, known) ? "unsure" : "transit";
  }
  const text = spaced(whole);
  const plainlyNot = text.search(PLAINLY_NOT) >= 0;
  const rest = ` ${text.replace(PLAINLY_NOT, " ").trim().replace(/ +/g, " ")} `;
  const control = crossing(rest, CONTROL), outside = crossing(rest, OUTSIDE);
  if (control === "open" || (outside === "open" && control !== "yes")) return "unsure";
  if (control === "yes" || outside === "yes") return plainlyNot && control !== "yes" ? "unsure" : "enter";
  const inside = INSIDE.test(rest);
  if (!plainlyNot && !inside && !(STOP.test(rest) && ELSEWHERE.test(rest))) return GOING_IN.test(rest) ? "enter" : "";
  if (DOUBT.test(rest) || TURN.test(rest) || ELSEWHERE.test(rest)) return "unsure";
  // Plain words are left. "To Singapore" is the end of a trip and "to Australia" is not, and only the desk knows which it is.
  return strange(rest.replace(INSIDES, " ").replace(/ to /g, " "), known) ? "unsure" : "transit";
}
