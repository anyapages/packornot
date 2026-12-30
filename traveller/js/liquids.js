// Liquids at security depend on the airport, so this is the one rule no country's desk can
// give. Everybody is told 100 ml. More is only said when that airport's own page says it, with
// its sentence and the time we read it.
import { airportButton } from "./airport.js";
import { LIQUIDS, SAVED, HASHES } from "./airport-rules.js";
import { link, quote, source } from "./answers.js";
import { node } from "./dom.js";
import { checked, day } from "./words.js";

const OLDEST_CHECK_MS = 30 * 24 * 60 * 60 * 1000;


/** What an airport's page said when we last read it, or nothing when its sentence is gone or the check is old. */
function read(code, checks = SAVED) {
  const rule = LIQUIDS.rules[code];
  const check = checks[rule?.source];
  return rule && check?.checkedAt && check.same && check.found.includes(code) && Date.now() - Date.parse(check.checkedAt) < OLDEST_CHECK_MS ? { rule, check } : null;
}

/** Ask our own server to open the airport's page now. Only the airport's code is sent. */
async function open(key) {
  try {
    const answer = await fetch(new URL(`../live/${key}`, import.meta.url), { signal: AbortSignal.timeout(12000) });
    const check = answer.ok && await answer.json();
    if (check.state === "read" && Array.isArray(check.found) && Number.isFinite(Date.parse(check.checkedAt))) {
      return { ...check, live: true, age: Math.max(0, Math.round((Date.now() - Date.parse(check.checkedAt)) / 1000)) };
    }
  } catch { /* Never substitute a saved verdict for a failed read. */ }
  return { unread: true };
}

/** One airport: its limit, and the sentence behind it. :param to: The desk the flight goes to. */
export function limitAt(code, to = "", checks = SAVED) {
  const known = read(code, checks);
  if (known) {
    const { rule, check } = known;
    const part = { ...rule, ...(rule.notTo?.[to] || {}) };
    return { own: true, live: check.live, also: rule.also || [], maxMl: part.maxMl, say: part.say, words: part.words, checkedAt: check.checkedAt, sha256: HASHES.get(part.words), ...LIQUIDS.sources[rule.source], source: LIQUIDS.sources[rule.source].name, checked: checked({ live: false, age: null, ...check }) };
  }
  const general = read("general", checks);
  return { own: false, maxMl: general?.rule.maxMl, say: general ? general.rule.say : "No current rule", ...(general ? { words: general.rule.also[0], also: [general.rule.words, ...(read("pasteUK", checks)?.rule.also || [])], checkedAt: general.check.checkedAt, sha256: HASHES.get(general.rule.also[0]), url: LIQUIDS.sources.general.url, source: LIQUIDS.sources.general.name, checked: checked({ live: false, age: null, ...general.check }) } : {}) };
}

const PLACE = { GB: "the UK", US: "the US", CA: "Canada", AIRLINES: "the airlines’ rules" };

/** The sentences we hold about one thing, the country they leave from first. A sentence that is gone from its page is left out. */
export function sentencesFor(id, country = "", checks = SAVED) {
  return LIQUIDS.things[id].rules.map(code => read(code, checks)).filter(Boolean).map(({ rule, check }) => ({ country: rule.in, place: PLACE[rule.in], words: rule.words, checkedAt: check.checkedAt, sha256: HASHES.get(rule.words), also: rule.also || [], alsoHashes: (rule.also || []).map((words) => HASHES.get(words)), first: rule.in === country, ...LIQUIDS.sources[rule.source], checked: checked({ live: false, age: null, ...check }) }))
    .sort((a, b) => Number(b.first) - Number(a.first));
}

/** Toothpaste, a snow globe, breast milk: what official pages say about this very thing at security. */
function thing(id, countries, checks) {
  const all = sentencesFor(id, countries[0], checks);
  if (!all.length) return [];
  const { name, say, food } = LIQUIDS.things[id];
  const said = ({ place, words, also, checkedAt, sha256, alsoHashes, url, name: page, checked: when }) => {
    const line = node("p", undefined, "source");
    line.append(`In ${place}: `, link(page, url), `. We last read it: ${when}.`);
    return [line, ...quote({ words, url, checkedAt, sha256 }), ...also.flatMap((words, i) => quote({ words, url, checkedAt, sha256: alsoHashes[i] })), ...airportButton(`Can I take ${name} through security in ${place}?`, [{ source: page, words, also, url, checkedAt }])];
  };
  const box = node("div", undefined, "paste");
  box.dataset.thing = id;
  const onRoute = ({ country }) => country === "AIRLINES" || countries[0] === country;
  const local = all.filter(onRoute);
  box.append(node("h4", name));
  if (!local.length) box.append(node("p", "Ask the airport."));
  else {
    if (!["baby-food", "breast-milk", "insulin", "medical", "ice-pack", "sharp", "razor"].includes(id)) box.append(node("p", say));
    box.append(...local.flatMap(said));
  }
  const others = all.filter(rule => !onRoute(rule));
  if (others.length && ["toothpaste", "spread", "snow-globe"].includes(id)) {
    const more = node("details", undefined, "said");
    more.append(node("summary", "Examples from other countries: " + new Intl.ListFormat("en-GB").format(others.map(({ place }) => place))), ...(local.length ? [] : [node("p", say)]), ...others.flatMap(said));
    box.append(more);
  }
  if (food) box.append(node("p", "This is about security. Whether a country lets you bring food in is another rule."));
  return [box];
}

