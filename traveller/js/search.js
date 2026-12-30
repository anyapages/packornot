// The one field at the top: a country, a medicine, or a whole question. Matches come up as you
// type. A close spelling is asked about, never assumed, and no match gives one next step.
import { visitIn } from "./passage.js";
import { plainSizes } from "./said.js";
import { LIQUIDS_ABROAD, VISA_ABROAD } from "./abroad.js";
import { LIQUIDS } from "./airport-rules.js";
import { VISA } from "./desks.js";
import { packingQuestion } from "./packing.js";
import { node } from "./dom.js";
import { asTyped, carried, find, makeIndex, medical, plain, UNSPACED } from "./find.js";
import { inEnglish } from "./tongues.js";
import { handSize, inHold, liquid, nextQuestion, ordinary, uncertainCodeine } from "./bag-questions.js";
import { category, classOf, clash, medicineQuestion, itemParts, noteOnly } from "./kinds.js";
import { groups, packetNames } from "./item-names.js";
import { showKinds } from "./kind-options.js";
import { atSecurity, departure } from "./security.js";
import { DESKS, ITEMS, the } from "./trip.js";
import { tripWords, withTo } from "./trip-words.js";

const MOST = 7;
/** Shown before anything is typed. */
const EXAMPLES = [["power-bank", "china"], ["vape", "thailand"], ["chewing-gum", "singapore"]];
/** Countries offered before the others, the last one here above all. */
const WIDELY = ["mexico", "thailand", "japan", "singapore", "united_kingdom", "united_states", "china"];
/** "Can I bring this to Singapore?" is about what is already in the bag. */
const THIS = /\b(this|these|that|it|them|(my|this) (bag|suitcase|case))\b/i;
/** What an airport counts as a liquid. No desk rules on these, the airport does. */
const LIQUID = liquid;
const ABOUT_VISA = /\b(visas?|passports?(?! ?(?:controls?|checks?|desks?|inspections?|gates?|counters?|queues?|lines?)))\b/i;
/** What may go on a plane is also up to the country it takes off in. */
const ON_THE_PLANE = ["power-bank"];
/** Airport security has a rule about these in a checked bag too. */
const CABIN_ONLY = ["battery", "vape"];
/** Words around a liquid that are no things of their own. */
const AROUND_LIQUID = /^(full|size|sized|tubes?|bottles?|jars?|packs?|pots?|big|large|small|cabin|half|empty|used|pumped|ounces?|oz|litres?|liters?|ltr|label|flammable|uht|whole|baby|toddler|infant|\d+\w*)$/i;
const packetGroups = new Set(["paracetamol-brand", ...Object.values(groups)]);
const holds = (text, words) => words.some((word) => text.includes(word));
const list = (names) => new Intl.ListFormat("en-GB").format(names);

export class Search {
  options = [];
  active = -1;
  index = null;

  /** :param check: The check beside the scene. It does what is chosen here. */
  constructor(check) {
    this.check = check;
    this.box = document.querySelector("#where");
    this.menu = document.querySelector("#matches");
    this.told = document.querySelector("#found");
    this.box.addEventListener("focus", () => this.load());
    this.box.addEventListener("click", () => { if (!this.options.length) this.look(); });
    this.box.addEventListener("input", () => this.look());
    this.box.addEventListener("keydown", (event) => this.key(event));
    // A long kind picker can scroll independently. Tab can reach the list,
    // and the combobox keeps its normal arrow and Enter behaviour.
    this.menu.addEventListener("keydown", event => {
      if (!["ArrowDown", "ArrowUp", "Escape", "Enter"].includes(event.key)) return;
      this.box.focus({ preventScroll: true });
      if (event.key === "Enter") { event.preventDefault(); this.enter(); }
      else this.key(event);
    });
    this.box.addEventListener("blur", () => {
      if (!document.body.hasAttribute("data-unknown")) this.close();
    });
    this.box.form.addEventListener("submit", (event) => { event.preventDefault(); this.enter(); });
    // Pressing a match must not take the focus out of the field first.
    this.menu.addEventListener("pointerdown", (event) => event.preventDefault());
  }

