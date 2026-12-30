// Routing only. A question never grants permission. Never infer departure from the destination.
/** The words that may follow a bottle's size without changing what the size is about. */
const TRIP = new Set("each a the my our to for from on in into via through and is it that this ok okay allowed fine permitted can could may i we will be please with me us hand carry cabin bag luggage case suitcase backpack clear plastic plane flight flights trip way journey holiday airport security take bring pack fly flying travelling going tomorrow today monday tuesday wednesday thursday friday saturday sunday".split(" "));

/** Places people name after a size: "50 ml to Dubai". A place that is not here only leads to a question. */
const TOWNS = /\b(?:to|from|via|into|through|for|in) (?:the )?(?:united states of america|united arab emirates|republic of ireland|ho chi minh city|northern ireland|singapore changi|canary islands|rio de janeiro|united kingdom|great britain|luxembourgish|new zealander|san francisco|south african|united states|christchurch|johannesburg|kuala lumpur|saudi arabia|south africa|south korean|vatican city|bangladeshi|brazzaville|ivory coast|los angeles|mexico city|netherlands|new zealand|north korea|philippines|singaporean|south korea|switzerland|the bahamas|australian|cape verde|chiang mai|copenhagen|east timor|indonesian|lithuanian|manchester|micronesia|portuguese|queenstown|senegalese|sri lankan|vietnamese|wellington|abu dhabi|amsterdam|argentina|australia|bangalore|barcelona|bengaluru|brazilian|bulgarian|cape town|edinburgh|ethiopian|falklands|frankfurt|hong kong|hungarian|hyderabad|icelandic|indonesia|las vegas|macedonia|malaysian|marrakech|marrakesh|mauritian|melbourne|norwegian|pakistani|pyongyang|sao paulo|singapore|slovenian|sri lanka|stockholm|swaziland|taiwanese|tanzanian|ukrainian|vancouver|american|auckland|austrian|brisbane|brussels|canadian|colombia|croatian|egyptian|emirates|estonian|eswatini|filipina|filipino|ghanaian|hellenic|helsinki|holy see|honolulu|istanbul|japanese|kinshasa|malaysia|mallorca|malvinas|montreal|moroccan|new york|nigerian|portugal|romanian|scotland|scottish|shanghai|tenerife|thailand|tunisian|viet nam|zanzibar|america|antalya|atlanta|austria|bahrain|bangkok|beijing|belgian|belgium|britain|british|chennai|chicago|chinese|colombo|cypriot|czechia|denmark|emirati|england|english|finland|finnish|germany|holland|iceland|ireland|israeli|italian|jakarta|latvian|madeira|maltese|mexican|morocco|nairobi|nigeria|okinawa|orlando|russian|seattle|sharjah|spanish|swedish|toronto|turkish|turkiye|vietnam|vilnius|athens|azores|berlin|bharat|boston|brazil|brunei|canada|cancun|ceylon|changi|danish|dublin|europe|france|french|geneva|german|greece|hawaii|indian|israel|jeddah|jordan|kenyan|krakow|kuwait|lisbon|london|madrid|manila|mexico|moscow|mumbai|munich|nepali|nippon|norway|penang|persia|phuket|poland|polish|prague|riyadh|russia|saigon|sicily|slovak|sweden|sydney|turkey|vienna|warsaw|yangon|zurich|burma|busan|cairo|chile|china|congo|crete|czech|delhi|dubai|dutch|egypt|greek|hanoi|india|irish|italy|japan|kenya|korea|kyoto|miami|milan|osaka|paris|perth|qatar|saudi|seoul|spain|swiss|tokyo|wales|welsh|bali|cebu|doha|kiwi|laos|maui|oman|oslo|peru|rome|siam|thai|drc|goa|ksa|uae|usa|nz|uk|us)(?: (?:airport|in (?:january|february|march|april|may|june|july|august|september|october|november|december)))?\b/g;

// "In my cabin bag" says where it travels. "In my jumbo pump", or in anything else not listed, may be a larger container.
const strangeHolder = (words) => [...words.matchAll(/\b(?:in|into|inside|within) (.*?)(?= (?:in|into|inside|within|to|from|on|and|for|with)\b|$)/g)].some(([, inside]) => {
  const thing = inside.split(" ").find((word) => !/^(?:my|the|a|an|our|one|clear|plastic|transparent|see|through|small|zip|lock|ziplock|resealable|cabin|carry|hand|on|checked|liquids?|toiletry|toiletries|wash|overhead)$/.test(word));
  return Boolean(thing) && !/^(?:hold|bags?|luggage|baggage|case|suitcase|backpack|rucksack|handbag|purse|tote|holdall|trolley|pocket|switzerland|dubai|please|tomorrow|today)$/.test(thing);
});

