// Routing only. A question never grants permission. Never infer departure from the destination.
export function capacity(text) {
  const match = /(?:^|[^\d.,-])(\d+(?:[.,]\d+)?)\s*(ml|millilitres?|milliliters?|l|litres?|liters?)\b/i.exec(text);
  if (!match) return null;
  const ml = Number(match[1].replace(",", ".")) * (/^l/i.test(match[2]) ? 1000 : 1);
  return Number.isFinite(ml) && ml > 0 ? ml : null;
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