  async load() {
    this.loading ||= this.check.world.load().then(({ countries }) => {
      this.index = makeIndex({ items: ITEMS, countries });
      // Some ingredients appear only in the options of a desk question.
      // Keep direct item matches ahead of any broader medicine group.
      const taken = new Set(this.index.flatMap(entry => entry.names));
      for (const [alias, id] of Object.entries(groups)) {
        const name = plain(alias);
        const entry = this.index.find(item => item.kind === "item" && item.id === id);
        if (!entry || taken.has(name)) continue;
        entry.names.push(name);
        entry.all.push(name);
        taken.add(name);
      }
    });
    await this.loading;
  }

  /** What to offer for the text in the field. */
  async look() {
    const input = this.box.value;
    await this.load();
    if (input !== this.box.value) return;
    // Chinese, Japanese and Thai names are matched as they are. The other languages are put into plain English first.
    const read = UNSPACED.test(input) ? input : inEnglish(input).replace(/\bunread-/g, "")
      // "50 ml on the label, shampoo bottle" is a 50 ml shampoo bottle.
      .replace(/(\d ?ml) (?:right |written |printed )?on (?:the|its|my) label[,;.] (?=(?:an? |my |the )?(?:\p{L}+ )?(?:bottle|tube|jar|container)\b)/giu, "$1 ");
    const about = tripWords(read);
    this.offer(read, about);
    if (about.unboxed) this.told.append(this.told.textContent ? " " : "", "Some countries ask for the original box.");
  }

  /** Does a word belong to a thing or a place we know? Then it says nothing about passport control. */
  understood(word) {
    this.words ||= new Set([...this.index.flatMap(({ names }) => names), ...[...this.check.airports.values()].map(({ city }) => city)].flatMap((name) => plain(name).split(" ")));
    return this.words.has(word) || this.words.has(word.replace(/s$/, ""));
  }

  /** Do plain words say that they stay before passport control? */
  stays(input) { return visitIn(input, (word) => this.understood(word)) === "transit"; }