/** The same places without a word before them: "Dubai: 50 ml sunscreen?" */
const PLACE_ALONE = new RegExp(TOWNS.source.replace(/^\\b\(\?:[a-z|]+\) /, "\\b"), "g");
/** Words for asking, having and bringing. None of them says that some was used, poured or left. */
const ASKING = new Set("handbag handbags purse tote rucksack zip lock ziplock ziploc zipped see transparent resealable pouch pocket small mini little sized trolley holdall toiletry wash of out um uh uhm er erm when there acceptable excuse kindly soon confirm advise heading item items international airline airplane overhead terminal your off onto pass checking product list ml clarification passport right कैबिन कंटेनर समय हेयर ऑइल आयल विमान में tangan kalau berangkat naik dari terbang bandara ingin se saindo volar voar est es que si ki ka hai hain hoon kya sakta sakte main ja partant depuis bord bordo quando estoy contenedor recipiente dubaï solaire ecran kabini katika yangu ni yenye ndani kutoka kwa ndege safari wakati naondoka ninaweza kupeleka كريم اليد وجه الكابين الكابينه السفر عند علي حجمه حاويه الاقلاع ان الشمس يمكن волос масла маслом контеинере контеинера баночке тюбике бутылочку флакончик самолета салоне салон реисе вылетаю летаю аэропорту борт вопрос ли как при если за помощь средство солнцезащитное находится уточнить разрешается i we you am are is was be do does did can could may might would should will shall if whether ok okay fine good legal possible permissible permission permit permits permitted allow allows allowed let have having has need want like wish hope hoping plan planning wondering wonder know tell question about regarding hi hello hey good morning evening afternoon thanks thank sir madam please quick so an any some these those own new unopened sealed bought buy carrying bringing taking packing packed travel traveling departing departure depart leaving leave exiting exit going get through check checkpoint control gate board boarding aboard onboard flight customs yes no or not inside within hold baggage hands bags cabins suitcases total size sized unknown destination me us sg puedo podemos podria llevar traer tengo quiero en mi mis la el de del equipaje mano cabina je peux puis pouvons prendre emporter apporter ai avec mon ma mes dans du des le les bagage cabine ich darf kann mitnehmen habe mein meine im handgepäck posso podemos levar trazer tenho quero meu minha na no da do bolsa mala bagagem mão boleh saya bisa bawa membawa punya di ke tas kabin naweza kuleta kubeba nina ya wa kwenye можно мне я взять провезти в ручной клади у меня".split(" "));
/** What the size may be a size of. */
const PRODUCT = new Set("liquid liquids gel gels cream creams lotion lotions shampoo shampoos shampu shampooing shampoing champú xampu conditioner perfume perfumes parfum perfum cologne aftershave toothpaste paste pastes mouthwash water ghee honey jam sauce sauces syrup oil oils serum serums toner balm butter moisturiser moisturizer sanitiser sanitizer soap wash foam mousse deodorant ointment essence mist makeup foundation mascara polish remover cleanser skincare toiletry toiletries cosmetic cosmetics gloss lipgloss drink juice milk soup vinegar yoghurt yogurt chutney pickle achaar tea coffee hair face facial hand body skin eye eyes lip lips foot nail baby baby's shower shaving sun screen sunscreen sunblock suntan after rash cough contact lens solution saline care hydrating moisturising moisturizing scented medicated tinted coconut olive almond argan castor peanut sesame shea cashew hazelnut nut rose lavender aloe vera tea tree mustard fish soy soya hot chilli chili maple organic natural spf liquide crème crema creme krim minyak rambut wajah aceite cabello huile cheveux óleo cabelo mafuta nywele uso шампунь шампуня крем крема".split(" "));
/** Chinese and Thai are written without spaces, so their words are taken out one at a time. */
const PIECES = /洗发水|洗髮水|防晒霜|防曬霜|面霜|香水|牙膏|可以|能|带|帶|我|有|想|吗|嗎|的|上飞机|上飛機|手提行李|登机箱|里|裡|在|แชมพู|ครีมกันแดด|น้ำหอม|ฉัน|ผม|มี|นำ|เอา|ขึ้นเครื่อง|ได้ไหม|ครับ|คะ/gu;

