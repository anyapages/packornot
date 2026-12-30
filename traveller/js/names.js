// Other names people use, only for finding things. A match is always shown before it is used,
// and the desk decides what the rule is. Country names in other languages come from the
// browser itself.

/** What a thing is called: for a medicine the active ingredient as it is printed on a box, and brands that contain it. */
export const MEDICINES = {
  "chewing-gum": ["gum"],
  codeine: ["codeine phosphate", "co-codamol", "paracetamol and codeine", "Tylenol 3", "Solpadeine", "Panadeine", "Nurofen Plus"],
  "nicotine-patch": ["nicotine", "nicotine patch", "nicotine patches", "nicotine gum", "nicotine chewing gum", "nicotine lozenge", "nicotine lozenges", "Nicorette", "Nicotinell", "NiQuitin"],
  pseudoephedrine: ["pseudoephedrine hydrochloride"],
  "cold-medicine": ["cold medicine", "cough medicine", "cold tablets", "cold and flu tablets", "flu tablets", "cough syrup", "decongestant", "Sudafed"],
  lisdexamfetamine: ["lisdexamfetamine dimesylate", "lisdexamfetamine mesilate", "Vyvanse", "Elvanse"],
  amphetamine: ["Adderall", "amfetamine", "dexamfetamine", "dextroamphetamine", "mixed amphetamine salts"],
  methylphenidate: ["methylphenidate hydrochloride", "Ritalin", "Concerta", "Medikinet"],
  zolpidem: ["zolpidem tartrate", "Ambien", "Stilnoct"],
  vape: ["vapes", "e-cigarette", "electronic cigarette", "vaporiser", "vaporizer"],
  paracetamol: ["acetaminophen"],
  "power-bank": ["power banks", "powerbank", "portable charger", "battery pack", "external battery", "portable battery"],
  "spare-batteries": ["battery", "batteries", "loose battery", "18650"],
  fruit: ["tangerine", "tangerines", "mandarins", "clementines", "oranges", "apples", "bananas", "mangoes", "mangos", "grapes", "durian", "strawberries", "salad"],
  sandwich: ["beef sandwich", "chicken sandwich", "tuna sandwich", "burger", "sandwiches", "wrap"],
  snacks: ["crisps", "chips", "biscuits", "cookies", "sweets", "candy", "crackers"],
  shells: ["painted shell", "painted shells", "sea shell", "sea shells"],
  "sleeping-tablets": ["sleeping tablet", "sleeping pill", "valium", "diazepam", "imovane", "zopiclone"],
  painkillers: ["painkiller", "pain killer"],
  "adhd-medicine": ["adhd meds"],
};

/** Everyday words that cover several medicines, and which of ours they could mean. Never taken for granted. */
export const COULD_BE = {
  "adhd medicine": ["lisdexamfetamine", "amphetamine", "methylphenidate"], "adhd medication": ["lisdexamfetamine", "amphetamine", "methylphenidate"], adhd: ["lisdexamfetamine", "amphetamine", "methylphenidate"],
};