  offer(input, about) {
    // Read from what was typed: the trip words are taken out of the text below.
    this.settled = !about.city && !about.separate && this.stays(input);
    const text = withTo(carried(about.text, this.index), this.index);
    if (!text && input.trim()) {
      this.unheld = "";
      this.show([]);
      this.told.textContent = "What are you bringing?";
      return;
    }
    const { things, rest } = atSecurity(text);
    const found = find(rest, this.index);
    // Changing planes can still lead through passport control, so a stop is asked about unless plain words settle it.
    if (found.via && !this.settled) found.clarify = true;
    if (packingQuestion(text) || ordinary.test(text)) {
      // "Tablets" can be medicine, "handbag" can just describe where something is packed.
      const reject = new Set();
      if (/\b(handbag|gift|present)\b/i.test(text) && !/\b(goods|purchases?|souvenirs?)\b/i.test(text)) reject.add("goods");
      if (/\b(sterilising|glucose|medicine|antibiotic) tablets?\b/i.test(text)) reject.add("laptop");
      if (/\bcream\b/i.test(text) && !/\b(cbd|cannabis|hemp)\b/i.test(text)) {
        reject.add("cbd");
        if (/\b(skin|doctor|rash|hand|face|body|sun)\b/i.test(text) && !/\b(cheese|milk|yoghurt)\b/i.test(text)) reject.add("cheese");
      }
      if (/\bknife for fruit\b/i.test(text)) reject.add("fruit");
      if (/\brice cooker\b/i.test(text)) reject.add("cereals");
      if (/\bwater filter\b/i.test(text)) reject.add("soft-drinks");
      if (/\blaptop charger\b/i.test(text)) { reject.add("laptop"); reject.add("camera"); }
      if (/\bfor sandwiches\b/i.test(text)) reject.add("sandwich");
      if (/\bsave money\b/i.test(text)) reject.add("cash");
      for (const key of ["items", "hits"]) found[key] = found[key].filter(({id}) => !reject.has(id));
    }
    // A route can combine one connection with one destination. Offer longer routes one desk at a time.
    if (found.via && (!found.countries.length || !found.via.desk || found.stops.length > 1)) {
      found.countries.unshift(...found.stops);
      found.airportsOnly = found.stops.map(place => place.id);
      delete found.via;
    }
    const exactPlaces = found.hits.filter(entry => entry.kind === "country" && entry.names.includes(plain(rest)));
    if (exactPlaces.length > 1) {
      found.countries = exactPlaces;
      found.hits = [];
    }
    if (found.countries.length > 1 && /\bkorea\b/i.test(text)) {
      found.countries = found.countries.map(place => {
        if (place.id === "KP") return { ...place, name: "North Korea" };
        if (place.id === "KR") return { ...place, name: "South Korea" };
        return place;
      });
    }
    const destination = found.countries[0] || exactPlaces[0];
    if (destination && !destination.desk && !this.aboutVisa(text) && found.countries.length <= 1) {
      this.unheld = "";
      document.body.removeAttribute("data-unknown");
      // Airport security where they take off can still have a rule, whatever the destination is.
      const security = things.length > 0 && !medicineQuestion(text);
      this.show([...(security ? [this.liquids(found, things)] : []), this.country(destination)]);
      this.told.textContent = destination.name + " is outside our 40 country desks." + (security ? " We can still show airport security rules." : "");
      return;
    }
    if (uncertainCodeine(text)) found.items = found.items.filter(item => item.id !== "codeine");
    if (ordinary.test(text)) {
      found.items = found.items.filter(item => item.id !== "goods" || this.check.world.desksFor("goods").includes(destination?.desk));
      if (/^(?:pens?|shoes?|headphones?)$/i.test(text.trim())) found.hits = [];
    }
    const medicine = !things.length && medicineQuestion(text);
    const wet = !medicine && (things.some(id => CABIN_ONLY.includes(id)) || !inHold(text) && (things.length > 0 || LIQUID.test(text) || holds(text, LIQUIDS_ABROAD)));
    const sized = !wet && !medicine && !found.items.length && handSize(text);
    const unknown = found.unknown.filter(word => !found.items.length || !/^(?:x\d+|original|pharmacy|script|copy|bottle|tabs?|gave|alone|pls|pocket|handbag)$/i.test(word)).filter((word) => !wet || !(LIQUID.test(word) || AROUND_LIQUID.test(word))).map((word) => asTyped(text, word));
    // A thing nobody here holds a rule for is named again on the next screen, so it is never just dropped.
    this.unheld = found.countries.length ? unknown.slice(0, 3).join(" ") : "";
    const places = found.countries;
    const visa = this.aboutVisa(text);
    const multiple = places.length > 1 && !visa;
    const parts = itemParts(text);
    const prompt = nextQuestion(text, things);
    const device = /\b(?:pens?|injectors?|cold[ -]?packs?)\b/i.test(text);
    const subject = unknown.filter(word => !/^(?:pens?|injectors?)$/i.test(word));
    const unclear = subject.length && !found.items.length && !found.near.length && !found.vague.length;
    const singleName = subject.length === 1 && places.length && (parts.length === 1 || multiple);
    if (!visa && unclear && (device || singleName && !wet && !category(text) && !prompt && !parts.some(clash))) {
      const name = subject.join(" ");
      if (!device && !multiple && destination?.desk) {
        showKinds(this, text, destination, [name]);
        this.told.append(` For ${the(destination.desk)}.`);
        return;
      }
      return this.unknownItem(name, places);
    }
    if (!visa && (multiple || found.airportsOnly || found.clarify) && !found.vague.length && !parts.some(clash) && (!wet || found.items.length)) {
      return this.routes(found, text, unknown, wet ? things : [], about.separate);
    }
    const shortItem = destination && /^(?:[a-z]{1,2})\s+(?:to|into)\s/i.test(text.trim());
    const nothing = Boolean(text.trim()) && !wet && !found.hits.length && !found.items.length && !found.near.length && !found.vague.length && !(VISA && this.aboutVisa(text)) && (shortItem || unknown.length > 0 || !found.countries.length || category(text) || /\btablets?\b/i.test(text));
    const airport = wet && departure(text, this.check.airports.values());

    if (!found.items.length && !wet && !this.aboutVisa(text) && !medicine && noteOnly(text) && !category(text)) {
      this.show([]);
      this.told.textContent = "What are you bringing?";
      return;
    }
    const classified = classOf(text) && !found.items.length && !prompt && !wet;
    const unsupported = destination?.desk && found.items.length === 1 && !wet && !prompt &&
      category(text) && !this.check.world.desksFor(found.items[0].id).includes(destination.desk);
    if (!this.aboutVisa(text) && parts.length && (parts.some(clash) || sized || !found.items.length && medicine || classified || unsupported || nothing && !prompt ||
      parts.length > 1 && parts.some(part => {
        const one = find(part, this.index);
        return !one.items.length && !one.hits.length && (one.unknown.length || atSecurity(part).things.length || LIQUID.test(part));
      }))) return showKinds(this, text, destination, parts);
    if (!wet && !found.items.length && !found.hits.length && !this.aboutVisa(text) && prompt) {
      document.body.toggleAttribute("data-unknown", true);
      this.unheld = "";
      const customs = destination?.desk && DESKS[destination.desk].customs;
      const options = customs ? [{ text: destination.name + " customs", note: "Open official page", pick: true, go: () => window.open(customs, "_blank", "noopener,noreferrer") }] : [];
      if (/\b(?:razors?|gillette)\b/i.test(text)) options.unshift(this.liquids(found, ["cartridge"]), this.liquids(found, ["razor"]));
      this.show(options);
      this.told.textContent = unknown.length === 1 && destination?.desk ? `“${unknown[0]}” in ${the(destination.desk)}. ${prompt}` : "“" + text + "” " + prompt;
      return;
    }
    const wide = { ...found, airport, things: wet ? things : [], items: this.withFood(found, wet ? things : []) };
    const named = this.offers(wide, text);
    // A country's own rule goes first. Its answer shows what airport security says as well.
    const both = wet && named[0]?.sure && wide.items.some(({ id }) => this.check.world.desksFor(id).includes(found.countries[0]?.desk)) ? 1 : 0;
    const offers = text.trim() ? [...named.slice(0, both), ...(wet ? [this.liquids({ ...found, airport }, things)] : []), ...named.slice(both)].slice(0, MOST) : this.start();
    if (wet && /\b(?:razors?|gillette)\b/i.test(text) && !things.some(id => ["cartridge", "razor"].includes(id))) {
      offers.splice(1, 0, this.liquids(found, [...things, "cartridge"]), this.liquids(found, [...things, "razor"]));
    }
    document.body.toggleAttribute("data-unknown", nothing);
    this.show(nothing || found.near.length ? offers.slice(0, 4) : offers, { unknown: wet ? [] : unknown, vague: found.vague, noCountry: found.items.length > 0 && !found.countries.length, lost: nothing && !found.countries.length ? text : "" });
    if (!destination && found.hits.some(item => packetGroups.has(item.id) && item.names.includes(plain(text)))) {
      this.told.textContent = "What active ingredients are on the packet? Choose a country to check.";
    } else if (destination?.desk === "australia" && wide.items.some(item => item.id === "vape")) this.told.textContent = "Check age and personal use before travelling.";
    else if (airport && prompt.startsWith("Which airport")) this.told.textContent = "Leaving " + airport.city + " (" + airport.code + ")";
    else if (prompt && (wet || wide.items.some(item => item.id === "power-bank"))) this.told.textContent = prompt;
    else if (destination?.desk && prompt && wide.items.length && !wide.items.some(({ id }) => this.check.world.desksFor(id).includes(destination.desk))) this.told.textContent = prompt;
  }

