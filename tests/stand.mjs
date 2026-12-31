// What the browser checks share: every site on its own local address with made-up official
// pages, headless Chrome that can reach nothing else, and a page that is ready to use.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { readSites, ROOT } from "../tools/build.mjs";
import { serveAll } from "../tools/serve.mjs";
import { Browser } from "./cdp.mjs";
import { madeUpPages } from "./pages.mjs";

export const at = (name) => `[data-testid="${name}"]`;
export const screen = (name) => `document.body.dataset.screen === "${name}"`;
const CODES = { Tab: 9, Enter: 13, Escape: 27, " ": 32, ArrowDown: 40, ArrowUp: 38 };

export async function stand(options = {}) {
  const sites = await readSites();
  const { countries, site, liquids } = await madeUpPages();
  const stop = await serveAll(sites, { countries, liveOptions: { liquids, fetch: site.fetch }, ...options });
  const browser = await Browser.start({ offline: true });
  if (!browser) { console.log("SKIPPED: no Chrome on this computer"); stop(); process.exit(0); }
  const problems = [];
  browser.on((message) => { if (message.method === "Runtime.exceptionThrown") problems.push(message.params.exceptionDetails.exception?.description); });

  async function open({ width = 1280, height = 900, setup = async () => {}, address = "/", opening = false } = {}) {
    const page = await browser.page();
    await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    await setup(page);
    await page.goto(sites.traveller + address);
    if (address === "/") await page.waitFor(`document.querySelector("#assistant-status")?.textContent === "Scripted" && !!document.querySelector(".explore")`, "the page");
    if (address === "/" && !opening) await page.evaluate(`document.querySelector(".explore").click(); document.querySelector('[data-testid="game"]').click()`);
    page.press = async (key, times = 1) => {
      for (let i = 0; i < times; i += 1) for (const type of ["keyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, key, code: key === " " ? "Space" : key, windowsVirtualKeyCode: CODES[key], ...(type === "keyDown" && { Enter: { text: "\r" }, " ": { text: " " } }[key]) });
    };
    page.type = (text) => page.send("Input.insertText", { text });
    page.click = async (selector) => { await page.waitFor(`!!document.querySelector('${selector}')`, selector); await page.evaluate(`document.querySelector('${selector}').click()`); };
    page.text = (selector = "#check") => page.evaluate(`document.querySelector("${selector}").innerText`);
    page.focused = () => page.evaluate(`(() => { const e = document.activeElement; return (e.getAttribute("aria-label") || (e.labels?.[0] || e).innerText || e.tagName).trim().replace(/\\s+/g, " "); })()`);
    /** Press Tab until something is focused, as a person would. */
    page.tabTo = async (pattern, most = 60) => {
      for (let i = 0; i < most; i += 1) { await page.press("Tab"); if (pattern.test(await page.focused())) return i + 1; }
      throw new Error(`Tab never reached ${pattern}, it is on ${await page.focused()}`);
    };
    page.shot = async (file) => writeFile(file, Buffer.from((await page.send("Page.captureScreenshot", { format: "png" })).data, "base64"));
    return page;
  }
  return { sites, site, browser, open, problems, stop: async () => { await browser.stop(); stop(); } };
}
