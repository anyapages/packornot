// Everyday names for the things a desk has a rule for. A name counts only at a desk that has the
// thing, and only when no other thing there already uses it. So a country file needs no long
// list of fruit, and a new country knows a mango from the start.
const FRUIT = "mango apple banana orange pear grape lemon lime grapefruit mandarin tangerine peach apricot plum cherry strawberry raspberry blueberry blackberry berry pineapple papaya durian mangosteen lychee longan rambutan guava jackfruit melon watermelon kiwi pomegranate fig avocado tomato potato onion garlic carrot cucumber lettuce spinach cabbage broccoli aubergine courgette salad vegetable veg chilli";

export const SAME = {
  "prescription-medicine": ["prescribed medication", "prescription meds", "prescription medication", "antibiotic", "antibotic", "antibiotic tablets", "antibiotic pills"],
  fruit: [...FRUIT.split(" "), "bell pepper", "fresh herbs", "sweet potato"],
  meat: ["meat", "pork", "beef", "lamb", "mutton", "venison", "steak", "mince", "minced meat", "burger", "bacon", "ham", "sausage", "salami", "chorizo", "prosciutto", "pepperoni", "jerky", "biltong"],
  jerky: ["beef jerky", "dried meat"],
  cheese: ["cheddar", "parmesan", "brie", "camembert", "mozzarella", "feta", "gouda", "yoghurt", "milk", "dairy milk", "dairy cream"],
  eggs: ["egg"],
  fish: ["salmon", "tuna", "prawn", "shrimp", "crab", "squid"],
  snacks: ["chocolate egg", "easter egg", "chocolate", "biscuit", "cookie", "cracker", "crisp", "candy", "instant noodle", "noodle"],
  "home-made-food": ["home made", "home made cake", "homemade cake", "home made cookie", "homemade cookie", "home made bread", "homemade bread", "home made jam", "homemade jam", "homemade", "home cooked", "home baked"],
  shells: ["seashell", "sea shell"],
  sandwich: ["ham and cheese sandwich"],
  flowers: ["flower", "rose", "tulip"],
  seeds: ["seed", "seedling", "potted plant", "house plant"],
  pet: ["puppy", "kitten"],
  alcohol: ["wine", "red wine", "white wine", "sparkling wine", "champagne", "prosecco", "beer", "whisky", "whiskey", "vodka", "gin", "rum", "tequila", "brandy", "cognac", "liqueur", "spirits", "liquor"],
  cigarettes: ["cigarette", "tobacco", "rolling tobacco", "cigar"],
  cash: ["cash", "banknote", "currency", "us dollar", "usd", "euro", "eur"],
  vape: ["elf bar", "elfbar", "juul", "vaping", "vaper", "e cig", "ecig", "ecigarette", "electronic cigarette", "disposable vape", "vaping device", "vape pen", "vape liquid", "e liquid", "vaporizer"],
  "power-bank": ["powerbank", "powerbnk", "power bak", "portable phone charger", "portable charger", "power pack", "portable battery", "battery bank"],
  drone: ["quadcopter"],
  "adult-magazines": ["pornographic magazine", "porn magazine", "pornography", "pornographic"],
  "sleeping-tablets": ["sleep tablets", "sleeping tablets"],
  "adhd-medicine": ["adhd medicine", "medicine for adhd"],
  "satellite-phone": ["sat phone", "satellite telephone"],
  knife: ["knives", "pocketknife", "penknives", "pocket knife", "penknife", "kitchen knife"],
};

// Where a rule lists its meats, a meat that is not on the list stays unknown.
/** Every rule about meat as such covers these too. :returns: ids of desks that name only some meats. */
export const ANY_MEAT = ["chicken", "poultry", "duck", "turkey meat"];
export const NAMED_MEATS_ONLY = ["united_kingdom"];

/**
 * Words that make another thing of it. "Mango juice" is no fresh fruit, and "vegan sausage" is no
 * meat. The desk then says that it has no rule for it, and does not guess.
 */
export const OTHER = {
  after: { fruit: "knife juice jam cake pie bread chip crisp sauce ketchup watch phone laptop computer sweet candy tea flavour flavoured flavor flavored powder soup paste puree yogurt yoghurt pudding tart muffin cracker oil soap cream shampoo ice smoothie chutney pickle leather vape liquid".split(" "), cheese: ["cake", "cracker", "flavour", "flavoured", "sandwich"], meat: ["sandwich", "stock", "free"], eggs: ["free"], chocolate: ["milk"] },
  before: { fruit: "dried canned tinned jarred candied crystallised pickled dehydrated freeze".split(" "), meat: "vegan vegetarian veggie based fake free".split(" "), cheese: "vegan plant free peanut nut almond cashew hazelnut cocoa shea body shaving skin face sun hand rash eye night moisturising breast coconut oat soy".split(" "), eggs: ["vegan"], alcohol: "free alcoholic".split(" ") },
};

/** A brand that only ever holds one medicine. */
export const BRANDS = { valium: "diazepam", xanax: "alprazolam", ativan: "lorazepam", rivotril: "clonazepam", klonopin: "clonazepam", oxycontin: "oxycodone", imovane: "zopiclone" };

/** One form for one and many: mangoes and mango, berries and berry. */
export function one(word) {
  if (word.length < 4 || /(ss|us|is)$/.test(word)) return word;
  if (/(cookie|movie|smoothie|brownie|shoe)s$/.test(word)) return word.slice(0, -1);
  if (/ies$/.test(word)) return `${word.slice(0, -3)}y`;
  if (/(oes|sses|shes|ches|xes)$/.test(word)) return word.slice(0, -2);
  return word.endsWith("s") ? word.slice(0, -1) : word;
}