  unknownItem(name, places) {
    this.unheld = name;
    document.body.toggleAttribute("data-unknown", true);
    const options = places.length ? places.map(place => place.desk ? this.pictures(place, name) : this.country(place)) : [this.pictures(null, name)];
    this.show(options.map(option => ({ ...option, pick: true })));
    const where = places.length ? " for " + list(places.map(place => place.name)) : "";
    const missing = places.filter(place => !place.desk).map(place => place.name);
    this.told.textContent = `We found no rule about ${name}${where}. If it is medicine, what active ingredient is on the packet?`
      + (missing.length ? ` We have no desk for ${list(missing)}.` : "");
  }

  routes({ countries, from, via, airportsOnly, clarify, matched, items }, text, unknown, things, separate = false) {
    const options = countries.flatMap(place => {
      if (!place.desk) return [this.country(place)];
      const airportOnly = airportsOnly?.includes(place.id);
      const choice = transit => {
        const by = { airportOnly: Boolean(airportOnly && transit), from: from?.id, stop: via?.desk, visit: transit ? "transit" : "enter", matched, things };
        if (items.length) return this.whole(items, place, text, by);
        return { text: place.name, note: by.airportOnly ? "Changing planes only" : "Entering the country", go: () => this.check.showBag({ to: place.desk, ...by }) };
      };
      return clarify && (airportOnly || via) ? [choice(true), choice(false)] : [choice(true)];
    });
    const choose = options.length > 1;
    document.body.toggleAttribute("data-unknown", choose);
    this.show(options.map(option => ({ ...option, pick: choose })), { unknown });
    const missing = countries.filter(place => !place.desk).map(place => place.name);
    const question = clarify ? (separate ? "Ask your airlines if you must go through passport control. " : "") + "Will you stay in the airport or enter the country?" : choose ? "Which country should we check first?" : "";
    this.told.textContent = [question, missing.length ? `We have no desk for ${list(missing)}.` : "", this.told.textContent].filter(Boolean).join(" ");
  }

