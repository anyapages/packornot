// "One bag, around the world": one yes, and every country's desk is asked about the same bag.
// This page's own code asks each desk's shared read through Cognizant AI Lab's action bridge, so
// no AI model stands in between, and the page says so. The plane only goes where an answer has
// come back. A desk that stays silent is shown as silent.
import { RANK, whole } from "./answers.js";
import { askDesk } from "./ask-desk.js";
import { answersTo } from "./desk-answers.js";
import { button, node } from "./dom.js";
import { kilometres } from "./earth.js";
import { pictureOf } from "./flat-map.js";
import { say } from "./say.js";
import { draft } from "./talk.js";
import { DESKS, ITEMS, placeOf, trip } from "./trip.js";
import { asOf } from "./when.js";
import { today } from "./words.js";
import { LEVELS, levelOf, standing } from "./world.js";

const AT_ONCE = 8;
/** How long the plane waits for its next country before it goes on to one that has answered. */
const HOLD_MS = 700;
/** Nothing is in the bag yet: food, medicine and a gadget to try it with. */
const EXAMPLE = ["meat", "codeine", "vape"];
const NAMES = new Map(ITEMS.map(({ id, name }) => [id, name]));
const SHORT = new Map(ITEMS.map(({ id, short }) => [id, short]));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The strictest answer for a whole bag. */
export const strictest = (answers) => [...answers].sort((a, b) => RANK.indexOf(a.stands) - RANK.indexOf(b.stands))[0];

/** One way past every place that crosses itself nowhere: the nearest one next, then every loop is untied. */
export function roundTrip(start, places) {
  const left = [...places];
  const way = [start];
  while (left.length) { const from = way.at(-1); way.push(left.splice(left.indexOf(left.reduce((best, one) => (kilometres(from, one) < kilometres(from, best) ? one : best))), 1)[0]); }
  const far = (a, b) => (a && b ? kilometres(a, b) : 0);
  for (let better = true; better;) {
    better = false;
    for (let i = 1; i < way.length - 1; i += 1) for (let j = i + 1; j < way.length; j += 1) {
      if (far(way[i - 1], way[j]) + far(way[i], way[j + 1]) > far(way[i - 1], way[i]) + far(way[j], way[j + 1]) - 1) continue;
      way.splice(i, j - i + 1, ...way.slice(i, j + 1).reverse());
      better = true;
    }
  }
  return way.slice(1);
}

export class Around {
  /** Only the newest journey may move the plane or write on the page. */
  run = 0;

  constructor(check) { this.check = check; }

  /** Nothing has been sent yet. The exact words are on the page, and who gets them. */
  async ask(items = []) {
    const { check } = this;
    this.stop();
    await check.world.load();
    this.example = !items.length;
    this.items = items.length ? items : EXAMPLE;
    const desks = Object.keys(DESKS);
    const request = trip.request({ visit: "enter", items: this.items });
    const go = button(`Yes, ask all ${desks.length}`, "primary", () => this.go(request));
    go.dataset.testid = "yes-all";
    go.setAttribute("aria-describedby", "sent");
    const list = node("details", undefined, "journal");
    const names = node("ul");
    names.append(...desks.map((desk) => node("li", DESKS[desk].place)));
    list.append(node("summary", `The ${desks.length} sites`), names);
    const row = node("div", undefined, "buttons");
    row.append(go, button(this.example ? "Pack my bag" : "Change my bag", "quiet", () => check.showBag()));
    check.tag();
    check.show([node("h2", `Send ${this.example ? "this bag" : "your bag"} to ${desks.length} countries?`), node("p", `${this.example ? "This bag is an example. " : ""}This line goes to each country’s desk, not to its government. Each desk checks the official pages:`), draft(request), node("p", "Your passport and your dates are not sent.", "note"), row, list], { screen: "around" });
    check.scene?.pack(this.items);
    check.scene?.setNews([]);
    check.scene?.showWorld([0, ...check.world.countries.map(() => 0)], []);
  }

  stop() { this.run += 1; this.check.scene?.tour(false); }

  /** Another screen takes over, so the plane stops where it is. */
  leave() { if (document.body.dataset.screen === "around") this.stop(); }

