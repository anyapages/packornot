// The things most people ask about, with a short name for the picture. Every other thing in the
// bag comes from the country files: when one desk has a rule for it, it can be packed.
export const ITEMS = [
  ["power-bank", "Power bank", "Power bank"], ["codeine", "Codeine painkillers", "Codeine"], ["cold-medicine", "Cold or cough medicine", "Cold medicine"],
  ["nicotine-patch", "Nicotine gum or patches", "Nicotine gum"], ["vape", "Vape", "Vape"], ["pseudoephedrine", "Pseudoephedrine tablets", "Pseudoephedrine"],
  ["lisdexamfetamine", "ADHD medicine with lisdexamfetamine", "Lisdexamfetamine"], ["amphetamine", "ADHD medicine with amphetamine", "Amphetamine"],
  ["methylphenidate", "ADHD medicine with methylphenidate", "Methylphenidate"], ["zolpidem", "Zolpidem sleeping tablets", "Zolpidem"], ["paracetamol", "Paracetamol", "Paracetamol"],
].map(([id, name, short]) => ({ id, name, short }));

/** Short names for the picture, where the first words of the long one would mislead. */
const SHORTS = {
  "paracetamol-brand": "Branded paracetamol", cheese: "Cheese", "satellite-phone": "Satellite phone", dextromethorphan: "Dextromethorphan", fruit: "Fresh fruit", "prescription-medicine": "Prescription",
  shells: "Shells", "duty-free-bag": "Duty free bag", fish: "Fish", jerky: "Jerky", knife: "Knife", goods: "A present", ampoule: "Glass ampoules", "replica-weapon": "Toy gun", saddle: "Used saddle",
};

/** Things that only some desks have a rule for, the most widely known first. */
export function moreItems(countries, medicines = {}) {
  const known = new Set(ITEMS.map(({ id }) => id));
  const more = new Map();
  for (const { items, questions = {} } of countries) for (const { id, name, aliases: names, enter = "" } of items) {
    if (known.has(id)) continue;
    // "Diazepam" is found as a sleeping tablet, because that is where the desks ask about it.
    const asked = id !== "sandwich" && id !== "snacks" && questions[enter.slice(1)];
    const aliases = [...names, ...(asked?.many ? asked.options.map(({ say }) => say).filter((say) => /^\p{L}{7,}$/u.test(say)) : [])];
    const entry = more.get(id) || { id, name, short: SHORTS[id] || (name.length < 18 ? name : name.split(/ with | for | in /)[0]), aliases: [], desks: 0 };
    entry.aliases = [...new Set([...entry.aliases, ...aliases])];
    entry.desks += 1;
    more.set(id, entry);
  }
  const all = [...more.values()].sort((a, b) => b.desks - a.desks || a.name.localeCompare(b.name));
  // "Cheese" is a thing of its own, so it is no other name for meat, even where one desk treats them alike.
  const own = new Map([...ITEMS, ...all].flatMap(({ id, name }) => [id.replaceAll("-", " "), name.toLowerCase()].map((word) => [word, id])));
  const taken = new Set(Object.entries(medicines).flatMap(([id, list]) => (more.has(id) ? [] : list.map((word) => word.toLowerCase()))));
  for (const entry of all) entry.aliases = entry.aliases.filter((alias) => (own.get(alias.toLowerCase()) || entry.id) === entry.id && !taken.has(alias.toLowerCase()));
  return all;
}
