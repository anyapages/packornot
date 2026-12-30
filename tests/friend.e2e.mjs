// A bag sent to a friend, from the sender's answer to the friend's.
// node tools/build.mjs && node tests/friend.e2e.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { ROOT } from "../tools/build.mjs";
import { at, screen, stand } from "./stand.mjs";

const { sites, browser, open, problems, stop } = await stand();
const link = (page) => page.evaluate(`document.querySelector(".send .field input").value`);
const ticks = (page) => page.evaluate(`[...document.querySelectorAll(".send [name=thing]:checked")].map(({ value }) => value).sort().join()`);
const title = (page) => page.evaluate(`document.querySelector("h1").innerText`);
const search = (page, text) => page.evaluate(`(() => { const box = document.querySelector("#where"); box.focus(); box.value = ${JSON.stringify(text)}; box.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector(".top form").requestSubmit(); })()`);
/** Ask one whole question and say yes, up to the answer. */
const check = async (page, text) => { await search(page, text); await page.click(at("yes")); await page.waitFor(screen("result"), text); };
/** Open the page as a friend does, straight from the link. */
const friend = async (hash, ready, options = {}) => {
  const page = await open({ ...options, address: `/${hash}` });
  await page.waitFor(ready, hash);
  page.toDesks = () => page.requests.filter(({ url }) => !url.startsWith(sites.traveller) && url.startsWith("http")).length;
  return page;
};
const run = async (name, test) => { await test(); console.log(`PASS ${name}`); };

