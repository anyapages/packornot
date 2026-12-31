// Use the same offline fixtures as the other browser suites. Set CAPTURE=1 for the review pictures.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { stand, screen, at } from "./stand.mjs";

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const capture = process.env.CAPTURE === "1";
if (capture) await mkdir("review-29", { recursive: true });
const { open, stop, problems } = await stand();

async function labels(page, name) {
  const boxes = await page.evaluate(`[...document.querySelectorAll("#places .place-tag, #bag .tag, .land-name")]
    .filter(tag => tag.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
    .map(tag => ({ name: tag.innerText, ...tag.getBoundingClientRect().toJSON() }))`);
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) {
    assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
      name + " overlapping labels " + JSON.stringify([a, b]));
  }
  return boxes.length;
}

try {
  for (const width of [390, 1280]) {
    const page = await open({ width, height: width === 390 ? 844 : 900, opening: true });
    await page.waitFor(`!!document.querySelector('[aria-controls="assistant"]')`, "Chat shortcut");
    await page.evaluate("document.fonts.ready.then(() => true)");
    const centre = async selector => {
      const point = await page.evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el || el.disabled || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return null;
        const rect = el.getBoundingClientRect();
        const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
        return document.elementFromPoint(x, y) === el ? { x, y } : null;
      })()`);
      assert.ok(point, width + " hidden or covered " + selector);
      return point;
    };
    const clickCentre = async selector => {
      const point = await centre(selector);
      for (const type of ["mousePressed", "mouseReleased"]) {
        await page.send("Input.dispatchMouseEvent", { type, ...point, button: "left", clickCount: 1 });
      }
    };
    await clickCentre('[aria-controls="assistant"]');
    await page.evaluate("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))");
    await centre('#ns-input[data-agent-check="input"]');
    assert.equal(await page.evaluate("document.activeElement.id"), "ns-input");
    await page.type("Can I take Adderall to Japan?");
    await clickCentre('#ns-send[data-agent-check="send"]');
    await page.waitFor(`document.querySelector(".ns-consent")?.innerText.includes("Japan’s desk")`, "Japan consent");
    console.log("PASS", width, "one click opens chat and the scripted network asks for consent");
  }

  for (const width of [320, 390, 1440]) {
    const page = await open({ width, height: width === 1440 ? 900 : 700, opening: true,
      setup: page => page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] }) });
    const press = async text => {
      const match = `[...document.querySelectorAll("#check button")].find(b => b.textContent === ${JSON.stringify(text)})`;
      await page.waitFor(`!!${match}`, text);
      await page.evaluate(`${match}.click()`);
    };
    const check = async (name, state) => {
      await page.waitFor(screen(state), name);
      await page.evaluate("document.fonts.ready.then(() => window.scrollTo(0,0))");
      await pause(450);
      const n = await labels(page, width + " " + name);
      if (state !== "question" && name !== "unknown") {
        assert.doesNotMatch(await page.text(), /localhost:|127\.0\.0\.1:|MOCK LLM|SHA-256/);
      }
      assert.ok(await page.evaluate("document.documentElement.scrollWidth <= innerWidth"), name);
      if (capture) await page.shot(`review-29/${width}-${name}.png`);
      console.log("PASS", width, name, n, "visible labels");
      return n;
    };
    await page.waitFor('!!document.querySelector("#places .place-tag")', "route labels");
    const count = await check("opening", "opening");
    if (width <= 390) {
      assert.equal(count, 2);
      assert.match(await page.text("#bag"), /^Painkillers\s+Power bank$/);
    } else assert.ok(count >= 2);
    assert.ok(await page.evaluate('document.querySelector("#scene .hook img").getBoundingClientRect().height >= ' + (width <= 390 ? 90 : 270)));
    assert.ok(await page.evaluate('!!document.querySelector(".plain.explore")'));
    const buttons = await page.evaluate('[...document.querySelectorAll("#check .quiet")].map(b => b.getBoundingClientRect().bottom <= innerHeight)');
    assert.deepEqual(buttons, [true, true]);
    assert.equal(await page.text("#check .explore"), width <= 390 ? "Check my own bag" : "Check my bag");
    assert.match(await page.text(), /Do I need a visa\?/);
    // The gum question is on the first screen, and its answer opens over it.
    await page.click(".chewing");
    assert.match(await page.text("dialog[open]"), /Can Ava take chewing gum to Singapore\?[\s\S]*Singapore Customs lists ordinary chewing gum under Prohibited Goods/);
    await check("gum", "opening");
    await page.click("dialog[open] > button");
    if (width <= 390) await page.click(".guide > details > summary");
    assert.match(await page.text(".gum"), /More questions/);
    await page.click(".gum summary");
    assert.match(await page.text(".gum"), /150 ml bottle[\s\S]*Leaving the airport/);
    await page.click(".gum summary");
    if (width <= 390) await page.click(".guide > details > summary");
    await press("No");
    for (const desk of ["Singapore", "Australia"]) {
      await page.waitFor(`document.querySelector("#check").innerText.includes("Shall I ask ${desk}?")`, desk);
      await check("ask-" + desk, "consent");
      await page.click(at("yes"));
    }
    await check("transit", "answer");
    if (width <= 390) {
      assert.equal(await page.text("dialog[open] .airport-save button"), "Save card for the airport");
      assert.deepEqual(await page.evaluate('(() => { const r = document.querySelector("dialog").getBoundingClientRect(); return [r.left, r.right, r.bottom]; })()'), [0, width, 700]);
    }
    // One main button on the answer: the next step of this trip.
    assert.deepEqual(await page.evaluate('[...document.querySelectorAll("#check .primary")].map((one) => one.textContent)'), ["Leave the airport"]);
    await press("Leave the airport");
    await check("ask-hotel", "consent");
    await page.click(at("yes"));
    await check("hotel", "answer");
    assert.match(await page.text(), /Australia’s answer stayed the same\.[\s\S]*at least 2 weeks/);
    await press("Check power bank");
    assert.ok(await check("dates", "answer") > 0);
    const tops = await page.evaluate('[...document.querySelectorAll(".two-days section")].map((one) => one.getBoundingClientRect().top)');
    assert.equal(tops.length, 2);
    assert.equal(tops[0], tops[1], "both days stand side by side");
    await page.evaluate('for (const one of document.querySelectorAll(".two-days details")) one.open = true');
    assert.match(await page.text(".two-days"), /approval of the operator[\s\S]*are forbidden/);
    await check("dates-sources", "answer");
    await press("Singapore");
    await page.click(".explore"); await page.click('[data-testid="game"]');
    await check("planner", "question");
    await page.evaluate('document.querySelector("#where").focus()');
    await page.type("zzyzx unobtainium");
    await page.waitFor('document.body.hasAttribute("data-unknown")', "unknown");
    assert.match(await page.text("#found"), /^We found no rule about zzyzx unobtainium\./);
    assert.ok(await page.evaluate('!!document.querySelector("#matches [data-testid=pictures]")'));
    assert.equal(await page.evaluate('document.querySelector(".stage").checkVisibility({visibilityProperty:true})'), false);
    await check("unknown", "question");
    await page.click(at("pictures"));
    await check("pictures", "photo");
  }

  const page = await open({ width: 390, height: 844 });
  const box = () => page.evaluate(`document.querySelector('${at("pick-paracetamol")}').getBoundingClientRect().toJSON()`);
  // The picture takes its final height one frame after the page opens.
  await page.evaluate(`document.fonts.ready.then(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))).then(() => document.querySelector('${at("pick-paracetamol")}').scrollIntoView({block:"center"}))`);
  const first = await box();
  const point = { x: first.x + first.width / 2, y: first.y + first.height / 2 };
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...point });
  await pause(700);
  assert.deepEqual(await box(), first);
  for (const type of ["mousePressed", "mouseReleased"]) {
    await page.send("Input.dispatchMouseEvent", { type, ...point, button: "left", clickCount: 1 });
  }
  await page.waitFor(screen("consent"), "click at original coordinates");
  assert.deepEqual(problems, []);
  console.log("PASS all review screens and delayed pointer click");
} finally {
  await stop();
}