  start() {
    const ask = ([item, desk]) => this.whole([this.index.find(({ kind, id }) => kind === "item" && id === item)], this.index.find((entry) => entry.desk === desk));
    return [{ text: "Pack my bag", id: "own-trip", go: () => this.check.showBag() }, ...(VISA ? [{ text: "Do I need a visa?", note: "Choose your passport", go: () => this.check.line?.ask() }] : []), { text: "See the world map", go: () => this.check.world.show() }, ...EXAMPLES.map(ask)];
  }

  country(entry, lead = "") {
    return { text: `${lead}${entry.name}`, ...(lead ? { near: true } : {}), note: entry.desk ? "Has a desk" : "No desk yet", go: () => (entry.desk ? this.check.showBag({ to: entry.desk }) : this.check.showCountry(entry.id)) };
  }

  aboutVisa(text) { return ABOUT_VISA.test(text) || holds(text, VISA_ABROAD); }

  /** :param things: What airport security has a rule of its own for, such as a snow globe. */
  liquids({ items = [], countries: [country], from, via, airport }, things, sentence = this.box.value) {
    const text = things.length ? `${list(things.map((id) => LIQUIDS.things[id].name))} at security` : "Liquids at departure";
    const kind = inHold(sentence) ? "checked" : /\bhandbag\b/i.test(sentence) ? "handbag" : /\b(?:carry[ -]on|cabin|hand luggage)\b/i.test(sentence) || things.length ? "cabin" : "";
    return { text, note: "Departure airport security", go: () => {
      if (kind) this.check.chooseBag(kind);
      if (airport && this.check.line) this.check.line.from.value = airport.code;
      this.check.showBag({ ...(country?.desk ? { to: country.desk } : {}), from: airport?.country || from?.id, stop: via?.desk, items: items.map(({ id }) => id), show: "liquids", sentence: plainSizes(sentence, (word) => this.understood(word)), things });
    } };
  }

  /** No word matched, so the traveller can point at a picture instead. */
  pictures(country, typed) {
    return { text: "Choose from pictures", id: "pictures", note: country?.desk ? `For ${the(country.desk)}` : "No words needed", go: () => this.check.showPictures({ to: country?.desk || "", typed }) };
  }

  things(entries, lead = "") {
    return { text: `${lead}${list(entries.map(({ name }) => name))}`, ...(lead ? { near: true } : {}), note: "Put in the bag", go: () => this.check.showBag({ items: entries.map(({ id }) => id) }) };
  }

  /** A whole question in one press. It still asks before it contacts anyone. */
  whole(items, country, sentence = "", { from, stop, things, airport, visit = "", airportOnly = false, matched = [] } = {}) {
    // A battery size goes along only when every word around it is understood.
    const plainly = plainSizes(sentence, (word) => this.understood(word));
    const by = stop && stop !== country.desk ? stop : "";
    const exact = matched.length ? matched : items.filter(item => item.names.includes(plain(sentence))).map(item => ({ id: item.id, name: plain(sentence) }));
    const named = exact.filter(match => packetGroups.has(match.id) && items.some(item => item.id === match.id));
    const ingredients = airportOnly ? [] : (packetNames[country.desk] || []).filter(([id, name]) =>
      named.some(match => match.id === id && match.name === plain(name)));
    const names = named.map(({ name }) => asTyped(sentence, name));
    const labels = items.map(item => {
      const alias = named.find(match => match.id === item.id);
      return alias ? asTyped(sentence, alias.name) : item.name;
    });
    const route = by ? `, ${visit === "enter" ? "entering" : "changing in"} ${the(by)}` : "";
    const text = `${list(labels)} ${airportOnly ? "in transit through" : "to"} ${the(country.desk)}${route}`;
    return { text, note: by ? "Ask both sites" : "Ask its site", sure: true, go: () => this.check.ask({ items: items.map(({ id }) => id), to: country.desk, airport, from, stop: by, visit, airportOnly, names, ingredients, sentence: plainly, things }) };
  }

