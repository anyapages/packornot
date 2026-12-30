// Read sample medicine boxes and test voice input with a local speech fixture.
//   node tools/build.mjs && node tests/senses.e2e.mjs
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { ROOT } from "../tools/build.mjs";
import { at, screen, stand } from "./stand.mjs";

const AXE = await readFile(path.join(ROOT, "tests/axe/axe.min.js"), "utf8");
const asked = [];
const { open, problems, stop } = await stand({ onRequest: (pathname) => asked.push(pathname) });
const run = async (name, check) => { asked.length = 0; await check(); console.log(`PASS ${name}`); };
const title = (page) => page.evaluate(`document.querySelector("#check h2").innerText`);
const rows = (page) => page.evaluate(`[...document.querySelectorAll("#photo-detail")].map(el => el.textContent)`);
const passes = async (page, name) => {
  if (await page.evaluate("typeof axe") !== "object") await page.evaluate(`${AXE};0`);
  assert.deepEqual(await page.evaluate(`axe.run(document, { resultTypes: ["violations"] }).then((all) => all.violations.map((one) => one.id + ": " + one.nodes.slice(0, 3).map((node) => node.target.join(" ")).join(" / ")))`), [], name);
};
const EAR = `navigator.mediaDevices.enumerateDevices = async () => [{kind:"videoinput"}]; window.said = []; speechSynthesis.getVoices = () => [{lang:"en-GB",localService:true}]; window.SpeechSynthesisUtterance = class {constructor(text){ this.text=text }}; speechSynthesis.speak = ({ text }) => said.push(text); window.SpeechRecognition = class extends EventTarget { processLocally=false; static async available() { return window.where || "unavailable"; } start() { window.ear = this; } stop() { this.dispatchEvent(new Event("end")); } };`;
const narrow = { width: 390, height: 844, setup: async (page) => { await page.send("Page.addScriptToEvaluateOnNewDocument", { source: EAR }); await page.send("Emulation.setTouchEmulationEnabled", { enabled: true }); } };

async function choose(page, file) {
  await page.click(`.tool[aria-label="Show it"]`);
  const { root } = await page.send("DOM.getDocument");
  const { nodeId } = await page.send("DOM.querySelector", { nodeId: root.nodeId, selector: "#check input[type=file]" });
  await page.send("DOM.setFileInputFiles", { nodeId, files: [path.join(ROOT, "tests/pictures", file)] });
  await page.waitFor(`!["Looking", "Show it"].includes(document.querySelector("#check h2").innerText)`, file, 90000);
}
async function hear(page, ...ways) {
  await page.click(`.tool[aria-label="Say it"]`);
  // The browser's speech service is agreed to once per visit.
  await page.waitFor(`!!window.ear || !!document.querySelector('[data-testid="start-listening"]')`, "a start button or an open microphone");
  if (!page.agreed) {
    assert.ok(!await page.evaluate("!!window.ear"), "nothing listens before the traveller agrees");
    await page.click(at("start-listening"));
    page.agreed = true;
  }
  await page.waitFor(`!!window.ear`, "listening");
  await page.evaluate(`(() => { const event = new Event("result"); event.results = [${JSON.stringify(ways.map((transcript) => ({ transcript })))}]; ear.dispatchEvent(event); ear.dispatchEvent(new Event("end")); window.ear = null; })()`);
}

