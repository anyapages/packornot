import { creditChoices } from "./model-status.js";
import { privacy } from "./photo.js";
// The check beside the scene: guess the one banned thing in the bag, then pack your own. Each check sends
// one ordinary message through the assistant below, so the same agents and the same question
// before contact are used as for a typed message. The scene is moved by what really happens:
// the bag leaves when a desk's agent is called, the light runs down it while that desk reads
// its official pages, and things leave the bag when the desk's code has answered.
import { airportButton } from "./airport.js";
import { VISA } from "./desks.js";
import { changesOf, dates, quote, source, whole } from "./answers.js";
import { Around } from "./around.js";
import { askBack, knownAnswer } from "./ask-back.js";
import { fillBag } from "./bag-list.js";
import { answersTo } from "./desk-answers.js";
import { deskCardLink } from "./desk-card.js";
import { button, node } from "./dom.js";
import { kilometres } from "./earth.js";
import { keep, throwAway } from "./keep.js";
import { AIRLINE, bag, bankOn, cabin, leadTrip } from "./lead.js";
import { arrangeOpening, answerSheet, sheetEvidence, watchPhone } from "./phone.js";
import { quickChecks } from "./quick.js";
import { capacity, liquidsCard } from "./liquids.js";
import { nowCard } from "./now.js";
import { losePatience, silent } from "./patience.js";
import { placeOrder } from "./places.js";
import { pictures } from "./pictures.js";
import { CARE, changes, resultOf, sentences } from "./result.js";
import { RouteLine } from "./route-line.js";
import { howMany, wattWords } from "./said.js";
import { quiet, say } from "./say.js";
import { Steps } from "./steps.js";
import { recipient, deskName, draft, Talk } from "./talk.js";
import { AI_TRIES, asSent, disclosure, DESKS, ITEMS, the, trip, USUAL_ITEMS } from "./trip.js";
import { codesIn, nameCountries, visaCard } from "./visa.js";
import { asOf, dayIn } from "./when.js";
import { day, today } from "./words.js";
import { bannedIn, gameOf, isLink, readLink, riddle } from "./friend.js";
import { flightDay } from "./remind.js";
import { sendBag } from "./send.js";
import { World } from "./world.js";

/** What rests while a question is open: questions are answered in one place at a time. */
const HELD = "#assistant, .top form, #trip";
const SHORT = new Map(ITEMS.map(({ id, short }) => [id, short]));
const NAME = new Map(ITEMS.map(({ id, name }) => [id, name]));
// Two example bags. They and their trips are made up, and the page says so. Which thing is
// banned is not kept here: the country's own desk says it.
const EXAMPLES = [
  {
    to: "china", trip: "It lands in Beijing and flies on to Shanghai.", asks: "China’s desk",
    things: { "power-bank": "Power bank", zolpidem: "Sleeping tablets", dextromethorphan: "Cough syrup", paracetamol: "Paracetamol" },
    // The page says where the bag flies on to, so the agent says it too, and one question is left.
    told: { "power-bank": ["a flight inside China"] },
    onward: { code: "PVG", city: "Shanghai", lat: 31.143, lon: 121.805, desk: "" },
  },
  {
    to: "singapore", trip: "It lands in Singapore. The gum was bought abroad.", asks: "Singapore’s desk",
    things: { "nicotine-patch": "Nicotine gum", codeine: "Painkillers", zolpidem: "Sleeping tablets", paracetamol: "Paracetamol" },
  },
];

function row(...parts) {
  const element = node("div", undefined, "buttons");
  element.append(...parts);
  return element;
}

function choice(label, name, options, chosen) {
  const wrap = node("label", label);
  const select = node("select");
  select.name = name;
  for (const [value, text] of options) select.append(Object.assign(node("option", text), { value, selected: value === chosen }));
  wrap.append(select);
  return wrap;
}

function passThrough(title, animate) {
  const before = "What can I pack ";
  const final = "my trip";
  title.textContent = before + "for " + final + "?";
  const motion = globalThis.matchMedia?.("(prefers-reduced-motion: no-preference)");
  if (!motion) return;
  const line = node("span", undefined, "passing");
  const board = node("span", undefined, "trip-calendar");
  board.append(final);
  line.append("for ", board, "?");
  title.replaceChildren(before, line);
  if (!animate || !motion.matches || document.querySelector("dialog[open]")) return;

  // Decorative sheets cover the static, accessible name without moving the sentence.
  const frames = [...placeOrder(Math.random), final].map(name => {
    const frame = node("span", undefined, "leaf");
    frame.setAttribute("aria-hidden", "true");
    frame.dataset.headline = name;
    board.append(frame);
    return frame;
  });
  const events = new AbortController();
  const observer = new MutationObserver(() => {
    if (document.querySelector("dialog[open]") || document.body.dataset.screen !== "opening") finish();
  });
  let timer;
  function finish() {
    clearTimeout(timer);
    events.abort();
    observer.disconnect();
    board.removeAttribute("data-moving");
  }
  const options = { capture: true, signal: events.signal };
  for (const type of ["pointerdown", "click", "keydown", "input"]) document.addEventListener(type, finish, options);
  motion.addEventListener("change", finish, options);
  observer.observe(document.body, { subtree: true, childList: true, attributeFilter: ["open", "data-screen"] });
  document.addEventListener("visibilitychange", finish, options);
  let index = 0;
  function next() {
    if (index === frames.length) return finish();
    // Keep the previous sheet underneath until the new one has folded down.
    if (index > 1) frames[index - 2].classList.remove("under");
    if (index) frames[index - 1].classList.replace("current", "under");
    frames[index].classList.add("current");
    index++;
    timer = setTimeout(next, index === frames.length - 1 ? 500 : 345);
  }
  board.dataset.moving = "";
  next();
}

class Check {
  active = false;
  engine = null;
  trouble = "";
  answers = {};
  before = {};
  packed = [];
  steps = {};
  lists = [];
  talk = new Talk();
  /** What the traveller said about each thing. It stays here until a desk asks for it. */
  facts = {};
  guess = "";
  /** The question as it was typed in the search field. It can already hold what a desk asks next. */
  sentence = "";
  /** What they asked about that airport security has a rule for. */
  things = [];
  /** What they typed that no desk here holds. It is said again, so silence is not taken for a yes. */
  unheld = "";
  /** The exact words the traveller has just agreed to send, by pressing an answer that showed them. */
  agreedText = "";
  /** Desks the traveller said yes or no to, and desks that have replied since the last question went out. */
  agreed = new Set();
  refused = new Set();
  replied = new Set();
  world = new World(this);
  around = new Around(this);
  examples = EXAMPLES;
  waiting = null;

  /** Told of every new screen and its title, so a question asked aloud can be answered aloud. */
  onScreen = null;

  /** The line at the top of the page: from, to and passport. */
  line = null;

  /** :param scene: The 3D scene, or null where the browser cannot draw it. */
  start(root, scene, airports) {
    this.world.load().then(({ countries }) => { nameCountries(countries); if (VISA) this.line = new RouteLine(this, { airports: this.airports, countries }); }).catch((error) => console.warn("The map's data did not load", error));
    Object.assign(this, { root, scene, airports: new Map([...airports, ...Object.values(DESKS).map(({ airport: code, city, lat, lon }) => ({ ...airports.find((known) => known.code === code), code, city, lat, lon }))].map((airport) => [airport.code, airport])) });
    // Keep the route controls below the example on phones, and above the check elsewhere.
    const narrow = matchMedia("(max-width: 900px)");
    const route = document.querySelector("#trip");
    this.placeRoute = () => {
      const below = narrow.matches && document.body.dataset.screen === "question";
      const before = below ? root : document.querySelector("#guide");
      if (route && route.nextElementSibling !== before) before.before(route);
    };
    narrow.addEventListener("change", this.placeRoute);
    watchPhone();
    this.words = [...document.querySelectorAll(".intro h1, .intro .lead")].map((part) => [part, [...part.childNodes]]);
    addEventListener("click", (event) => this.heldTap(event));
    addEventListener("hashchange", () => { if (isLink(location.hash)) location.reload(); });
    if (isLink(location.hash)) { delete document.body.dataset.opening; this.openLink(); }
    else this.startTrip();
  }

  leaveOpening() {
    delete document.body.dataset.opening;
    trip.from = this.plannerFrom;
  }

