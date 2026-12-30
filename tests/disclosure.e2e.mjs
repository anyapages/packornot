// Observe the actual argument at the country boundary, before any trace redaction.
import assert from "node:assert/strict";
import { stand, at, screen } from "./stand.mjs";

const { open, stop, sites, problems } = await stand();
try {
  for (const [country, item, transit] of [
    ["Singapore", "codeine", true], ["Australia", "codeine"],
    ["Japan", "paracetamol"], ["China", "power bank"], ["Ireland", "vape"],
  ]) {
    const opening = item === "codeine";
    const page = await open({ opening });
    await page.evaluate(`import("/js/check.js").then(({check}) => {
      window.calls = [];
      const engine = check.engine;
      const resolve = engine.resolveRemote.bind(engine);
      engine.resolveRemote = async (...args) => {
        const session = await resolve(...args);
        const invoke = session.invoke.bind(session);
        session.invoke = (request, options) => {
          calls.push({ origin: new URL(session.base).origin, request: structuredClone(request) });
          return invoke(request, options);
        };
        return session;
      };
    })`);
    if (opening) {
      await page.click("#check .quiet");
      if (!transit) await page.click(at("yes"));
    } else {
      await page.evaluate(`(() => {
        const input = document.querySelector("#where");
        input.focus();
        input.value = "${item} to ${country}";
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.form.requestSubmit();
      })()`);
    }
    await page.waitFor(`document.querySelector("#check h2")?.textContent === "Shall I ask ${country}?"`, country);
    const origin = sites[country.toLowerCase()];
    const posted = () => page.requests.filter(({ method }) => method !== "GET");
    assert.deepEqual(posted(), [], "nothing about the bag leaves before the yes");
    const received = `calls.filter(call => call.origin === "${origin}").map(call => call.request)`;
    assert.deepEqual(await page.evaluate(received), []);
    const text = await page.text("#sent");
    assert.equal(text, (transit ? "Only in the airport" : "Entering the country") + ": " + item + "?");
    const line = await page.text("#check h2 + .disclosure");
    assert.equal(line, country + " sees: " + (opening ? "painkillers" : item) +
      (transit ? ", changing planes only." : ", entering the country.") + " Not your name or passport.");
    await page.click(at("yes"));
    await page.waitFor(received + ".length > 0", "call to " + country);
    assert.deepEqual(await page.evaluate(received), [{
      user_message: { type: 2, text }, sly_data: {}, chat_filter: { chat_filter_type: "MINIMAL" },
    }]);
    await page.waitFor(`!(${screen("consent")}) || document.querySelector("#check h2")?.textContent === "Shall I ask Australia?"`, "an answer or the next question");
    assert.deepEqual(posted(), [], "and the script needs no server after it");
    assert.deepEqual(problems, []);
    console.log("PASS", line, text);
  }
} finally { await stop(); }