try {
  await run("medicine boxes are read on the device, and nothing is ticked for the traveller", async () => {
    const page = await open(narrow);
    assert.ok(!asked.some((pathname) => pathname.startsWith("/look/")), "nothing of the helper is loaded before a picture is chosen");
    const files = (await readdir(path.join(ROOT, "tests/pictures"))).filter((name) => name.endsWith(".jpg"));
    let read = 0;
    for (const file of files) {
      const [, want, how] = file.replace(".jpg", "").split("__");
      const from = page.requests.length;
      await choose(page, file);
      assert.equal(await page.evaluate(`document.querySelectorAll("#check :checked").length`), 0);
      const found = await rows(page);
      console.log(file, found, await title(page));
      if (how === "blur") { assert.match(await page.text(), /blurred|can.t read|No number found/i); assert.deepEqual(found, []); }
      else if (want === "none") assert.ok(!found.some((id) => /ine$|tramadol|zolpidem|pregabalin|paracetamol/.test(id)), `${file}: ${found}`);
      else if (found.length) {
        assert.deepEqual(found, [want === "nicotine-patch" ? "nicotine (gum or patch)" : want]);
        read += 1;
      }
      assert.ok(page.requests.slice(from).every(({ method, postData }) => method === "GET" && !postData), "the picture is not sent");
    }
    const boxes = files.filter((name) => !/none|blur/.test(name)).length;
    console.log(`     ${read} of ${boxes} readable boxes named`);
    assert.ok(read >= boxes - 1);
    await passes(page, "after a picture");
  });

  await run("what is confirmed goes in the bag, and a spoken question is about it", async () => {
    const page = await open(narrow);
    await choose(page, "box-01__codeine__ok.jpg");
    assert.deepEqual(await rows(page), ["codeine"]);
    assert.equal(await page.evaluate('document.querySelectorAll("#check :checked").length'), 0);
    await page.click(at("confirm-label"));
    await page.waitFor(screen("bag"), "the bag");
    assert.deepEqual(await page.evaluate(`[...document.querySelectorAll("[name=item]:checked")].map(({ value }) => value)`), ["codeine"]);
    await hear(page, "can I bring this to Singapore");
    await page.click("#matches li");
    await page.waitFor(screen("consent"), "the question before contact");
    assert.equal(await page.text("#sent"), "Entering the country: codeine?");
    await page.click(at("yes"));
    await page.waitFor(screen("result"), "the answer");
    assert.deepEqual(await page.evaluate("said"), []);
    await page.click(at("read-answer"));
    await page.waitFor("said.length === 1", "manual playback");
    assert.equal(await page.evaluate("said[0]"), await title(page));
    await page.click(at("read-answer"));
    await page.click(at("read-source"));
    await page.waitFor("said.length === 2", "source");
    assert.equal(await page.evaluate("said[1]"), await page.evaluate('document.querySelector("#check blockquote").textContent.trim()'));
  });

  await run("a mishearing is shown, not acted on", async () => {
    const page = await open(narrow);
    await hear(page, "can I bring my way to Thailand", "can I bring my vape to Thailand");
    await page.click("#matches li");
    await page.waitFor(screen("consent"), "the right words among several");
    assert.equal(await page.text("#sent"), "Entering the country: vape?");
    await page.click("#check .buttons .quiet");
    await page.waitFor(screen("result"), "no");
    await hear(page, "according to Japan");
    await page.waitFor(`document.querySelector("#found").innerText.includes("We found no rule about according.")`, "what was not understood");
    assert.equal(await page.evaluate("document.body.dataset.screen"), "result");
    await page.evaluate(`document.querySelector("#where").value = ""; window.where = "available"`);
    await page.click(`.tool[aria-label="Say it"]`);
    await page.waitFor(`/stays on this device/.test(document.querySelector("#found").innerText)`, "where the sound goes");
    assert.equal(await page.evaluate("ear.processLocally"), true);
    await page.evaluate(`(() => { const event = new Event("error"); event.error = "not-allowed"; ear.dispatchEvent(event); ear.dispatchEvent(new Event("end")); })()`);
    assert.match(await page.text("#found"), /may not use the microphone/);
    await passes(page, "with the microphone refused");
  });

  assert.deepEqual(problems, []);
  console.log("PASS all checks of pictures and voice");
} catch (error) {
  console.log(`FAIL ${error.stack}`, problems);
  process.exitCode = 1;
} finally {
  await stop();
}
process.exit();