  /** Things without a country: the desks that have a rule for the first of them, to choose from. Nothing is chosen for the traveller. */
  where(items, sentence, by) {
    const desks = this.check.world.desksFor(items[0].id);
    const some = [...desks].sort((a, b) => WIDELY.indexOf(b) - WIDELY.indexOf(a) || DESKS[a].place.localeCompare(DESKS[b].place)).slice(0, MOST - 2);
    return some.map((desk) => ({ ...this.whole(items, { desk }, sentence, by), pick: true, sure: false }));
  }

  /** "Do I need a visa for Japan with a Ghana passport?" The country before "passport", or after "passport from", is the traveller's own. */
  visas(countries, sentence) {
    const text = ` ${plain(sentence)} `;
    const said = (words) => this.index.find(({ kind, names }) => kind === "country" && names.some((name) => words(name).some((phrase) => text.includes(` ${phrase} `))));
    const own = said((name) => [`${name} passport`, `passport from ${name}`, `passport of ${name}`]);
    const home = said((name) => [`live in ${name}`, `living in ${name}`]);
    const going = countries.filter((country) => country !== own && country !== home);
    const ask = (country) => ({ text: country ? `Do I need a visa for ${the(country.desk)}?` : "Do I need a visa?", note: own ? `${own.name} passport` : "Choose your passport", sure: Boolean(own && country), go: () => this.check.line?.ask({ to: country?.desk, passport: own?.id, home: home?.id }) });
    return going.length ? going.filter(({ desk }) => desk).map(ask) : [ask()];
  }

  /** Honey is soft food at security, and food at a desk that has a rule for all food. */
  withFood({ items, countries: [country] }, things) {
    const food = items.length || !country?.desk || !things.some((id) => LIQUIDS.things[id].food) || !this.check.world.desksFor("food").includes(country.desk) ? null : this.index.find(({ kind, id }) => kind === "item" && id === "food");
    return food ? [food] : items;
  }

  offers({ hits, matched, items: named, countries, near, vague, from, via, things, asks, airport }, sentence) {
    const by = { matched, from: from?.id, stop: via?.desk, visit: via && this.settled ? "transit" : "", things, airport: airport?.code };
    const packed = this.check.packed.map((id) => this.index.find((entry) => entry.kind === "item" && entry.id === id));
    const items = !named.length && !near.length && countries.length && THIS.test(sentence) ? packed : named;
    if (hits.length) {
      const [first] = hits;
      if (first.kind === "item" && first.names.includes(plain(sentence)) && packetGroups.has(first.id)) {
        return this.where([first], sentence, by);
      }
      const shown = hits.slice(0, MOST).map((entry) => (entry.kind === "item" ? this.things([entry]) : this.country(entry)));
      return first.kind === "item" && hits.length < 3 ? [...shown, ...this.where([first], sentence)].slice(0, MOST) : shown;
    }
    const close = near.map((entry) => (entry.kind === "item" ? this.things([entry], "Did you mean ") : this.country(entry, "Did you mean ")));
    // Part of a longer word, or a letter wrong, in a writing without spaces: the whole question is asked about first.
    const perhaps = near.length && !vague.length && (asks || UNSPACED.test(sentence)) ? [countries, near.filter(({ kind }) => kind === "country")].flat().filter(({ desk }) => desk).flatMap((country) => { const some = [...items, ...near.filter(({ kind }) => kind === "item")]; return some.length ? [{ ...this.whole(some, country, sentence, by), near: true, sure: false }] : []; }).map((one) => ({ ...one, text: `Did you mean ${one.text}` })) : [];
    const both = items.length ? countries.map((country) => (country.desk ? this.whole(items, country, sentence, by) : this.country(country))) : [];
    const flying = items.filter(({ id }) => ON_THE_PLANE.includes(id) && from?.desk && this.check.world.atlas?.[from.desk]?.[id]?.transit === "asks");
    if (both.length && flying.length) both.push({ ...this.whole(flying, from, sentence), text: `${list(flying.map(({ name }) => name))}, leaving ${the(from.desk)}` });
    if (VISA && this.aboutVisa(sentence) && !near.length) return [...this.visas(countries, sentence), ...both, ...countries.map((country) => this.country(country))].slice(0, MOST);
    const which = items.length && !countries.length && !near.length ? this.where(items, sentence, by) : [];
    return [...(both.length ? [] : perhaps), ...both, ...which, ...(items.length ? [this.things(items)] : countries.map((country) => this.country(country))), ...close].slice(0, MOST);
  }

