// A bag to send to a friend, as a small guessing game. The bag travels inside the link itself,
// after the #. A browser never sends that part to a website, so nothing is stored and no server
// sees it. The link holds a country and a few things. It holds no answer: the friend's own agent
// asks the desk. Whatever comes in a link was written by a stranger, so it is only ever matched
// against the names this page already knows.

/** A fair guess: few enough to read on a phone, enough to be wrong about. */
export const [LEAST, MOST] = [2, 4];

/**
 * Things that say nothing about a person's health or private life. Everything else goes into a
 * link only when the sender ticks it, so a thing that a new country file adds starts as private.
 */
const EVERYDAY = new Set(["power-bank", "spare-batteries", "laptop", "camera", "drone", "satellite-phone", "binoculars", "radar", "vape", "nicotine-pouches", "snus", "cigarettes", "cigarette-papers", "alcohol", "soft-drinks", "food", "home-made-food", "snacks", "sandwich", "cereals", "meat", "jerky", "pork", "fish", "eggs", "cheese", "fruit", "flowers", "seeds", "shells", "ivory", "jewellery", "fabric", "goods", "tax-free-shopping", "magnets", "replica-weapon", "knife", "plastic-bag", "plastic-bags", "zip-bag", "duty-free-bag", "boots", "riding-gear", "saddle", "fishing-gear"]);
export const personal = (id) => !EVERYDAY.has(id);

/** Ordinary things to hide the real one among, the most surprising to be wrong about first. */
const AMONG = ["power-bank", "drone", "fruit", "satellite-phone", "vape", "spare-batteries", "binoculars", "cheese"];

const MARK = "#bag=";
export const isLink = (hash) => hash.startsWith(MARK);

/** :returns: The address to send. The order is the alphabet's, so it gives nothing away. */
export const linkFor = (page, { to, things }) => `${new URL(page).origin}${new URL(page).pathname}${MARK}${[to, ...[...things].sort()].join(".")}`;

/**
 * :param known.desks: The countries that have a desk. :param known.items: The ids of all things.
 * :returns: { to, things }, or null when a link is broken or asks for something this page does not have.
 */
export function readLink(hash, { desks, items }) {
  if (!isLink(hash) || hash.length > 200) return null;
  const [to, ...things] = hash.slice(MARK.length).split(".");
  const right = Object.hasOwn(desks, to) && things.length >= LEAST && things.length <= MOST && new Set(things).size === things.length && things.every((id) => items.includes(id));
  return right ? { to, things } : null;
}

/** What our last check found not allowed in a country, with no question asked back. */
export const bannedIn = (rules = {}, things) => things.filter((id) => Object.hasOwn(rules, id) && rules[id].enter === "no");

/**
 * What a finished check gives a friend to guess, or null. There has to be a plain no in it: from
 * the desk just now, and at our last check too, so the link still works on the friend's screen.
 * :param answers: What the desk said about each thing. :param rules: Our last check of that country.
 */
export function gameOf({ to, answers, rules = {} }) {
  // An answer that followed a question holds something the traveller told the desk. It stays out.
  const plain = answers.filter(({ told, question, item }) => !told?.length && !question && Object.hasOwn(rules, item) && rules[item].enter !== "asks").map(({ item }) => item);
  const no = answers.filter(({ item, verdict }) => verdict === "no" && plain.includes(item)).map(({ item }) => item);
  const banned = bannedIn(rules, no);
  if (!banned.length) return null;
  const packed = [...banned, ...plain.filter((id) => !banned.includes(id))];
  const among = AMONG.filter((id) => !packed.includes(id) && Object.hasOwn(rules, id) && !["no", "asks"].includes(rules[id].enter)).slice(0, 3);
  return { to, banned, packed, among };
}

/** The things ticked at first: nothing private, one that is not allowed if it can be, and others to hide it among. */
export function firstTicks({ banned, packed, among }) {
  const open = packed.filter((id) => !personal(id));
  const known = open.filter((id) => banned.includes(id)).slice(0, 1);
  // When the one to guess is private, its place stays free until the sender ticks it.
  const mine = [...known, ...open.filter((id) => !banned.includes(id))].slice(0, MOST - 1 + known.length);
  return [...mine, ...among.slice(0, Math.max(0, MOST - 1 - mine.length))];
}

/** :param where: The country, as it is said inside a sentence. */
export const dare = (count, where) => (count === 1 ? `One thing in my bag is not allowed in ${where}. Can you guess which?` : `Something in my bag is not allowed in ${where}. Can you guess what?`);
export const riddle = (count, where) => (count === 1 ? `One thing in this bag is not allowed in ${where}. Which one?` : `Something in this bag is not allowed in ${where}. What is it?`);
