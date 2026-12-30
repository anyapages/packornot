// Is the whole page usable by keyboard and by screen reader? This walks the journey with the
// keyboard alone, runs axe-core on every screen, tries the page at 200% and 400% zoom, and
// writes what a screen reader is given to evidence/screen-reader-script.txt.
// It is a machine's check. It does not say how the page is to use for a blind traveller.
//   node tools/build.mjs && node tests/access.e2e.mjs
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { ROOT } from "../tools/build.mjs";
import { at, screen, stand } from "./stand.mjs";

const AXE = await readFile(path.join(ROOT, "tests/axe/axe.min.js"), "utf8");
const { open, problems, stop } = await stand();
const script = [];
const counts = [];

/** Every rule of axe-core on what is on the screen now, over each background the time of day gives. */
async function axe(page, name) {
  if (await page.evaluate("typeof axe") !== "object") await page.evaluate(`${AXE};0`);
  for (const sky of ["237 244 247", "248 236 227", "204 221 236"]) {
    await page.evaluate(`document.documentElement.style.cssText = "--sky: rgb(${sky}) !important"`);
    const found = await page.evaluate(`axe.run(document, { resultTypes: ["violations", "incomplete"] }).then((all) => ({ passes: all.passes.length, violations: all.violations.map((one) => one.id + ": " + one.nodes.slice(0, 5).map((node) => node.target.join(" ") + " " + (node.any[0]?.message || node.failureSummary || "")).join(" / ")), unsure: all.incomplete.map((one) => one.id + " x" + one.nodes.length + " " + one.nodes[0].target.join(" ")) }))`);
    if (found.violations.length) { console.log(`AXE ${name}, ${sky}\n  ${found.violations.join("\n  ")}`); process.exitCode = 1; }
    counts.push({ name, ...found });
  }
  await page.evaluate(`document.documentElement.style.cssText = ""`);
}

const QUIET = new Set(["none", "generic", "InlineTextBox", "LineBreak", "ListMarker", "RootWebArea", "strong", "emphasis", "paragraph", "LabelText", "Legend"]);
const WHOLE = new Set(["button", "link", "checkbox", "combobox", "textbox", "option", "heading", "DisclosureTriangle", "Date", "searchbox", "image"]);

/** The page as a screen reader is given it, top to bottom. */
async function read(page, title, { whole = false } = {}) {
  const { nodes } = await page.send("Accessibility.getFullAXTree");
  const byId = new Map(nodes.map((node) => [node.nodeId, node]));
  const lines = [];
  const walk = (node, depth) => {
    if (!node) return;
    const role = node.role?.value || "none";
    const name = (node.name?.value || "").replace(/\s+/g, " ").trim();
    const value = (key) => node.properties?.find((one) => one.name === key)?.value.value;
    const pad = "  ".repeat(depth);
    if (!whole && role === "region" && /own words|About/.test(name)) { lines.push(`${pad}${role}: ${name} (left out here)`); return; }
    let deeper = depth;
    if (!node.ignored && role === "StaticText") { if (name) lines.push(`${pad}${name}`); return; }
    if (!node.ignored && !QUIET.has(role)) {
      const checked = value("checked");
      const state = [value("level") && `level ${value("level")}`, checked !== undefined && (checked === "true" || checked === true ? "ticked" : "not ticked"), value("expanded") !== undefined && (value("expanded") ? "open" : "closed"), value("disabled") && "not available", node.value?.value && `“${node.value.value}”`, node.description?.value && `described as “${node.description.value}”`].filter(Boolean).join(", ");
      lines.push(`${pad}${role}${name ? `: ${name}` : ""}${state ? ` (${state})` : ""}`);
      if (WHOLE.has(role)) return;
      deeper += 1;
    }
    for (const id of node.childIds || []) walk(byId.get(id), deeper);
  };
  walk(nodes[0], 0);
  script.push(`== ${title}`, `Focus is on: ${await page.focused()}`, "", ...lines, "");
  for (const node of nodes) if (!node.ignored && ["button", "link", "checkbox", "combobox", "textbox"].includes(node.role?.value)) assert.ok(node.name?.value, `${title}: a ${node.role.value} has no name`);
}

