// How much of a personal medicine somebody carries, read from the whole message at once.
// A message is often taken apart into the things it names. "20 days of codeine, and some left over" then loses its second half.
import { forSomeoneElse, ownedWith, unreadWords } from "./said.js";

const NUMBER = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fourteen: 14, fifteen: 15, twenty: 20, "twenty-one": 21, "twenty-five": 25, "twenty-eight": 28, thirty: 30, sixty: 60, ninety: 90 };
const COUNT = `(?:\\d+|${Object.keys(NUMBER).sort((a, b) => b.length - a.length).join("|")})`;
const LASTS = new RegExp(`\\b(${COUNT})[ -](?:full |whole )?(days?|weeks?|months?|fortnights?)\\b(?:['’]s?)?`, "gi");
// The length of the stay is not the length of the supply.
const STAY = new RegExp(`\\b(?:stay|staying|visit|visiting|trip|holiday|there|away)(?: is| of| for| lasts)?(?: about)? ${COUNT}[ -](?:days?|weeks?|months?|fortnights?)\\b|\\b(?:in|within|for my) ${COUNT}[ -](?:days?|weeks?|months?)(?: time)?(?= (?:trip|stay|holiday|visit)|$|[,.?!])(?<=\\b(?:in|within) .*)|\\b${COUNT}[ -](?:days?|weeks?|months?|fortnights?)['’]?s? (?:[a-z]+ )?(?:trip|stay|holiday|visit|vacation|break|conference|tour)\\b`, "gi");
// "Over 30 days" is not 30 days.
const ABOVE = new RegExp(`\\b(?:over|above|beyond|exceeds?|exceeding|past|at least|minimum(?: of)?|min|in excess of|upwards of|longer than|greater than|not less than)(?: an?| the)? ${COUNT}[ -]`, "i");
/** Anything that says there is a second supply, or an uncounted one. */
const MORE = /\b(?:more|extras?|additional|additionally|further|left ?-?overs?|left|remaining|remainder|remains|another|loose|uncounted|un-counted|not counted|opened|half-?used|part-?used|spares?|separate|separately|apart|elsewhere|different (?:place|bag|box)|as well|on top|besides|plus|second|secondary|surplus|excess|unspecified|unknown|back-?up|reserves?|stash|(?:and|&) (?:an?|my|the|one|two|half an?|half) (?:\p{L}+ )?(?:strip|box|packet|pack|blister|bottle|supply|sheet|dose|tablet|pill|capsule|bit|half|quarter|third|handful|syrup|jar|tube|vial)s?|old|older|previous|earlier|leftover|mine too|mine as well|also|(?:every|each|per) (?:trip|visit|time|journey))\b|\+|\band (?:some|a few|several|a couple|maybe|perhaps|possibly)\b/iu;
const NOT_MINE = /\bnot (?:actually |really )?(?:my|mine|by me|for me|for myself|my own)\b|\b(?:owned|used|needed) by (?!me\b)|\b(?:intended|meant) for (?!me\b|my (?:own|use|personal|back|pain|trip|stay)\b|personal\b|private\b|use\b|myself\b|\d|(?:an?|the|about|around|one|two|three|four|five|six|seven|ten|fourteen|twenty|thirty)\b)/i;
const GIFT = /\b(?:gifts?|presents?|cards?|flowers|toys?|books?|chocolates?|clothes|cake|something) (?:for|to) (?:my|our|a|the) \p{L}+/giu;