export { capacity } from "./bag-questions.js";

// A connection changes the next flight, including Heathrow's Australia exception.
export function legs(out, home, to) {
  return [...out.map((place, i) => ({ ...place, way: i ? "Changing in" : "From",
    to: i === out.length - 1 ? to : out[i + 1].desk || (out[i + 1].country === "AU" ? "australia" : "") })),
    { ...home, way: "Home from", to: "" }];
}

export function comparison(limit, ml, kind, things = []) {
  if (!ml || kind === "checked" || !limit.words) return "";
  if (things.some(id => LIQUIDS.things[id].exempt || ["duty-free", "snow-globe"].includes(id))) return "Check the separate rules below.";
  const max = limit.maxMl;
  if (!max) return "";
  const basis = !limit.own ? "general guidance" : limit.say.includes("checkpoints") ? "the conventional checkpoint limit" : "the container limit";
  // The size may have been read from a sentence, so the answer says which container it is about.
  return `A ${ml} ml container is ${ml > max ? "over" : "within"} ${basis}.`;
}

export function sizeField(ml, update) {
  const label = node("label", ml ? "Container size (ml)" : "What size is the container in ml?", "capacity");
  const input = Object.assign(node("input"), { type: "number", min: "0.001", step: "any", inputMode: "decimal", value: ml || "", autocomplete: "off" });
  input.addEventListener("input", () => update(input.valueAsNumber > 0 ? input.valueAsNumber : null));
  label.append(input);
  return label;
}

/**
 * :param things: What the traveller asked about, by the names in airport-rules/liquids.json.
 * :param out: The airports where the bag goes through security on the way: { code, city }.
 * :param home: Where the way back starts. :param to: The desk of the country they fly to.
 */