const heard = (page) => page.evaluate(`[...document.querySelectorAll("#say p")].map((line) => line.textContent)`);
async function run(name, check) { await check(); console.log(`PASS ${name}`); }

try {
  await run("the opening trip with a keyboard", async () => {
    const page = await open({ opening: true, width: 320, height: 844,
      setup: (page) => page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] }) });
    assert.equal(await page.text(".phone-route"), "London → Singapore → Sydney");
    assert.deepEqual(await page.evaluate('[...document.querySelectorAll("#bag[aria-hidden=false] li")].map(li => li.textContent)'), ["Painkillers", "Power bank"]);
    await axe(page, "opening");
    await page.tabTo(/^No$/);
    await page.press("Enter");
    for (const desk of ["Singapore", "Australia", "Singapore"]) {
      await page.waitFor(`document.querySelector("#check").innerText.includes("Shall I ask ${desk}?")`, desk);
      assert.match(await page.text(), /London Heathrow → Singapore → Sydney/);
      await page.tabTo(/^Yes, ask$/);
      await page.press("Enter");
      if (desk === "Australia") {
        await page.waitFor(screen("answer"), "first answer");
        await axe(page, "layover");
        await page.tabTo(/^Leave the airport/);
        await page.press("Enter");
      }
    }
    await page.waitFor(screen("answer"), "overnight");
    assert.match(await page.focused(), /Approval needed to leave the airport/);
    await axe(page, "hotel");
    await page.tabTo(/^Check power bank$/);
    await page.press("Enter");
    for (const [date, words] of [[/^31 Dec 2026$/, /approval of the operator/], [/^1 Jan 2027$/, /are forbidden/]]) {
      assert.equal(await page.focused(), "Fly on 31 December or 1 January?");
      await axe(page, "flight dates");
      await page.tabTo(date);
      await page.press("Enter");
      assert.match(await page.focused(), /^Airline rule/);
      await page.tabTo(/^Official sentence$/);
      await page.press("Enter");
      assert.match(await page.text(), words);
      assert.equal(await page.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
      await axe(page, "airline sentence");
      await page.tabTo(/^Dates$/);
      await page.press("Enter");
    }
    await page.tabTo(/^Singapore$/);
    await page.press("Enter");
    assert.match(await page.focused(), /Approval needed to leave the airport/);
  });

  await run("the whole journey with the keyboard alone, and what a screen reader is given", async () => {
    const page = await open();
    await read(page, "1. The first screen", { whole: true });
    await axe(page, "question");
    await page.tabTo(/^Paracetamol$/);
    await page.press("Enter");
    await page.waitFor(screen("consent"), "question");
    assert.match(await page.focused(), /^Shall I ask China/);
    await read(page, "2. After pressing Paracetamol");
    await axe(page, "consent");
    await page.press("Tab");
    assert.equal(await page.focused(), "Yes, ask");
    await page.press("Enter");
    await page.waitFor(screen("asks"), "China asks back");
    assert.match(await page.focused(), /^China's desk asks back/);
    await read(page, "2b. China's desk asks about the power bank");
    await axe(page, "asks, power bank");
    await page.tabTo(/^no CCC mark$/i);
    await page.press("Enter");
    await page.waitFor(screen("answer"), "answer");
    assert.match(await page.focused(), /^Not the paracetamol\. The power bank\. Not allowed on a flight inside China/);
    await page.waitFor(`document.querySelector("#say").textContent.includes("Answer back")`, "the last step is said");
    const said = await heard(page);
    assert.equal(new Set(said).size, said.length, `each step is said once: ${said.join(" | ")}`);
    assert.ok(said.length >= 4 && said.length <= 20, said.join(" | "));
    script.push("== Said while it was checking, without moving the reader", "", ...said, "");
    await read(page, "3. After yes: the answer");
    await axe(page, "answer");
    await page.tabTo(/^Let a friend guess$/);
    await page.press("Enter");
    await page.waitFor(screen("send"), "a link for a friend");
    await axe(page, "a link for a friend");
    await page.tabTo(/^Copy the link$/);
    await page.tabTo(/^Back to the answer$/);
    await page.press("Enter");
    await page.waitFor(screen("answer"), "the answer again");
    await page.tabTo(/^Pack my bag$/);
    await page.press("Enter");
    await page.waitFor(screen("bag"), "bag");
    await read(page, "4. Pack my bag");
    await axe(page, "bag");
    await page.evaluate(`for (const [name, value] of [["to", "japan"], ["stop", "singapore"]]) { const box = document.querySelector("[name=" + name + "]"); box.value = value; box.dispatchEvent(new Event("change", { bubbles: true })); }`);
    for (const name of [/^Codeine/, /with amphetamine$/]) { await page.tabTo(name); await page.press(" "); }
    await page.tabTo(/^Check my bag$/);
    await page.press("Enter");
    for (const place of ["Singapore", "Japan"]) {
      await page.waitFor(`${screen("consent")} && document.querySelector("#check").innerText.includes("Shall I ask ${place}?")`, place);
      await page.press("Tab");
      await page.press("Enter");
    }
    await page.waitFor(screen("asks"), "Japan asks back");
    assert.match(await page.focused(), /^Japan's desk asks back/);
    await read(page, "5. Japan's desk asks back");
    await axe(page, "asks");
    await page.tabTo(/^more than 1%$/i);
    await page.press("Enter");
    await page.waitFor(screen("result"), "result");
    assert.match(await page.focused(), /1 of your 2 is not allowed/);
    await read(page, "6. The result for two countries");
    await axe(page, "result");
    await page.tabTo(/^Flight cancelled/);
    await page.press("Enter");
    await page.waitFor(screen("consent"), "again");
    await page.press("Tab");
    await page.press("Enter");
    await page.waitFor(`${screen("result")} && document.querySelector("#check").innerText.startsWith("Flight cancelled")`, "cancelled");
    await read(page, "7. The flight is cancelled");
    await axe(page, "cancelled");
    await page.tabTo(/^World map$/);
    await page.press("Enter");
    await page.waitFor(screen("world"), "world");
    await axe(page, "world");
    await page.tabTo(/^Compare countries$/);
    await page.press("Enter");
    await page.waitFor(screen("around"), "around");
    assert.match(await page.focused(), /^Send your bag to 40 countries\?/);
    await axe(page, "around, before the yes");
    await page.tabTo(/^Yes, ask all 40$/);
    await page.press("Enter");
    await page.waitFor(`(() => { const count = parseInt(document.querySelector(".count")?.innerText, 10); return count >= 3 && count < 40; })()`, "on its way");
    await axe(page, "around, on its way");
    for (let i = 0; i < 90 && !(await page.evaluate(`!!document.querySelector('${at("share")}')`)); i += 1) await new Promise((resolve) => setTimeout(resolve, 500));
    assert.match(await page.focused(), /not allowed in \d+ of \d+ countries$/);
    await axe(page, "around, the end");
  });

  await run("the search field with the keyboard alone", async () => {
    const page = await open();
    await page.tabTo(/^Where are you going/);
    await page.type("jap");
    await page.waitFor(`document.querySelector("#where").getAttribute("aria-expanded") === "true"`, "matches");
    await page.press("ArrowDown");
    assert.match(await page.evaluate(`document.getElementById(document.querySelector("#where").getAttribute("aria-activedescendant")).innerText`), /^Japan\s*Has a desk$/);
    await read(page, "8. Typing “jap” in the search field, then the down key");
    await axe(page, "search");
    await page.press("Escape");
    assert.equal(await page.evaluate(`document.querySelector("#matches").hidden`), true);
    await page.press("ArrowDown");
    await page.waitFor(`document.querySelector("#where").getAttribute("aria-activedescendant") === "match-0"`, "open again");
    await page.press("Enter");
    await page.waitFor(screen("bag"), "bag");
    assert.equal(await page.focused(), "Now pack yours");
    assert.equal(await page.evaluate(`document.querySelector("[name=to]").value`), "japan");
  });

  await run("suggestions stay while they are read, a tick only ticks, and a date says its month", async () => {
    const page = await open();
    const tree = async () => (await page.send("Accessibility.getFullAXTree")).nodes.filter(({ ignored }) => !ignored).map(({ role, name, properties = [] }) => ({ role: role?.value, name: (name?.value || "").trim(), is: Object.fromEntries(properties.map((one) => [one.name, one.value.value])) }));
    await page.evaluate(`document.querySelector("#where").focus()`);
    await page.type("vape");
    await page.waitFor(`document.querySelectorAll("#matches [role=option]").length > 3`, "suggestions");
    const names = await page.evaluate(`[...document.querySelectorAll("#matches [role=option]")].map((line) => line.innerText.replace(/\\s+/g, " ").trim())`);
    for (const key of [...names.map(() => "ArrowDown"), "ArrowUp", "ArrowUp"]) {
      await page.press(key);
      const now = await page.evaluate(`({ shown: !document.querySelector("#matches").hidden, count: document.querySelectorAll("#matches [role=option]").length, typed: document.querySelector("#where").value, focus: document.activeElement.id })`);
      assert.deepEqual(now, { shown: true, count: names.length, typed: "vape", focus: "where" }, key);
      const chosen = (await tree()).filter(({ role, name, is }) => role === "option" && is.selected === true && names.includes(name.replace(/\s+/g, " ")));
      assert.equal(chosen.length, 1, "one suggestion is read as chosen");
    }
    await page.press("Escape");
    await page.evaluate(`document.querySelector("#where").value = ""`);
    // A checkbox: the space bar and a press on its words tick it, and nothing in its label leads anywhere.
    await page.evaluate(`document.querySelector("#pack-mine").click()`);
    await page.waitFor(screen("bag"), "bag");
    const address = await page.evaluate("location.href");
    assert.equal(await page.evaluate(`document.querySelectorAll("label a, label button, a input, button input").length`), 0);
    const ticked = () => page.evaluate(`document.querySelector('#check [name=item][value=vape]').checked`);
    const before = await ticked();
    await page.tabTo(/^Vape$/);
    await page.press(" ");
    assert.equal(await ticked(), !before, "the space bar");
    await page.evaluate(`document.querySelector('#check [name=item][value=vape]').closest("label").querySelector("span").click()`);
    assert.equal(await ticked(), before, "a press on the words");
    assert.deepEqual([await page.evaluate("location.href"), await page.evaluate("document.body.dataset.screen")], [address, "bag"]);
    // A date is a date field with a name, or words with the month in them, never a number alone.
    assert.ok((await tree()).some(({ role, name }) => role === "Date" && name.startsWith("Flying on")), "the day of the flight has a name");
    await page.evaluate(`(() => { const box = document.querySelector("#where"); box.focus(); box.value = "power bank to Thailand"; box.dispatchEvent(new Event("input", { bubbles: true })); })()`);
    await page.waitFor(`document.querySelector("#matches").innerText.startsWith("Power bank to Thailand")`, "a thing with a date");
    await page.press("Enter");
    await page.waitFor(screen("consent"), "consent");
    await page.click(at("yes"));
    await page.waitFor(screen("result"), "result");
    const read = (await tree()).filter(({ role }) => role === "StaticText").map(({ name }) => name);
    assert.ok(read.some((words) => /1 January/.test(words)), "the change has its month");
    assert.deepEqual(read.filter((words) => /^\d{1,2}(st|nd|rd|th)?$/.test(words)), [], "no number stands alone");
    await axe(page, "a result with a date");
  });

  await run("“Show me how”: four steps on the real page, with the keyboard, and gone when skipped", async () => {
    const page = await open();
    const guide = () => page.evaluate(`document.querySelector("#guide").checkVisibility() ? document.querySelector("#guide").innerText.replace(/\\s+/g, " ") : ""`);
    assert.equal(await guide(), "", "it does not open by itself");
    await page.tabTo(/^Show me how$/);
    await page.press("Enter");
    assert.match(await guide(), /^1 of 4 Pick the thing/);
    await read(page, "9. “Show me how”, step 1");
    await axe(page, "guide");
    await page.tabTo(/^Power bank$/);
    await page.press("Enter");
    await page.waitFor(screen("consent"), "question");
    assert.match(await guide(), /^2 of 4 Nothing is sent yet/);
    await axe(page, "guide, question");
    await page.tabTo(/^Yes, ask$/);
    await page.press("Enter");
    await page.waitFor(screen("asks"), "asks");
    assert.match(await guide(), /Its rule depends on something your agent does not know/);
    await page.tabTo(/^no CCC mark$/i);
    await page.press("Enter");
    await page.waitFor(screen("answer"), "answer");
    assert.match(await guide(), /^3 of 4 The sentence is the authority's own/);
    await page.press("Tab", 1);
    await page.tabTo(/^Next$/);
    await page.press("Enter");
    assert.match(await guide(), /^4 of 4 Now yours/);
    assert.match(await page.focused(), /^Where are you going/);
    await axe(page, "guide, last step");
    await page.press("Escape");
    await page.press("Escape");
    assert.equal(await guide(), "");
    assert.ok(await page.evaluate(`document.querySelector(".top form").checkVisibility()`));
  });

  await run("a question with several answers, ticked with the keyboard", async () => {
    const page = await open();
    await page.tabTo(/^Where are you going/);
    await page.type("cold medicine to Singapore");
    await page.waitFor(`document.querySelector("#matches").innerText.includes("Ask its site")`, "the whole question");
    await page.press("Enter");
    await page.waitFor(screen("consent"), "question");
    await page.press("Tab");
    await page.press("Enter");
    await page.waitFor(screen("asks"), "Singapore asks back");
    await page.tabTo(/^dextromethorphan$/i);
    await page.press(" ");
    await read(page, "10. Singapore's desk asks what is in the cold medicine");
    await axe(page, "asks, several");
    await page.tabTo(/^Tell Singapore's desk$/);
    await page.press("Enter");
    await page.waitFor(screen("result"), "result");
    assert.match(await page.focused(), /^Cold medicine to Singapore: needs permission first/);
    await axe(page, "one answer");
  });

  await run("the page with nothing saved, and how to run a desk", async () => {
    for (const address of ["/saved.html", "/run-a-desk.html", "/box.html?to=japan", "/404.html"]) {
      const page = await open({ address });
      await page.waitFor(`document.readyState === "complete"`, address);
      await axe(page, address);
    }
    const lost = await open({ width: 390, height: 844 });
    await lost.evaluate(`document.querySelector("#where").focus()`);
    await lost.type("โคมไฟไปญี่ปุ่น");
    await lost.waitFor(`document.querySelector('${at("pictures")}')`, "pictures offered");
    await axe(lost, "nothing matches");
    await lost.click(at("pictures"));
    await axe(lost, "pictures");
    await lost.tabTo(/Power bank$/);
    await lost.press("Enter");
    await lost.waitFor(screen("consent"), "a picture with the keyboard");
    const sure = await open({ width: 390, height: 844 });
    await sure.evaluate(`document.querySelector("#where").focus()`);
    await sure.type("Codeine 1.1% to Japan");
    await sure.press("Enter");
    await sure.click(at("yes"));
    await sure.waitFor(`document.querySelector("#check h2")?.innerText.startsWith("Shall I tell")`, "a second yes");
    await axe(sure, "a second yes");
    const box = await open({ address: "/box.html?to=japan&thing=vape", width: 360, height: 600 });
    await box.waitFor(`document.querySelector("[name=to]")?.value === "japan"`, "the box");
    await box.tabTo(/^Preview request$/);
    await box.press("Enter");
    assert.equal(await box.focused(), "Shall I ask Japan?");
    await axe(box, "the box, before the yes");
    await box.tabTo(/^Yes, ask$/);
    await box.press("Enter");
    await box.waitFor(`document.querySelector("#check blockquote")`, "the box's answer");
    await axe(box, "the box, its answer");
  });

  await run("200% and 400% zoom, a small and a wide window: nothing is cut off, nothing scrolls sideways", async () => {
    const small = `[...document.querySelectorAll("main button, main select, main input, main summary, header button, header input")].filter((e) => { const box = (e.type === "checkbox" ? e.closest("label") || e : e).getBoundingClientRect(); return e.checkVisibility() && box.width > 1 && (box.height < 43.5 || box.width < 43.5); }).map((e) => (e.ariaLabel || e.innerText || e.id || e.type) + " " + Math.round(e.getBoundingClientRect().width) + "x" + Math.round(e.getBoundingClientRect().height))`;
    for (const [width, height] of [[320, 256], [320, 568], [320, 640], [390, 844], [640, 450], [768, 1024], [1440, 900], [2200, 1200]]) {
      const page = await open({ width, height });
      const fits = async (name) => {
        const wide = await page.evaluate("document.documentElement.scrollWidth");
        assert.ok(wide <= width, `${name} at ${width}: the page is ${wide} wide`);
        assert.deepEqual(await page.evaluate(small), [], `${name} at ${width}: smaller than 44 px`);
      };
      await fits("question");
      if (width <= 390 && height >= 568) {
        assert.ok(await page.evaluate(`(async () => {
          await document.fonts.ready;
          const input = document.querySelector("#where");
          const style = getComputedStyle(input);
          const context = document.createElement("canvas").getContext("2d");
          context.font = style.fontSize + " " + style.fontFamily;
          return input.placeholder === "Type an item" &&
            context.measureText(input.placeholder).width <= input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        })()`), "placeholder fits at " + width);
        assert.ok(await page.evaluate(`(() => {
          const rect = selector => document.querySelector(selector).getBoundingClientRect();
          return rect("#where").bottom <= rect("h1").top && rect("h1").bottom <= rect("#scene").top &&
            rect("#scene").bottom + scrollY <= innerHeight && rect("#scene").bottom <= rect(".lead strong").top;
        })()`), "search, headline, visible bag and caption at " + width);
      }
      await page.click("#show-me");
      await fits("guide");
      await page.press("Escape");
      await page.click(at("pick-power-bank"));
      await page.waitFor(screen("consent"), "consent");
      await fits("consent");
      await page.click(at("yes"));
      await page.waitFor(screen("asks"), "China asks back");
      await fits("asks");
      await page.click('[data-say="no CCC mark"]');
      await page.waitFor(screen("answer"), "answer");
      await fits("answer");
      if (width === 390) {
        const low = await page.evaluate(`document.querySelector("#check blockquote").getBoundingClientRect().bottom + scrollY`);
        assert.ok(low <= height, `the ban and its sentence end at ${low} of ${height}`);
      }
      await page.click(at("own-bag"));
      await fits("bag");
    }
  });

  await run("the visitor's own colours, and no movement", async () => {
    const page = await open({ setup: (target) => target.send("Emulation.setEmulatedMedia", { features: [{ name: "forced-colors", value: "active" }, { name: "prefers-reduced-motion", value: "reduce" }] }) });
    await page.click(at("pick-power-bank"));
    await page.click(at("yes"));
    await page.waitFor(screen("asks"), "China asks back");
    await page.click('[data-say="no CCC mark"]');
    await page.waitFor(screen("answer"), "answer");
    assert.equal(await page.evaluate(`getComputedStyle(document.querySelector(".dates div")).borderTopStyle`), "solid");
  });

  assert.deepEqual(problems, []);
  assert.ok(!process.exitCode, "axe-core found something");
  const note = ["What a screen reader is given on each screen, written by tests/access.e2e.mjs from Chrome's accessibility tree.", "The official pages are made up for this run. No blind person has tried the page yet.", ""];
  await writeFile(path.join(ROOT, process.env.CAPTURE === "1" ? "review-29/screen-reader-script.txt" : "evidence/screen-reader-script.txt"), `${[...note, ...script].join("\n").trimEnd()}\n`);
  console.log(`axe-core: no violations in ${counts.length} runs`);
  for (const line of new Set(counts.flatMap(({ name, unsure }) => unsure.map((one) => `  to look at by eye: ${name}, ${one}`)))) console.log(line);
  console.log("PASS all access checks");
} catch (error) {
  console.log(`FAIL ${error.stack}`, problems);
  process.exitCode = 1;
} finally {
  await stop();
}
process.exit();