  show(options, { unknown = [], vague = [], noCountry = false, lost = "" } = {}) {
    this.lastText = this.box.value;
    this.options = options;
    this.active = -1;
    this.menu.replaceChildren(...options.map((option, i) => {
      const line = node("li");
      Object.assign(line, { id: `match-${i}`, role: "option", ariaSelected: "false" });
      if (option.id) line.dataset.testid = option.id;
      line.append(node("b", option.near ? `${option.text}?` : option.text), ...(option.note ? [node("span", option.note)] : []));
      line.addEventListener("click", () => this.choose(option));
      return line;
    }));
    const open = options.length > 0;
    this.menu.hidden = !open;
    this.menu.tabIndex = open && options.some(option => option.stay) ? 0 : -1;
    this.box.setAttribute("aria-expanded", String(open));
    this.box.removeAttribute("aria-activedescendant");
    const missing = unknown.length ? `We found no rule about ${unknown.slice(0, 3).join(" ")}.` : "";
    const which = vague.length ? `“${vague[0]}” can be many medicines. Read the active ingredient on the box.` : "";
    const where = noCountry && options[0]?.pick ? "Which country? Each one has its own rule." : "";
    const next = lost ? (medical(lost, this.index) ? "Type the active ingredient printed on the box, or choose from pictures." : "Choose from pictures, or type a country.") : "";
    this.told.textContent = where && !missing ? where : [which, missing, next].filter(Boolean).join(" ");
    this.told.dataset.count = open ? `${options.length}` : "";
  }

  close() {
    document.body.removeAttribute("data-unknown");
    this.options = [];
    this.active = -1;
    this.menu.hidden = true;
    this.box.setAttribute("aria-expanded", "false");
    this.box.removeAttribute("aria-activedescendant");
  }

  move(to) {
    if (!this.options.length) return;
    this.active = (to + this.options.length) % this.options.length;
    [...this.menu.children].forEach((line, i) => { line.ariaSelected = String(i === this.active); });
    const line = this.menu.children[this.active];
    line.scrollIntoView({ block: "nearest" });
    this.box.setAttribute("aria-activedescendant", line.id);
  }

  key(event) {
    if (event.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      if (this.options.length) this.move(this.active < 0 && step < 0 ? this.options.length - 1 : this.active + step);
      else this.look().then(() => this.move(step > 0 ? 0 : this.options.length - 1));
    } else if (event.key === "Escape") {
      if (this.options.length) { event.preventDefault(); this.close(); }
      else { this.box.value = ""; this.told.textContent = ""; this.close(); }
    }
  }

  /** Enter without a choice takes the first match. A close spelling, or a country nobody named, is only pointed at. */
  async enter() {
    if (this.active < 0 && this.options.some(option => option.stay) && this.lastText === this.box.value) return this.move(0);
    if (!this.options.length || this.active < 0) await this.look();
    if (this.active >= 0) this.choose(this.options[this.active]);
    else if (this.options[0] && !this.options[0].near && !this.options[0].pick && this.box.value.trim()) this.choose(this.options[0]);
    else if (this.options.length) this.move(0);
  }

  choose(option) {
    if (option.stay) return option.go();
    this.close();
    this.box.value = "";
    this.told.textContent = "";
    this.check.unheld = this.unheld || "";
    option.go();
  }

  /** Of several ways to hear one sentence, the one with the most names we know and the fewest we do not. The first wins a tie. */
  async clearest(texts) {
    await this.load();
    const worth = (text) => { const { hits, items, countries, unknown } = find(text, this.index); return items.length * 2 + countries.length * 2 + Math.min(1, hits.length) - unknown.length; };
    return texts.reduce((best, text) => (worth(text) > worth(best) ? text : best));
  }

  /** Text that was heard, put in the field for the traveller to look at. */
  take(text) {
    this.box.value = text;
    this.box.focus();
    return this.look();
  }
}
