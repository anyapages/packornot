// Local routing questions. None of these is a decision about entry or security.
export function capacity(text) {
  const values = [...String(text).matchAll(/(?:^|[^\d.,-])(\d+(?:[.,]\d+)?|[.,]\d+)\s*-?\s*(ml|millilitres?|milliliters?|cl|l|ltrs?|litres?|liters?)\b/gi)]
    .map(([, n, unit]) => Number(n.replace(",", ".")) * (/^l/i.test(unit) ? 1000 : /^cl/i.test(unit) ? 10 : 1));
  return values[0] > 0 && values.every(n => n === values[0]) ? values[0] : null;
}

export const inHold = text => /\b(?:checked|check[ -]in|hold luggage|hold bag|in (?:the |my |a )?hold|suitcase)\b/i.test(text);
export const handSize = text => !inHold(text) && /\b(?:hand[ -]?(?:luggage|baggage|bag)|carry[ -]?on|cabin)\b/i.test(text)
  && /\d\s*-?\s*(?:ml|cl|l|(?:fl\.?\s*)?oz)\b/i.test(text);

export const liquid = /\b(liquids?|sun ?screen|sun ?cream|sun ?tan lotion|lotions?|shamp+o+|shamoo|shamppo|shampu|conditioner|perfumes?|parfum|cologne|aftershave|toothpaste|gels?|mouthwash|water(?![ -](?:tablets?|pills?|filter|purifier|proof|globe))|ghee|shower gel|sauces?|pastes?|lip ?gloss(?:es)?|skin ?care|face mist|serum|body butter|cream for skin|(?:skin|hand|face|rash|moisturising|shaving) cream|bottles? of water)\b/i;
export const ordinary = /\b(shoes?|trainers?|sneakers?|pens?|headphones?|earbuds?|earphones?|pacifiers?|dummies|baby wipes|sheet music|folders?|hammocks?|sleeping bag liners?|suits?|garment bags?|pens? and paper|pencils?|books?|clothes|socks?|t[ -]?shirts?|jeans|backpacks?|water filters?|moka pots?|coffee pots?|rice cookers?|usb[ -]?c hubs?|clickers?|games?|nintendo switch|pedals?|hairbrush(?:es)?|spectacles|sunglasses|watches|whistles?)\b/i;
export const uncertainCodeine = text => /\b(?:maybe|might|possibly|not sure)\b.*\bcodeine\b/i.test(text);
export function nextQuestion(text, things = []) {
  if (uncertainCodeine(text)) return "Does the label list codeine as an active ingredient?";
  if (inHold(text)) return "";
  if (/\bneedles?\b/i.test(text) && !/\b(?:sewing|knitting|embroidery|medical|insulin|injection|hypodermic|pen)\b/i.test(text)) return "Are these medical, sewing or knitting needles?";
  if (/\b(?:insulin|medical|injection|hypodermic|pen) needles?\b|\bsyringes?\b/i.test(text)) return "Which airport are you flying from with the syringes or needles?";
  if (/\b(?:insulin|humalog|novorapid|lantus|insuline|inslin)\b/i.test(text)) return "Which airport are you flying from with insulin?";
  if (/\bglucose tablets?\b/i.test(text)) return "Do you have tablets only, or are you also carrying liquid or gel?";
  if (/\b(?:glucagon|antibiotics?|antibotics?|prescribed|prescription|meds?|medication|medicine|melatonin|quetiapine|zopiclone|paracetamol|ibuprofen|amoxicillin)\b/i.test(text) && !things.includes("medicine")) {
    return /\b(?:glucagon|melatonin|quetiapine|zopiclone|paracetamol|ibuprofen|amoxicillin)\b/i.test(text)
      ? "How many days’ supply are you carrying, and is it for your own use?"
      : "What active ingredient is printed on the medicine packet?";
  }
  if (/\b(?:razors?|gillette)\b/i.test(text) && !things.includes("cartridge") && !things.includes("razor")) return "Is the razor disposable with a fixed cartridge, electric, or a safety razor with a removable blade?";
  if (/\b(?:knives|knife|penknife)\b/i.test(text) && !/\d\s*(?:cm|mm|inches)/i.test(text)) return "How long is the blade, and is it sharp or pointed?";
  if (/\b(?:glue|superglue|adhesive)\b/i.test(text) && !/flammable/i.test(text)) return "Does the label say the glue is flammable?";
  if (/\b(?:power ?banks?|portable chargers?)\b/i.test(text) && !/\b\d+\s*wh\b/i.test(text)) return "What Wh rating is printed on each power bank?";
  if (things.includes("duty-free")) return "Is it still sealed in the security bag with its receipt, and where will you change flights?";
  if (things.some(id => ["baby-food","breast-milk","medicine","medical","ice-pack","syringe"].includes(id))) return "Which airport are you leaving from so we can check its exception?";
  if (things.some(id => ["tools","knife","cartridge","razor","sharp","glue","stove","instrument","poles","straightener","spray","solid-food","battery","vape"].includes(id))) return "Which airport are you leaving from for the security check?";
  if (things.length || liquid.test(text) || handSize(text)) return capacity(text)
    ? "Which airport are you flying from with the " + capacity(text) + " ml container?"
    : "How many ml does each container hold, and which airport are you leaving from?";
  if (/\brendang\b/i.test(text)) return "Does the rendang contain meat, and where was it made?";
  if (/\b(?:meats?|beef|pork|chicken|jerky|sausages?|bacon|ham)\b/i.test(text)) return "What animal is it from, and where was it produced?";
  if (/\b(?:food|meals?|noodles?|pickle|achaar|kueh|cakes?|sweets?|soup|chocolate|biscuits?|sandwiches?|spices?|masala)\b/i.test(text)) return "Does it contain meat, milk, eggs or fresh fruit, and where was it made?";
  if (/\b(?:fruit|milk|eggs?|cheese|apples?|mangoes?|oranges?|bananas?)\b/i.test(text)) return "Where was it produced, and is it fresh or processed?";
  if (/\b(?:alcohol|whiske?y|wine|beer|vodka|spirits?)\b/i.test(text)) return "How many litres, what alcohol percentage and how old is the traveller?";
  if (/\b(?:vapes?|elf ?bar|juul|e-?cigarettes?)\b/i.test(text)) return "How old is the traveller, and does the vape contain nicotine?";
  if (/\b(?:powders?|rosin|sterilising tablets?)\b/i.test(text)) return "What ingredients are on the label, and which airport are you leaving from?";
  if (/\b(?:camera film|instax film|photographic film)\b/i.test(text)) return "Which airport will screen the film, and is it undeveloped?";
  if (/\b(?:torch|steamer|hair curler|electric razor|lantern|flashlight)\b/i.test(text)) return "Does it use a battery, mains power or fuel?";
  return "";
}