/** "No more than 30 days" is read as the 30 days it allows for. */
const AT_MOST = new RegExp(`\\b(?:(?:no|not) (?:more|longer|greater) than|(?:no|not) (?:over|above|exceeding|beyond)|(?:doesn|does|don|do)(?:['’]t| not) exceed|up to|at most|(?:a )?maximum(?: of)?|max(?: of)?)(?: an?)? (?=${COUNT}[ -](?:full |whole )?(?:days?|weeks?|months?|fortnights?)\\b)`, "gi");
/** "No more than 35 days" may be 20. Above the rule it says nothing. */
export const atMost = (text) => String(text).search(AT_MOST) >= 0;
/** "Up to" in the other languages. */
export const atMostElsewhere = (text) => /(?<!\p{L})(?:hasta|como m[aá]ximo|m[aá]ximo|máximo|a lo sumo|até|no máximo|jusqu['\u2019]?|au maximum|au plus|maximum|bis zu|höchstens|maximal|sampai|hingga|paling (?:b[a]nyak|lama)|maksimal|maksimum|hadi|zaidi|до|не более|не больше|максимум)(?!\p{L})|حتى|كحد اقصى|كحد أقصى|لا يتجاوز|ليس اكثر|तक|ज़्यादा से|अधिकतम|ไม่เกิน|สูงสุด|มากสุด|ถึง|最多|不超过|不超過|至多|以内|以內/iu.test(text);
/** Said around the question and not about the medicine: who said to check, where to look, "nothing extra" at the end. */
const ASIDE = [
  [/^\s*(?:my )?(?:mum|mom|mother|dad|father|wife|husband|partner|friend|sister|brother|son|daughter|boss|colleague|doctor|gp) (?:says|said|thinks|told me|reminded me)(?: that)? (?:i (?:should|must|need to|have to|ought to)|to) (?:check|ask)(?: (?:this|first|with you))?\s*[:,.;-]+\s*/i, ""],
  [/(^|[.?!,;]\s*)(?:(?:can|could|would) you (?:please )?(?:tell|show) me )?(?:where|how) (?:can i|do i|should i|to) (?:find|look|see|check|read)(?: (?:for )?(?:this|that|it|about (?:this|it)))?(?: (?:in|on) (?:the|this) (?:app|site|page|website))?\s*(?:[?.!]|$)/gi, "$1"],
  [/,? (?:and )?(?:nothing (?:extra|more|else)|no (?:more|extras?))(?: (?:than that|with me))?(?=\s*(?:[.?!]|$))/gi, ""],
  // Common slips in the names of medicines. Only spellings that mean nothing else.
  [/\b(?:codiene|codene|codeene|codeinne|codiine|codeiene|coedine|codine)\b/gi, "codeine"], [/\b(?:parac[ei]tam[oa]l|paracetomol|paracetemol|parecetamol|parcetamol|paracetmol)\b/gi, "paracetamol"],
  [/\b(?:ibuprofin|ibuprophen|ibruprofen|ibuprofren|ibprofen)\b/gi, "ibuprofen"], [/\b(?:diazapam|diazipam|diazepan)\b/gi, "diazepam"], [/\b(?:tramadole|tramodol|tramadal)\b/gi, "tramadol"], [/\b(?:ritilin|ritalen|rittalin)\b/gi, "ritalin"], [/\b(?:adderal|aderall|aderal)\b/gi, "adderall"],
  // Small talk before the question: "im so tired, ...", "ok change of plan, ...". It has to end in a stop, so nothing about the medicine goes with it.
  [/^\s*(?:(?:ok(?:ay)?|so|well|right|ugh+|argh+|omg|oh no|oops|lol|haha+|help+|sorry)[\s,.!:]+)*(?:(?:(?:slight |small |quick )?change of plans?|(?:i'?m|i am|im|we'?re) (?:so |really |very |just |a bit |super )?(?:tired|exhausted|knackered|confused|lost|nervous|worried|stressed|excited|bored|hungry|jet ?lagged|at the (?:airport|gate)|in the (?:queue|taxi|lounge))|long day|quick one|silly question|stupid question|dumb question|first time (?:flying|travelling|traveling))\s*[,.!:;?]+\s*)+(?=\S)/iu, ""],
  [/\bZRH\b/gi, "Zurich"], [/\bGVA\b/gi, "Geneva"],
];
/** Typed dashes, dots and hesitations, put plainly. */
export const spoken = (text) => String(text).replace(/(\d+) ?\+ ?-?(days?|weeks?|wks?|months?|mths?)\b/gi, "more than $1 $2").replace(/(\d+) ?(days?|weeks?|wks?|months?|mths?) ?\+(?=\s|$)/gi, "more than $1 $2").replace(/[‐‑‒]/g, "-").replace(/[\u00a0\u202f\u2009]/g, " ").replace(/\bwks?\b\.?/gi, "weeks").replace(/\b(?:mths?|mos)\b\.?/gi, "months").replace(/\s*[–—]\s*|\s-\s/g, ", ").replace(/\s*(?:…|\.{2,})\s*/g, " ")
  .replace(/(?:^|(?<=[\s,:;.]))(?:uh+|(?<!steigen? (?:nur )?)um+|erm*|err+|hmm+)\b[,.]?\s*/gi, "").replace(/\s*,(?:\s*,)+/g, ",").replace(/^[\s,]+/, "").replace(AT_MOST, "").replace(/ {2,}/g, " ").trim()
  .replace(/^[^]*$/, (all) => ASIDE.reduce((now, [from, to]) => now.replace(from, to), all).trim() || all);

const lasting = (text) => [...text.replace(STAY, " trip ").matchAll(LASTS)];

/** :returns: Why a yes about one supply is not safe for this message, or nothing. */
export function moreThanOne(text) {
  const all = spoken(text).replace(/\b(?:and |& )?(?:in |with )?(?:the|its|their|my) original (?:box|pack|packet|packaging|bottle|container)\b/gi, " original packaging ");
  const more = ABOVE.exec(all) || MORE.exec(all);
  if (more) return more[0].trim();
  // "Two 21-day supplies" and "2 x 14 days" are one length, more than once.
  const twice = new RegExp(`\\b(?:two|three|four|five|six|both|couple of|several|pair of|\\d+ ?x|\\d+ (?:times|lots of|packs of|boxes of)|\\d+) (?:x |times |lots of |packs of |boxes of )?(?:(?!days?\\b|weeks?\\b|months?\\b)\\p{L}+ )?\\d+[ -](?:day|week|month)s?\\b|[ -](?:day|week|month)s?['’]? (?:\\p{L}+ )?(?:supplies|packs|boxes|courses|lots)\\b`, "iu").exec(all.replace(/\b(?:a|an) (?=\d)/gi, ""));
  if (twice) return twice[0];
  if (lasting(all).length > 1) return lasting(all)[1][0];
  const mine = all.replace(GIFT, " ").replace(/\bfor (?:approximately|roughly|nearly|almost|exactly|up to|(?:the|my) (?:next|coming|first|whole|full)|a (?:total|period|duration|span|maximum) of)\b/gi, "for about");
  if (NOT_MINE.test(mine)) return NOT_MINE.exec(mine)[0];
  return forSomeoneElse(mine) ? "someone else" : ownedWith(all)[0] || "";
}


const flattened = (rest) => rest.toLowerCase().replace(/['’]/g, "'").replace(/\b(for|of|about|and|is)\s*,/g, "$1 ").replace(/\s*[.,;:!?/()]+\s*/gu, (stop) => (/^\s*,\s*$/.test(stop) ? " , " : " | ")).replace(/[^\p{L}#'|,]+/gu, " ").replace(/# ?'s\b/g, "# s");

// A yes needs a sentence of a known shape. Every word has to be in one of these lists, or the desk asks.
const list = (words) => new Set(words.split(" "));
/** Asking, having and bringing. */
const ASK = list("you greetings confirm advise ask asking well sorry clarification lawfully kindly possess possessing should us help checking check think regulations permit rules quick what how do keep get declare show need i'll we'll me allow excuse sir madam there currently here can could may might am are is i i'm i've i'd we we're we've it it's its that this these if so ok okay fine good allowed permitted legal legally permissible acceptable possible able alright right please thanks thank hi hello hey morning evening afternoon do does be will would like want need to bring bringing brought take taking carry carrying pack packing packed have having has had got with in into on my the a an any problem no yes not issue tell me know whether wondering curious question query about import permission still just only through at bag bags luggage suitcase case backpack handbag cabin hand");
/** Whose it is, and what it is for. */
const OWNER = list("owned belongs exclusively privately specifically medical supply amount quantity dose holds contains daily on every day been gave given pharmacy knee arthritis surgery operation cough which intended meant my own personal personally private use for of me myself mine self i i'm it it's its this that is was the a prescribed prescription by from doctor doctor's gp gp's doctors note letter script with and tablets tablet pills pill capsules medicine medication meds treatment painkiller painkillers pain back migraine migraines chronic headache headaches original packaging packet box in all entirely solely strictly");
/** Getting there. */
const JOURNEY = list("china beijing shanghai iceland reykjavik indonesia bali jakarta philippines manila cebu qatar doha thailand bangkok phuket chiang mai vietnam hanoi ho chi minh city saigon da nang finland helsinki zermatt davos interlaken st moritz gallen luzern winterthur montreux chur grindelwald verbier across crossing cross planning plan shortly upcoming arrival goes comes approaching checkpoint nation nation's land departing upon place transport monday tuesday wednesday thursday friday saturday sunday zürich genève trips abroad off i i'm i am we we're going travelling traveling travel flying fly heading headed arriving arrive entering enter visiting landing driving coming moving to into in for from at via on the a my our soon tomorrow today next week month trip visit entry stay holiday border customs airport hello hi hey regarding about when be will switzerland swiss zurich geneva bern basel lausanne lucerne lugano country");
const OWNED = "(?:(?:my|own|personal|private|prescribed|prescription|the|a|an|strong|legal|legally) )*";
const FORM = "(?: (?:tablets|tablet|pills|capsules|medicine|medication))?";
const PLACES = "(?:the )?(?:switzerland|swiss|zurich|zürich|geneva|genève|bern|basel|lausanne|lucerne|zermatt|davos|interlaken|st moritz|st gallen|luzern|winterthur|montreux|chur|grindelwald|verbier|lugano|china|beijing|shanghai|iceland|reykjavik|indonesia|bali|jakarta|philippines|the philippines|manila|cebu|qatar|doha|thailand|bangkok|phuket|chiang mai|vietnam|hanoi|ho chi minh city|saigon|da nang|finland|helsinki)";
const every = (words, ...lists) => words.split(" ").every((word) => !word || lists.some((one) => one.has(word)));
// "I have been taking codeine for 16 days" is a history. "I have been given 14 days of codeine" is a supply.
const HISTORY = /\bbeen\b(?! (?:given|prescribed|dispensed|supplied))|\b(?:started|stopped|finished|took|takes|used to)\b|\btak(?:e|ing) (?:it|this|them) for\b|\b(?:i|i've|i have|have) had\b|\bon an? (?:[\w-]+ ){0,3}course\b|(?<!\b(?:supply|enough|sufficient)(?: \w+)?) for the (?:next|last|past)\b|\bif i had\b|\b(?:every|each|per) (?:other |second )?(?:month|week|year|fortnight|quarter)\b(?! (?:supply|of))|\b(?:monthly|weekly|yearly)\b/i;
// Only "this is what I carry" gives an answer. Doubt, a "not", an allowance, a treatment, a paper and a shared amount do not say it.
const DOUBT = /\b(?:think|believe|guess|guessing|reckon|assume|assuming|suppose|supposedly|maybe|perhaps|probably|possibly|might have|may have|could have|hopefully|unsure|uncertain|apparently|somewhere|or so|i forget|can't remember|don't remember|sure how)\b|\bif i had\b/i;
const NEGATED = /\b(?:not|never|neither|nor|none|cannot|nobody|rather than|instead of)\b|n't\b/i;
const HARMLESS_NOT = /\b(?:or|if|whether or) not\b|\b(?:not|n't|unsure) (?:sure|know|certain) (?:if|whether)\b|\b(?:i'm|am|i|do) (?:not sure|unsure|don't know)(?: (?:if|whether))\b|\bdon't know (?:if|whether)\b|\b(?:can|could|may)(?:n't|not) i\b/gi;
const TREATMENT = (it) => new RegExp(`(?<!\\b(?:with|on|need)(?: an?| my)? )\\b(?:prescription|script)s? (?:for|of|is|covers|says)\\b|\\bcourse\\b|\\b(?:to|i|i'll|will|can|could|may|and|i'm|am|only) (?:use|using)\\b|\\b(?:need|needs|needed) (?!to\\b|for \\d|(?:a|an|any|my|the) (?:permit|letter|note|form|prescription|certificate)|anything|permission)|\\b(?:be|i'm|am|was|were|is|being|stay|go|put|keep) on (?:my |the |some |strong )?(?:${it}|\\d)|\\b(?:i'm|i am|i was|only|we're|i'm only) allowed\\b|\\bentitled\\b|\\b(?:get|gets|buy|order|receive|be given|want|wants|planning on) (?!(?:it|this|them|to|in|into|through|past)\\b)|\\b(?:it|there) (?:was|were)\\b|\\b(?:box|pack|packet|bottle|strip|tub) (?:has|holds|contains|is|says|lasts)\\b|\\bjust in case\\b|\\bif possible\\b|\\b(?<!am i )(?:legal|permitted|allowed|maximum) (?:amount|limit|quantity|\\d)|\\ballowance\\b`, "i");
const SHARED = /\b(?:we|we're|we've|we'll|our|ours|us|between|shared?|sharing|together|each)\b/i;
const PAPER = /\b(?:prescription|script|note|letter|certificate|permit)\b[^.,;#]{0,24}\b(?:valid|expires?|expiring|good for|runs?|dated|lasts?|covers?|issued)\b|\b(?:valid|expires?|expiring|dated|issued)\b/i;
// "My doctor's letter is for 14 days of codeine" is about the letter. "With a letter", "I have a prescription" and "do I need a letter for" are not.
const DOCUMENT = "(?:letter|note|prescription|script|paperwork|papers?|documents?|documentation|certificate|permit|authori[sz]ation|approval|permission|form|email|statement|report|referral|printout|receipt|label)s?";
const ABOUT_PAPER = (it) => new RegExp(`\\b${DOCUMENT}\\b(?! (?:strength )?(?:${it}|medicines?|medication|drugs?|painkillers?|tablets?|pills?))(?: (?:i have|i've got|i've|i got|i was given|i carry|i'm carrying|(?!(?:and|i|can|could|may|do|is it|is that|is this)\\b)[\\p{L}'-]+)){0,5}? (?:is|are|was|were|says?|said|states?|stating|saying|reads?|shows?|showing|mentions?|mentioning|lists?|allows?|gives?|confirms?|confirming|specif\\p{L}*|for|of|covers?|covering|about|to cover|on it)\\b(?: (?!(?:and|i|can|could|may|do)\\b)[\\p{L}'-]+){0,4}? #`, "iu");
const NEEDS_PAPER = new RegExp(`\\b(?:(?:do|does|will|would|should|must|if|whether) (?:i|it|they|you|one) (?:need|have|require|bring|carry|get|show)(?: to (?:have|bring|carry|get|show))?|need|requires?|is|are|need to (?:have|bring|show))(?: (?:a|an|any|my|the|some))?(?: (?:doctor's|doctors|gp's|medical|official|special|valid))* ${DOCUMENT}(?: (?:needed|required|necessary))? (?:for|to (?:bring|carry|take|have))\\b`, "giu");
// "Keep taking", "stay on" and "be on" are about the treatment, not about the bag.
const TAKEN = /\b(?:(?:keep|keeps|kept|continue|continues|continuing|carry on|go on|stop|start|resume|finish|allowed|ok|okay|fine|safe|legal|be|been|still|remember|supposed|meant|told|have|need) (?:on |to (?:keep |be )?|with )?(?:taking|using|having|on)|(?:keep|stay|staying|remain|remaining|continue|continuing|carry on|continue with|go) (?:on|to take|to use|with|using|my|the)) (?!holiday|a trip|my trip|the plane|arrival|entry)/i;
// "Can I take codeine for 14 days?" may be a question about the treatment. With the border, the trip or the bag in it, it is about bringing.
const TAKE_FOR = (it) => new RegExp(`\\b(?:can|could|may|might|should|must|will|shall|would|to) (?:(?:i|one|be|legally|lawfully|still|just|please|safely) )*(?:take|have) (?:(?:my|some|own|prescribed|the) )*(?:${it})(?!\\p{L})`, "iu");
/** "42 days of codeine is prescribed" is what the doctor wrote. */
const PRESCRIBED = /# (?:s )?(?:(?:supply|worth|course) )?(?:of )?(?:[\p{L}-]+ ){1,3}(?:(?:which|that) )?(?:is|was|are|were|has been|have been|got|gets) (?:prescribed|ordered|recommended|advised|allowed by my|my (?:dose|course|treatment|prescription))/iu;
const TO_TRAVEL = /\b(?:in ?to|to (?:switz|zur|zür|gen|bern|bas|laus|dav|the country)|with me|across|abroad|border|customs|bag|luggage|suitcase|holiday|trip|travel|travelling|flight|fly|flying|enter|entering|bring)/i;
const WORDS_FOR_NUMBERS = /(?:\d[.,:/-]?|\b(?:and|hundred|twenty|thirty|forty|fou?rty|fifty|sixty|seventy|eighty|ninety|couple|few|several|dozen|or|to)[ -])$/i;
const inDays = (length) => { const [, n, unit] = /^(\S+)[ -](?:full |whole )?(day|week|month|fortnight)/i.exec(length) || []; return (NUMBER[String(n).toLowerCase()] ?? Number(n)) * { day: 1, week: 7, month: 30, fortnight: 14 }[String(unit).toLowerCase()]; };

// The whole message has to be made of these phrases, with the supply said once. One word that is left over, and the desk asks.
const OK = "(?:ok|okay|fine|legal|allowed|permitted|alright|all right|acceptable|possible|permissible|good)";
const BRING = "(?:bring|carry|take|pack|have|travel with|enter with|fly with|come with|arrive with|cross with|import|transport|possess|bring in|take in|carry in|keep)";
const BRINGING = "(?:bringing|carrying|taking|packing|having|travell?ing with|entering with|flying with|coming with|arriving with|importing|crossing with)";
const WHERE = `(?:${PLACES}|the country|the border|the swiss border|swiss (?:border|customs)|customs|(?:the )?(?:airport|zurich airport|geneva airport)|${PLACES} (?:airport|customs|border)|${PLACES} ${PLACES})`;
const WHEN = "(?:today|tomorrow|tonight|soon|shortly|now|next week|next month|this week|this month|on (?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:mon|tues|wednes|thurs|fri|satur|sun)day)";
const BAG = "(?:bags?|hand ?bag|hand luggage|luggage|suitcase|case|carry on|carry on bag|cabin bag|cabin luggage|backpack|hold|baggage|hand baggage)";
const NEEDS = "(?:pain|personal use|back pain|knee pain|pain relief|chronic pain|chronic back pain|migraines?|headaches?|arthritis|a cough|my cough|my (?:back|knee|migraines?|headaches?|pain|arthritis|back pain|knee pain))";
const PHRASES = [
  "hi|hi there|hello|hello there|hey|hey there|good (?:morning|afternoon|evening)|thanks|thank you|please|sorry|excuse me|sir|madam|(?:a |just a )?(?:quick )?(?:question|query)|just checking|checking|just wondering|wondering|i'm wondering|i was wondering|please (?:advise|confirm|help)|(?:can you |could you )?(?:please )?(?:tell me|confirm|check|advise|help)|i'd like to (?:know|ask|check)|i want to (?:know|ask|check)|asking|regarding|about|re|if|whether|and|so|but|then|also",
  `(?:can|could|may|might|should|will|would|do) (?:i|one) (?:be able to |legally |lawfully |still |just |please )?${BRING}`, `(?:am i|i'm|i am|are you) (?:able|allowed|permitted) to (?:legally )?${BRING}`,
  `(?:is it|would it be|will it be|is it still|is that|it's|it is) (?:legally )?${OK}(?: for me)?(?: if i| to| that i)(?: am)? (?:legally )?(?:${BRING}|${BRINGING})`, `${OK} (?:to|if i) ${BRING}`, `(?:is|are) ${BRINGING}`,
  `(?:i|i'd|i'll|i'm|i am|i will|i would)(?: (?:want|like|need|plan|hope|wish|intend|planning|hoping|going) to)? (?:be )?(?:${BRING.replace("take|", "")}|${BRINGING})`, `(?:want|need|like|planning|going|hoping) to ${BRING}`, "i've|i've got|i have got|i got|i was given|i have been given|i've been given|got|gonna bring|wanna bring|im bringing", BRING, BRINGING,
  // "Can I enter Switzerland with", "am I permitted to cross into Switzerland with".
  `(?:(?:can|could|may|might|would|will) i|(?:am|would|will) i (?:be )?(?:able|allowed|permitted) to|(?:is it|would it be|it is|it's|if it is|if it's) (?:legally )?${OK}(?: for me)? to|${OK} to|(?:if|whether) i (?:can|may|could|am (?:allowed|permitted|able) to)|to|i (?:will|want to|plan to|need to)|i'll|i'm|i am|i will be|i'll be|and)?(?: ?)(?:enter|entering|cross into|crossing into|go to|go into|travel to|travelling to|traveling to|fly to|flying to|come to|visit|visiting)(?: into| to)? ${WHERE}(?: with)?`, `to ${WHERE} i take`,
  `(?:am|would|will) i (?:be )?(?:able|allowed|permitted) to (?:legally )?${BRING}`, `(?:if|whether) (?:i (?:can|may|could|am (?:allowed|permitted|able) to)|(?:it is|it's|it would be) ${OK}(?: for me)?(?: to)?) (?:legally )?${BRING}`, `(?:it is|it's) ${OK} for me to ${BRING}`,
  `(?:do|does|will|would)(?: the)? (?:swiss )?(?:rules|regulations|customs|law|laws|border|${PLACES})(?: in ${PLACES})? (?:allow|permit|let)(?: me)?(?: to)?(?: (?:legally )?${BRING})?`, `(?:about to|planning to|planning a trip to|cross|crossing|cross into|crossing the border into|when i cross into|about to arrive in)(?: ${WHERE})?`,
  "can|am i allowed|do you allow|what about|how about|how do i|only|i only have|i just have|would|be a problem|a problem|on holiday|on a trip|for my trip|be allowed to|could i be allowed to|with (?:a |my )?(?:doctor's|doctors|gp's) (?:note|letter)|and the original (?:box|packaging|pack|packet)|(?:with )?my own prescription|in switzerland|need to know if i can enter|entry into the nation|for the nation",
  "greetings|good day|dear sir|dear madam|specifically|namely|i have a (?:quick )?question(?: about)?|i would like to (?:know|ask|check)|i am curious(?: to know)?|i'm curious(?: to know)?|i need to (?:know|check|confirm)|would like to (?:know|ask)|(?:can|could) you (?:please )?(?:tell me|confirm|check|advise)(?: me)?|please let me know|just wanted to (?:check|ask)|i wanted to (?:check|ask)",
  `(?:i'm|i am) (?:about|planning|going|due|set) to (?:enter|cross into|travel to|fly to|visit|go to)(?: ${WHERE})?`, `(?:from|via|at|near) (?:the )?(?:${WHERE}|place|checkpoint|${WHERE} checkpoint)`, "the nation|the checkpoint|checkpoint|crossing border|crossing the border|across the border|via|across",
  `(?:i )?have (?:in my ${BAG}|packed)|in my ${BAG} i have|my ${BAG} (?:contains|has)|packed|have`, "(?:it's|it is|which is|that is|and it's|this is)(?: (?:solely|entirely|only|all|just))? my(?: own)?(?: personal| prescribed| private)* (?:medication|medicine|supply|prescription)", "(?:this|the|my|that)(?: own| personal| prescribed| prescription)* (?:medication|medicine|amount|quantity)", "that (?:is|was) prescribed for (?:me|my own use)|that i personally need|that i need",
  "is|are|with|with me|along|for|to|in|the|of|a|an|my|this|that|it|on me|here|there|well|just to confirm|adequately|personally owned|exclusively my medicine", `(?:is|are|would|will) (?:that|this|it|they|these)(?: be)?(?: still)? ${OK}(?: to ${BRING})?(?: in| there| here)?`, `${OK}(?: to ${BRING})?(?: in| there| here)?`, "(?:is there )?any (?:problems?|issues?)|a problem|no problem|yes or no|right",
  "(?:do|will|would) i (?:need|have) to (?:declare(?: it| this)?|do anything|show anything)|(?:do|will|would) i need (?:anything|(?:a|any) (?:permit|prescription|certificate|letter|note|form|paper|papers|permission|approval|doctor's note)|permission|papers|approval)|what do i need|what are the rules|what is the rule|what's the rule|how do i declare|does it need (?:a|any) (?:permit|certificate|letter)|declare",
  `(?:i'm|i am|i'll be|i will be|im)?(?: )?(?:travell?ing|flying|going|heading|arriving|landing|driving|coming|moving|headed|off|crossing|entering|visiting)(?: back| over| out)?(?: (?:to|into|in|at|from|for|through|via))*(?: ${WHERE})?`, `i (?:travel|fly|go|arrive|land|head|enter|visit)(?: (?:to|into|in|at))*(?: ${WHERE})?`,
  `(?:to|into|in|at|through|across|for|entering|when entering|on entering|on entry to|on arrival in|upon entry to|when i (?:enter|arrive in|visit|go to|travel to|fly to|land in)|if i (?:enter|visit|go to|travel to|fly to)|when (?:visiting|travell?ing to|arriving in|flying to|going to)|while (?:visiting|entering))(?: into)? ${WHERE}`, WHERE, WHEN, "on arrival|at entry|on entry|upon entry|upon arrival|entry|entering|arrival|the trip|(?:for|on|during) (?:my|a|the)(?: (?:upcoming|next|short|business))? (?:trip|visit|stay|holiday|journey)|my (?:trip|visit|stay|holiday)|trip|travel|travelling|holiday",
  `(?:(?:it's|it is|this is|that is|that's|they're|which is|all|only|just|strictly|solely|entirely) )*(?:for )?(?:my )?(?:own |personal |private |medical |own personal )*(?:use|medicine|medication|supply|needs|medical use|consumption)(?: only)?`, "(?:(?:it's|it is|all|this is|that's) )*(?:mine|my own|for me|for myself|personal|private|just for me|only for me)(?: only)?",
  "(?:(?:it's|it is|which is|was|which was|that was|that's) )?(?:legally |all )?prescribed(?: (?:to|for) me)?(?: by (?:my|a|the)(?: own)? (?:doctor|gp|physician|dentist))?|from my (?:doctor|gp|pharmacy|pharmacist)|(?:(?:i have|i've got|i also have|with|and) )?(?:a|my|the) (?:valid )?(?:doctor's |gp's |medical |doctors )?(?:prescription|note|letter)(?: (?:with me|from my doctor|from my gp|for it))?|with (?:a )?(?:valid )?prescription|on prescription|by prescription",
  `(?:for|against|to treat|to manage) ${NEEDS}`, NEEDS, `(?:in|inside) (?:my |the |a )?${BAG}`, "(?:in|with) (?:the|its|their|my) original (?:packaging|package|packet|pack|box|container)|original packaging|in the box",
];
const PHRASE = (it) => `(?:${PHRASES.join("|")}|(?:my |the |some )?(?:own |personal |prescribed |prescription )*${it}(?: (?:tablets|tablet|pills|capsules|medicine|medication|painkillers))?)`;
/** :returns: Whether every clause is made of known phrases around one supply. */
function onlyThis(clauses, it) {
  const own = "(?:(?:my|own|personal|private|prescribed|prescription|legally|legal|strong|the|a|an) )*", form = "(?: (?:tablets|tablet|pills|capsules|medicine|medication|painkillers))?", med = `${own}${it}${form}`;
  const lasts = "(?:(?:that|which|it|is|will|should|to|exactly|just|only) )*(?:enough|sufficient|adequate|lasts|lasting|last|covers|covering|cover)(?: (?:to last|to cover|for|me|a|the|next|total|period|of|only|just|exactly|about|around|approximately|roughly))*(?: exactly| just)?";
  const near = "(?:(?:about|around|approximately|roughly|exactly|only|just|a|my|full|total|the) )*";
  const supply = [
    `${med} ${lasts} # (?:supply|period)`, `${med} for (?:a |the )?# (?:period|supply)`, `(?:a|the) # (?:period|supply)`, `${lasts} # (?:period|supply)`, `(?:with|and)?(?: )?${lasts} # (?:period|supply)`,
    `${near}# (?:s )?(?:(?:full|personal|own|total) )?(?:(?:supply|worth) )?of ${med}`, `${near}# (?:s )?(?:worth )?${med}(?: supply)?`, `${med} ${near}#(?: supply| worth)?`, `${med} supply (?:(?:of|for|to last|to cover|lasting|is|me|the|next) )*${near}#`,
    `${med} for ${near}#`, `${med} ${lasts} #`, `(?:enough|sufficient|supply of|enough of) ${med} (?:(?:to last|to cover|for|me|the|next) )*${near}#`, `${med} with (?:a |my )?prescription (?:for )?#`, `(?:(?:it's|it is|its|with|a|an|and) )*${lasts} #`, `${near}#(?: s)?(?: supply| worth)?(?: in total)?`, `supply (?:for|of) ${near}#`,
  ].join("|");
  // "And I have a pack in my hand luggage" is a second supply. "A letter for 44 days" is about the letter.
  const joined = clauses.join(" | ");
  if (/#.*\b(?:i have|i've|i've got|have|got|there's|with) (?:an?|my|the|one|some) (?:pack|box|strip|bag)?\b(?! ?(?:valid )?(?:doctor|gp|prescription|letter|note|question|quick|medical|original))/u.test(joined.replace(/\b(?:in|inside) my \w+/g, " ")) || /(?:^| )(?:an?|my|one|the|another) (?:pack|box|strip)(?= |$)/.test(joined.replace(/original \w+/g, " "))) return false;
  if (/(?:letter|note|prescription|certificate|permit) for (?:\w+ ){0,2}#/.test(joined.replace(/(?:do|will|would) i need (?:a|any) \w+ for/g, " "))) return false;
  // Said twice, or "and" with another thing behind it, may be a second supply.
  const flat = clauses.join(" | ");
  if ((flat.match(new RegExp(`(?<!\\p{L})${it}(?!\\p{L})`, "gu")) || []).length !== 1) return false;
  if (/(?:^| )(?<!(?:letter|note|prescription) )(?:and|also|plus|but|then) (?!(?:i|i'm|i'll|i'd|i've|it|it's|its|is|can|could|may|am|have|having|would|want|need|that's|this|will|carry|carrying|bring|bringing|going|if|whether|my trip|please|thanks|thank|for my own|for personal|prescribed|a doctor's|my doctor's|doctor's note|doctor's letter|the original|a prescription|a doctor|a letter|a note)(?: |$))/.test(flat.replace(/ \| /g, " "))) return false;
  // "Visiting Bern, codeine for 14 days" and "codeine for back pain, 14 days" leave open what the days belong to. "I have codeine for 14 days" does not.
  const tied = new RegExp(`# (?:s )?(?:(?:supply|worth|[a-z]+ supply) )?of |# supply|supply (?:for |of |to last |lasting )?#|\\b(?:enough|sufficient|adequate|lasts?|lasting|covers?|covering)\\b`, "u").test(flat);
  const carried = new RegExp(`(?:^| )(?:${BRING}|${BRINGING}|i've|got|gonna)(?= )[^|]*(?:#|${it})`, "u").test(flat);
  if (!tied && !carried && new RegExp(`${WHERE}|trip|visit|stay|holiday|travel|journey|pain|migraine|headache|arthritis|cough|prescribed (?:for )?#|^(?:my |own )*prescription \\| #`, "u").test(flat)) return false;
  const phrase = new RegExp(`^${PHRASE(it)}$`, "u"), amount = new RegExp(`^(?:${supply})$`, "u"), seen = new Map();
  const is = (words) => { if (!seen.has(words)) seen.set(words, words.includes("#") ? amount.test(words) : phrase.test(words)); return seen.get(words); };
  // From left to right: which places in the clause can be reached with whole phrases only?
  return clauses.every((clause) => {
    const words = clause.split(" ").filter(Boolean), reached = [true];
    for (let end = 1; end <= words.length; end += 1) for (let start = Math.max(0, end - 14); start < end && !reached[end]; start += 1) reached[end] = Boolean(reached[start]) && is(words.slice(start, end).join(" "));
    return Boolean(reached[words.length]);
  });
}

/** :returns: Whether the message itself says how long the medicine lasts. It has to be said: no other reading may be left. */
export function aboutSupply(text, name, limits = [30]) {
  const all = spoken(text);
  const [found, none] = lasting(all);
  if (!found || none) return false;
  const said = all.replace(/\u2019/g, "'");
  if (DOUBT.test(said) || NEGATED.test(said.replace(HARMLESS_NOT, " ")) || SHARED.test(said) || TREATMENT(name).test(said)) return false;
  const whole = all.replace(STAY, " trip "), start = whole.indexOf(found[0]);
  const before = whole.slice(0, start), after = whole.slice(start + found[0].length);
  // "Thirty five days", "30.5 days" and "20 to 30 days" are read whole or not at all. "About 30 days" may be more than 30.
  if (WORDS_FOR_NUMBERS.test(before) && !/\b(?:and|to|or)[ -]$/i.test(before) || /\d ?(?:and|to|or|-)[ -]?$/i.test(before) || /\b(?:hundred|twenty|thirty|forty|fifty) (?:and|to|or) $/i.test(before)) return false;
  if (/^ (?:and|plus) (?:a|one) (?:half|bit)\b|^ ?\+/i.test(after)) return false;
  // Another number, a sign or a fraction anywhere in the message may be more medicine.
  if (/[\d\p{No}&+%<>≥≤=~*/]/u.test(`${before} ${after}`.replace(/\b\d+ ?(?:mg|mcg)\b/gi, " ")) || ABOVE.test(all)) return false;
  // How long it has been taken, how long the paper is valid and how often it is taken do not say how much is carried.
  const counted = `${before.replace(/\u2019/g, "'")} # ${after}`.replace(/ +/g, " ");
  if (PRESCRIBED.test(counted) || HISTORY.test(all) || PAPER.test(counted) || ABOUT_PAPER(name).test(counted.replace(NEEDS_PAPER, " ")) || new RegExp(`\\b${DOCUMENT}\\b(?: (?:and )?(?:for|of|is))? ?[,:;.-]* ?#`, "iu").test(counted.replace(NEEDS_PAPER, " ")) || TAKEN.test(said) || /\bkeep\b/i.test(said) && !/\b(?:bag|handbag|luggage|suitcase|case|backpack|baggage|carry[ -]on|pocket)\b/i.test(said) || TAKE_FOR(name).test(said) && !TO_TRAVEL.test(said)) return false;
  if (/\b(?:every|each|per|after|before|since|until|till|once|twice) $/i.test(before) || /^ (?:ago|before|after|apart|old|early|late|from now)\b/i.test(after)) return false;
  // "I am not bringing 14 days" is not a supply, and "we have 14 days" is shared.
  const plain = before.replace(/\u2019/g, "'").replace(/\b(?:or|whether or|if) not\b|\b(?:i'm|am) not sure\b|\bdon't know\b/gi, " ");
  if (/\b(?:not|never|no longer|isn't|aren't|don't|won't|didn't|without)\b/i.test(plain) || /\b(?:we|we've|our|us) (?:both |all |each |will |would |want to |need to )*(?:have|got|carry|bring|take|share|need|are (?:carrying|bringing|taking|sharing))\b|\bour\b/i.test(plain)) return false;
  if (limits.some((limit) => inDays(found[0]) > limit * 0.8) && /\b(?:about|around|approx\w*|roughly|circa|ish|or so|maybe|perhaps|probably|nearly|almost|close to|give or take|more or less|some)\b/i.test(`${before} ${after}`.replace(/\b(?:question|query|curious|wondering|asking|ask|know|worried) about\b/gi, " "))) return false;
  // "For me and you" is two people.
  if (/\b(?:and|for|with|or|plus) (?:you|us|them|both)\b|\bfor (?:me|myself),? (?:and|or|plus|with)\b(?! (?:i|i'm|am|we fly|we leave|my (?:flight|trip|train|own))\b)/i.test(all)) return false;
  const flat = flattened(`${before} # ${after}`).trim(), it = `(?:${name})`;
  // "I'm going to Zurich and have codeine for 14 days" is a journey, then a supply.
  const clauses = flat.replace(new RegExp(`(?<=^[^,|#]*\\b${PLACES}(?: soon| tomorrow| today| next week| next month)?) and (?=(?:(?:i|i'm|i've|we|we're|we've|will|would|am|want|need|to) )*(?:have|having|got|bring|bringing|carry|carrying|take|taking|pack|packing|need) )`), " | ")
    .split(/ ?[|,] ?/).map((clause) => clause.trim().replace(/^and (?=i\b|i'm\b)/, "")).filter(Boolean);
  if (!onlyThis(clauses, it)) return false;
  const at = clauses.findIndex((clause) => clause.includes("#")), days = clauses[at];
  const others = clauses.filter((clause) => clause !== days);
  const named = new RegExp(`\\b${it}\\b`), noName = (clause) => clause.replace(new RegExp(`\\b${it}\\b${FORM}`, "g"), " ");
  // Around the supply there may only be the journey, the question, and whose medicine it is.
  if (!others.every((clause) => every(noName(clause), ASK, OWNER, JOURNEY))) return false;
  const travels = (clause) => clause.split(" ").some((word) => JOURNEY.has(word) && !ASK.has(word) && !OWNER.has(word));
  const left = (shape) => { const got = new RegExp(`(?:^| )${shape}(?= |$)`, "u").exec(days); return got && `${days.slice(0, got.index)} ${days.slice(got.index + got[0].length)}`; };
  // "I'm travelling to Switzerland for 14 days of codeine" can be a careless "for 14 days, codeine".
  if (new RegExp(`(?:${PLACES}|trip|holiday|stay|visit|there|abroad|going|travelling|flying|away) (?:for|in|during|of)(?: (?:the|a|next|about|around))* #`, "u").test(days)) return false;
  // These say it outright: "14 days of codeine", "a 14-day supply of codeine", "enough codeine for 14 days", "my codeine lasts 14 days".
  const outright = left(`# (?:s )?(?:(?:full|personal|own|total) )?(?:(?:supply|worth|course|quantity|pack) )?of ${OWNED}${it}${FORM}`)
    ?? left(`# (?:s )?${OWNED}${it}${FORM} (?:supply|pack|course)`) ?? left(`# s (?:worth )?(?:of )?${OWNED}${it}${FORM}`)
    ?? left(`${OWNED}${it}${FORM} (?:(?:that|which|it|is|will|to|should) )*(?:enough|sufficient|adequate|lasts|lasting|last|covers|covering|cover)(?: (?:to last|to cover|for|me|a|the|next|total|period|of|about|around|approximately|roughly|only|just|exactly))* #(?: period)?`)
    ?? left(`(?:enough|sufficient|supply)(?: of)? ${OWNED}${it}${FORM}(?: (?:is|to last|to cover|for|me|a|the|next|total|period|of|about|around|approximately|roughly|only|just|exactly))* #(?: period)?`)
    ?? left(`${OWNED}${it}${FORM} supply(?: (?:to last|to cover|for|of|lasting|me|a|the|next|total|period|of|about|around|approximately|roughly|only|just|exactly))* #(?: period)?`);
  if (outright !== null && outright !== undefined) return every(outright, ASK, OWNER, JOURNEY);
  // "Codeine for 14 days" and "14 days codeine" only do so when no journey is in the same breath.
  const SCRIPT = "(?: (?:prescribed|(?:with|on) (?:an? |my )?(?:prescription|doctor's note|gp note)))?";
  const plainly = left(`${OWNED}${it}${FORM}${SCRIPT} (?:for|of)(?: (?:me|the|a|next|period|of|about|around|approximately|roughly|only|just|exactly|personal use for))* #(?: period)?(?: (?:(?:when|if) (?:(?:i|i'm|am) )*(?:entering|crossing into)|(?:in)?to) ${PLACES})?`)
    ?? left(`${OWNED}${it}${FORM} #`)
    ?? left(`# ${OWNED}${it}${FORM}(?: (?:in)?to ${PLACES})?`);
  if (plainly !== null && plainly !== undefined) {
    // "I take codeine for 14 days" is how long it is taken. "Can I take codeine for 14 days into Switzerland" is what is carried.
    if (new RegExp(`\\b(?:take|taking|use|using|need|prescribed|given|gave me|on) ${OWNED}${it}${FORM}(?: prescribed)? for\\b`, "u").test(days) && !/\b(?:can|could|may|might|allowed|ok|okay|fine|legal|able|possible|permitted)\b.* #|# (?:in)?to /u.test(days)) return false;
    if (!every(plainly.replace(new RegExp(`\\b(allowed|permitted|ok|okay|fine|legal|it) (?:in|into|to) ${PLACES}(?![\\p{L}])`, "gu"), "$1"), ASK, OWNER) || travels(plainly) && !/\b(?:allowed|permitted|ok|okay|fine|legal|it) (?:in|into|to) /.test(plainly)) return false;
    // "Zurich, 14 days codeine" leaves it open. "Zurich: can I bring 14 days codeine" does not.
    return !others.some(travels) || !new RegExp(`# ${OWNED}${it}`).test(days) || /\b(?:bring|bringing|take|taking|carry|carrying|pack|packing|have|having|need|got|is|are)\b.* #/.test(days);
  }
  // "My codeine, enough for 14 days". The medicine is named just before.
  if (named.test(days) || !named.test(clauses[at - 1] || "")) return false;
  if (/^(?:(?:it|it's|its|is|that|that's|which|i|have|a|an|my|own|personal|with|will|just|only|exactly) )*(?:(?:enough|sufficient|adequate|lasts|last|lasting|supply|covers|covering)(?: (?:to last|to cover|for|of|me|a|the|next|total|period|of|about|around|approximately|roughly|only|just|exactly))* #(?: period)?|# (?:s )?(?:supply|worth))(?: in total)?$/.test(days)) return true;
  return /^(?:for )?#$/.test(days) && !/^for/.test(days) && !clauses.some(travels);
}

/** Swallowing it, or doing so for a time, in the other languages. In English both become "take", so it is read before. */
const SWALLOW = /(?<!\p{L})(?:tomar|tomando|tomo|tomarme|usar|usando|consumir|ingerir|ingérer|utiliser|avaler|consommer|einnehmen|einnahme|nehme(?! .{0,60}\bmit\b)|verwenden|schlucken|принима\p{L}*|пить|пью|употребл\p{L}*|minum|meminum|mengonsumsi|konsumsi|memakai|kunywa|kumeza|kutumia|natumia|nikitumia|nikinywa)(?!\p{L})|(?<!\p{L})(?:prendre|prends|prenant|nehmen|llevar tomando|continu\p{L}*|seguir|weiter)(?!\p{L}).{0,60}(?<!\p{L})(?:pendant|durant|lang|während|durante)(?!\p{L})|[吃喝服]|กิน|ทาน|รับประทาน|تناول|اتناول|أتناول|(?<!لل)استخدام|شرب|खा(?:ना|ता|ती|ऊ|ऊँ|\s)|सेवन/iu;
const GERMAN_TAKE = /(?<!\p{L})(?:nehmen|nehme|nimmt)(?!\p{L})/iu, GERMAN_ALONG = /(?<!\p{L})(?:mit|mitnehmen|dabei|ins?|nach)(?!\p{L}).{0,40}(?:nehmen|nehme|nimmt)|(?:nehme|nimmt).{0,60}(?<!\p{L})mit(?!\p{L})/iu;
const FRENCH_TAKE = /(?<!\p{L})(?:prendre|prends|prenne)(?!\p{L})/iu, FRENCH_ALONG = /(?<!\p{L})(?:avec|dans|en|à|au|pour|vers|valise|sac|bagage\p{L}*|suisse|voyage)(?!\p{L})/iu;
export const treatmentElsewhere = (text) => SWALLOW.test(text) || GERMAN_TAKE.test(text) && !GERMAN_ALONG.test(text) || FRENCH_TAKE.test(text) && !FRENCH_ALONG.test(text);

/** The same message with two days in it. A refusal needs a message that would have had an answer with less. */
export const withLess = (text) => { const all = spoken(text), [found] = lasting(all); return found ? all.replace(found[0], /['\u2019]s?$/.test(found[0]) ? "2 days'" : /-/.test(found[0]) ? "2-day" : "2 days") : ""; };

/** One supply, one owner and no word that was not understood: "I'm landing in Bern with my own codeine, enough for 14 days" becomes "14 days of codeine". */
export function oneSupply(text, name, known) {
  const all = spoken(text);
  if (/\b(?:airport only|airside|transit|layover|stopover|connecting|connection|changing planes?|change planes?)\b/i.test(all) || moreThanOne(all)) return "";
  const [found, none] = lasting(all);
  if (!found || none || !new RegExp(`\\b(?:${name})\\b`, "i").test(all)) return "";
  const rest = all.replace(STAY, " trip ").replace(found[0], " # ");
  if (/\d/.test(rest) || unreadWords(rest, known).length) return "";
  if (!aboutSupply(text, name)) return "";
  // The rule is a month's supply, so "enough for a month" is 30 days.
  if (/^(?:an?|one|1)[ -](?:full |whole )?month/i.test(found[0])) return `30 days of ${name.split("|")[0]}`;
  return `${found[0].replace(/['’]s?$/, "").replace(/-/g, " ")} of ${name.split("|")[0]}`;
}
