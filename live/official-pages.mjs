// The live rule check. A country's own server opens the official page, looks for the exact
// sentences this site quotes, and says when it looked. It only opens the pages named in that
// country's rules file, keeps to robots.txt, and never retries a site that refuses.
import { createHash } from "node:crypto";
import { bare, isoDay, opened, readable, statedDay } from "./page-text.mjs";
import { Robots } from "./robots.mjs";

export const AGENT = "bag-rule-check";
export const KEEP_MS = 10 * 60 * 1000;
export const PATIENCE_MS = 8000;
/** A site that turns this reader away is left alone for a minute. One that was slow or down may be asked again sooner. */
const REFUSED_KEEP_MS = 60 * 1000;
const FAILED_KEEP_MS = 8 * 1000;
const LARGEST = 6 * 1024 * 1024;

class Refused extends Error {}
/** The site hung up on this reader. That may be its way to turn programs away, so it counts as a refusal. */
const HUNG_UP = new Set(["ECONNRESET", "UND_ERR_SOCKET", "EPIPE"]);

/** The sentences that stand beside a rule: when to apply, what to bring, what happens if you go in, what changes on a day, and who needs a visa. */
export function besides(country) {
  const parts = [
    ...Object.entries(country.rules).filter(([, rule]) => rule.apply).map(([name, rule]) => [`apply:${name}`, { source: rule.source, ...rule.apply }]),
    ...Object.entries(country.papers || {}).map(([name, paper]) => [`paper:${name}`, paper]),
    ...(country.goingIn ? [["goingIn", country.goingIn]] : []),
    ...Object.entries(country.changes || {}).map(([name, change]) => [`change:${name}`, change]),
    ...Object.entries(country.entry?.rules || {}).map(([name, rule]) => [`entry:${name}`, rule]),
    ...Object.entries(country.entry?.parts || {}).map(([name, part]) => [`entry-part:${name}`, part]),
  ];
  return [...parts, ...parts.filter(([, part]) => part.local).map(([name, part]) => [`${name}:local`, part.local])];
}

/**
 * Every rule that quotes this source, as [name, sentences]. A rule counts as found only when
 * all its sentences are there: the one shown, and those behind its notes. An item's own entry
 * holds the words that name the medicine.
 */
export function quotesOf(country, key) {
  const rules = [...Object.entries(country.rules), ...(country.arrests ? [["arrests", country.arrests]] : []), ...Object.entries(country.questions || {}).map(([name, question]) => [`question:${name}`, question])].filter(([, rule]) => rule.source === key && rule.words).map(([name, rule]) => [name, [rule.words, ...(rule.also || [])]]);
  const items = country.items.filter((item) => item.named && country.rules[item.namedIn || item.enter].source === key).map((item) => [`item:${item.id}`, [item.named]]);
  // A page that has one sentence for each passport holds many for one rule.
  const beside = besides(country).filter(([, part]) => part.source === key).flatMap(([name, part]) => (part.wordsFor ? Object.entries(part.wordsFor).map(([passport, words]) => [`${name}:${passport}`, [words]]) : [[name, [part.words, ...(part.also || [])]]]));
  return [...rules, ...items, ...beside];
}

export const sentenceHash = (words) => createHash("sha256").update(words, "utf8").digest("hex");

export function sentenceHashes(quotes) {
  return [...new Set(quotes.flatMap(([, sentences]) => sentences.map(sentenceHash)))];
}

/** The fingerprint of one part of a page, from one text to the next. Empty when the part is not there. */
export function fingerprint(page, { from, to }) {
  const start = page.indexOf(bare(from));
  const end = page.indexOf(bare(to), start + 1);
  return start < 0 || end < 0 ? "" : createHash("sha256").update(page.slice(start, end)).digest("hex");
}

/** Compare one page with what we quote from it. */
export function compare(country, key, bytes) {
  const source = country.sources[key];
  const quotes = quotesOf(country, key);
  if (source.same) {
    // A PDF list: any change to the file means it has to be read again by a person.
    const same = createHash("sha256").update(bytes).digest("hex") === source.same;
    // Some documents print only a month, or no date at all. Only a full day is shown as a date.
    return { same, pageDate: same ? isoDay(source.stated || "") : "", found: same ? quotes.map(([name]) => name) : [] };
  }
  const html = new TextDecoder().decode(bytes);
  const text = readable(source.data ? opened(html) : html);
  const page = bare(text);
  // A list on a web page. Its sentence can stay while a country is added or taken off, so the
  // list itself has to be the one a person read.
  if (source.part && fingerprint(page, source.part) !== source.part.same) return { same: false, pageDate: "", found: [] };
  return { same: true, pageDate: statedDay(source, text), found: quotes.filter(([, sentences]) => sentences.every((words) => page.includes(bare(words)))).map(([name]) => name) };
}