/** Doubt, "not this size", "or a bit more", and what is left or used, in every language the traveller can use. */
const NO_SIZE = /\b(?:not|never|isn['\u2019]?t|wasn['\u2019]?t|aren['\u2019]?t|doesn['\u2019]?t|don['\u2019]?t|unsure|uncertain|think|thought|believe|guess|reckon|assume|suppose|might be|may be|could be|supposed|supposedly|hopefully|remember|thereabouts|no idea|close to|or \d+|(?:huge|big|bigger|large|larger|small|smaller|full|different|other|new|second) one|mine is|double|twice|triple|at least|at most|approx\p{L}*|smaller|larger|bigger|replaced|haven['\u2019]?t|hasn['\u2019]?t|didn['\u2019]?t|wish|lost|forget|roughly|ish|unlike|instead|rather than|or (?:a (?:bit|little|touch|few)|slightly|maybe|perhaps|even|another)\b)\b|(?<!\p{L})(?:doble|double|dobro|doppelt\p{L}*|mitad|moitié|metade|hälfte|dua kali|mara mbili|вдвое|половин\p{L}*|(?:o|ou|oder|or|или|au|atau) (?:más|mas|mais|menos|plus|moins|mehr|weniger|больше|меньше|более|менее|lebih|kurang|zaidi)|casi|quase|presque|fast|über|unter|drin|dentro|dedans|hampir|lebih|kurang|lagi|zaidi|karibu|почти|более|менее|больше|меньше|внутри|no (?:es|son|es una|estoy|sé|se|tiene|lo|la)|tampoco|quizás?|tal vez|creo|usado|usada|gastado|sobran?|n['\u2019]est|pas|peut-être|je crois|environ|utilisé|não|nao|talvez|acho|sobrou|sobraram|nicht|kein|keine|keinen|vielleicht|glaube|ungefähr|etwa|noch|verbraucht|bukan|tidak|nggak|enggak|mungkin|kira-kira|sekitar|tersisa|tinggal|habis|terpakai|si chupa|sio|siyo|labda|takriban|kama|imebaki|iliyobaki|imetumika|не|нет|наверное|возможно|около|примерно|кажется|думаю|остал\p{L}*|использ\p{L}*|потрач\p{L}*)(?!\p{L})|ليس|ليست|لست|ربما|حوالي|تقريبا|اظن|أظن|متبق|تبق|بقي|باق|استخدم|استعمل|नहीं|शायद|लगभग|करीब|बचा|बची|बाकी|इस्तेमाल|ज़्यादा|ज्यादा|कम|اكثر|أكثر|اقل|أقل|فيها|มากกว่า|น้อยกว่า|เกือบ|เกิน|กว่า|ขวด[^\d]{0,14}มี|超过|超過|以上|以下|不到|将近|將近|快|多的|里有|裡有|装了|裝了|装着|[加和跟]一|ไม่(?!ทราบว่า)|อาจ|ประมาณ|คิดว่า|เหลือ|ใช้|不|没|沒|可能|大概|大约|大約|左右|也许|剩|用了|用掉|用去/iu;
const ONLY_ASKED = /\b(?:can|could|may)(?:['\u2019]?t|not) (?:i|we)\b|\b(?:or not|(?:not sure|don['\u2019]?t know|unsure|wondering) (?:if|whether) (?:i|we|you|they|security|customs)\b)\b|(\p{L})不\1|या नहीं|ou não|ou pas|oder nicht|o no(?=\s*[?？]|$)|или нет|atau tidak|ام لا|أم لا|(?:ได้)?หรือไม่|ไม่ทราบว่า/giu;

const ML = "\\d+(?:[.,]\\d+)? ?(?:ml|мл|مل)";
/** A bottle, tube or jar named together with its size, in the other languages the traveller can use. */
const NAMED_BOTTLE = new RegExp([
  `(?<!\\p{L})(?:botella|frasco|tubo|envase|bote|bouteille|flacon|tube|pot|frasco|garrafa|botol|chupa|tyubu|flasche|\\p{L}*flasche|флакон|бутылка|бутылку|бутылочка|бутылочку|тюбик|زجاجه|زجاجة|عبوه|عبوة|قاروره|قارورة|علبه|علبة)(?: (?:de|d['’]?|du|do|da|of|ya|ukuran|berukuran|isi|mit|von|для|с|объемом|объёмом|на|سعتها|حجمها|بحجم|بسعه|بسعة|سعه|سعة|шампуня|шампунем|духов|крема|кремом|геля|лосьона|шампунь|масла|champú|champu|perfume|parfum|parfüm|parfum|gel|crema|creme|crème|loción|lotion|loção|aceite|huile|óleo|öl|shampoing|shampooing|shampoo|xampu|sampo|sampu|shampuu|shampu|sabun|sabuni|parfum|minyak|krim|losion|mafuta|manukato|jabón|savon|sabonete|seife|colonia|cologne|pasta|dentifrice|dentifrico|dental|dientes|solar|solaire|solaren|shower|douche|ducha|شامبو|الشامبو|عطر|العطر|كريم|الكريم|زيت|جل)){0,4} ${ML}(?!\\p{L})`,
  `${ML} (?:की|का|के)(?: \\p{L}[\\p{L}\\p{M}]*)?(?: (?:की|का))? (?:बोतल|ट्यूब|शीशी)`, `ขวด[\\p{L}\\p{M}]{0,14}(?:ขนาด)? ?${ML}`, `${ML} ?的?[\\p{L}]{0,5}[瓶管罐]`,
].join("|"), "iu");

/** Words that may stand around a named bottle. Anything else, "replaced", "borrowed" or "smaller", and the size is asked. */
const AROUND = new Set("bottle bottles tube tubes container containers jar jars pot pots tub tubs flask flasks can cans vessel vessels spray sprays pump pumps dispenser dispensers refill refills pouch pouches sachet sachets canister canisters carton cartons tin tins jug jugs vial vials atomiser atomisers atomizer atomizers stick roll holder thermos label labels labelled labeled marked printed written clearly says say holds hold capacity rated full total front reads shows stated volume millilitre millilitres milliliter milliliters litre litres liter liters ml mls cl l ltr brand full-size plastic glass clear round square empty travel travel-size one two three four five six couple per person x each it's its go goes come fit ask here as rated at brought tell large huge half halffull vodka whisky whiskey wine gin rum beer spirits spirit alcohol liqueur champagne cider brandy tequila alright along inquire enquire flying leaving departing departs leaves starting starts journey pardon appreciate greatly assistance regulation regulations rule rules comply complies includes include included contents contains containing packaged packed housed vessel transport possess possessing possession representative dear greetings greeting day well like uh er um came lawful prepare verify curious whether type product permission upcoming originating need needs s t got plane out book headphones id".split(" "));
const VAGUE = /\bor so\b|\bgive or take\b|\bish\b|\d ?\d\/\d|\d[½¼¾]|(?<!\p{L})(?:(?<!(?:half|part|partly|nearly|almost|quarter)[ -])empty|emptied|vac[ií][oa]s?|vide|vides|leere?[rnms]?|kosong|tupu|vazi[oa]s?|пуст\p{L}*)(?!\p{L})|فارغ|खाली|เปล่า|空的|空瓶/iu;
const COMPARED = /\bhalf (?:the|of|as|that|this|its|my|your|his|her|an? (?!l(?:it|tr|\b)))|\b(?:third|quarter|fraction|size|version) (?:of|as) (?:the|my|a|an|that|this|your|his|her)\b|\b(?:as (?:big|large|small) as|compared (?:to|with))\b|[倍半]|เท่า|ครึ่ง|दो ?गु|दुगु|तिगु|गुन[ाेी]|आध[ाेी]|ضعف|أضعاف|اضعاف|نصف|\b(?:times|twofold|threefold|x ?[2-9]|[2-9] ?x(?! ?\d))\b|(?<!\p{L})(?:veces|vezes|fois|kali|mara|mal so|раза?|вдвое|втрое|полов\p{L}*|triple|triplo|dreifach\p{L}*)(?!\p{L})/iu;
/** Another number beside the size. A sun factor and a flight number are not sizes. */
function OTHER_NUMBER(text, size) {
  const flat = String(text).normalize("NFKC").replace(/\b(?:spf|factor|faktor|lsf|fps|ip)[ -]?\d+\+?/gi, " ").replace(/\b(?:flights?|vol|flug|vuelo|voo|рейс\p{L}*) (?:number |no\.? )?[a-z]{2,3} ?\d{2,4}\b(?! ?-?(?:ml|cl|l)\b)/giu, " ").replace(/\b[A-Z]{2}\d{2,4}\b/g, " ")
    .replace(/(\d)[,.\u00a0\u202f ](?=\d{3}(?!\d))/g, "$1");
  return [...flat.matchAll(/\d+(?:[.,]\d+)?/g)].some(([n]) => { const value = Number(n.replace(",", ".")); return (value > 9 || /[.,]/.test(n)) && ![size, size / 10, size / 1000].some((same) => Math.abs(same - value) < 0.001); });
}
export function capacity(text) {
  const size = sizeIn(text);
  // "65ml-250ml", "250 & 65 ml" and "twice my 65 ml bottle" are not one size, however they are written.
  if (size !== null && (OTHER_NUMBER(text, size) || COMPARED.test(text) || VAGUE.test(text))) return null;
  // Only English is read word by word here. The other languages have their own list of shapes.
  if (size === null || /(?!\p{Script=Latin})\p{L}/u.test(text) || NAMED_BOTTLE.test(String(text)) && !/\b(?:bottle|container|jar|can|the|with|my|a)\b/i.test(text)) return size;
  const rest = String(text).toLowerCase().replace(/['\u2019](?:m|ve|re|d|s|ll|t)\b/g, " ").replace(/[^\p{L}\p{M}]+/gu, " ").replace(TOWNS, " ").replace(PLACE_ALONE, " ").replace(/\b(?:carry on|sun ?tan|sun ?screen|sun ?cream)\b/g, " ");
  return rest.split(" ").every((word) => !word || TRIP.has(word) || PRODUCT.has(word) || ASKING.has(word) || AROUND.has(word)) ? size : null;
}

function sizeIn(text) {
  // "1,000 ml" and "1 000 ml" are a thousand, not one.
  let flat = String(text).replace(/(\d)[,.\u00a0\u202f ](?=\d{3}\s*-?\s*(?:ml|mill))/gi, "$1")
    .replace(/(?:\b(?:a )?half(?: an?| of an?)?|\b1\/2(?: an?)?|½(?: an?)?)[ -]*(?=l(?:it|tr|\b))/gi, " 0.5 ").replace(/(?:\b(?:a )?quarter(?: of)?(?: an?)?|\b1\/4|¼)[ -]*(?=l(?:it|tr))/gi, " 0.25 ").replace(/\b(two|three|four|five|six)[ -](?=l(?:it|tr|\b))/gi, (word, n) => ` ${["two", "three", "four", "five", "six"].indexOf(n.toLowerCase()) + 2} `).replace(/\b(?:an?|one)[ -](?=(?:litre|liter|ltr)\b)/gi, " 1 ");
  // What was poured in, or is left, says nothing about how large the container is.
  if (/\b(?:squeez\w*|transfer\w*|decant\w*|pour\w*|tipp?ed|scoop\w*|siphon\w*|left|leftover|remain\w*|reste|restent|queda|quedan|resta|restam|ubrig|übrig|sisa|осталось)\b/iu.test(flat) || /(?<!\b(?:it|bottle|tube|jar|container|bag|luggage|case|size) )\b(?:has|got|there(?:'s| is)) (?:only |just |about |around |maybe |roughly )?\d+(?:[.,]\d+)? ?(?:ml|cl|millilit)/i.test(flat)) return null;
  // A clear pouch is the bag the liquids go in, not the container.
  if (!/\b(?:contains?|containing|has|holds?|put|pour\w*|filled|fill)\b/i.test(flat)) flat = flat.replace(/\b(?:clear|transparent|plastic|liquids?|toiletr(?:y|ies)|wash|cosmetics?|zip(?:[ -]?lock)?)(?: (?:clear|plastic|transparent))? pouch\b/gi, "clear bag");
  // Ounces are not converted: with one in the text nobody can say how large the container is.
  if (/\d\s*-?\s*(?:(?:fl\.?|fluid)\s*)?(?:oz|ounces?)\b|\b(?:pints?|gallons?|quarts?)\b/i.test(flat)) return null;
  // "About 100 ml", "more than 100 ml" and "150/50 ml" are not one size. "50 ml inside" is what is in it.
  if (/[<>≤≥~]|\d ?\/ ?\d|\b(?:about|around|approx\w*|roughly|nearly|almost|over|under|above|below|up to|(?:more|less) than|at least|or so)\b[^.?!]{0,12}\d|\d ?-?(?:ml|cl|l)\b(?: of \w+)? (?:or so|inside|within)\b/i.test(flat)) return null;
  flat = flat.replace(/\b(?:full|total) (?=capacity\b)/gi, "").replace(/([.?!]\s*)(?:can|could|may|do) i ask (?:you )?(?:about (?:it|this|that) )?here\s*\?/gi, "$1");
  if (NO_SIZE.test(flat.replace(ONLY_ASKED, " "))) return null;
  // "50 ml per pump", "100 ml or more", "not 50 ml" and "spare capacity 50 ml" are not the size of the bottle.
  if (/\d ?-?(?:ml|cl|l|millilit\w*)\b,? (?:per|each|every|a) (?:dose|pump|use|day|serving|spray|squirt|time|application|press|push|wash)\b|\d ?-?(?:ml|cl|l|millilit\w*)\b,? (?:or|and) (?:more|less|over|above|under|bigger|larger|smaller|higher|up|upwards)\b|\d ?-?(?:ml|cl|l|millilit\w*)\+|\b(?:not|isn['\u2019]t|never|no longer|less than|minus) (?:a |an |really |actually |exactly )?\d+(?:[.,]\d+)? ?-?(?:ml|cl|l)\b|\b(?:spare|free|unused|extra|empty|minimum|maximum|max|min|average|estimated)\b[^.,;?!]{0,16}\bcapacity\b|\bcapacity[^.,;?!]{0,12}\b(?:left|spare|free|unused|unknown)\b|\bsize (?:is )?(?:unknown|unclear|not known)\b|\b(?:guess|estimate|maybe|perhaps|probably|possibly)\b/iu.test(flat)) return null;
  // "Una botella de 50 ml", "eine Flasche mit 50 ml", "50 ml 的瓶子": the container is named with its one size.
  if ((flat.match(/\d+(?:[.,]\d+)?/g) || []).length === 1) {
    const other = NAMED_BOTTLE.exec(flat.replace(/[\u064B-\u065F\u0670]/g, ""));
    const got = other && /(\d+(?:[.,]\d+)?) ?(ml|мл|مل)/iu.exec(other[0]);
    if (got && !/[?？].*[?？]|\b(?:medio|media|moitié|metade|halb|setengah|nusu)\b|половин|نصف|आध|ครึ่ง|半/iu.test(flat)) return Number(got[1].replace(",", "."));
  }
  // "Capacity 50 ml" says it outright, when it is the only number and not the size of a bag.
  const stated = /\bcapacity(?: (?:is|of))?[ :]*(\d+(?:[.,]\d+)?) ?(ml|cl|l)\b|\brated (?:at|for) (\d+(?:[.,]\d+)?) ?(ml|cl|l)\b|(\d+(?:[.,]\d+)?) ?(ml|cl|l) capacity\b/i.exec(flat)?.filter((one) => one !== undefined);
  if (stated && (flat.match(/\d+(?:[.,]\d+)?/g) || []).length === 1 && !/\b(?:bags?|case|suitcase|backpack|rucksack|luggage|baggage|half|part|but|holds?|inside|contains?|used|full|empty|larger|bigger)\b/i.test(flat)) return Number(stated[1].replace(",", ".")) * (/^l/i.test(stated[2]) ? 1000 : /^cl/i.test(stated[2]) ? 10 : 1);
  // A bottle, tube or jar is named, so the size has to be the size of it. What it holds, or what was poured in, is not.
  const SIZE = "\\d\\s*-?\\s*(?:mls?|millilit(?:re|er)s?|cl|l|ltrs?|lit(?:re|er)s?)";
  const HOLDER = "(?:bottles?|tubes?|containers?|jars?|pots?|tubs?|flasks?|(?<!\\p{L})cans?(?! (?:i|we|you|u|it|this|that|these|be|my|one|someone|the|a|people|travell?ers?)\\b)|vessels?|receptacles?|sprays?|pumps?|dispensers?|refills?|thermos|holders?|pouch(?:es)?|sachets?|canisters?|cartons?|tins?|jugs?|buckets?|vials?|atomi[sz]ers?|decanters?|squeezy|squeezies|drums?|kegs?)";
  flat = flat.replace(new RegExp(`([\\d.,]*${SIZE}) (?:right )?(?:on|written on|printed on) (?:the|its|my) (?:label|front)[,;.] (?:an? |my |the )?((?:\\p{L}+ )?${HOLDER})\\b`, "giu"), "$1 $2");
  // The size on the label is the size: "a bottle with a 50 ml label", "it says 50 ml on the label".
  flat = flat.replace(new RegExp(`\\b(?:with|has|have) (?:an? |the )?([\\d.,]*${SIZE})[ -]label(?:led|ed)?\\b(?: on it)?`, "giu"), "labelled $1")
    .replace(new RegExp(`([\\d.,]*${SIZE}) (?:right )?(?:on|written on|printed on) (?:the|its|my) (?:label|front)\\b`, "giu"), "$1")
    .replace(/\b(?:that is |that's |which is |is )?(?:clearly |already )?(?:labell?ed|marked|printed)(?: (?:as|with))?(?: an?)?(?= \d)/gi, "labelled").replace(/(labelled \d+(?:[.,]\d+)? ?(?:ml|cl|l)) (?:container|bottle|tube|size)\b/gi, "$1").replace(/\b(?:that|which) (?:clearly )?says(?= \d)/gi, "says");
  const vessels = flat.match(new RegExp(`\\b${HOLDER}\\b`, "gi")) || [];
  const before = flat.match(new RegExp(`${SIZE}[ -]+(?:(?!(?:of|in|inside|within|into|to|from|left|and|plus|for|with|it)\\b)[\\p{L}-]+[ -]+){0,3}${HOLDER}\\b`, "giu")) || [];
  const sized = new RegExp(`\\b${HOLDER}(?: of (?!\\d)[\\p{L}-]+(?: (?!contain|hold|with|has|have|got)[\\p{L}-]+)?)?[ ,:(-]*(?:(?:is|are|it is|it's|its|holds|size|sized|capacity|marked|labelled|says|of|at) )*[\\d.,]*${SIZE}\\b`, "iu").exec(flat);
  // Whatever follows the size has to be about the trip or the question, down to the last word. "50 ml to use up" is not.
  const tail = sized ? flat.slice(sized.index + sized[0].length).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\bcarry on\b/g, "bag").replace(/\b(can|could|may|will) (it|this|that) (?:go|come|fly)\b/g, "$1 $2") : "";
  const after = Boolean(sized) && !/\b(?:in|to|for|from|of|on|into|via|through|and|with|my|the|a)$|(?!^)\beach\b/.test(tail)
    && tail.replace(TOWNS, " ").split(" ").filter(Boolean).every((word) => TRIP.has(word));
  // No bottle is named: "shampoo 50 ml in a big dispenser" and "shampoo 50 ml to use up" still do not give the size of the container.
  if (!vessels.length) {
    // Only words about asking, having, bringing and the product itself leave the size as the size. "I want to use 50 ml", "spilt 50 ml" and "50 ml still inside" do not.
    const amount = new RegExp(`[\\d.,]*${SIZE}\\b`, "iu").exec(flat) || new RegExp(`[\\d.,]*${SIZE}`, "iu").exec(flat);
    if (!amount) return null;
    const around = `${flat.slice(0, amount.index)} # ${flat.slice(amount.index + amount[0].length)}`.toLowerCase().replace(/['\u2019](?:m|ve|re|d|s|ll)\b/g, " ").replace(/[^\p{L}\p{M}#]+/gu, " ").replace(/ +/g, " ").trim();
    const known = around.replace(TOWNS, " ").replace(PLACE_ALONE, " ").replace(PIECES, " ").replace(/\b(?:carry on|sun ?tan|sun ?screen|sun ?cream)\b/g, " ");
    if (known.split(" ").some((word) => word && word !== "#" && !TRIP.has(word) && !PRODUCT.has(word) && !ASKING.has(word))) return null;
    const after = around.slice(around.indexOf("#") + 1).trim();
    // Up to three words may name what it is: "50 ml of sun cream".
    const said = /^(?:of )?(?!in\b|inside\b|within\b|to\b|for\b|from\b|of\b|into\b)(?:(?!in\b|inside\b|within\b|to\b|for\b|from\b|into\b|and\b|on\b)\p{L}+(?: |$)){0,3}/u.exec(after)?.[0] || "";
    const more = after.slice(said.length).replace(/\bcarry on\b/g, "bag").replace(TOWNS, " ").trim();
    if (/\b(?:in|to|for|from|of|on|into|via|through|and|with|my|the|a|each)$/.test(more) || strangeHolder(flat.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\bcarry on\b/g, "bag").replace(TOWNS, " ").replace(/ +/g, " ").trim()) || /^(?:to|for) (?:use|finish|share|transfer|refill|top|decant|pour|empty|go\b|fill)/.test(more) || /\b(?:dispenser|pump|refill|big|bigger|large|larger|huge|giant|jumbo|bulk|family (?:size|pack)|bote|grande)\b/.test(after)) return null;
  }
  // "A cream containing 80 ml" says what is in it. "My cabin bag contains 30 ml of oil" names a size.
  if (!vessels.length && /(?<!\b(?:bag|luggage|baggage|case|suitcase|backpack|rucksack|handbag|carry-?on|on) )\bcontain(?:s|ing) (?:only |just |a mere |about )?\d/i.test(flat)) return null;
  // "50 ml but the bottle is bigger", "original bottle" and "my flacon contient 50 ml" leave the size open.
  if (/\b(?:but|though|although|except|however|bigger|larger|largest|biggest|holds? more|family[ -]?siz\w*|family (?:bottle|pack)|economy|value pack|original|mais|pero|aber|mas|contient|contiene|cont[eé]m|enth[aä]lt|berisi|gros|grande?|gro(?:ß|ss)e?r?)\b/i.test(flat)) return null;
  // "Big shampoo bottle, 50 ml" does not agree with itself, so nobody can say which of the two it is.
  if (vessels.length && !before.length && /\b(?:big|bigger|large|larger|huge|giant|family|jumbo|regular|normal|standard)\b/i.test(flat)) return null;
  if (vessels.length && before.length !== vessels.length && !(vessels.length === 1 && after)) return null;
  if (/\b(?:left|remaining|leftover|full[ -]?size[d]?|down to|poured?|pouring|decant\w*)\b/i.test(flat)) return null;
  if (!before.length && /\b(?:half|quarter|third|partly|partially|nearly|almost|mostly)[ -](?:\w+ )?(?:full|empty|finished)\b/i.test(flat)) return null;
  if (!before.length && new RegExp(`${SIZE}\\b(?: \\S+){0,3} (?:in|inside) (?:it|them|there)\\b`, "i").test(flat)) return null;
  const values = [...flat.matchAll(/(?:^|[^\d.,-])(\d+(?:[.,]\d+)?|[.,]\d+)\s*-?\s*(mls?|millilitres?|milliliters?|cl|l|ltrs?|litres?|liters?)\b/gi)]
    .map(([, n, unit]) => Number(n.replace(",", ".")) * (/^l/i.test(unit) ? 1000 : /^cl/i.test(unit) ? 10 : 1));
  return values[0] > 0 && values.every(n => n === values[0]) ? values[0] : null;
}

const prompts = [
  [/\b(?:insulin|hypodermic|syringes?|epipens?|glucagon)\b/, "medical", "Which airport are you leaving from? Ask its medical screening team about needles, cooling and documents."],
  [/\b(?:dexcom|cgm|glucose monitors?|glucometers?|test strips?)\b/, "device", "Which model is it? Ask your departure airport how to screen that device."],
  [/\b(?:glucose tablets?|glucose gel|glucose tabs?)\b/, "glucose", "What ingredients and strength are on the glucose product label?"],
  [/\b(?:breast ?milk|expressed milk|infant formula|baby (?:formula|milk|food|puree)|formula milk)\b/, "baby", "Which airport are you leaving from? Check its baby food or milk exception. If unclear, ask the airport."],
  [/\b(?:antibiotics?|antibotics?|zopiclone|paracetamol|prescriptions?|medicines?|medications?|melatonin|quetiapine|vyvanse|sterilising tablets?|cough syrup|doctor|prescribed)\b/, "medicine", "What active ingredient, strength and quantity are on the label? Check the destination’s medicines authority."],
  [/\b(?:stoves?|jetboil|fuel bottles?)\b/, "stove", "Has it ever held fuel? Ask the airline about residue and vapours, even in an empty bottle."],
  [/\b(?:glue|adhesive|superglue)\b/, "glue", "Does the label say flammable or toxic? Check the exact product with the airline."],
  [/\b(?:razors?|gillette|razor blades?)\b/, "razor", "Is the blade loose or fixed in a cartridge? Which airport are you leaving from?"],
  [/\b(?:knives|knife|penknife|penknives)\b/, "knife", "Is it sharp or pointed? Check the blade length and bag type with your departure airport."],
  [/\b(?:(?:hiking|walking|trekking) poles?)\b/, "poles", "Which airport are you leaving from with the poles?"],
  [/\b(?:drills?|drill bits?|tools?|saws?|screwdrivers?)\b/, "tool", "Which departure airport and bag are you using for the tool?"],
  [/\b(?:pickles?|achaar|achar|chutney)\b/, "pickle", "What fruit or vegetables are in it, and which country made it? Check any oil or brine at departure too."],
  [/\b(?:whisk(?:e)?y|wines?|alcohol|vodka|spirits?|beer|champagne|rum)\b/, "drink", "What is the total volume and alcohol percentage on the label?"],
  [/\b(?:water bottles?|bottles? of water)\b/, "water", "Will it be empty at security? Which airport are you leaving from?"],
  [/\b(?:shamp+o+|shampu|shampoe|conditioner|perfume|cologne|sunscreen|lip gloss(?:es)?|skin ?care|face mist|creams?|lotion|gels?|toothpaste|liquids?|ghee|sauces?|pastes?|jam|honey|(?:peanut|nut|cashew|almond|hazelnut|shea|body) butter|deodorant)\b/, "liquid", "Which airport are you leaving from, and which bag will it go in?"],
  [/\b(?:rendang|kueh|cakes?|noodles?|meals?|soups?|sweets|homemade|home made|sandwiches|snacks?)\b/, "food", "Does it contain meat, milk or eggs? Where was it made?"],
  [/\b(?:meat|jerky|beef|pork|chicken|lamb|sausages?|bacon|ham)\b/, "meat", "Which animal and country is it from, and how was it prepared?"],
  [/\b(?:milk|eggs?|cheese|dairy|butter)\b/, "dairy", "Where was it produced and how was it processed?"],
  [/\b(?:fruits?|apples?|mangoes?|oranges?|bananas?|vegetables?)\b/, "produce", "Is it fresh, dried or preserved, and where was it grown?"],
  [/\b(?:powders?|masala|spices?|rosin)\b/, "powder", "What ingredients are on the packet? Is it going in your cabin bag?"],
  [/\b(?:vapes?|vaping|elf ?bar|e cigarettes?|ecigs?)\b/, "vape", "Check the age rules with the destination authority. What does the label say about nicotine and volume?"],
  [/\b(?:power ?bank[s]?|portable chargers?|spare batter(?:y|ies))\b/, "battery", "What Wh rating is printed on each battery, and which bag will it go in?"],
  [/\b(?:hair straighteners?|curling irons?|straighteners?)\b/, "heat", "Does it use gas, a battery or a mains plug? Check with your airline."],
  [/\b(?:steamer|rice cooker|pedal|torch|nintendo switch|electric razor|flashlight)\b/, "appliance", "Does it contain a battery? If so, what type and rating are on the label?"],
  [/\b(?:violin|trumpet|harp|harmonicas?|guitar|cello|musical instrument)\b/, "instrument", "Which airline and what are the dimensions of the instrument case? Check its baggage limits."],
  [/\b(?:instax|photographic film|camera film)\b/, "film", "Is the film undeveloped? Ask your departure airport about hand inspection."],
  [/\b(?:wipes|wet tissues)\b/, "wipes", "Are the wipes individually moistened or packed with a separate liquid?"],
];

export function packingQuestion(text) {
  const words = text.toLowerCase().replace(/[-‐‑\s]+/g, " ");
  const match = prompts.find(([pattern]) => pattern.test(words));
  if (!match) return null;
  const [, kind, question] = match;
  if (kind === "medicine" && /\b(maybe|possibly|might|not sure (?:if|whether|what))\b/i.test(words)) return { kind, uncertainIngredient: true, question: "Can you confirm the active ingredient on the label before checking the medicine?" };
  if (kind === "medicine" && /\b(paracetamol|quetiapine|zopiclone|melatonin)\b/i.test(words)) return { kind, question: "How many days’ supply are you carrying? Ask the destination’s medicines authority about documentation." + (/\b(liquid|syrup)\b/.test(words) ? " Ask the departure airport about its liquid medicine exception." : "") };
  if (kind === "battery" && /\d\s*wh\b/i.test(words)) return { kind, question: "Which airline and how many spare batteries are you taking?" };
  if (kind === "liquid" && /\b(cabin|handbag|checked|hand luggage|hold|carry on)\b/.test(words)) {
    const ml = capacity(text);
    return { kind, liquids: true, ml, question: (ml ? ml + " ml. " : "") + "Which airport are you leaving from?" };
  }
  const liquids = ["baby", "liquid", "water", "pickle"].includes(kind);
  const ml = liquids ? capacity(text) : null;
  return { kind, liquids, ml, question: (ml ? ml + " ml. " : "") + question };
}

// Table labels and cells are kept separate from our question. No destination verdict.
const uk = "https://www.gov.uk/hand-luggage-restrictions/";
const faa = "https://www.faa.gov/hazmat/packsafe/";
const references = {
  GB: {
    knife: ["personal-items", "Knife (with a sharp or pointed blade and/or blade longer than 6cm)", "No", "Yes (check with your airline)"],
    razor: ["personal-items", "Fixed-cartridge razor blades (disposable razor)", "Yes", "Yes"],
    medical: ["essential-medicines-and-medical-equipment", "Medical equipment is screened separately."],
    syringe: ["essential-medicines-and-medical-equipment", "Hypodermic syringes", "Yes", "Yes"],
    poles: ["sports-equipment", "Walking/hiking poles", "No", "Yes"],
    drill: ["work-tools", "Drill and drill bits", "No", "Yes"],
  },
  US: {
    glue: ["adhesives", "Nonflammable, non-toxic adhesive/glue is not restricted as a hazardous material."],
    stove: ["outdoor-equipment", "Camping stoves and equipment that contain no residual fuel, vapors or other hazardous materials are allowed."],
  },
};

export function departureCode(text) {
  const match = /\b(?:from|leaving|departing)(?: the)? (UK|United Kingdom|US|USA|United States)\b/i.exec(text);
  if (!match) return "";
  return /^(uk|united kingdom)$/i.test(match[1]) ? "GB" : "US";
}

export function departureSource(code, kind, text, now = Date.now()) {
  if (kind === "medical" && /\bsyringes?\b/i.test(text)) kind = "syringe";
  if (kind === "tool" && /\bdrills?\b/i.test(text)) kind = "drill";
  const row = references[code]?.[kind];
  if (!row) return null;
  const [path, words, hand, hold] = row;
  const url = (code === "GB" ? uk : faa) + path;
  const checked = "2026-12-29";
  const name = code === "GB" ? "GOV.UK" : "FAA";
  if (now >= Date.parse(checked) + 30 * 86400000) return { url, name, checked, summary: "Check the latest wording with your departure airport." };
  return { url, name, checked, words, summary: "“" + words + "”" + (hand ? " Hand luggage: " + hand + ". Hold luggage: " + hold + "." : "") };
}

export function customsPage(country) {
  if (country.desk === "thailand") return "https://www.customs.go.th/";
  const keys = { australia: "arrival", united_kingdom: "goods", italy: "charter", india: "baggage", united_states: "cbp", uae: "government" };
  return country.sources[keys[country.desk] || "customs"]?.url || "";
}