try {
  let sent = "";
  await run("an answer with a plain no can be sent, and the link holds only the country and the things", async () => {
    const page = await open();
    await check(page, "my vape to Singapore");
    await page.click(at("friend"));
    await page.waitFor(screen("send"), "send");
    assert.equal(await page.focused(), "Let a friend guess");
    assert.match(await page.text(), /They guess first\. Then their own agent asks the desk for Singapore\./);
    sent = await link(page);
    assert.match(sent, /^http:\/\/[^#?]+\/#bag=singapore\.[a-z.-]*vape$/);
    assert.match(await page.text(), /One thing in my bag is not allowed in Singapore\. Can you guess which\?/);
    assert.ok((await ticks(page)).split(",").length >= 3);
    await page.click(".send [value=vape]");
    assert.match(await page.text(), /Nothing to guess yet\. The answer is vape\. Tick it/);
    assert.ok(await page.evaluate(`document.querySelector(".send .field").checkVisibility() === false`));
    const toDesks = () => page.requests.filter(({ url }) => url.startsWith("http") && !url.startsWith(sites.traveller)).length;
    const before = toDesks();
    await page.evaluate(`[...document.querySelectorAll(".send button")].at(-1).click()`);
    await page.waitFor(screen("result"), "back to the answer");
    assert.equal(toDesks(), before, "making a link sends nothing");
  });

  await run("a friend guesses, and then their own agent asks the desk", async () => {
    const page = await friend(new URL(sent).hash, screen("question"));
    assert.equal(await title(page), "One thing in this bag is not allowed in Singapore. Which one?");
    assert.match(await page.text(".lead"), /^A friend sent you this bag\. Tap your guess, and your agent asks the desk for Singapore\.$/);
    assert.equal(page.toDesks(), 0, "nothing goes to a desk before the friend says yes");
    await page.click(at("pick-power-bank"));
    await page.waitFor(screen("consent"), "consent");
    assert.equal(page.toDesks(), 0);
    await page.click(at("yes"));
    await page.waitFor(screen("answer"), "answer");
    const text = await page.text();
    assert.match(text, /^Not the power bank\.\s+The vape\. Not allowed/);
    assert.match(text, /We last checked/);
    assert.doesNotMatch(text, /\bsafe\b/i);
    assert.ok(!page.requests.some(({ url }) => url.includes("bag=")), "no server is told what is in the link");
    await page.click(at("own-bag"));
    await page.waitFor(screen("bag"), "their own bag");
    assert.equal(await page.evaluate("location.hash"), "", "a reload is not the friend's bag again");
  });

  await run("the right guess, and another example after it", async () => {
    const page = await friend(new URL(sent).hash, screen("question"));
    await page.click(at("pick-vape"));
    await page.click(at("yes"));
    await page.waitFor(screen("answer"), "answer");
    assert.match(await page.text(), /^You found it\.\s+The vape\. Not allowed/);
    await page.click(at("another-bag"));
    await page.waitFor(screen("question"), "another");
    assert.equal(await title(page), "Can I pack this?");
    assert.equal(await page.text(".lead strong"), "One thing in this bag is banned. Which one?");
    assert.match(await page.text(".lead"), /This bag is an example\. It lands in Beijing/);
  });

  await run("a medicine is left out until it is ticked, and a bag without a plain no is not a game", async () => {
    const page = await open();
    await page.evaluate(`document.querySelector("#pack-mine").click()`);
    await page.waitFor(screen("bag"), "bag");
    await page.evaluate(`(() => { const to = document.querySelector("#trip [name=to]"); to.value = "singapore"; to.dispatchEvent(new Event("change", { bubbles: true })); })()`);
    for (const id of ["nicotine-patch", "paracetamol", "vape"]) await page.click(`#check [name=item][value=${id}]`);
    await page.click(at("check"));
    await page.click(at("yes"));
    await page.waitFor(screen("result"), "result");
    await page.click(at("friend"));
    assert.doesNotMatch(await ticks(page), /nicotine|paracetamol/);
    assert.match(await page.text(), /Medicines and other private things stay out until you tick them/);
    assert.doesNotMatch(await link(page), /nicotine|paracetamol/);
    await page.click(".send [value=nicotine-patch]");
    assert.match(await link(page), /nicotine-patch/);
    assert.match(await page.text(), /Something in my bag is not allowed in Singapore\. Can you guess what\?/);
    await page.evaluate(`for (const box of document.querySelectorAll(".send [name=thing]:not(:checked)")) box.click()`);
    assert.equal((await ticks(page)).split(",").length, 4);
    assert.match(await page.text(), /4 things make a fair guess\. Untick one first/);
    await check(page, "paracetamol to Singapore");
    assert.ok(await page.evaluate(`!document.querySelector('${at("friend")}')`), "nothing is offered");
  });

  await run("a broken link says so, and a link with nothing banned in it is never a game", async () => {
    const broken = await friend("#bag=atlantis.vape.%3Cimg%20src=x%20onerror=alert(1)%3E", screen("question"));
    assert.match(await broken.text(".lead"), /^That link is broken, so here is an example\.\s*One thing in this bag is banned/);
    const none = await friend("#bag=singapore.paracetamol.power-bank", screen("bag"));
    assert.match(await none.text(), /A friend sent you this bag\. At our last check we held no plain ban on any of it for Singapore\. That does not mean it is allowed/);
    assert.equal(await none.evaluate(`[...document.querySelectorAll("#check [name=item]:checked")].map(({ value }) => value).sort().join()`), "paracetamol,power-bank");
    assert.equal(none.toDesks(), 0);
  });

  await run("the first screen itself can be sent, after its answer", async () => {
    const page = await open();
    for (const press of [at("pick-power-bank"), at("yes")]) await page.click(press);
    await page.waitFor(screen("asks"), "asks");
    assert.match(await page.text(), /Power bank\? One detail decides it\./);
    for (const press of ['[data-say="no CCC mark"]', at("friend")]) await page.click(press);
    assert.equal(await link(page), `${sites.traveller}/`);
    assert.match(await page.text(), /One thing in this bag is banned in China\. Can you guess which\?/);
  });

  await run("unknowns share a customs link and each row asks its own follow-up", async () => {
    const page = await open({ width: 320, height: 640 });
    await search(page, "Zyqzz and Flurnix to Japan");
    await page.waitFor('document.querySelectorAll("#found button").length === 6', "two sets of Japanese choices");
    assert.equal(await page.evaluate('document.querySelectorAll("#found a").length'), 1);
    assert.deepEqual(await page.evaluate('[...document.querySelectorAll("#found button")].map(b => b.textContent)'),
      ["Medicine", "Battery", "Something else", "Medicine", "Battery", "Something else"]);
    await page.click("#found button");
    await page.evaluate('[...document.querySelectorAll("#found button")].find(b => b.textContent === "Battery").click()');
    assert.match(await page.text("#found"), /We found no rule about Zyqzz, Flurnix\.[\s\S]*active ingredient[\s\S]*Wh rating/);
    assert.ok(await page.evaluate('document.querySelector(".drop").scrollWidth <= document.querySelector(".drop").clientWidth'));
  });

  await run("a thing no desk holds is named again, and silence is not a yes", async () => {
    const page = await open();
    await search(page, "my lava lamp to Japan");
    await page.waitFor('document.querySelector("#found").innerText.startsWith("We found no rule about lava lamp.")', "category question");
    await page.click(at("pictures"));
    await page.waitFor(screen("photo"), "pictures");
    assert.match(await page.text(), /What are you taking to Japan[\s\S]*We hold nothing called “lava lamp”/);
    await search(page, "lava lamp and vape to Singapore");
    await page.waitFor('document.querySelector("#found").innerText.includes("Something else")', "unknown alongside a vape");
    await page.evaluate('[...document.querySelectorAll("#found button")].find(li => li.innerText.includes("Something else")).click()');
    assert.match(await page.text("#found"), /We found no rule about lava lamp/);
    await page.evaluate('[...document.querySelectorAll("#matches li")].find(li => li.innerText.includes("Vape to Singapore")).click()');
    await page.waitFor(screen("consent"), "consent");
    assert.match(await page.text(), /nothing called “lava lamp”/);
    await check(page, "vape to Singapore");
    assert.doesNotMatch(await page.text(), /lava/);
  });

  await run("the guess and the link fit from 320 to 2200 wide", async () => {
    for (const [width, height] of [[320, 640], [390, 844], [768, 1024], [1440, 900], [2200, 1200]]) {
      const page = await friend("#bag=united_kingdom.meat.power-bank.spare-batteries.vape", screen("question"), { width, height });
      assert.ok(await page.evaluate("document.documentElement.scrollWidth <= innerWidth"), `question at ${width}`);
    }
  });

  await run("a page at another address asks a desk with the example, and gets the official sentence", async () => {
    const text = (await readFile(path.join(ROOT, "examples/ask-a-desk.html"), "utf8")).replace("http://localhost:4914", sites.japan);
    const other = createServer((_, res) => res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(text));
    await new Promise((resolve) => other.listen(0, "127.0.0.1", resolve));
    const page = await browser.page();
    await page.goto(`http://127.0.0.1:${other.address().port}/`);
    await page.waitFor(`!!document.querySelector("button")`, "the example");
    const prompt = await page.evaluate("document.querySelector('p').textContent");
    assert.equal(prompt, `Ask Japan’s desk on its own website? This sends “Entering the country: vape, paracetamol?”`);
    await page.evaluate("document.querySelector('button:last-of-type').click()");
    assert.equal(await page.evaluate("document.querySelector('pre').textContent"), "Nothing sent.");
    assert.ok(!page.requests.some(({ url }) => url.startsWith(sites.japan)), "No leaves the desk untouched");
    await page.send("Page.reload");
    await page.waitFor(`document.querySelector("button:enabled")`, "fresh consent");
    await page.evaluate(`document.querySelector("button").click()`);
    await page.waitFor(`document.querySelector("pre").textContent.length > 9`, "its answer");
    const answers = JSON.parse(await page.evaluate(`document.querySelector("pre").textContent`));
    assert.deepEqual(answers.map(({ item }) => item).sort(), ["paracetamol", "vape"]);
    assert.ok(answers.find(({ item }) => item === "paracetamol").words.length > 20);
    assert.ok(answers.every(({ url }) => url.startsWith("https://")));
    other.close();
  });

  const BOX = `${sites.traveller}/box.html`;
  const boxText = (page) => page.evaluate(`document.querySelector("#check").innerText`);
  const pick = (page, name, value) => page.evaluate(`(() => { const box = document.querySelector("[name=${name}]"); box.value = "${value}"; box.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  const submit = (page) => page.evaluate(`document.querySelector("form").requestSubmit()`);
  const yes = async (page) => { await page.waitFor(`!!document.querySelector('${at("yes")}')`, "the yes"); await page.evaluate(`document.querySelector('${at("yes")}').click()`); };
  const boxPage = async (address) => { const page = await browser.page(); await page.goto(address); await page.waitFor(`document.querySelector("[name=to]")?.options.length > 0`, address); return page; };

  await run("one line puts the box on another site, and it asks the desk only after a yes", async () => {
    const text = (await readFile(path.join(ROOT, "examples/your-site.html"), "utf8")).replace("http://localhost:4900", sites.traveller);
    const other = createServer((_, res) => res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(text));
    await new Promise((resolve) => other.listen(0, "127.0.0.1", resolve));
    const host = new URL(sites.traveller).hostname === "localhost" ? "127.0.0.1" : "localhost";
    const outer = await browser.page();
    await outer.goto(`http://${host}:${other.address().port}/`);
    const page = await browser.frame(BOX);
    await page.waitFor(`document.querySelector("[name=to]")?.value === "japan"`, "the box");
    await pick(page, "thing", "vape");
    await submit(page);
    assert.match(await boxText(page), /Shall I ask Japan\?[\s\S]*Entering the country: vape\?/);
    assert.equal(await page.evaluate(`document.querySelectorAll("iframe").length`), 0, "no desk is opened before the yes");
    await yes(page);
    await page.waitFor(`document.querySelector("#check [data-say]")`, "Japan asks about nicotine");
    await page.evaluate(`document.querySelector('#check [data-say="it has nicotine"]').click()`);
    await page.waitFor(`document.querySelector("#check h2")?.innerText.includes(" to Japan: ")`, "the desk's answer");
    assert.doesNotMatch(await boxText(page), /You fly on/);
    assert.match(await boxText(page), /^Vape[^\n]* to Japan: /);
    assert.ok(await page.evaluate(`document.querySelector("#check .source a").href.startsWith("https://")`));
    assert.ok(await page.evaluate("document.documentElement.scrollWidth <= innerWidth"));
    assert.equal(await outer.evaluate(`(() => { try { return Boolean(document.querySelector("iframe").contentDocument); } catch { return false; } })()`), false, "the two pages cannot read each other");
    other.close();
  });

  await run("the box: a strange address changes nothing, No sends nothing, and one more question is asked in the box", async () => {
    const page = await boxPage(`${BOX}?to=atlantis&thing=%3Cimg%20src=x%3E`);
    const first = await page.evaluate(`[document.querySelector("[name=to]").selectedIndex, document.querySelector("[name=thing]").selectedIndex].join()`);
    assert.equal(first, "0,0");
    const toDesks = () => page.requests.filter(({ url }) => url.startsWith("http") && !url.startsWith(sites.traveller)).length;
    await submit(page);
    await page.evaluate(`[...document.querySelectorAll("#check button")].at(-1).click()`);
    assert.equal(await boxText(page), "");
    assert.equal(toDesks(), 0);
    await pick(page, "to", "china");
    await pick(page, "thing", "power-bank");
    await submit(page);
    await yes(page);
    await page.waitFor(`document.querySelector("#check [data-say]")`, "its question");
    assert.match(await boxText(page), /^China's desk asks back/);
    assert.ok(toDesks() > 0);
    await pick(page, "to", "japan");
    assert.equal(await boxText(page), "", "another choice takes the old answer away");
  });

  await run("the box fits from 240 to 1440 wide", async () => {
    for (const width of [240, 320, 360, 768, 1440]) {
      const page = await boxPage(`${BOX}?to=japan&thing=vape`);
      await page.send("Emulation.setDeviceMetricsOverride", { width, height: 600, deviceScaleFactor: 1, mobile: false });
      await submit(page);
      assert.ok(await page.evaluate("document.documentElement.scrollWidth <= innerWidth"), `${width}`);
    }
  });

  assert.deepEqual(problems, []);
  console.log("PASS all friend checks");
} catch (error) {
  console.log(`FAIL ${error.stack}`, problems);
  process.exitCode = 1;
} finally { await stop(); }
process.exit();
