// Keeps each desk's own result as its code returned it, so the page shows the authority's
// words and not a model's retelling. The result passes through the desk's agent in this
// browser on its way back. This reads it there and changes nothing.
import { KINDS } from "./kinds.js";
import { LOOKS } from "./look.js";
import { asSent, DESKS, ITEMS, the } from "./trip.js";

const VERDICTS = ["fine", "papers", "permission", "no", "ask", "asks", "again"];
/** Things that a health office answers for. Everything else a desk holds no rule for is a question for customs. */
const HEALTH = new Set(["metamizole", "cold-medicine", "sleeping-tablets", "painkillers", "diet-pills", "paracetamol-brand", "adhd-medicine", "dextromethorphan", "tadalafil", "prescription-medicine", "cannabis", "cbd", "tramadol", "pregabalin", "lenses", "ampoule", "antidepressant"]);
/** A few customs addresses we hold are pages about medicine or money only. Then the office is named without a link. */
const NARROW = /medic|leczni|changes/i;
const ENTRY = ["visa", "free", "online", "ask", "again"];

function resultOf(message) {
  if (message?.role !== "tool" || typeof message.content !== "string") return null;
  try {
    const receipt = JSON.parse(message.content);
    return receipt.status === "succeeded" ? receipt.result : null;
  } catch {
    return null;
  }
}