  async go(request) {
    const run = this.run += 1;
    const { check } = this;
    const { scene, world } = check;
    const desks = Object.keys(DESKS);
    const began = performance.now();
    this.heard = new Map();
    const places = new Map(world.countries.filter(({ desk }) => desk).map((country) => [country.desk, country]));
    const order = roundTrip({ ...places.get(trip.to) }, [...places.values()]).map(({ desk }) => desk);

    this.draw(desks.length);
    const levels = [0, ...world.countries.map(() => 0)];
    scene?.showWorld(levels, []);
    scene?.tour(true);
    const waiting = [...order];
    const ready = [];
    let wake = () => {};
    const worker = async () => {
      for (let desk = waiting.shift(); desk && run === this.run; desk = waiting.shift()) {
        const result = await askDesk(desk, request);
        const answers = result ? answersTo(this.items, result).map((answer) => asOf(answer, trip.when || today())).map((answer) => ({ ...answer, stands: standing(answer, check.startsIn()) })) : [];
        this.heard.set(desk, { result, answers });
        if (result) world.hear({ ...result, answers });
        ready.push(desk);
        wake();
      }
    };
    for (let i = 0; i < AT_ONCE; i += 1) worker();

    const left = [...order];
    for (let done = 1; done <= desks.length; done += 1) {
      // The plane keeps to its way, but one slow country does not hold up the others.
      const held = performance.now();
      while (!ready.includes(left[0]) && !(ready.length && performance.now() - held > HOLD_MS)) { await Promise.race([new Promise((resolve) => { wake = resolve; }), wait(HOLD_MS)]); if (run !== this.run) return; }
      const desk = ready.includes(left[0]) ? left[0] : left.find((one) => ready.includes(one));
      left.splice(left.indexOf(desk), 1);
      ready.splice(ready.indexOf(desk), 1);
      const country = places.get(desk);
      const number = world.numberOf(desk);
      if (scene) await scene.leg(number, country);
      else await wait(0);
      if (run !== this.run) return;
      const level = this.levelAt(desk);
      levels[number] = level;
      scene?.colour(number, level);
      this.land(desk, done);
    }
    this.tookMs = performance.now() - began;
    scene?.tour(false);
    this.levels = levels;
    scene?.lookAt(this.busiest(levels));
    scene?.showWorld(levels, world.countries.map((country) => (country.desk ? { ...country, name: placeOf(country.desk) } : country)));
    this.finish();
  }

  /** The side of the Earth with the most bans, to end on. */
  busiest(levels) {
    const banned = this.check.world.countries.filter((_, i) => levels[i + 1] === 1);
    const near = (one) => banned.reduce((sum, other) => sum + Math.max(0, 1 - kilometres(one, other) / 8000), 0);
    return banned.reduce((best, one) => (!best || near(one) > near(best) ? one : best), null);
  }

  levelAt(desk) { const { answers } = this.heard.get(desk); return answers.length ? levelOf(strictest(answers).stands) : 0; }

  /** What the colours mean, from the start. */
  key() {
    const list = node("ul", undefined, "levels");
    for (const level of [1, 2, 3, 4, 5, 6]) { const line = node("li"); line.dataset.level = level; line.append(node("span", LEVELS[level])); list.append(line); }
    return list;
  }

  /** The page while the bag is on its way: how many are done, one strip for each thing, and the last answer. */
  draw(all) {
    this.count = node("p", `0 of ${all}`, "count");
    this.last = node("div", undefined, "last");
    this.last.append(node("strong", "On its way"), node("span", "The first desk reads its official page."));
    this.strips = new Map(this.items.map((id) => {
      const line = node("li");
      const strip = node("span", undefined, "strip");
      strip.ariaHidden = "true";
      line.append(node("strong", SHORT.get(id)), node("span", "", "tally"), strip);
      return [id, line];
    }));
    const list = node("ul", undefined, "strips");
    list.append(...this.strips.values());
    const row = node("div", undefined, "buttons");
    row.append(button("Stop", "quiet", () => { this.stop(); this.check.world.show(); }));
    this.check.show([node("h2", "One bag, around the world"), this.count, this.last, this.key(), list, row], { screen: "around" });
    scrollTo({ top: 0 });
  }

  land(desk, done) {
    const { answers, result } = this.heard.get(desk);
    const all = Object.keys(DESKS).length;
    this.count.textContent = `${done} of ${all}`;
    for (const [id, line] of this.strips) {
      const answer = answers.find(({ item }) => item === id);
      const cell = node("i");
      cell.dataset.level = answer ? levelOf(answer.stands) : "silent";
      line.lastChild.append(cell);
      const no = [...this.heard.values()].filter((heard) => heard.shown && heard.answers.some(({ item, stands }) => item === id && stands === "no")).length + Number(answer?.stands === "no");
      line.querySelector(".tally").textContent = no ? `not allowed in ${no}` : "";
    }
    this.heard.get(desk).shown = true;
    const worst = answers.length && strictest(answers);
    this.last.replaceChildren(node("strong", placeOf(desk)), node("span", !result ? "did not answer" : worst ? `${answers.length > 1 ? `${SHORT.get(worst.item)}: ` : ""}${worst.label[0].toLowerCase()}${worst.label.slice(1)}` : "no answer about this bag"));
    this.last.dataset.level = worst ? levelOf(worst.stands) : 0;
    if (done % 10 === 0 && done < all) say(`${done} of ${all} countries have been visited.`);
  }

