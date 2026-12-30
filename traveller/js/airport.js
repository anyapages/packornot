import { button, digest, node } from "./dom.js";
import { offlinePage } from "./keep.js";
import { day } from "./words.js";

const KEY = "airport-card-1";

// Original languages of the translated passages in the current rule books.
const languages = {
  "www.caac.gov.cn": "zh", "www.yncj.gov.cn": "zh", "npc.chinaport.gov.cn": "zh",
  "www.jining.gov.cn": "zh", "wjw.hubei.gov.cn": "zh", "wasdisobat.pom.go.id": "id",
  "ecd.beacukai.go.id": "id", "kanwilsultra.imigrasi.go.id": "id", "www.gazzettaufficiale.it": "it",
  "www.mhlw.go.jp": "ja", "www.gob.mx": "es", "podatki.gov.pl": "pl", "eli.gov.pl": "pl",
  "www.sfda.gov.sa": "ar", "www.diplomatie.gouv.fr": "fr", "douanes.sn": "fr",
  "www.customs.go.kr": "ko", "www.korea.kr": "ko", "ddc.moph.go.th": "th",
  "www.douane.gov.tn": "fr", "ticaret.gov.tr": "tr", "tthc.hue.gov.vn": "vi",
};

// Keep only the public evidence. Never persist the request, itinerary or visa reply.
export function cardFor(question, answers) {
  if (!question) return null;
  const sources = [];
  for (const answer of answers.flatMap(one => [one?.local, one])) {
    if (!answer?.words) continue;
    const { source, url, checkedAt, words, lang, translation, until, from } = answer;
    if (!source || !/^https:\/\//.test(url) || !Number.isFinite(Date.parse(checkedAt))) return null;
    const lines = [...new Set([words, ...(answer.also || [])])];
    const previous = sources.at(-1);
    if (previous && !translation && !previous.translation && previous.lang === lang &&
        previous.url === url && previous.source === source && previous.checkedAt === checkedAt &&
        previous.until === until && previous.from === from) {
      previous.lines = [...new Set([...previous.lines, ...lines])];
    } else {
      sources.push({ source, url, checkedAt, lines, lang, translation, until, from });
    }
  }
  return sources.length ? { question, sources } : null;
}

export function airportButton(question, answers, passport) {
  if (!answers[0]?.words && !answers[0]?.local?.words) return [];
  const card = cardFor(question, answers);
  if (!card) return [];
  const controls = node("div", undefined, "airport-save");
  const include = node("input");
  if (passport) {
    include.type = "checkbox";
    include.autocomplete = "off";
    const label = node("label");
    label.append(include, " Include passport country on card");
    controls.append(label);
  }
  const status = node("output");
  const save = button("Save airport card", "quiet", async () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(passport && include.checked ? { ...card, passport } : card));
    } catch {
      status.textContent = "Could not save on this device. Check browser storage.";
      return;
    }
    const ready = await offlinePage().catch(() => false);
    const target = new URL(ready ? "../saved.html#airport" : "../saved.html#online", import.meta.url);
    location.assign(target);
  });
  controls.append(save, status);
  return [controls];
}

export function savedCard() {
  try {
    const card = JSON.parse(localStorage.getItem(KEY));
    if (typeof card?.question !== "string" || !Array.isArray(card.sources) || !card.sources.length) return null;
    return card.sources.every(one => Array.isArray(one?.lines) && typeof one.url === "string" &&
      one.url.startsWith("https://") && typeof one.checkedAt === "string" && Number.isFinite(Date.parse(one.checkedAt))) ? card : null;
  } catch { return null; }
}

async function checkCopy(url, lines) {
  try {
    const id = await digest(url);
    const response = await fetch(new URL("../live/card-" + id, import.meta.url), {
      signal: AbortSignal.timeout(12000), cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer"
    });
    if (response.ok) {
      const result = await response.json();
      if (result.state === "read" && Array.isArray(result.hashes)) {
        const saved = await Promise.all(lines.map(digest));
        return saved.every(hash => result.hashes.includes(hash)) ? "" : "The official wording has changed.";
      }
    }
  } catch { /* Offline cards keep their original date and a labelled copy. */ }
  return "We couldn’t read the official page.";
}

export function openCard(root, card, issuerQuestion) {
  document.title = "Airport card";
  root.ariaLabel = document.title;
  const back = root.previousElementSibling;
  back.replaceChildren(Object.assign(node("a", "Back to the bag"), { href: "./" }));
  root.className = "airport-card";
  if (card.sources.length > 2 || JSON.stringify(card).length > 1200) root.classList.add("long-card");
  const schengen = card.question === issuerQuestion;
  const title = node("h1", schengen ? "Can I arrive in one Schengen country with a visa from another?" : card.question);
  title.tabIndex = -1;
  root.replaceChildren(title);
  if (schengen) root.append(node("p", card.question, "official-question"));
  if (card.passport) root.append(node("p", "Passport country: " + card.passport));
  for (const { lines, translation, source, url, checkedAt, lang, from, until } of card.sources) {
    const status = node("p", "Saved copy · Checked " + day(checkedAt), "credit");
    status.setAttribute("role", "status");
    const copy = node("div");
    copy.hidden = true;
    root.append(status, copy);
    if (from || until) copy.append(node("p", [from && "From " + day(from), until && "Until " + day(until)].filter(Boolean).join(" · ")));
    const original = lang || (translation && languages[url.split("/")[2]]) || "en";
    for (const words of lines) copy.append(Object.assign(node("blockquote", words), { lang: original, dir: "auto" }));
    if (translation) copy.append(node("p", "English translation: " + translation));
    const link = node("a", source);
    if (/^https:\/\//.test(url)) link.href = url;
    const credit = node("p", undefined, "credit");
    credit.append(link);
    root.append(credit);
    checkCopy(url, lines).then(warning => {
      if (warning) {
        status.textContent = warning + " Last checked " + day(checkedAt) + ".";
        const history = node("details");
        history.append(node("summary", "Show earlier wording"), copy);
        status.after(history);
      }
      copy.hidden = false;
    });
  }
  const buttons = node("div", undefined, "buttons");
  buttons.append(button("Print", "quiet", () => window.print()), button("Delete card", "quiet", () => {
    localStorage.removeItem(KEY);
    location.reload();
  }));
  const mark = node("p", undefined, "guide-mark");
  mark.append(Object.assign(node("img"), { src: "logo.svg", alt: "", width: 28, height: 28 }), "Pack or Not, unofficial guide");
  root.append(buttons, mark);
  if (location.hash === "#online") buttons.append(node("p", "Saved here. Offline access is unavailable."));
  title.focus();
  scrollTo(0, 0);
  window.addEventListener("storage", event => { if (!event.key || event.key === KEY) location.reload(); });
  window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
}