/** Plain text and https links only, whatever a desk sends. */
export function clean(result) {
  const decisions = Array.isArray(result.decisions) ? result.decisions.slice(0, 40) : [];
  const matches = (answer) => answer && decisions.some((one) => one && one.item === answer.item &&
    one.verdict === answer.verdict && one.label === answer.label &&
    one.words === answer.words && one.url === answer.url && one.checkedAt === answer.checkedAt && one.sha256 === answer.sha256);
  const text = (value, longest = 400) => (typeof value === "string" ? value.slice(0, longest) : "");
  const link = (value) => (/^https:\/\//.test(value || "") ? value : "");
  const moment = (value) => (typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : "");
  const cited = (value, longest) => ({ checkedAt: moment(value.checkedAt), sha256: /^[a-f0-9]{64}$/.test(value.sha256) ? value.sha256 : "", words: text(value.words, longest), ...(Array.isArray(value.also) ? { also: some(value.also, 8, 640) } : {}), translation: text(value.translation), source: text(value.source, 120), url: link(value.url), file: value.file === true, by: text(value.by, 60), airline: value.airline === true });
  const said = (value) => (value ? { name: text(value.name, 120), ...cited(value), days: Number.isInteger(value.days) && value.days > 0 && value.days < 400 ? value.days : null, advice: text(value.advice), local: value.local ? { ...cited(value.local), lang: /^[a-z]{2}$/.test(value.local.lang || "") ? value.local.lang : "" } : null } : null);
  const some = (value, most, longest) => (Array.isArray(value) ? value.slice(0, most).map((one) => text(one, longest)).filter(Boolean) : []);
  // An answer goes back to the desk in brackets, so it may not hold any itself.
  const question = (value) => (value ? { id: text(value.id, 40), ask: text(value.ask, 160), help: text(value.help, 160), look: Object.hasOwn(LOOKS, value.look || "") ? value.look : "", many: value.many === true, options: (Array.isArray(value.options) ? value.options.slice(0, 8) : []).map(({ say, also }) => ({ say: text(say, 40), also: some(also, 6, 40) })).filter(({ say }) => say && !/[(),]/.test(say)) } : null);
  const day = (value) => (/^\d{4}-\d\d-\d\d$/.test(value || "") ? value : "");
  const change = (value) => (value && day(value.from) && link(value.url) ? { from: day(value.from), until: day(value.until), before: text(value.before, 120), say: text(value.say, 120), note: text(value.note), ...(["no", "permission", "papers", "ask"].includes(value.verdict) ? { verdict: value.verdict, label: text(value.label, 60) } : {}), ...cited(value) } : null);
  const code = (value) => (/^[A-Z]{2}$/.test(value || "") ? value : "");
  const whole = (value, most) => (Number.isInteger(value) && value > 0 && value <= most ? value : null);
  const page = (value) => (value && link(value.url) ? { name: text(value.name, 120), url: link(value.url) } : null);
  const beside = (value) => (value ? { ...cited(value, 640), title: text(value.title, 60), say: text(value.say, 200), months: whole(value.months, 24), days: whole(value.days, 365) } : null);
  const more = (value) => (Array.isArray(value) ? value.slice(0, 10).map(beside).filter((one) => one?.words) : []);
  const entry = (value) => (value && typeof value === "object" ? { passport: code(value.passport), home: code(value.home), verdict: ENTRY.includes(value.verdict) ? value.verdict : "ask", label: text(value.label, 90), permission: text(value.permission, 60), stay: text(value.stay, 60), until: day(value.until), ended: day(value.ended), basis: text(value.basis, 160), line: text(value.line, 80), onlyIf: text(value.onlyIf, 160), otherwise: text(value.otherwise, 60), condition: beside(value.condition), note: text(value.note), ...cited(value, 640), pageDate: day(value.pageDate), live: value.live === true, age: Number.isFinite(value.age) ? value.age : null, saved: text(value.saved, 80), apply: page(value.apply), centres: page(value.centres), window: value.window?.months || value.window?.days ? beside(value.window) : null, tip: beside(value.tip), more: more(value.more) } : null);
  return {
    desk: result.desk, visit: text(result.visit, 20), contact: result.contact ? { name: text(result.contact.name, 120), url: link(result.contact.url) } : null,
    arrests: result.arrests ? { ...cited(result.arrests), note: text(result.arrests.note) } : null,
    entry: entry(result.entry),
    ...(Array.isArray(result.routes) ? { routes: result.routes.slice(0, 40)
      .filter(route => route && typeof route.text === "string" && (route.kind === undefined || KINDS.includes(route.kind)))
      .map(route => ({ text: text(route.text, 1000), kind: route.kind })) } : {}),
    unknown: some(result.unknown, 20, 40),
    vague: some(result.vague, 20, 40),
    answers: result.answers.slice(0, 40).filter(matches).map((answer) => ({
      item: text(answer.item, 40), called: text(answer.called, 40), open: text(answer.open, 160), openAt: link(answer.openAt), name: text(answer.name, 80), label: text(answer.label, 60), told: some(answer.told, 6, 40), question: question(answer.question), note: text(answer.note), apply: said(answer.apply), goingIn: said(answer.goingIn), papers: Array.isArray(answer.papers) ? answer.papers.slice(0, 5).map(said) : [], changes: Array.isArray(answer.changes) ? answer.changes.slice(0, 4).map(change).filter(Boolean) : [], ...(answer.was ? { was: { verdict: VERDICTS.includes(answer.was.verdict) ? answer.was.verdict : "ask", label: text(answer.was.label, 60) } } : {}), ...cited(answer),
      pageDate: day(answer.pageDate), live: answer.live === true, cabin: answer.cabin === true, ...(some(answer.exceptFrom, 40, 4).length ? { exceptFrom: some(answer.exceptFrom, 40, 4) } : {}), age: Number.isFinite(answer.age) ? answer.age : null, saved: text(answer.saved, 80),
      verdict: VERDICTS.includes(answer.verdict) ? answer.verdict : "ask",
    })),
  };
}

function customsOf(desk) {
  const { place, customs = "" } = DESKS[desk] || {};
  return place ? { open: `the customs service of ${the(desk)}, or its embassy`, openAt: NARROW.test(customs) ? "" : customs } : {};
}

/** What a desk said about these things, by our own names. A thing it holds no rule for gets that as its answer. */
export function answersTo(items, heard) {
  // A desk may keep one rule under another name: asked about cheese, it answers for meat, milk and cheese.
  const mine = (one) => (items.includes(one.item) ? one : { ...one, item: items.find((id) => one.called === asSent(id)) || "" });
  const known = heard.answers.map(mine).filter(({ item }) => item);
  const none = items.filter((id) => !known.some(({ item }) => item === id)).flatMap((id) => {
    const { name } = ITEMS.find((item) => item.id === id);
    if (heard.vague.includes(asSent(id))) return [{ item: id, name, verdict: "ask", label: "Which one? Read the box", note: "That name covers many medicines. Ask again with the active ingredient printed on the box." }];
    return heard.unknown.includes(asSent(id)) ? [{ item: id, name, verdict: "ask", label: "No rule here, so ask", note: "This desk has no rule for it.", ...(HEALTH.has(id) ? {} : customsOf(heard.desk)) }] : [];
  });
  return [...known, ...none];
}

export function hearDesks(Client, onAnswer) {
  const ask = Client.prototype.chat;
  const heard = new WeakSet();
  Client.prototype.chat = function chat(request) {
    for (const message of request.messages || []) {
      if (heard.has(message)) continue;
      const result = resultOf(message);
      if (!result || !Object.hasOwn(DESKS, result.desk) || !Array.isArray(result.answers)) continue;
      heard.add(message);
      onAnswer(clean(result));
    }
    return ask.call(this, request);
  };
}

/** What each desk's code is doing right now, sent by the desk's own page in its hidden frame. */
export function watchDesks(onStep) {
  addEventListener("message", ({ data, origin }) => {
    if (data?.kind !== "bag-desk-step" || !Object.hasOwn(DESKS, data.desk) || DESKS[data.desk].origin !== origin) return;
    const text = (value) => (typeof value === "string" ? value.slice(0, 120) : "");
    const number = (value) => (Number.isFinite(value) ? value : null);
    onStep({ desk: data.desk, step: text(data.step), source: text(data.source), host: text(data.host), why: text(data.why), checkedAt: text(data.checkedAt), tookMs: number(data.tookMs), age: number(data.age), kept: number(data.kept), of: number(data.of) });
  });
}