export class OfficialPages {
  #kept = new Map();
  #good = new Map();

  /** :param shelf: Documents that several desks quote, such as the airlines' rule. One read serves all of them. */
  constructor({ country, fetch: get = fetch, now = Date.now, patience = PATIENCE_MS, shelf = new Map() }) {
    Object.assign(this, { country, get, now, patience, shelf, robots: new Robots({ get, now, agent: AGENT }) });
  }

  /** One page's check. Visitors share a result for ten minutes, and share a read that is under way. */
  read(key) {
    const kept = this.#kept.get(key);
    if (kept && (!kept.until || kept.until > this.now())) return kept.answer;
    const entry = { until: 0 };
    entry.answer = this.#open(key).then((answer) => {
      entry.until = answer.state === "read" ? Date.parse(answer.checkedAt) + KEEP_MS : this.now() + (answer.refused ? REFUSED_KEEP_MS : FAILED_KEEP_MS);
      return answer;
    });
    this.#kept.set(key, entry);
    return entry.answer;
  }

  async #open(key) {
    const source = this.country.sources[key];
    const began = this.now();
    // Some sites do not want programs, or our reader cannot check who answers. A person opened those.
    if (source.manual) return { source: key, state: "unread", why: "", tookMs: 0, last: null };
    try {
      const signal = AbortSignal.timeout(this.patience);
      // "read" is the authority's own address for programs, when it keeps one beside the page for people.
      const address = source.read || source.url;
      if (!await this.robots.may(new URL(address), signal)) throw new Refused("asks automated readers to stay away");
      const { bytes, at } = await (source.airline ? this.#shared(address) : this.#bytes(address, signal, source.read ? { "Accept-Language": "eng" } : {}).then((bytes) => ({ bytes, at: this.now() })));
      const answer = { source: key, state: "read", checkedAt: new Date(at).toISOString(), tookMs: this.now() - began, ...compare(this.country, key, bytes) };
      this.#good.set(key, answer);
      return answer;
    } catch (error) {
      const code = error.cause?.code || "";
      const refused = error instanceof Refused || HUNG_UP.has(code);
      const why = error instanceof Refused ? error.message : refused ? "closed the connection" : error.name === "TimeoutError" ? "was too slow" : "did not answer";
      return { source: key, state: "unread", why, ...(refused ? { refused } : {}), ...(error.gone ? { gone: true } : {}), ...(code ? { code } : {}), tookMs: this.now() - began, last: this.#good.get(key) || null };
    }
  }

  /** A document every desk quotes is opened once and kept as long as any page. */
  #shared(url) {
    const kept = this.shelf.get(url);
    if (kept && kept.until > this.now()) return kept.document;
    const entry = { until: this.now() + KEEP_MS, document: this.#bytes(url, AbortSignal.timeout(this.patience)).then((bytes) => ({ bytes, at: this.now() })) };
    entry.document.catch(() => { if (this.shelf.get(url) === entry) this.shelf.delete(url); });
    this.shelf.set(url, entry);
    return entry.document;
  }

  async #bytes(url, signal, more) {
    const page = await this.get(url, { headers: { "User-Agent": `${AGENT}/1.0`, Accept: "text/html,application/xhtml+xml,application/pdf", ...more }, signal });
    if ([401, 403, 429, 451].includes(page.status)) throw new Refused("refused to be read by a program");
    // A 202 is a waiting page, not the page.
    if (page.status !== 200) throw Object.assign(new Error(`status ${page.status}`), { gone: page.status === 404 || page.status === 410 });
    const parts = [];
    let size = 0;
    for await (const part of page.body) {
      size += part.length;
      if (size > LARGEST) throw new Error("too large");
      parts.push(part);
    }
    return Buffer.concat(parts);
  }
}

/** Answers GET /live/<source>. Only the sources in the rules file can be asked for. */
export function liveCheck(options) {
  const pages = new OfficialPages(options);
  return async (request) => {
    const key = new URL(request.url).pathname.split("/").at(-1);
    if (request.method !== "GET" || !Object.hasOwn(options.country.sources, key)) return Response.json({ error: "Unknown page" }, { status: 404 });
    const answer = await pages.read(key);
    const age = answer.state === "read" ? (pages.now() - Date.parse(answer.checkedAt)) / 1000 : 0;
    const share = answer.state === "read" ? Math.max(1, KEEP_MS / 1000 - age) : (answer.refused ? REFUSED_KEEP_MS : FAILED_KEEP_MS) / 1000;
    return Response.json(answer, { headers: { "Cache-Control": `public, max-age=0, s-maxage=${Math.floor(share)}`, "X-Content-Type-Options": "nosniff" } });
  };
}
