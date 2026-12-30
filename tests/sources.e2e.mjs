import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { stand } from "./stand.mjs";
import { madeUpPages } from "./pages.mjs";
import { KEEP_MS } from "../live/official-pages.mjs";

const { site, countries, liquids } = await madeUpPages();
let now = Date.now();
const { open, stop, sites, problems } = await stand({ countries, liveOptions: { liquids, fetch: site.fetch, now: () => now } });
const folder = "review-29/sources";
try {
  if (process.env.CAPTURE) await mkdir(folder, { recursive: true });
  const page = await open({ opening: true });
  const go = async path => {
    await page.goto(sites.traveller + path);
    await page.waitFor("document.readyState === 'complete' && location.pathname === " + JSON.stringify(path.split("#")[0]), path);
  };
  const button = async name => {
    const target = `[...document.querySelectorAll("button")].find(b => b.textContent === ${JSON.stringify(name)})`;
    await page.waitFor("!!" + target, name);
    await page.evaluate(target + ".click()");
  };
  const close = () => page.evaluate("document.querySelector('.quick').close()");
  for (const width of [320, 390, 768, 1280, 1600]) {
    const height = width === 320 ? 700 : width === 390 ? 844 : 900;
    await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    const shot = async name => {
      await page.evaluate("document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => resolve(true))))");
      assert.ok(await page.evaluate("document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('dialog[open]')].every(d => d.scrollWidth <= d.clientWidth)"), width + name);
      if (process.env.CAPTURE) await page.shot(folder + "/" + width + "-" + name + ".png");
    };
    await go("/");
    await page.waitFor("!!document.querySelector('.explore')", "opening");
    assert.equal(await page.evaluate("document.querySelectorAll('footer details a[href=\"desks.html\"]').length"), 1);
    for (const kind of ["checked", "cabin", "handbag"]) {
      await page.click('[data-bag="' + kind + '"]');
      await shot(kind);
      if (kind === "cabin") continue;
      await button("150 ml bottle?");
      await page.waitFor("!!document.querySelector('.quick blockquote')", "checked bottle");
      await shot("150-" + kind);
      await close();
    }
    await button("Do I need a visa?");
    await page.waitFor("!!document.querySelector('[name=localPassport]')", "visa form");
    await page.evaluate("(() => {const to=document.querySelector('[name=destination]'); if (to.value) throw Error('a country was filled in'); for (const [name,value] of [['destination','japan'],['localPassport','IE']]) { const e=document.querySelector('[name='+name+']'); e.value=value; e.dispatchEvent(new Event('change',{bubbles:true})); }})()");
    await page.waitFor("!!document.querySelector('.visa')", "visa");
    await shot("visa");
    await close();
    await page.click('footer details a[href="desks.html"]');
    await page.waitFor("document.querySelectorAll('.directory section').length === 40", "directory");
    assert.ok(await page.evaluate("[...document.querySelectorAll('.directory li')].every(e=>e.querySelector('a').href.startsWith('https://') && e.querySelector('time'))"));
    await shot("desks");
    await go("/");
    await page.waitFor("!!document.querySelector('.explore')", "opening");
    await page.click('[data-bag="handbag"]');
    await button("150 ml bottle?");
    await page.waitFor("!!document.querySelector('.quick .airport-save button')", "save");
    await page.click(".quick .airport-save button");
    await page.waitFor("!!document.querySelector('.airport-card blockquote') && !document.querySelector('.airport-card [hidden]')", "saved quotation");
    assert.match(await page.text(), /Checked \d+ \w+ \d{4}/);
    const url = liquids.sources.LHR.url;
    const original = site.pages.get(url);
    for (const state of ["changed", "unread"]) {
      now += KEEP_MS + 1000;
      if (state === "changed") site.pages.set(url, "<p>The limit has been revised.</p>");
      else site.pages.delete(url);
      const reason = state === "changed" ? "has changed" : "couldn’t read";
      await go("/");
      await page.waitFor("!!document.querySelector('.explore')", "opening");
      await page.click('[data-bag="handbag"]');
      await button("150 ml bottle?");
      await page.waitFor(`document.querySelector('.quick')?.innerText.includes("${reason}")`, state);
      const verify = text => {
        assert.match(text, /Last checked \d+ \w+ \d{4}/);
        assert.doesNotMatch(text, /over 100ml|Not in your handbag|Fine in your handbag/);
      };
      verify(await page.text(".quick"));
      await shot(state);
      await go("/saved.html#airport");
      await page.waitFor(`document.querySelector('.airport-card')?.innerText.includes("${reason}")`, "card " + state);
      verify(await page.text());
      await shot("card-" + state);
    }
    site.pages.set(url, original);
    now += KEEP_MS + 1000;
    console.log("PASS", width);
  }
  assert.deepEqual(problems, []);
} finally { await stop(); }
