// A visitor's own AI key: where it goes, and what the page says when the provider is busy,
// refuses the key or cannot be reached. The provider is played here. No real key is used.
//   node tools/build.mjs && node tests/key.e2e.mjs
import assert from "node:assert/strict";
import { handleDemoRouter } from "../traveller/js/demo-router.js";
import { at, screen, stand } from "./stand.mjs";

const KEY = "otk_FAKE0visitor0key0for0this0check0only0000000000";
const { open, sites, browser, problems, stop } = await stand();
let provider = { status: 200 };
const asked = [];
async function run(name, check) { await check(); console.log(`PASS ${name}`); }

try {
  await run("at 320 px a keyboard opens the runtime region choices, and the consent card holds no AI button", async () => {
    const phone = await open({ width: 320, height: 640 });
    const fits = selector => phone.evaluate(`(() => {
      const { left, right, width } = document.querySelector("${selector}").getBoundingClientRect();
      return width > 0 && left >= 0 && right <= innerWidth && document.documentElement.scrollWidth <= innerWidth;
    })()`);
    assert.ok(await fits(".model-choice button"));
    await phone.tabTo(/^Set up Otari$/);
    await phone.press("Enter");
    assert.equal(await phone.focused(), "Connect with Otari (US)");
    assert.ok(await fits("#ns-connect-otari"));
    await phone.press("Tab");
    assert.equal(await phone.focused(), "Connect with Otari (EU)");
    assert.ok(await fits("#ns-connect-otari-eu"));
    await phone.click(at("pick-power-bank"));
    await phone.waitFor(screen("consent"), "question");
    assert.equal(await phone.evaluate('document.querySelector("#check .model-choice")'), null);
    await phone.send("Page.close");
  });

  const page = await open();
  await page.send("Fetch.enable", { patterns: [{ urlPattern: "https://*" }] });
  browser.on(async ({ method, params, sessionId }) => {
    if (method !== "Fetch.requestPaused" || sessionId !== page.sessionId) return;
    const { requestId, request, networkId } = params;
    const body = request.postData || (request.method === "POST" && networkId ? (await page.send("Network.getRequestPostData", { requestId: networkId }).catch(() => ({}))).postData : "") || "";
    asked.push({ url: request.url, headers: request.headers, body });
    if (provider.gone && request.method === "POST") { await page.send("Fetch.failRequest", { requestId, errorReason: "ConnectionRefused" }); return; }
    const chat = request.url.endsWith("/chat/completions") && request.method === "POST";
    const reply = !chat ? { status: 200, type: "application/json", body: "{\"data\":[]}" } : provider.status !== 200 ? { status: provider.status, type: "application/json", body: JSON.stringify({ error: { message: provider.status === 402 ? "balance detail " + KEY : "made up for this check" } }) } : { status: 200, type: "text/event-stream", body: handleDemoRouter({ method: "POST", bodyText: body }).body.replaceAll("scripted-demo-1", "check-model") };
    if (chat && provider.kind) {
      // The simulated provider picks a schema value in its actual streamed tool call.
      reply.body = reply.body.split("\n").map(line => {
        if (!line.startsWith("data: {")) return line;
        const chunk = JSON.parse(line.slice(6));
        for (const { function: call } of chunk.choices[0].delta.tool_calls || []) {
          assert.equal(call.name, "website_check_items");
          const schema = JSON.parse(body).tools.find(t => t.function.name === call.name).function.parameters;
          assert.ok(schema.properties.kind.enum.includes(provider.kind));
          call.arguments = JSON.stringify({ ...JSON.parse(call.arguments), kind: provider.kind });
        }
        return "data: " + JSON.stringify(chunk);
      }).join("\n");
    }
    await page.send("Fetch.fulfillRequest", { requestId, responseCode: reply.status, responseHeaders: [{ name: "Access-Control-Allow-Origin", value: "*" }, { name: "Access-Control-Allow-Headers", value: "*" }, { name: "Content-Type", value: reply.type }], body: Buffer.from(reply.body).toString("base64") }).catch(() => {});
  });

  await run("the assistant starts again on the visitor's key", async () => {
    await page.evaluate(`(() => { const settings = document.querySelector(".ns-settings"); if (settings) settings.open = true; const key = document.querySelector("#ns-key"); key.focus(); key.value = "${KEY}"; for (const type of ["input", "change"]) key.dispatchEvent(new Event(type, { bubbles: true })); document.querySelector("#ns-apply").click(); })()`);
    await page.waitFor(`document.querySelector("#assistant-status")?.textContent === "Using your AI provider key." && !!document.querySelector(".explore")`, "the key in use", 45000);
    await page.click(".explore"); await page.click('[data-testid="game"]');
    assert.equal(await page.evaluate('document.querySelector(".model-choice button")'), null);
  });

  for (const [name, answer, said] of [["busy", { status: 429 }, /limit/], ["refuses the key", { status: 401 }, /key/], ["is down", { status: 503 }, /busy or unavailable/], ["cannot be reached", { gone: true }, /./]]) {
    await run(`a provider that ${name}: the page says so and blames no country`, async () => {
      provider = answer;
      await page.click(at(name === "busy" ? "pick-power-bank" : "try-again"));
      await page.waitFor(`${screen("answer")} && document.querySelector("#check").innerText.includes("Your AI provider did not answer")`, name, 45000);
      const text = await page.text();
      assert.match(text, said);
      assert.ok(!/Allowed|allowed|China/.test(text), text);
      assert.ok(!text.includes(KEY));
      console.log(`     it says: ${text.split("\n").filter(Boolean)[1]}`);
    });
  }

  await run("when the provider is back, one press goes on", async () => {
    provider = { status: 200 };
    await page.click(at("try-again"));
    await page.waitFor(screen("consent"), "question", 45000);
    await page.click(at("yes"));
    await page.waitFor(screen("asks"), "China asks back", 45000);
    // The question can render before the final streamed model event.
    await page.waitFor('document.querySelector("#assistant-status").innerText === "check-model answered through Otari."', "provider response status", 45000);
  });

  await run("a connected visitor can use a scripted category and change it locally", async () => {
    provider = { status: 200, kind: "Medicine" };
    await page.goto(sites.japan + "/");
    await page.waitFor('!!document.querySelector("#ns-key")', "desk settings");
    await page.evaluate(`(() => {
      const field = document.querySelector("#ns-key");
      field.value = "${KEY}";
      for (const type of ["input", "change"]) field.dispatchEvent(new Event(type, { bubbles: true }));
      document.querySelector("#ns-apply").click();
    })()`);
    await page.waitFor('document.querySelector("#assistant-status")?.textContent === "Using your AI provider key."', "desk provider");
    await page.evaluate(`(() => {
      const input = document.querySelector("#ns-input");
      input.value = "Zyqwaflum";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      document.querySelector("#ns-send").click();
    })()`);
    await page.waitFor('document.querySelector("#desk-choices")?.innerText.includes("Medicine")', "category chosen through the tool");
    assert.equal(await page.evaluate('document.querySelector("#desk-choices a").hostname'), "www.customs.go.jp");
    await page.click("#desk-choices button");
    await page.click("#desk-choices button");
    assert.match(await page.text("#desk-choices"), /active ingredient/);
  });

  const providerCalls = () => asked.filter(({ url }) => new URL(url).hostname === "api.otari.ai").length;
  async function retryWithoutCredit(container) {
    await page.waitFor(`!!document.querySelector("${container} .credit-choices button")`, "credit choices");
    const message = "Your Otari account has no credit yet.";
    assert.equal(await page.text("#assistant-status"), message);
    assert.equal(await page.evaluate('document.querySelector("#assistant-status").getAttribute("aria-live")'), "off");
    if (container === "#ns-msgs") {
      assert.equal(await page.evaluate('document.querySelector("#ns-msgs").role'), "log");
    } else {
      assert.equal(await page.focused(), message);
    }
    const text = await page.text(container);
    assert.equal(text.split(message).length, 2);
    assert.ok(!text.includes(KEY) && !/balance detail|HTTP 402/.test(text));
    assert.equal(await page.evaluate('document.querySelector(".credit-choices a").href'), "https://otari.ai/dashboard#/keys");
    assert.ok(await page.evaluate(`[...document.querySelectorAll(".credit-choices > *")].every(el => {
      const {left, right, width} = el.getBoundingClientRect();
      return width > 0 && left >= 0 && right <= innerWidth && document.documentElement.scrollWidth <= innerWidth;
    })`));
    const calls = providerCalls();
    await page.tabTo(/^Open your Otari account$/);
    await page.press("Tab");
    assert.equal(await page.focused(), "Ask again without AI");
    await page.press("Enter");
    await page.waitFor('document.querySelector("#assistant-status").textContent === "Scripted"', "script mode");
    assert.ok(await page.evaluate(`Object.values(sessionStorage).some(value => value.includes("${KEY}"))`));
    return calls;
  }

  await run("a desk repeats the question locally after a 402 at 320 px", async () => {
    await page.send("Emulation.setDeviceMetricsOverride", { width: 320, height: 640, deviceScaleFactor: 1, mobile: false });
    provider = { status: 402 };
    await page.waitFor('document.querySelector(".ns-inputbar").dataset.turnActive === "false"', "desk ready");
    await page.evaluate(`(() => {
      const input = document.querySelector("#ns-input");
      input.value = "Can I take Adderall?";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      document.querySelector("#ns-send").click();
    })()`);
    const calls = await retryWithoutCredit("#ns-msgs");
    await page.waitFor('document.querySelector(".ns-inputbar").dataset.turnActive === "false" && document.querySelector("#ns-msgs .ns-msg:last-child").innerText.includes("Not allowed")', "script answer");
    assert.equal((await page.text("#ns-msgs")).split("Can I take Adderall?").length, 3);
    assert.equal(providerCalls(), calls);
  });

  await run("a guided question continues to consent after a 402", async () => {
    await page.goto(sites.traveller + "/");
    await page.waitFor('document.querySelector("#assistant-status")?.textContent === "Using your AI provider key." && !!document.querySelector(".explore")', "saved provider");
    await page.click(".explore"); await page.click('[data-testid="game"]');
    await page.click(at("pick-power-bank"));
    const calls = await retryWithoutCredit("#check");
    await page.waitFor(screen("consent"), "script consent");
    assert.equal(providerCalls(), calls);
  });

  await run("a typed question returns to the script with the saved profile intact", async () => {
    await page.goto(sites.traveller + "/");
    await page.waitFor('document.querySelector("#assistant-status")?.textContent === "Using your AI provider key." && !!document.querySelector(".explore")', "saved profile");
    await page.click(".explore"); await page.click('[data-testid="game"]');
    await page.evaluate('document.querySelector("#ns-input").focus()');
    await page.type("Can I take Adderall to Japan?");
    await page.press("Enter");
    const calls = await retryWithoutCredit("#ns-msgs");
    await page.waitFor('document.querySelector(".ns-consent")?.innerText.includes("Japan")', "Japan consent");
    assert.equal(providerCalls(), calls);
  });

  await run("the key went to the provider and to nobody else", async () => {
    const holding = (request) => JSON.stringify(request).includes(KEY);
    assert.ok(asked.some(holding));
    assert.deepEqual([...new Set(asked.filter(holding).map(({ url }) => new URL(url).host))], ["api.otari.ai"]);
    assert.ok(asked.filter(holding).every(({ url, body }) => !url.includes(KEY) && !body.includes(KEY)), "only in a header");
    for (const request of page.requests.filter(({ url }) => Object.values(sites).some((site) => url.startsWith(site)))) assert.ok(!holding(request), request.url);
  });
  assert.deepEqual(problems, []);
  console.log("PASS all key checks");
} catch (error) {
  console.log(`FAIL ${error.stack}`, problems);
  process.exitCode = 1;
} finally {
  await stop();
}
process.exit();