export function liquidsCard({ out, home, to, things = [], kind = "cabin", ml = null, onSize, compact = false, formatEvidence }) {
  const box = node("section", undefined, "liquids");
  box.dataset.testid = "liquids";
  const [dry, wet] = [things.filter((id) => LIQUIDS.things[id].dry), things.filter((id) => !LIQUIDS.things[id].dry)];
  const countries = [...out, home].map(({ country }) => country);
  const first = out[0];
  if (things.length || ml || onSize || compact) box.append(node("p", "Security when leaving " + first.city + " (" + first.code + ")"));
  const lead = node("div");
  const list = node("ul");
  const homeList = node("ul");
  const returning = node("details", undefined, "said");
  returning.append(node("summary", "Flying back from " + home.city + "?"), homeList);
  const hold = kind === "checked";
  const route = legs(out, home, to);
  const special = wet.some(id => LIQUIDS.things[id].exempt || ["spray", "duty-free", "snow-globe"].includes(id));
  const evidence = (said, question) => [
    ...quote(said), source(said), node("p", "Checked " + said.checked, "note"), ...airportButton(question, [said])
  ];
  const checks = {};
  function fill() {
    lead.replaceChildren();
    if (hold) {
      const known = first.country === "GB" && !special && read("holdUK", checks);
      if (known) {
        const { rule, check } = known;
        const page = LIQUIDS.sources[rule.source];
        lead.append(node("h2", "Check it in if possible"),
          node("p", "GOV.UK gives no bottle size limit for the hold on UK departures. Ask your airline."),
          ...evidence({ ...page, source: page.name, words: rule.words, sha256: HASHES.get(rule.words),
            checkedAt: check.checkedAt, checked: checked({ live: false, age: null, ...check }) }, "Where should I pack liquids flying from the UK?"));
        formatEvidence?.(lead, { ...page, live: check.live, checkedAt: check.checkedAt });
      } else {
        lead.append(node("h2", "Ask your airline"), node("p", wet.includes("spray") ?
          "Ask about checked baggage limits for this spray." : "We have no checked suitcase limit for this bottle."));
      }
      return;
    }
    const limits = route.map(leg => limitAt(leg.code, leg.to, checks));
    const limit = limits[0];
    const bag = kind === "handbag" ? "handbag" : "cabin bag";
    const uncertain = rule => !rule.own || !rule.maxMl || rule.say.includes("checkpoints");
    const next = limits.slice(1, out.length).findIndex(rule => uncertain(rule) || ml > rule.maxMl);
    let title = "Ask the airport";
    let reason = "We have no current rule for " + first.city + " airport.";
    if (special) {
      reason = "Check the separate rules below.";
    } else if (!ml) {
      title = "Check the bottle size";
      reason = "Use the container size, even if it is only partly full.";
    }
    else if (limit.own) {
      reason = first.city + " allows " + limit.say + ".";
      if (uncertain(limit)) reason = "The limit depends on your checkpoint at " + first.city + ".";
      else if (ml > limit.maxMl) title = "Not in your " + bag;
      else if (next >= 0) reason = "Check the limit when changing in " + route[next + 1].city + ".";
      else title = "Fine in your " + bag;
    }
    lead.append(node("h2", title), node("p", reason));
    if (limit.own && !special) lead.append(...evidence(limit, "What is the " + first.city + " cabin liquid limit?"));
    formatEvidence?.(lead, limit);
    list.replaceChildren();
    homeList.replaceChildren();
    route.forEach(({ city, way }, i) => {
      const { own, say, ...said } = limits[i];
      if (!i && own && !special) return;
      const line = node("li");
      line.append(node("span", `${way} ${city}`), node("strong", say));
      const result = comparison({ own, say, ...said }, ml, kind, things);
      if (result) line.append(node("p", result));
      if (!own) line.append(node("p", !said.words ? `We have no current rule for ${city} airport. Ask the airport.` : `We have no current rule for ${city} airport. The 100 ml limit is general guidance. Ask the airport before you pack more.`, "note"));
      const more = node("details", undefined, "said");
      more.append(node("summary", own ? "The airport’s own words" : "Why 100 ml?"), ...quote(said), ...(said.url ? [source(said)] : []), ...(said.checked ? [node("p", `We last read it: ${said.checked}.`, "note")] : []));
      if (!own && read("pasteUK", checks)) more.append(...quote({ ...said, words: LIQUIDS.rules.pasteUK.also[0], sha256: HASHES.get(LIQUIDS.rules.pasteUK.also[0]) }));
      if (said.url) line.append(more, ...airportButton(
        `What is the ${own ? city : "general"} cabin liquid limit${ml ? " for a " + ml + " ml container" : ""}?`, [said]));
      (compact && i === out.length ? homeList : list).append(line);
    });
  }
  const liquids = wet.length || (!dry.length && (ml || onSize || compact));
  const codes = new Set(dry.flatMap(id => LIQUIDS.things[id].rules));
  if (liquids) {
    if (hold) {
      if (wet.includes("glue")) for (const code of LIQUIDS.things.glue.rules) codes.add(code);
      if (first.country === "GB" && !special) codes.add("holdUK");
    } else {
      for (const leg of route) codes.add(LIQUIDS.rules[leg.code] ? leg.code : "general");
      for (const id of wet) for (const code of LIQUIDS.things[id].rules) codes.add(code);
    }
  }
  const keys = [...new Set([...codes].map(code => LIQUIDS.rules[code].source))];
  const pending = node("p", "Checking the official pages…");
  box.append(pending);
  Promise.all(keys.map(open)).then(results => {
    pending.remove();
    keys.forEach((key, index) => { checks[key] = results[index]; });
    for (const code of codes) {
      if (read(code, checks)) continue;
      const key = LIQUIDS.rules[code].source;
      const reason = checks[key].unread ? "We couldn’t read the official page." : "The official wording has changed.";
      const date = SAVED[key]?.checkedAt;
      const page = LIQUIDS.sources[key];
      box.append(node("p", reason + (date ? " Last checked " + day(date) + "." : "")), link(page.name, page.url));
      return;
    }
    if (liquids) {
      fill();
      box.append(lead);
      if (ml && !onSize) box.append(node("p", ml + " ml per container"));
      if (onSize) box.append(sizeField(ml, value => { ml = value; onSize(value); fill(); }));
      if (hold && wet.includes("glue")) box.append(...thing("glue", countries, checks));
      if (!hold) {
        box.append(node("p", "Handbags and cabin bags follow the same security rule. The container size counts even when partly full.", "note"));
        if (special) box.append(node("p", "For every other liquid:"));
        box.append(list, ...wet.flatMap(id => thing(id, countries, checks)));
        if (compact) box.append(returning);
      }
    }
    if (dry.length) box.append(node("h3", "At airport security"), ...dry.flatMap(id => thing(id, countries, checks)));
  });
  return box;
}