  /** Straight to the traveller's own bag. The guessing game is one tap further. */
  explore() {
    this.leaveOpening();
    // Ava's stop and her airport stay with Ava.
    trip.stop = "";
    this.line?.show();
    this.showBag();
    window.scrollTo(0, 0);
  }

  playGame() {
    // The traveller's own trip waits here while an example is played.
    const { from, to, stop, airportOnly } = trip;
    // A question about passport control that has no answer yet is asked again.
    this.waiting = { from, to, stop, airportOnly, visit: document.querySelector("[name=control]")?.value ?? trip.visit };
    this.showQuestion(false);
    const name = document.querySelector(".top .name");
    name.tabIndex = -1;
    name.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  startTrip() {
    this.forget();
    this.plannerFrom = trip.from;
    Object.assign(trip, { airportOnly: false }, leadTrip());
    this.asks = trip.desks;
    this.scene?.setRoute(this.route(), 0);
    this.scene?.light();
    this.scene?.pack(Object.keys(bag));
    this.scene?.show([]);
    this.tag(bag, true);
    passThrough(this.words[0][0], !this.opened);
    this.opened = true;
    const guess = (text, approval) => button(text, "quiet", () => {
      this.approval = approval;
      this.run("layover");
    });
    const demo = node("a", "Leaving the airport?", "plain");
    demo.href = "/?demo=hotel";
    const more = node("div", undefined, "quick-links");
    const shortcuts = quickChecks(this, choice, more);
    more.append(Object.assign(node("a", "Can my power bank fly?", "plain"), { href: "#power-bank" }), demo);
    const fold = node("details", undefined, "gum");
    fold.append(node("summary", "More questions"), more);
    this.show([
      node("p", "Ava’s trip · London Heathrow → Singapore → Sydney", "itinerary"),
      node("p", "Ava has painkillers containing codeine. Does she need approval if she stays in the transit zone?", "wide-question"),
      node("p", "Ava has codeine. Does she need approval in transit?", "phone-question"),
      Object.assign(row(guess("No", false), guess("Yes", true)), { role: "group", ariaLabel: "Does Ava need approval?" }),
      shortcuts, fold,
    ], { focus: false, screen: "opening" });
    if (this.engine) this.addChat();
  }

  tripAnswer() {
    const hotel = this.next === "hotel";
    const codeine = (reply) => reply?.answers.find(({ item }) => item === "codeine");
    const singapore = codeine(this.answers.singapore);
    const australia = codeine(this.answers.australia);
    const before = codeine(this.before.singapore);
    const settled = (answer) => answer?.words && ["fine", "papers", "permission", "no"].includes(answer.verdict);
    const changed = hotel && settled(before) && settled(singapore) && before.verdict !== singapore.verdict;
    const scored = !hotel && settled(singapore) && singapore.verdict === "fine" && /do not need approval/i.test(singapore.words);
    const title = changed ? "Singapore changed its answer" : hotel ? "One night in Singapore"
      : scored ? (this.approval ? "Not this time. No approval needed in transit" : "You got it. No approval needed in transit")
      : "In the Singapore transit zone";
    const reply = (desk, answer) => answer?.label || (this.steps[desk] ? "No reply" : "Not asked");
    // The last arrival may be Sydney. Keep the bag beside the Singapore question in sync.
    this.scene?.show(singapore ? [singapore] : []);
    // The words beside the picture say the answer, so its label only names the thing.
    this.tag(singapore ? { codeine: { text: bag.codeine.text, tone: singapore.verdict } } : {});
    // An answer from a saved check says so wherever it is given, with its day.
    const savedOn = settled(australia) && !australia.live && australia.checkedAt ? day(australia.checkedAt).replace(/ \d{4}$/, "") : "";
    const parts = [
      node("h2", title), ...this.script(),
      ...(changed ? [node("p", `Singapore went from “${before.label}” to “${singapore.label}” when Ava left the airport.${settled(australia) ? ` Australia’s answer stayed the same${savedOn && `, from our check of ${savedOn}`}.` : australia ? " Australia still needs checking." : ""}`, "itinerary")] : []),
      ...(singapore?.verdict === "permission" && singapore.apply?.days === 14 && singapore.apply.words
        ? [node("p", "Apply to Singapore’s Health Sciences Authority at least 2 weeks before arrival.", "next-step")] : []),
      // The heading or the line above already gives the answer, so it is not said twice.
      node("h3", scored || changed ? "Your agent asked Singapore’s desk" : `${singapore ? "Your agent asked " : ""}Singapore’s desk · ${reply("singapore", singapore)}`),
    ];
    if (singapore && !settled(singapore)) parts.push(...whole(singapore, this.answers.singapore.contact, "", "Singapore"));
    else if (singapore) {
      if (hotel) parts.push(source(singapore));
      parts.push(...quote(singapore), ...quote(singapore.apply || {}), ...airportButton(hotel ? "Can I bring codeine painkillers into Singapore?" : "Can I take painkillers through Singapore in transit?", [singapore, singapore.apply]));
      if (!hotel) parts.push(source(singapore));
      parts.push(dates(singapore));
      if (singapore.note) parts.push(node("p", singapore.note, "note"));
    } else parts.push(node("p", "We can’t tell whether you can carry it through Singapore."));
    if (settled(singapore)) sheetEvidence(parts, singapore, hotel, scored);
    if (changed) this.oldSentence(parts, before.words);
    if (!hotel) parts.push(row(button("Leave the airport", "primary", () => {
      this.layoverJournal = this.journal("Earlier requests to Singapore and Australia");
      trip.visit = "enter";
      this.asks = [trip.desks[0]];
      delete this.steps.singapore;
      this.run("hotel");
    })));
    parts.push(button("Check power bank", "quiet", () => this.bankDates()));
    const destination = node("details", undefined, "journal");
    const papers = "prescription or letter from your doctor";
    const sydney = australia?.verdict === "papers" && australia.words?.includes(papers)
      ? savedOn ? `Bring your prescription or letter from your doctor. From our check of ${savedOn}.` : `Sydney · ${papers}` : reply("australia", australia);
    destination.append(node("summary", `Australia’s desk${hotel && settled(australia) ? " (unchanged)" : ""} · ${sydney}`));
    if (australia) destination.append(...whole(australia, this.answers.australia.contact, "", "Australia"));
    else destination.append(node("p", "Sydney entry is still unconfirmed."));
    parts.push(destination);
    parts.push(button("Check my bag", `${hotel ? "primary" : "quiet"} explore`, () => this.explore()),
      ...this.journal("See the agent requests and replies"), ...(hotel ? this.layoverJournal : []));
    this.show(parts, { screen: "answer" });
  }

  /** The sentence from before the hotel, to take to Singapore's own site. Only a press opens it. */
  oldSentence(parts, words) {
    const href = deskCardLink(DESKS.singapore.origin, trip.request({ ...trip.desks[0], visit: "transit" }), words);
    if (!href) return;
    const box = node("section", undefined, "old-sentence");
    const link = Object.assign(node("a", "Try it on Singapore’s site"), { href, target: "_blank", rel: "noopener noreferrer" });
    box.append(node("p", "Ava still has Singapore’s old sentence."), link,
      node("p", "Opens Singapore’s desk with codeine, “only in the airport” and that sentence. Not her name, passport or route.", "note"));
    // On a phone the sentence that applies now comes first.
    const at = parts.findIndex((part) => part.matches("h3"));
    parts.splice(at < 0 ? parts.findIndex((part) => part.matches(".source")) + 1 : at, 0, box);
  }

  /** The same power bank on two days, side by side. The words come from the saved airline rule. */
  bankDates() {
    this.tag();
    const days = [["31 Dec 2026", "2026-12-31"], ["1 Jan 2027", "2027-01-01"]].map(([label, date]) => ({ label, ...bankOn(date) }));
    const forbidden = ({ words = "" }) => /are forbidden/i.test(words);
    const verdict = (answer) => (forbidden(answer) ? "Not allowed" : /approval of the operator/i.test(answer.words || "") ? "Needs airline approval" : answer.text);
    const columns = node("div", undefined, "two-days");
    columns.append(...days.map((answer) => {
      const column = node("section");
      column.append(node("h3", answer.label), node("p", verdict(answer), "outcome"));
      if (forbidden(answer)) column.dataset.verdict = "no";
      if (answer.words) {
        const [key, rule] = Object.entries(AIRLINE.changes).find(([, one]) => one.words === answer.words);
        const proof = node("details", undefined, "said");
        const link = node("a", "Read the IATA page");
        Object.assign(link, { href: answer.url, target: "_blank", rel: "noopener", ariaLabel: `Read the IATA page, ${answer.label}` });
        proof.dataset.rule = key;
        proof.append(node("summary", "Official sentence"), node("blockquote", answer.words), link,
          ...airportButton(`Can I carry a 111 Wh power bank on ${answer.label}?`,
            [{ ...rule, source: AIRLINE.sources[rule.source].name, url: answer.url, checkedAt: AIRLINE.checked[rule.source] }]));
        column.append(proof);
      }
      return column;
    }));
    this.show([
      node("h2", forbidden(days[1]) && !forbidden(days[0]) ? "Banned from 1 January" : "Two dates, two checks"),
      node("p", cabin), columns,
      button("Singapore", "plain", () => this.tripAnswer()),
    ], { screen: "answer" });
  }

  /** A friend sent this bag. Our last check says whether there is anything in it to guess. */
  async openLink() {
    const sent = readLink(location.hash, { desks: DESKS, items: ITEMS.map(({ id }) => id) });
    const [title, lead] = this.words.map(([part]) => part);
    title.textContent = "A friend sent you a bag.";
    lead.textContent = "";
    const rules = sent && await this.world.load().then(({ atlas }) => atlas[sent.to], () => null);
    if (!sent) {
      this.showQuestion(false);
      lead.prepend("That link is broken. ");
      return;
    }
    const banned = bannedIn(rules || {}, sent.things).length;
    if (!banned) {
      // Never a game when there is nothing to find, and never a hint that all of it may go.
      this.showBag({ to: sent.to, items: sent.things });
      this.root.querySelector("h2").after(node("p", `A friend sent you this bag. At our last check we held no plain ban on any of it for ${the(sent.to)}. That does not mean it is allowed, so ask the desk.`));
      return;
    }
    this.showQuestion(false, { to: sent.to, asks: `the desk for ${the(sent.to)}`, sent: true, title: riddle(banned, the(sent.to)), things: Object.fromEntries(sent.things.map((id) => [id, SHORT.get(id)])) });
  }

  /** The country the bag starts in, as its two-letter code. */
  startsIn() { return this.airports.get(trip.from)?.country || ""; }

  /** The airports on the route, first to last. */
  route() {
    const places = [trip.from, ...trip.desks.map(({ desk }) => DESKS[desk].airport)].map((code) => ({ ...this.airports.get(code), desk: Object.keys(DESKS).find((desk) => DESKS[desk].airport === code) || "" }));
    return this.example?.onward ? [...places, this.example.onward] : places;
  }

  /** What was asked and a desk has not answered. Its agent may be a model that left something out. */
  missing(desk) { return trip.items.filter((id) => !this.answers[desk]?.answers.some(({ item }) => item === id)); }

  /** Is the answer about the passport still to come from this desk? */
  noEntry({ desk, entry }) { return Boolean(entry && !this.answers[desk]?.entry); }

  stopOf(desk) { return 1 + trip.desks.findIndex((entry) => entry.desk === desk); }

  addChat() {
    const shortcuts = document.querySelector("#check .quick-links");
    if (shortcuts && document.body.dataset.screen === "opening") {
      const chat = button("Chat", "plain", () => {
        const guide = document.querySelector(".stage .guide > details");
        if (guide) guide.open = true;
        const input = document.querySelector("#ns-input");
        input.focus({ preventScroll: true });
        input.scrollIntoView({ block: "center", behavior: "instant" });
      });
      chat.setAttribute("aria-controls", "assistant");
      shortcuts.append(chat);
      arrangeOpening();
    }
  }

  attach(engine) {
    this.engine = engine;
    this.addChat();
    // A desk that cannot load in a frame needs a second, explicit choice.
    // The chat is inert during guided checks. Keep its original buttons and handlers.
    const chat = document.querySelector("#ns-msgs");
    if (chat) new MutationObserver((changes) => {
      if (!this.active || !chat.closest("[inert]")) return;
      for (const change of changes) for (const prompt of change.addedNodes) {
        if (!prompt.matches?.(".ns-action-window") || prompt.parentNode !== chat) continue;
        const desk = this.asking;
        const cancel = prompt.querySelector('[data-d="cancel"]');
        // A cancelled window is a refusal, not a missing reply to retry.
        cancel?.addEventListener("click", () => this.refused.add(desk), { once: true });
        this.root.append(prompt);
        cancel?.focus();
      }
    }).observe(chat, { childList: true });
    losePatience((desk, stop) => this.slow(desk, stop));
    engine.trace.addEventListener("event", ({ detail }) => {
      if (detail.kind === "remote_call" && detail.phase === "start" && this.active) this.depart();
      // The traveller's own AI provider refused or was busy. No desk can be blamed for that.
      if (detail.kind === "model_call" && detail.phase === "end" && this.active) this.trouble = detail.status === "error" ? detail.error : "";
      if (detail.kind === "run" && detail.phase === "end" && this.running) setTimeout(() => this.runEnded(), 0);
    });
    this.ready?.();
  }

  unavailable() {
    this.show([node("h2", "The assistant could not load"), node("p", "Reload the page to try again.")]);
  }

  /** The runtime has started a call to a desk's agent, so the bag goes there. */
  depart() {
    const desk = this.asking;
    const clock = this.photoRun?.clocks.get(desk);
    if (clock && !this.again && !this.back) clock.state.textContent = "Asking";
    this.steps[desk] = new Steps(desk, { quietly: this.again || this.back });
    this.steps[desk].request = this.sending;
    this.lists.push(this.steps[desk].list);
    this.talk.agent(this.sending);
    this.root.append(this.talk.list, this.steps[desk].list);
    if (!this.scene) return;
    this.tag();
    this.scene.show([]);
    this.scene.goTo(this.stopOf(desk));
    this.scene.light(this.world.numberOf(desk));
    this.scene.scan(true);
  }

  /** A step inside a desk's own code, while it runs. */
  step(step) { this.steps[step.desk]?.add(step); }

  /** One desk's code has answered. A model may ask about more than was packed; that is left out. */
  hear(heard) {
    if (!this.active || !(heard.answers.length || heard.unknown.length || heard.vague.length || heard.entry)) return;
    // An answer about going in is no answer for a bag that stays in the airport.
    const fits = trip.desks.some(({ desk, visit }) => desk === heard.desk && visit === heard.visit);
    // The desk names what it holds no rule for. That is an answer too: ask somebody first.
    const asked = fits ? answersTo(trip.items, heard) : [];
    const clock = this.photoRun?.clocks.get(heard.desk);
    if (clock && asked.length && !clock.elapsed && !this.again && !this.back) {
      clock.elapsed = Math.ceil(performance.now() - this.photoRun.started);
      clock.state.textContent = (asked[0].label || "Answered") + " · " + clock.elapsed + " ms";
      clock.state.classList.add("answered");
    }
    const earlier = this.answers[heard.desk];
    const entry = fits && heard.entry?.passport === trip.passport && this.asks.some((one) => one.desk === heard.desk && one.entry) ? heard.entry : null;
    const answer = { ...heard, entry: entry || earlier?.entry || null, arrests: (fits && heard.arrests) || earlier?.arrests || null, answers: [...(earlier?.answers || []).filter((old) => !asked.some(({ item }) => item === old.item)), ...asked] };
    this.answers[answer.desk] = answer;
    this.world.hear({ ...heard, answers: asked });
    this.replied.add(answer.desk);
    this.steps[answer.desk]?.end(true);
    if (asked.length || entry) this.talk.desk({ desk: answer.desk, answers: asked, entry });
    if (this.scene) {
      this.scene.scan(false);
      this.scene.arrive();
      this.scene.show(answer.answers);
      this.nameTags(answer.answers);
    }
    // Every desk has answered. The page does not wait for the model's closing words.
    if (this.asks.every(({ desk }) => this.replied.has(desk))) this.finish();
  }

  nameTags(answers) {
    const tags = {};
    const kind = ["no", "again", "permission", "papers", ...(answers.length === 1 ? ["ask", "fine"] : [])].find((name) => answers.some((answer) => answer.verdict === name));
    for (const answer of answers) if (answer.verdict === kind) tags[answer.item] = { text: (document.body.hasAttribute("data-opening") && bag[answer.item]?.text) || SHORT.get(answer.item) || answer.name, note: answer.cabin && answer.verdict !== "no" ? "Cabin bag, not the hold" : answer.label, tone: answer.verdict };
    this.tag(tags);
  }

  /**
   * The list of what is in the bag, over the 3D bag or on its own. After an answer it only
   * labels the picture, and the words beside it say the same, so then it is not read aloud.
   */
  tag(names = {}, read = false) {
    const list = document.querySelector("#bag");
    list.ariaHidden = String(!read && !Object.values(names).some(({ pick }) => pick));
    const lines = fillBag(list, names, { onPick: (id) => this.pick(id), onOver: (id) => { if (this.scene) { this.scene.over = id; this.scene.wake(); } } });
    this.scene?.hold(lines, Object.values(names).some(({ pick }) => pick));
  }

  show(parts, { focus = true, screen = "" } = {}) {
    if (screen !== "around") this.around.leave();
    document.body.dataset.screen = screen;
    this.placeRoute();
    this.line?.word();
    // The example's own words belong to the first screen. The title stays, unseen, for screen readers.
    for (const part of document.querySelectorAll(".intro .lead, .intro button")) part.hidden = screen !== "question" || (part.id === "pack-mine" && Boolean(this.example?.sent));
    if (screen !== "opening" && document.querySelector(".stage .guide")) arrangeOpening();
    this.root.replaceChildren(...parts);
    if (screen === "opening") arrangeOpening();
    if (this.unheld && ["bag", "consent", "result"].includes(screen)) this.root.querySelector("h2")?.after(node("p", `We hold nothing called “${this.unheld}”, so no desk here can answer about it. That does not mean it is allowed.`, "silent"));
    this.onScreen?.(screen, this.root.querySelector("h2")?.textContent || "");
    if (screen === "answer") answerSheet(this.root, () => {
      trip.from = this.plannerFrom;
      this.startTrip();
      this.root.querySelectorAll(".quiet")[Number(this.approval)].focus({ preventScroll: true });
      window.scrollTo(0, 0);
    });
    if (!focus) return;
    // The first screen has the page's own title. Every other screen starts with its answer or question.
    const heading = this.root.querySelector("h2") || document.querySelector("h1");
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    if (scrollY > this.root.offsetTop) this.root.scrollIntoView({ block: "start" });
  }

  showQuestion(focus = true, example = this.lastExample || EXAMPLES[0]) {
    this.forget();
    const things = Object.keys(example.things);
    this.example = this.lastExample = example;
    for (const [part, own] of this.words) part.replaceChildren(...own);
    if (example.sent) {
      this.words[0][0].textContent = example.title;
      this.words[1][0].textContent = `A friend sent you this bag. Tap your guess, and your agent asks ${example.asks}.`;
    } else {
      document.querySelector("#example-trip").textContent = example.trip;
      document.querySelector("#example-desk").textContent = example.asks;
    }
    this.unheld = "";
    Object.assign(trip, { items: things, stop: "", airportOnly: false, visit: "transit", to: example.to, example: true });
    if (example.told) trip.told = { [example.to]: { ...example.told } };
    this.asks = trip.desks;
    trip.start();
    this.line?.show();
    if (this.scene) {
      this.scene.setRoute(this.route(), 0);
      this.scene.light();
      this.scene.pack(things);
      this.scene.show([]);
    }
    this.tag(Object.fromEntries(things.map((id) => [id, { text: example.things[id], pick: true }])));
    this.show([], { focus, screen: "question" });
  }

  pick(id) {
    if (this.active || document.body.dataset.screen !== "question") return;
    this.guess = id;
    this.run("answer");
  }

  /** :param again: Ask only for what a desk left out. :param back: Send what a desk asked for. Both keep what was already said. */
  async run(next, { again = false, back = false } = {}) {
    if (this.active) return;
    Object.assign(this, { active: true, next, again, back, trouble: "", replied: new Set() });
    silent.clear();
    this.tag();
    this.working(again ? "Something was left out" : back ? `Telling ${the(this.asks[0].desk)}` : "Reading the bag");
    if (!this.engine) await new Promise((resolve) => { this.ready = resolve; });
    if (this.running) await new Promise((resolve) => { this.ended = resolve; });
    this.running = true;
    if (back) {
      // The new answer replaces only the one that was open.
      this.remember();
      for (const { desk, items } of this.asks) this.answers[desk].answers = this.answers[desk].answers.filter(({ item }) => !items.includes(item));
    } else if (!again) {
      quiet();
      this.before = {};
      this.remember();
      Object.assign(this, { lists: [], talk: new Talk(), agreed: new Set(), refused: new Set(), agreedText: "" });
      for (const { desk } of this.asks) delete this.answers[desk];
    }
    // The rest stays readable, but questions are answered in one place at a time.
    this.hold(true);
    const input = document.querySelector("#ns-input");
    input.value = trip.message(this.asks);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelector("#ns-send").click();
  }

  /** Keep the answers so far, to mark what changes. A desk's question is not an answer. */
  remember() {
    for (const [desk, answer] of Object.entries(this.answers)) {
      const settled = answer.answers.filter(({ question }) => !question);
      this.before[desk] = { ...answer, answers: [...(this.before[desk]?.answers || []).filter((old) => !settled.some(({ item }) => item === old.item)), ...settled] };
    }
  }

  hold(on) { for (const part of document.querySelectorAll(HELD)) part.inert = on; }

  /** A tap on a held control shows why it is resting, instead of doing nothing. */
  heldTap({ target, clientX, clientY }) {
    if (!this.active || target.closest?.("button, a, input, select, summary, label")) return;
    const held = [...document.querySelectorAll(HELD)].some((part) => {
      const { left, right, top, bottom, width } = part.getBoundingClientRect();
      return part.inert && width && clientX >= left && clientX <= right && clientY >= top && clientY <= bottom;
    });
    if (held) this.pointBack();
  }

  /** Bring the traveller to the open question, or say that an answer is on its way. */
  pointBack() {
    const heading = this.root.querySelector("h2");
    if (!heading) return;
    const words = document.body.dataset.screen === "consent" ? "Answer this first: yes or no?" : "One moment. Waiting for this answer first.";
    const note = this.root.querySelector(".first") || node("p", "", "first");
    note.textContent = words;
    heading.after(note);
    say(words);
    heading.scrollIntoView({ block: "center" });
    this.root.querySelector('[data-testid="yes"]')?.focus({ preventScroll: true });
  }

  working(text) {
    const run = this.photoRun;
    if (!run || this.again || this.back || this.next !== "result") return this.show([node("h2", text)], { screen: "working" });
    const parts = [node("h2", "Asking", "photo-working")];
    for (const { desk } of this.asks) {
      const state = node("p", "Waiting", "note");
      state.setAttribute("role", "status");
      run.clocks.set(desk, { state });
      parts.push(node("strong", DESKS[desk].place + " desk"), node("div", new URL(DESKS[desk].origin).host), state);
    }
    this.show(parts, { screen: "working" });
  }

  /** A desk's site has been silent for a while. The traveller is told, and when the wait ends. */
  slow(desk, stop) {
    if (!this.active || desk !== this.asking || document.body.dataset.screen !== "working" || this.root.querySelector(".slow")) return;
    const words = `${the(desk)[0].toUpperCase()}${the(desk).slice(1)} has not answered yet. This page stops waiting after ${stop} seconds.`;
    this.root.append(node("p", words, "slow"));
    say(words);
  }

  /** The runtime wants to contact a desk. Nothing has been sent yet. */
  async askConsent(info) {
    const origin = info.peerOrigin.includes("://") ? info.peerOrigin : `${location.protocol}//${info.peerOrigin}`;
    const desk = Object.keys(DESKS).find((key) => new URL(DESKS[key].origin).host === new URL(origin).host);
    // A press on the page asks certain desks, once. A model that tries another gets no.
    if (!this.active || !this.asks.some((entry) => entry.desk === desk) || this.replied.has(desk)) return "decline";
    this.asking = desk;
    this.sending = info.requestText || "";
    if (this.photoRun && !this.again && !this.back && this.next === "result") {
      const grant = this.photoRun.grants.get(desk);
      if (!grant || grant.request !== this.sending || grant.origin !== new URL(origin).origin) return "decline";
      this.photoRun.grants.delete(desk);
      this.agreed.add(desk);
      return "allow";
    }
    // The traveller has just read these words and pressed the answer in them. Any other words are shown first.
    if (this.agreedText && this.agreedText === this.sending) { this.agreedText = ""; this.agreed.add(desk); return "allow"; }
    const place = the(desk);

    const answer = await new Promise((resolve) => {
      const yes = button("Yes, ask", "primary", () => resolve("allow"));
      const no = button("No", "quiet", () => resolve("decline"));
      yes.dataset.testid = "yes";
      const part = this.asks.find((entry) => entry.desk === desk);
      const left = [...(this.noEntry(part) ? ["the passport"] : []), ...this.missing(desk).map((id) => SHORT.get(id).toLowerCase())];
      const once = this.again && this.agreed.has(desk);
      const why = left.length >= trip.items.length ? "Its agent gave no answer to this question. " : `Its agent left out ${left.join(", ")}. `;
      yes.setAttribute("aria-describedby", "sent");
      const opening = document.body.hasAttribute("data-opening");
      const address = opening
        ? `London Heathrow → Singapore → Sydney. ${this.next === "hotel" ? "Only Singapore needs a new question." : "Ava’s agent asks two websites, Singapore and Australia."} She must say yes before it asks ${place}’s desk.`
        : `${recipient(desk)} Only the words below are sent.`;
      const typed = !opening && this.typedNames?.length ? [node("p", `You typed “${this.typedNames.join("”, “")}”. Check the active ingredients on the packet.`)] : [];
      this.show([node("h2", `Shall I ask ${place}${once ? " again" : ""}?`), ...typed, node("p", disclosure(desk, this.sending, opening ? bag : null), "disclosure"), node("p", `${once ? why : ""}${address}`, "recipient"), draft(this.sending), ...this.about(part), row(yes, no)], { screen: "consent" });
    });
    (answer === "allow" ? this.agreed : this.refused).add(desk);
    this.working(answer === "allow" ? `Asking ${place}` : `Leaving ${place} out`);
    return answer;
  }

  /** What the codes in a question mean, and who else reads it when the traveller uses their own AI provider. */
  about({ entry }) {
    if (!entry) return [];
    return [node("p", `${codesIn({ passport: trip.passport })}. ${this.engine.mockLLM ? "Only this desk gets it." : "Your AI provider reads it too."}`, "note")];
  }

  script() { return this.engine?.mockLLM ? [node("p", "No AI model needed for this one", "note script")] : []; }

  /** The model has said its last word, so another question can be asked. */
  runEnded() {
    const next = this.ended;
    Object.assign(this, { running: false, ended: null });
    this.hold(false);
    // A check that waits for this run to end is not over yet: it is about to begin.
    if (next) next();
    else if (this.active) this.finish();
  }

  async finish() {
    this.active = false;
    this.photoRun?.grants.clear();
    this.scene?.scan(false);
    this.scene?.arrive();
    // The page's own code compares what was asked with what came back, once for each check. A
    // model may leave something out, ask for the wrong kind of visit, or never ask at all.
    const short = this.asks.filter(({ desk }) => !this.refused.has(desk) && (this.missing(desk).length || this.noEntry(this.asks.find((entry) => entry.desk === desk))));
    if (this.engine.credit) {
      const choices = creditChoices(this.engine, () => this.run(this.next, { again: this.again, back: this.back }));
      this.show([node("h2", this.engine.credit.message), choices], { screen: "answer" });
      return;
    }
    if (short.length && this.trouble) { this.showTrouble(this.trouble); return; }
    // A desk whose site could not be reached is not asked a second time by itself. The traveller can.
    const reached = short.filter(({ desk }) => !silent.has(desk));
    if (reached.length && !this.again) {
      this.asks = reached.map((entry) => ({ ...entry, entry: this.noEntry(entry), items: this.missing(entry.desk) }));
      this.run(this.next, { again: true });
      return;
    }
    const open = this.openQuestion();
    if (open) { this.askBack(open); return; }
    if (this.next === "layover" || this.next === "hotel") this.tripAnswer();
    else if (this.next === "answer") this.showAnswer();
    else this.showResult();
  }

  /** The first question a desk still has. */
  openQuestion() {
    for (const { desk, visit } of trip.desks) for (const answer of this.answers[desk]?.answers || []) if (answer.question) return { desk, visit, answer };
    return null;
  }

  /** A desk needs one more thing before it can answer. Your agent says what it already knows, or asks you. */
  askBack({ desk, visit, answer }) {
    const { item, question } = answer;
    const asked = (says) => ({ desk, visit, items: [item], told: { [item]: [...(trip.told[desk]?.[item] || []), ...says] } });
    const tell = (says) => {
      const entry = asked(says);
      (trip.told[desk] ||= {})[item] = entry.told[item];
      this.facts[item] = [...(this.facts[item] || []), ...says];
      this.asks = [entry];
      this.agreedText = trip.request(entry);
      this.run(this.next, { back: true });
    };
    const known = knownAnswer(question, this.facts[item], trip.items.length === 1 ? this.sentence : "");
    const name = SHORT.get(item) || answer.name;
    if (this.scene) this.tag({ [item]: { text: name, note: "It depends", tone: "asks" } });
    const choose = () => this.show([node("h2", `${deskName(desk)} asks back`), ...this.guessed(question), this.talk.list, ...askBack({ desk, ...answer, example: this.example }, { request: (says) => trip.request(asked(says)), onTell: tell }), ...changesOf(answer, trip.when)], { screen: "asks" });
    // What was told already did not settle it, so it is not told twice.
    if (!known.length || known.every((say) => trip.told[desk]?.[item]?.includes(say))) { choose(); return; }
    // The traveller has said it, but not to this desk. It was not in what they agreed to, so it needs its own yes.
    const yes = button("Yes, tell it", "primary", () => tell(known));
    yes.dataset.testid = "yes";
    yes.setAttribute("aria-describedby", "sent");
    const no = button("No, let me choose", "quiet", choose);
    no.dataset.testid = "choose";
    this.show([node("h2", `Shall I tell ${the(desk)} “${known.join(", ")}”?`), node("p", `${deskName(desk)} asks about ${name.toLowerCase()}: ${question.ask}`), node("p", recipient(desk), "recipient"), node("p", "I took this from what you told me. This is all your agent will send:"), draft(trip.request(asked(known))), row(yes, no)], { screen: "consent" });
  }

  /** The example is a guess, so a question in the middle of it says the guess again. */
  guessed(question) {
    if (!this.example?.trip) return [];
    return [node("p", `${this.example.things[this.guess]}? One detail decides it.${question.look ? "" : ` ${this.example.trip}`}`)];
  }

  /** What each desk was told, with a way to change it and see the answer change. */
  toldParts() {
    return trip.desks.flatMap(({ desk, visit }) => (this.answers[desk]?.answers || []).filter(({ told }) => told?.length).map((answer) => {
      const was = this.before[desk]?.answers.find(({ item }) => item === answer.item);
      const box = node("div", undefined, "told");
      const change = button("Change my answer", "plain", () => {
        delete trip.told[desk][answer.item];
        if (this.example?.told?.[answer.item]) trip.told[desk][answer.item] = [...this.example.told[answer.item]];
        delete this.facts[answer.item];
        // They want to answer this themselves now, so the typed words no longer speak for them.
        this.sentence = "";
        this.asks = [{ desk, visit, items: [answer.item] }];
        this.agreedText = trip.request(this.asks[0]);
        this.run(this.next, { back: true });
      });
      change.dataset.testid = "change";
      box.append(node("p", `${deskName(desk)} asked. Your agent told it “${(trip.told[desk]?.[answer.item] || answer.told).join(", ")}” and nothing else.${was && was.label !== answer.label ? ` Before that, its answer was: ${was.label.toLowerCase()}.` : ""}`), change);
      return box;
    }));
  }

  /** :param reason: The runtime's own sentence about the provider. */
  showTrouble(reason) {
    const again = button("Try again", "primary", () => this.photoRun && this.next === "result" ? this.confirmRoute(this.photoRun.confirmedWh) : this.run(this.next));
    again.dataset.testid = "try-again";
    const exit = document.body.hasAttribute("data-opening") ? [button("Check my bag", "plain explore", () => this.explore())] : [];
    this.show([node("h2", "Your AI provider did not answer"), node("p", reason), node("p", "So the question did not reach a country, or its answer did not come back."), row(again, ...exit)], { screen: "answer" });
  }

  /** Our own small test, beside the one answer it was about. */
  whyAsk(visit) {
    if (visit === "enter") {
      const box = node("div", undefined, "step");
      box.append(node("strong", "Why ask, and not guess?"), node("p", "Without web search, five open AI models said yes 45 times out of 60 when asked if a traveller can bring nicotine gum bought abroad into Singapore. Singapore's health authority says it is “not permitted under any circumstances”."),
        node("p", "With web search on, a different assistant said yes once in 15. Asked on 26 December 2026, about gum bought abroad for personal use. “Yes” includes “yes, with papers”.", "note"));
      return box;
    }
    const line = node("p", `Why ask, and not guess? One widely used AI model, answering from memory on ${AI_TRIES.asked}, said ${AI_TRIES.allowed} times out of ${AI_TRIES.times} that this patch was allowed. It had no web access. See the desk’s check date above. `);
    return line;
  }

  /** What really happened, kept for anyone who wants to look. */
  journal(title = "Earlier requests and replies") {
    if (!this.lists.length) return [];
    const box = node("details", undefined, "journal");
    const history = this.talk.list.children.length > 2 * this.asks.length;
    box.open = history;
    if (history) title = "Earlier requests and replies, in order";
    if (trip.when && !trip.example) title = "Earlier desk replies, before applying your flight date";
    box.append(node("summary", title), ...this.script(), this.talk.list, ...this.lists);
    return [box];
  }

  /** The end of an example: the one thing its desk said no to. */
  showAnswer() {
    const { desk } = trip.desks[0];
    const answer = this.answers[desk];
    const no = answer?.answers.filter((item) => item.verdict === "no") || [];
    const banned = no.find(({ item }) => item === this.guess) || no[0];
    const next = button("Pack my bag", "primary", () => this.showBag());
    next.dataset.testid = "own-bag";
    const other = EXAMPLES[(EXAMPLES.indexOf(this.example) + 1) % EXAMPLES.length];
    const another = button("Guess another bag", "quiet", () => this.showQuestion(true, other));
    another.dataset.testid = "another-bag";
    if (!banned) {
      const unsure = answer?.answers.find((item) => item.verdict === "again");
      const bank = answer?.answers.find(({ told }) => told?.length);
      const nothing = !unsure && !bank && this.example.sent && answer?.answers.length;
      const title = nothing ? "No plain ban came back just now" : unsure ? "Check again before you fly" : bank ? "With those answers, nothing here is banned" : `${DESKS[desk].place} ${this.agreed.has(desk) ? "did not answer" : "was not asked"}`;
      const why = nothing ? [node("p", "The rule may have changed since your friend checked. That does not mean it is allowed: read what the desk says about each thing."), ...answer.answers.flatMap((item) => [node("h3", item.name), ...whole(item, answer.contact, trip.when, DESKS[desk].place)])] : unsure ? whole(unsure, answer.contact, trip.when, DESKS[desk].place) : bank ? [node("p", "But look at the back of this one again, and at where the bag is going."), ...this.toldParts()] : [node("p", "It holds the answer, so this page cannot tell you.")];
      this.show([node("h2", title), ...why, row(button("Start again", bank ? "quiet" : "primary", () => this.showQuestion())), ...this.journal()], { screen: "answer" });
      return;
    }
    const lower = (id) => this.example.things[id].replace(/^[A-Z](?=[a-z])/, (letter) => letter.toLowerCase());
    const title = node("h2");
    title.append(node("span", banned.item === this.guess ? "You found it." : `Not the ${lower(this.guess)}.`, "guess"), ` The ${lower(banned.item)}. ${banned.label}.`);
    const others = answer.answers.filter((item) => item !== banned).map((item) => {
      const box = node("div", undefined, "step");
      box.append(node("strong", `${item.name}: ${item.label[0].toLowerCase()}${item.label.slice(1)}`), ...(item.words ? [sentences(item)] : []));
      return box;
    });
    this.show([title, dates(banned), ...quote(banned), source(banned), ...airportButton(`Can I bring ${banned.name} to ${DESKS[desk].place}?`, [banned, banned.apply]), ...(banned.note ? [node("p", banned.note)] : []), ...changesOf(banned, trip.when), ...this.toldParts(), ...(banned.item === "nicotine-patch" ? [this.whyAsk("enter")] : []), row(next, another), node("h3", others.length === 3 ? "The other three" : "The rest of the bag"), ...others, row(...this.guessButton(answer, () => this.showAnswer()), this.elsewhere()), ...this.journal(), node("p", CARE, "note")], { screen: "answer" });
  }

  /** The same bag, for every country. */
  roundButton() { const go = button("Compare countries", "quiet", () => this.around.ask([...trip.items])); go.dataset.testid = "around"; return go; }

  /** A bag with a plain no in it can be sent to a friend to guess. Any other bag is no game, so nothing is offered. */
  guessButton(answer, onBack) {
    const game = answer && gameOf({ to: answer.desk, answers: answer.answers, rules: this.world.atlas?.[answer.desk] }) || (this.example === EXAMPLES[0] ? { to: this.example.to, page: true, banned: [], packed: [], among: [] } : null);
    if (!game) return [];
    const go = button("Let a friend guess", "quiet", () => {
      this.tag();
      this.show(sendBag(game, { where: the(game.to), nameOf: (id) => NAME.get(id), onBack }), { screen: "send" });
    });
    go.dataset.testid = "friend";
    return [go];
  }

  elsewhere(kind = "plain") {
    const more = button("World map", kind, () => this.world.show(this.lastItem));
    more.dataset.testid = "world";
    return more;
  }

  /** The thing the traveller last asked about, for the map. */
  get lastItem() { return trip.items[0] || ""; }

  /**
   * One whole question: these things, straight to that country.
   * :param stop: The country of the airport they change in. :param sentence: The words it was typed in.
   */
  ask({ items, to, airport, airportOnly = false, names = [], ingredients = [], from = "", stop = "", visit = "", sentence = "", things = [] }) {
    // Nobody has said if this stop leads through passport control. The form asks, and nothing is assumed.
    if (stop && !["transit", "enter"].includes(visit)) return this.showBag({ to, from, stop, items, sentence, things });
    this.world.close();
    this.leave(from);
    this.own({ items, to, stop, visit: visit || "transit", airportOnly, ...(airport ? { from: airport } : {}) });
    this.packed = items;
    this.forget();
    this.sentence = sentence;
    this.typedNames = names;
    for (const [id, ingredient] of ingredients) {
      const told = (trip.told[to] ||= {});
      (told[id] ||= []).push(ingredient);
    }
    this.things = things;
    trip.said = dayIn(sentence);
    // "Three 120 Wh power banks" has said two things the rule depends on, so they go with the question.
    const [wh, banks] = items.includes("power-bank") ? [wattWords(sentence), howMany(sentence, ["power bank", "powerbank", "portable charger", "battery pack", "external battery"])] : [];
    const bank = [...(wh ? [wh] : []), ...(banks > 1 ? [`${banks} power banks`] : [])];
    if (bank.length) for (const { desk } of trip.desks) (trip.told[desk] ||= {})["power-bank"] = bank;
    this.asks = trip.desks;
    this.scene?.setRoute(this.route(), 0);
    this.scene?.pack(items);
    this.run("result");
  }

  /** Only the passport question, for the trip in the line at the top. The bag can come after. */
  visa() {
    if (this.active) return;
    this.world.close();
    this.own({ items: [], stop: "" });
    this.forget();
    this.asks = trip.desks;
    this.scene?.setRoute(this.route(), 0);
    this.scene?.pack([]);
    this.run("result");
  }

  /** From here on it is the traveller's own trip: what the line at the top says, and then what was just chosen. */
  own(chosen = {}) {
    // The friend's bag was one page of this visit. A reload now belongs to the traveller's own.
    if (isLink(location.hash)) history.replaceState(null, "", location.pathname + location.search);
    this.example = false;
    this.line?.take();
    Object.assign(trip, { example: false, visit: "transit", airportOnly: false }, chosen);
    trip.start();
    this.line?.show();
    if (this.line) this.line.more.hidden = true;
  }

  /** They said which country they leave from, so the line at the top starts at an airport there. */
  leave(country) {
    if (!country || !this.line || this.airports.get(this.line.from.value)?.country === country) return;
    const own = [...this.airports.values()].filter((airport) => airport.country === country);
    const first = own.find(({ code }) => Object.values(DESKS).some(({ airport }) => airport === code)) || own[0];
    if (first) this.line.from.value = first.code;
  }

  forgetButton() { return button("Forget my trip", "plain", () => this.forgetTrip()); }

  /** Nothing of the trip is left: not here, not in the chat window, and no saved copy. */
  forgetTrip() {
    throwAway();
    location.reload();
  }

  /** A new bag starts with nothing answered and nothing told. */
  forget() {
    this.photoRun = null;
    Object.assign(this, { answers: {}, facts: {}, sentence: "", things: [], bottleMl: null });
    this.typedNames = [];
    trip.told = {};
    trip.said = "";
  }

  /** What we know about a country with no desk here. :param id: Its two-letter code. */
  async showCountry(id) {
    await this.world.show();
    this.world.choose(1 + this.world.countries.findIndex((country) => country.id === id));
  }

  /** Nothing typed was understood. A picture needs no words. :param typed: The words, as they were written. */
  showPictures({ to = "", typed }) {
    this.world.close();
    this.own({ items: [], stop: "", ...(to ? { to } : {}) });
    this.forget();
    this.tag();
    this.scene?.setRoute(this.route(), 0);
    this.scene?.pack([]);
    const pick = (id) => {
      this.unheld = "";
      if (id === "medicine") {
        const box = document.querySelector("#where");
        box.focus();
        document.querySelector("#found").textContent = "Type the active ingredient printed on the box. A photo of the box works too.";
      } else if (id === "liquids") this.showBag({ ...(to ? { to } : {}), show: "liquids", things: ["toothpaste"] });
      else if (to) this.ask({ items: [id], to });
      else this.showBag({ items: [id] });
    };
    this.unheld = "";
    this.show(pictures({ typed, where: to ? the(to) : "", onPick: pick, onList: () => this.showBag(to ? { to } : {}) }), { screen: "photo" });
  }

  /** :param to: The desk of the country to fly to, when it was already chosen. :param items: Things to add to the bag. :param things: What was asked about security. */
  showBag({ to = "", airportOnly = false, from = "", stop = "", visit = "", items: more = [], show = "", sentence = "", things = [], confirmedWh = null, photo = false } = {}) {
    this.world.close();
    const { waiting } = this;
    this.waiting = null;
    if (waiting && this.example && this.line && !to && !stop && !airportOnly) {
      ({ to, stop, visit, airportOnly } = waiting);
      this.line.put(waiting);
    }
    this.leave(from);
    const at = stop || (this.example || to || trip.to !== this.line?.to.value ? "" : trip.stop);
    // Nobody has said yet whether a new stop leads through passport control.
    const passing = stop ? visit : at ? trip.visit : "";
    this.own({ airportOnly, ...(to ? { to } : {}), stop: at, visit: passing || "transit" });
    this.photoRun = null;
    this.packed = [...new Set([...this.packed, ...more])];
    const form = node("form");
    const trail = node("fieldset", undefined, "trail");
    trail.append(node("legend", "Your trip"));
    const transitNote = node("p");
    if (airportOnly) trail.append(transitNote);
    const desks = Object.entries(DESKS);
    const stops = desks.map(([id, { city, place }]) => [id, city === place ? place : `${place}, ${city}`]);
    trail.append(choice("Changing planes in", "stop", [["", "No change"], ...stops], trip.stop));
    const control = choice("Passport control there?", "control", [["", "Choose"], ["transit", "No, I stay before it"], ["enter", "Yes, I go through it"]], passing);
    const through = control.querySelector("select");
    const help = node("p", "Picking up a bag, having two tickets or sleeping at a hotel can take you through it. Not sure? Ask your airline.", "note");
    help.id = "control-help";
    through.setAttribute("aria-describedby", help.id);
    trail.append(control, help);
    const flight = node("label", "Flying on");
    const date = Object.assign(node("input"), { type: "date", name: "day", min: today(), value: trip.day });
    date.addEventListener("change", () => { trip.day = date.value; });
    flight.append(date);
    trail.append(flight, node("p", "The date is optional and stays on this device.", "note"));
    const liquids = node("div");
    let ml = capacity(sentence);
    if (show === "liquids") {
      const carrying = choice("Bag", "carrying", [["handbag", "Handbag"], ["cabin", "Cabin bag"], ["checked", "Suitcase"]], this.kind);
      carrying.onchange = event => {
        this.chooseBag(event.target.value);
        this.reroute();
      };
      trail.append(carrying);
    }
    const items = node("fieldset", undefined, "items");
    items.append(node("legend", "Tick what is in your bag"));
    const rest = node("details", undefined, "more");
    rest.append(node("summary", `${ITEMS.length - USUAL_ITEMS} more things`));
    rest.open = this.packed.some((id) => ITEMS.findIndex((item) => item.id === id) >= USUAL_ITEMS);
    for (const [i, { id, name }] of ITEMS.entries()) {
      const label = node("label");
      const box = node("input");
      Object.assign(box, { type: "checkbox", name: "item", value: id, checked: this.packed.includes(id) });
      label.append(box, node("span", name));
      (i < USUAL_ITEMS ? items : rest).append(label);
    }
    items.append(rest);
    const go = node("button", "Check my bag", "primary");
    go.type = "submit";
    go.dataset.testid = "check";
    const game = button("Guess what’s banned in a sample bag", "plain", () => this.playGame());
    game.dataset.testid = "game";
    const empty = node("p", "", "note");
    empty.setAttribute("role", "status");
    const pack = () => {
      const packed = new FormData(form).getAll("item");
      const full = !trip.fits(packed);
      if (full) for (const box of items.querySelectorAll(":checked")) if (!this.packed.includes(box.value)) box.checked = false;
      this.packed = full ? this.packed : packed;
      if (photo && show === "liquids") go.textContent = this.packed.length ? "Check my bag" : "See airport limits";
      if (full) empty.textContent = "That is as much as one question can hold. Check these first, then the rest.";
      else if (this.packed.length) empty.textContent = "";
      this.scene?.pack(this.packed);
    };
    const change = trail.querySelector("[name=stop]");
    this.reroute = () => {
      this.line?.take();
      trip.airportOnly = airportOnly && trip.to === to;
      transitNote.textContent = trip.airportOnly ? `Changing planes only in ${the(to)}.` : "";
      Object.assign(trip, { stop: change.value === trip.to ? "" : change.value, visit: through.value || "transit" });
      control.hidden = help.hidden = !trip.stop;
      through.required = Boolean(trip.stop);
      trip.start();
      for (const option of change.options) option.disabled = option.value === trip.to;
      change.value = trip.stop;
      this.line?.show();
      const places = this.route();
      this.scene?.setRoute(places, 0);
      liquids.replaceChildren(liquidsCard({ out: places.slice(0, -1), home: places.at(-1), to: trip.to, things, kind: this.kind, ml, onSize: show === "liquids" ? value => { ml = value; } : null }));
    };
    items.addEventListener("change", pack);
    change.addEventListener("change", () => { through.value = ""; this.reroute(); });
    through.addEventListener("change", () => this.reroute());
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (photo && show === "liquids" && !this.packed.length) return liquids.scrollIntoView({ block: "center" });
      if (!this.packed.length) { empty.textContent = "Tick at least one thing first."; return; }
      this.forget();
      this.things = things;
      this.bottleMl = ml;
      trip.items = this.packed;
      this.asks = trip.desks;
      if (confirmedWh && trip.items.includes("power-bank")) {
        for (const { desk } of this.asks) trip.told[desk] = { "power-bank": [confirmedWh + " Wh"] };
      }
      if (photo) return this.confirmRoute(trip.items.includes("power-bank") ? confirmedWh : null);
      this.run("result");
    });
    if (photo && show === "liquids") trail.append(node("p", "Airport limits appear below. The size stays on this device. Choose other items only if you want to ask a country."));
    if (confirmedWh) trail.append(node("strong", "Power bank · " + confirmedWh + " Wh"));
    if (photo) form.className = "photo-trip";
    form.append(trail, ...(photo && show === "liquids" ? [liquids, items] : [items, liquids]), empty, row(go, ...(photo ? [] : [game])));
    this.tag();
    quiet();
    this.show([node("h2", photo ? "Where to?" : "Now pack yours"), form], { screen: "bag" });
    this.scene?.light();
    this.scene?.show([]);
    this.reroute();
    pack();
    if (show && !photo) form.querySelector(`.${show}`).scrollIntoView({ block: "center" });
  }

  confirmRoute(confirmedWh) {
    if (this.line) this.line.more.hidden = true;
    const both = this.asks.length === 2;
    const parts = [node("h2", both ? "Ask both desks?" : "Ask this desk?")];
    const grants = new Map();
    for (const entry of this.asks) {
      const { desk } = entry;
      const url = new URL(DESKS[desk].origin);
      const request = trip.request(entry);
      grants.set(desk, { request, origin: url.origin });
      parts.push(node("strong", DESKS[desk].place + " desk"), node("div", url.host, "note"), node("p", request));
    }
    const yes = button(both ? "Ask both" : "Ask this desk", "primary", () => {
      if (this.active || yes.disabled) return;
      yes.disabled = true;
      this.photoRun = { confirmedWh, grants, clocks: new Map(), started: performance.now() };
      this.run("result");
    });
    yes.dataset.testid = "ask-both";
    parts.push(node("p", "Only the words and numbers above go to each site. " + privacy() + (this.engine?.mockLLM ? "" : " Your chosen provider also reads the questions."), "note"),
      row(yes, button("Back", "quiet", () => this.showBag({ confirmedWh, photo: true, ...(this.bottleMl ? { show: "liquids", sentence: this.bottleMl + " ml" } : {}) }))));
    this.show(parts, { screen: "consent" });
  }

  showResult() {
    const places = this.route();
    const legs = places.slice(1).map((place, i) => `${i ? "then " : `${places[0].city} to `}${place.city}, ${(Math.round(kilometres(places[i], place) / 10) * 10).toLocaleString("en-GB")} km`);
    const waits = trip.stop ? ` You ${trip.visit === "transit" ? "stay in the airport" : "go through passport control"} in ${DESKS[trip.stop].city}.` : "";
    const stops = trip.desks.map((entry) => ({ ...entry, asked: this.agreed.has(entry.desk), answer: this.answers[entry.desk] || null }));
    const cancelled = this.next === "again" && stops[0].answer ? { changes: changes(stops[0], this.before) } : null;
    const liquids = {
      out: places.slice(0, trip.stop ? 2 : 1).map(({ code, city, country, desk }) => ({ code, city, country, desk })),
      home: { code: places.at(-1).code, city: places.at(-1).city, country: places.at(-1).country },
      to: trip.to, kind: this.kind, ml: this.bottleMl ?? capacity(this.sentence), things: this.things,
    };
    const result = { items: [...trip.items], legs: `${legs.join(", ")}.${waits}`, stops, day: trip.day, on: trip.when, cancelled, liquids };
    const { title, verdicts, parts } = resultOf(result, { before: this.before });
    let headline = title;
    if (this.photoRun && trip.items.length === 1 && this.next === "result" && !this.again && !this.back) {
      const current = stops.map(({answer}) => answer?.answers.find(a => a.item === trip.items[0])).map(a => a && asOf(a, trip.when || today()));
      if (current.length === 2 && current[0]?.label && current[0].label === current[1]?.label && current[0].verdict === current[1].verdict) headline = current[0].label;
      const replies = node("div", undefined, "desk-replies");
      replies.append(node("strong", this.photoRun.confirmedWh ? "Power bank · " + this.photoRun.confirmedWh + " Wh" : NAME.get(trip.items[0])));
      for (const [desk, clock] of [...this.photoRun.clocks].sort((a,b) => (a[1].elapsed ?? Infinity) - (b[1].elapsed ?? Infinity))) {
        const index = stops.findIndex(stop => stop.desk === desk);
        const item = current[index];
        const panel = node("details");
        const summary = node("summary", DESKS[desk].place + " · " + (item?.label || "No answer"));
        summary.append(node("span", new URL(DESKS[desk].origin).host + (clock.elapsed ? " · " + clock.elapsed + " ms after asking" : ""), "note"));
        panel.append(summary);
        if (item) panel.append(...whole(item, stops[index].answer.contact, trip.when || today(), DESKS[desk].place, stops[index].visit === "transit"));
        else panel.append(node("p", "Ask the desk before you fly."));
        replies.append(panel);
      }
      const table = parts.findIndex(part => part.classList.contains("route"));
      if (table >= 0) parts.splice(table, 1);
      parts.unshift(replies);
    }
    const singapore = stops.find(({ desk }) => desk === "singapore");
    if (singapore?.answer?.answers.find(({ item }) => item === "nicotine-patch")?.verdict === "no") parts.push(this.whyAsk(singapore.visit));
    if (this.scene) {
      this.scene.show(verdicts, { cabin: true });
      this.nameTags(verdicts);
    }
    const night = button("Flight cancelled?", "primary", () => {
      trip.visit = "enter";
      this.asks = [trip.desks[0]];
      this.scene?.setRoute(this.route(), 1);
      this.run("again");
    });
    night.dataset.testid = "cancelled";
    const save = button("Save trip", "quiet", async () => {
      await keep(result).catch(() => false);
      location.href = "saved.html#bag";
    });
    save.dataset.testid = "save";
    const visas = stops.filter(({ answer }) => answer?.entry).map(({ desk, answer }) => visaCard(desk, { ...answer.entry, home: trip.home }, { brief: trip.items.length > 0 }));
    if (!trip.items.length) { this.showVisa(visas); return; }
    const game = this.guessButton(stops.find(({ visit, answer }) => visit === "enter" && answer)?.answer, () => this.showResult());
    const canGoOut = trip.stop && trip.visit === "transit" && stops.every(({ answer }) => answer);
    const soon = this.changesSoon(stops);
    this.show([...visas, node("h2", headline), ...(soon ? [this.flight()] : []), ...this.toldParts(), ...parts, ...(game.length ? [row(...game)] : []), ...(cancelled ? [] : [liquidsCard(result.liquids)]), ...this.now(), ...(soon ? [] : [this.flight()]), row(...(canGoOut ? [night] : []), this.roundButton(), save), row(button("Change my bag", "plain", () => this.showBag()), this.elsewhere(), ...(trip.passport ? [this.forgetButton()] : [])), ...this.journal(), node("p", CARE, "note")], { screen: "result" });
  }

  /** What free official feeds say about the countries on this route, when at least one has a feed. */
  now() {
    const adviceOf = (desk) => this.world.countries?.find((country) => country.desk === desk)?.advice || "";
    return this.world.countries ? [nowCard({ desks: trip.desks.map(({ desk }) => desk), adviceOf })] : [];
  }

  /** A rule here changes on a day still to come, so the day of the flight decides and is asked for first. */
  changesSoon(stops) { return stops.some(({ answer }) => answer?.answers.some(({ changes: some = [] }) => some.some(({ from }) => from > today()))); }

  /** The day of the flight: it picks the rule that counts, and makes a reminder. It is never sent. */
  flight() {
    return flightDay({ flight: trip.day, where: the(trip.to), onDay: (date) => {
      trip.day = date;
      this.showResult();
      this.root.querySelector("[name=flying]").focus({ preventScroll: true });
      say(this.root.querySelector("h2").textContent);
    } });
  }

  /** The passport question alone. Its answer says nothing about the bag, so the bag is the next step. */
  showVisa(visas) {
    const next = button("Pack my bag", "primary", () => this.showBag());
    next.dataset.testid = "own-bag";
    const none = [node("h2", `${DESKS[trip.to].place} ${this.agreed.has(trip.to) ? "did not answer" : "was not asked"}`), node("p", "It holds the answer, so this page cannot tell you.")];
    this.show([...(visas.length ? visas : none), row(next, this.forgetButton()), ...this.journal()], { screen: "result" });
  }
}

export const check = new Check();