/** Countries, by their two-letter code: everyday names, and cities people fly to. */
export const PLACES = {
  AE: ["UAE", "Emirates", "Dubai", "Abu Dhabi", "Sharjah"], GB: ["UK", "Britain", "Great Britain", "England", "Scotland", "Wales", "Northern Ireland", "London", "Edinburgh", "Manchester"],
  US: ["USA", "America", "United States of America", "New York", "Los Angeles", "San Francisco", "Hawaii", "Honolulu", "Maui", "Miami", "Chicago", "Boston", "Atlanta", "Seattle", "Orlando", "Las Vegas"], JP: ["Tokyo", "Osaka", "Kyoto", "Okinawa", "Nippon"], SG: ["Singapore Changi", "Changi"], TH: ["Bangkok", "Phuket", "Chiang Mai", "Siam", "ประเทศไทย"],
  KR: ["South Korea", "Korea", "Seoul", "Busan"], KP: ["North Korea", "Korea", "Pyongyang"], TR: ["Turkey", "Turkiye", "Istanbul", "Antalya"], CZ: ["Czechia", "Prague"], MM: ["Burma", "Yangon"], CI: ["Ivory Coast"], SZ: ["Swaziland", "Eswatini"],
  CV: ["Cape Verde"], TL: ["East Timor"], LA: ["Laos"], RU: ["Russia", "Moscow"], NL: ["Holland", "Amsterdam"], VA: ["Holy See", "Vatican City"], CD: ["Congo", "DRC", "Kinshasa"], CG: ["Congo", "Brazzaville"], MK: ["Macedonia"], BN: ["Brunei"],
  FM: ["Micronesia"], FK: ["Falklands", "Malvinas"], IE: ["Dublin", "Republic of Ireland"], ID: ["Bali", "Jakarta"], MY: ["Kuala Lumpur", "Penang"], VN: ["Viet Nam", "Hanoi", "Ho Chi Minh City", "Saigon"], CN: ["Beijing", "Shanghai"], IN: ["Delhi", "Mumbai", "Bangalore", "Bengaluru", "Chennai", "Hyderabad", "Goa", "Bharat"],
  PH: ["Manila", "Cebu"], AU: ["Sydney", "Melbourne", "Brisbane", "Perth"], NZ: ["NZ", "Auckland", "Wellington", "Christchurch", "Queenstown"], DK: ["Copenhagen"], SE: ["Stockholm"], NO: ["Oslo"], LT: ["Vilnius"], PL: ["Warsaw", "Krakow"], FI: ["Helsinki"], FR: ["Paris"], ES: ["Barcelona", "Madrid", "Mallorca", "Tenerife", "Canary Islands"], PT: ["Lisbon", "Madeira", "Azores"], IT: ["Rome", "Milan", "Sicily"], DE: ["Berlin", "Frankfurt", "Munich"],
  GR: ["Athens", "Crete"], CH: ["Zurich", "Geneva"], AT: ["Vienna"], QA: ["Doha"], SA: ["Saudi", "KSA", "Riyadh", "Jeddah"], EG: ["Cairo"], MA: ["Marrakech", "Marrakesh"], ZA: ["Cape Town", "Johannesburg"], KE: ["Nairobi"], MX: ["Cancun"], BR: ["Rio de Janeiro", "Sao Paulo"], CA: ["Toronto", "Vancouver", "Montreal"], LK: ["Ceylon", "Colombo"], IR: ["Persia"], BS: ["The Bahamas"], TZ: ["Zanzibar"],
};

/** What people call themselves, for a passport field. */
export const NATIONALITIES = {
  IE: ["Irish"], GB: ["British", "English", "Scottish", "Welsh"], NL: ["Dutch"], FR: ["French"], ES: ["Spanish"], CH: ["Swiss"], DK: ["Danish"],
  SE: ["Swedish"], NO: ["Norwegian"], FI: ["Finnish"], IS: ["Icelandic"], DE: ["German"], AT: ["Austrian"], BE: ["Belgian"], PT: ["Portuguese"],
  PL: ["Polish"], CZ: ["Czech"], SK: ["Slovak"], SI: ["Slovenian"], HR: ["Croatian"], HU: ["Hungarian"], GR: ["Greek", "Hellenic"], TR: ["Turkish"],
  CY: ["Cypriot"], MT: ["Maltese"], LU: ["Luxembourgish"], EE: ["Estonian"], LV: ["Latvian"], LT: ["Lithuanian"], CN: ["Chinese"], JP: ["Japanese"],
  KR: ["South Korean"], TH: ["Thai"], VN: ["Vietnamese"], PH: ["Filipino", "Filipina"], ID: ["Indonesian"], MY: ["Malaysian"], SG: ["Singaporean"],
  IN: ["Indian"], PK: ["Pakistani"], BD: ["Bangladeshi"], NP: ["Nepali"], LK: ["Sri Lankan"], AE: ["Emirati"], SA: ["Saudi"], EG: ["Egyptian"],
  MA: ["Moroccan"], TN: ["Tunisian"], KE: ["Kenyan"], ET: ["Ethiopian"], GH: ["Ghanaian"], NG: ["Nigerian"], SN: ["Senegalese"], TZ: ["Tanzanian"],
  ZA: ["South African"], MU: ["Mauritian"], MX: ["Mexican"], BR: ["Brazilian"], CA: ["Canadian"], US: ["American"], AU: ["Australian"],
  NZ: ["New Zealander", "Kiwi"], UA: ["Ukrainian"], RU: ["Russian"], IT: ["Italian"], RO: ["Romanian"], BG: ["Bulgarian"], IL: ["Israeli"],
  TW: ["Taiwanese"],
};
