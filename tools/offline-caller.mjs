// Give the caller a blank, unrelated origin. No server or internet needed for dist/.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { globSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
function playwright() {
  if (process.env.PLAYWRIGHT_CORE) return require(process.env.PLAYWRIGHT_CORE);
  try { return require("playwright-core"); }
  catch {
    // Python Playwright also ships the Node driver.
    return require(execFileSync("python3", ["-c", 'import pathlib,playwright;print(pathlib.Path(playwright.__file__).parent/"driver/package")'], { encoding: "utf8" }).trim());
  }
}

export async function openCaller(address) {
  const outside = "https://caller.example/";
  const catalog = address || "https://traveller.example/.well-known/ai-catalog.json";
  const roots = new Map();
  if (!address) {
    // Mount each built site at the origin it advertises, independently of
    // the traveller listing. A broken link there must fail discovery.
    const dist = fileURLToPath(new URL("../dist/", import.meta.url));
    roots.set(new URL(catalog).origin, dist + "traveller");
    for (const file of globSync("*/.well-known/ai-catalog.json", { cwd: dist })) {
      const [name] = file.split("/");
      if (name === "traveller") continue;
      const [self] = JSON.parse(readFileSync(dist + file)).entries;
      roots.set(new URL(self.url).origin, dist + name);
    }
  }
  const executablePath = process.env.CHROME ||
    globSync(homedir() + "/Library/Caches/ms-playwright/chrom*/chrome*/chrome-headless-shell")[0];
  const browser = await playwright().chromium.launch({ executablePath, args: ["--single-process"] });
  try {
    const page = await browser.newPage({ serviceWorkers: "block" });
    await page.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.href === outside) return route.fulfill({ contentType: "text/html", body: "<body></body>" });
      if (address) return route.continue();
      const root = roots.get(url.origin);
      // Replay the built evidence only in the isolated local browser.
      if (root && /^\/live\/[\w-]+$/.test(url.pathname)) {
        const { SAVED } = await import(root + "/js/rules.js");
        const check = SAVED[url.pathname.slice(6)];
        return check ? route.fulfill({ json: { ...check, state: "read" } }) : route.abort();
      }
      if (!root || !/^\/[\w./-]+\.(js|html|json)$/.test(url.pathname)) return route.abort();
      return route.fulfill({ path: root + url.pathname, headers: { "Access-Control-Allow-Origin": "*" },
        ...(url.href === catalog ? { contentType: "application/ai-catalog+json" } : {}) });
    });
    await page.goto(outside);
    return { page, browser, catalog };
  } catch (error) { await browser.close(); throw error; }
}