  /** What to say about the whole journey. Silence is counted, and is never a yes. */
  sum() {
    const all = [...this.heard.entries()];
    const silent = all.filter(([, { answers }]) => !answers.length).map(([desk]) => desk);
    const banned = all.filter(([, { answers }]) => answers.some(({ stands }) => stands === "no")).length;
    const thing = this.items.length === 1 ? SHORT.get(this.items[0]) : "";
    const headline = banned ? `${thing || "Something in this bag"} is not allowed in ${banned} of ${all.length} countries` : `No ban found by the ${all.length - silent.length} desks that answered`;
    return { all, silent, banned, thing, headline };
  }

  finish() {
    const { all, silent, thing, headline } = this.sum();
    const { check } = this;
    const quiet = silent.length ? [node("p", `${new Intl.ListFormat("en-GB").format(silent.map((desk) => DESKS[desk].place))} did not answer. That does not mean anything is allowed there.`, "silent")] : [];
    const fresh = all.filter(([, { answers }]) => answers.some(({ live }) => live)).length;
    const table = node("details", undefined, "journal every");
    table.append(node("summary", "Every country, with its official sentence"));
    const sorted = [...all].filter(([, { answers }]) => answers.length).sort(([a, x], [b, y]) => RANK.indexOf(strictest(x.answers).stands) - RANK.indexOf(strictest(y.answers).stands) || placeOf(a).localeCompare(placeOf(b), "en"));
    for (const [desk, { answers, result }] of sorted) {
      const line = node("details");
      const head = node("summary");
      head.append(node("strong", placeOf(desk)));
      for (const answer of answers) { const cell = node("span", `${answers.length > 1 ? `${SHORT.get(answer.item)}: ` : ""}${answer.label}`, "cell"); cell.dataset.verdict = answer.verdict; head.append(cell); }
      line.append(head);
      line.addEventListener("toggle", () => { if (line.open && line.children.length === 1) for (const answer of answers) line.append(node("h3", NAMES.get(answer.item)), ...whole(answer, result.contact, trip.when)); });
      table.append(line);
    }
    const list = node("ul", undefined, "strips");
    list.append(...this.strips.values());
    const share = button("Create image", "primary", () => this.share(share));
    share.dataset.testid = "share";
    const row = node("div", undefined, "buttons");
    row.append(share, button("Send it again", "quiet", () => this.ask(this.example ? [] : this.items)), button("Pack my bag", "quiet", () => check.showBag()));
    check.tag();
    check.show([node("h2", headline), ...quiet, node("p", `One yes, ${all.length} sites asked, ${Math.round(this.tookMs / 1000)} seconds. The colour of a country is its strictest answer about ${thing ? "this thing" : "this bag"}, coming from ${check.airports.get(trip.from).city}. A colour is never a plain yes, so open a country to read its rule.`), node("p", fresh === all.length ? "Every desk read an official page for this." : `${fresh} desks read an official page for this. The rest answered from the last saved check.`, "note"), this.key(), list, row, table], { screen: "around" });
    scrollTo({ top: 0 });
  }

  /** The picture is made here. The traveller's own share menu gets it, or it is saved as a file. */
  async share(from) {
    from.disabled = true;
    const { all, silent, headline } = this.sum();
    const seen = new Set(this.levels);
    const blob = await pictureOf({
      title: "One bag, around the world", things: this.items.map((id) => SHORT.get(id)), headline, levels: this.levels,
      detail: `${all.length - silent.length} desks looked it up on official pages.${silent.length ? ` ${silent.length} did not answer.` : ""}`,
      key: [1, 2, 3, 4, 6, 5].filter((level) => seen.has(level)).concat(0).map((level) => ({ level, text: level ? LEVELS[level] : "No answer" })),
      foot: `${document.title}. Unofficial guide. Rules change, so ask again before you fly.`,
    });
    from.disabled = false;
    const file = new File([blob], "one-bag-around-the-world.png", { type: "image/png" });
    const picture = Object.assign(node("img", undefined, "shared"), { src: URL.createObjectURL(blob), alt: `${headline}. In the bag: ${this.items.map((id) => NAMES.get(id)).join(", ")}.` });
    const save = Object.assign(node("a", "Save the picture", "quiet"), { href: picture.src, download: file.name });
    const row = node("div", undefined, "buttons");
    if (navigator.canShare?.({ files: [file] })) row.append(button("Share it", "primary", () => navigator.share({ files: [file] }).catch(() => {})));
    row.append(save);
    const box = node("section", undefined, "picture");
    box.append(node("p", "It shows what is in the bag and the map. No name, passport, date or home. It is still only on this device."), picture, row);
    from.replaceWith(box);
    say("The picture is ready.");
  }
}

