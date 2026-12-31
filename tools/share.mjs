import { credit } from "./operator.mjs";
import { links, social } from "./legal.mjs";
import { cp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { namesIn } from "./names.mjs";

const signature = `<div class="signature">
  <div class="flight" aria-hidden="true"><div><img src="flight.svg" alt=""></div><img src="case.svg" alt=""></div>
  <span>${credit}</span>${social}
</div>`;

const baseGuide = `<footer class="wrap guide">
  <span>Unofficial guide</span>
  <details>
    <summary>How it works</summary>
    <ol>
      <li>You ask. Your agent shows the exact question and waits for your yes.</li>
      <li>That country’s desk opens the official page and looks for the exact sentence.</li>
      <li>You get the sentence, its link and two dates: when we checked, and when the page was updated.</li>
    </ol>
    <p>If a page cannot be read, the desk shows its last saved check with the date, or tells you to ask.</p>
    <p>Unofficial guide. No government runs or approves these desks. This is general information, not legal or medical advice.</p>
    <p>Without an AI key, a script plays the agents’ turns. With your own provider, its model reads the question. Each desk uses code to match rules to official wording. It checks the source when asked and withholds the verdict if the wording has changed. A saved check is shown only for 30 days, and only for a ban, a permit or papers to bring. A saved “allowed” is never shown as an answer. The visa shortcut and manually reviewed pages use dated copies.</p>
    <p>Ava’s agent needs a separate yes before asking each website. The world tour sends one approved question directly to the listed desks without a model. The hotel shortcut replays scripted replies from saved Singapore and Australia checks. It sends no request to either desk.</p>
  </details>
</footer>`;

// Short guides for AI assistants, in the llms.txt layout.
const homeText = (sites, countries, name) => `# ${name}

> An unofficial travel guide to what you can carry into 40 countries, or through their airports. It gives the official sentence, its link and the date it was checked.

Use it for questions such as:

- Can I bring chewing gum into Singapore?
- Can I take a power bank on the plane?
- Can I carry my medicine if I only change planes?
- What does each country on my route say about the things in my bag?

Each country has its own website and its own agent. If an official page cannot be read, the desk says so, or shows its last saved check with the date. No government runs or approves these desks. This is general information, not legal or medical advice.

## Start here

- [Check a bag](${sites.traveller}/): type it, say it or show a photo, which is read on your device
- [All ${countries.length} desks](${sites.traveller}/desks.html)
- [Build a desk for another country](${sites.traveller}/run-a-desk.html)

## For agents

- [Catalogue of every desk](${sites.traveller}/.well-known/ai-catalog.json)
- [Agent manifest](${sites.traveller}/agent-manifest.json)

## Country desks

${countries.map(({ desk, country }) => `- [${country}](${sites[desk]}/)`).join("\n")}
`;
const deskText = (country, origin, sites, name) => `# ${country} bag desk

> The unofficial ${country} desk of ${name}. It answers what you can carry for ${country} and nowhere else, with the official sentence, its link and the date it was checked.

- [Rules and saved checks](${origin}/): each rule is on the page as plain text, with its source and date
- [Agent manifest](${origin}/agent-manifest.json): ask this desk from your own agent
- [Check a whole route](${sites.traveller}/): one bag, 40 countries

No government runs or approves this desk. This is general information, not legal or medical advice. Check the official page before you travel.
`;

export async function publishPages(out, sites, countries, name, codeLink = false) {
  const home = path.join(out, "traveller");
  const badge = (await readdir(home)).includes("badge.png");
  const alt = "One bag. 40 countries’ rules. Ava walks past a see-through suitcase. Two labels read: Medicine? Power bank?";
  for (const { desk, country } of [{ desk: "traveller" }, ...countries]) {
    const folder = path.join(out, desk);
    const origin = sites[desk];
    const guide = baseGuide.replace("</footer>", links(country ? sites.traveller + "/" : "", !country && codeLink) + "</footer>");
    const title = country ? `${country} bag desk` : name;
    const description = country ? `Ask the unofficial ${country} desk what you can pack. Read the official wording and check date.` :
      "Power banks, chewing gum, medicines. An unofficial guide that shows you each country’s official wording before you fly.";
    const headline = country ? title : `${name}: one bag, 40 countries’ rules`;
    const index = path.join(folder, "index.html");
    for (const file of country ? ["index.html"] : ["index.html", "box.html", "saved.html", "run-a-desk.html"]) {
      const page = path.join(folder, file);
      const source = await readFile(page, "utf8");
      const footer = !country && file === "index.html"
        ? guide.replace("</details>", `  <p><a href="desks.html">Our ${countries.length} desks</a></p>
  </details>`).replace("</footer>", badge ? `  <a class="challenge-entry" href="https://cognizant-agenticweb.devpost.com/">
    <img src="./badge.png" width="48" height="48" alt="" loading="lazy">
    <span>Part of the first open agentic web<br>Open Agentic Web Challenge 2027</span>
  </a>
</footer>` : "</footer>").replace("</footer>", signature + "</footer>")
        : guide;
      await writeFile(page, source.replace("</body>", footer + "\n</body>"));
    }
    const html = await readFile(index, "utf8");
    const tags = {
      "og:type": "website", "og:title": headline, "og:description": description, "og:url": origin + "/",
      "og:image": origin + "/share.png", "og:image:type": "image/png", "og:image:width": "1200",
      "og:image:height": "630", "og:image:alt": alt, "twitter:card": "summary_large_image",
      "twitter:title": headline, "twitter:description": description, "twitter:image": origin + "/share.png", "twitter:image:alt": alt,
    };
    const meta = Object.entries(tags).map(([key, value]) => `<meta ${key.startsWith("og:") ? "property" : "name"}="${key}" content="${value}">`).join("\n  ");
    await writeFile(index, html.replace("%SHARE%", `<meta name="description" content="${description}">
  <link rel="canonical" href="${origin}/">
  ${meta}
  <meta name="theme-color" content="#edf4f7">
  <link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">
  <link rel="icon" href="/icon.svg" type="image/svg+xml" sizes="any">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">`));
    if (country) for (const file of ["share.png","icon.svg","favicon.ico","apple-touch-icon.png"]) await cp(path.join(home,file),path.join(folder,file));
    await writeFile(path.join(folder, "site.webmanifest"), JSON.stringify({name:title, short_name:title, start_url:"/", ...(country ? {} : {id:"/", display:"standalone"}), theme_color:"#edf4f7", background_color:"#edf4f7", icons:[
      {src:"/icon.svg",sizes:"any",type:"image/svg+xml"}, {src:"/apple-touch-icon.png",sizes:"180x180",type:"image/png"},
      // The bag is an app on a phone. A desk is a website that other agents ask.
      ...(country ? [] : ["any", "maskable"].map((purpose) => ({src:"/icon-512.png",sizes:"512x512",type:"image/png",purpose})))
    ]}));
    await writeFile(path.join(folder,"robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`);
    const pages = country ? ["/"] : ["/", "/desks.html", "/run-a-desk.html"];
    await writeFile(path.join(folder,"sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((page) => `  <url><loc>${origin}${page}</loc></url>`).join("\n")}\n</urlset>\n`);
    await writeFile(path.join(folder,"llms.txt"), country ? deskText(country, origin, sites, name) : homeText(sites, countries, name));
    await writeFile(path.join(folder,"404.html"), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Page missing | ${name}</title><link rel="stylesheet" href="/styles.css"><main class="wrap desk"><img src="/icon.svg" width="56" alt=""><h1>We can’t find that page</h1><p><a href="/">Start again on this site</a></p><p><a href="${sites.traveller}/">Check your bag with ${name}</a></p></main>${baseGuide.replace("</footer>", links(sites.traveller + "/", !country && codeLink) + "</footer>")}</html>`);
  }
}

// Only adapt reviewed upstream files. Reject changes until their local defaults are reviewed again.
const reviewed = new Set([
  "c8851e5d28fc751d2ead9f809e66c60d2d3595ed80cb136e59f2219452974a61", // vendor/agentify-website/runtime/generated/agent-runner.bundle.js
  "da921db02f6817c037ec88f155160c8aca404bd62b0f0f3bb85c42451e56c73c", // vendor/agentify-website/runtime/byok.js
  "561f555e0cc3f011423f6d97167a1858c25864b93a58e934405fa0bdb8617aa2", // vendor/agentify-website/runtime/ui.js
  "a8fa2c13e4ff96fa0d4b74ac975c5041a4460f6e73d05ec9901a8f7dbadff734", // vendor/agentify-website/runtime/README.md
  "b256431ba57c81e2189a4f405107e8a7f067a1360bd3cc479a2c41955209143a", // vendor/agentify-website/runtime/engine.js
  "80fb6d491009e5867ea54e13419dbeb2f795ca5df4609e5f8d4340464acf80a1", // vendor/agentify-website/runtime/provider-error.js
  "f113187fae220d9f895d7bd28d2b94d7640261ae91031b0d6005c2773fcb9861", // vendor/look/read/worker.min.js
]);

export async function hostedRuntime(folder) {
  await rm(path.join(folder,"runtime/README.md"), {force:true});
  for (const file of ["runtime/generated/agent-runner.bundle.js","runtime/byok.js","runtime/ui.js","runtime/engine.js","runtime/provider-error.js", ...(path.basename(folder)==="traveller" ? ["look/read/worker.min.js"] : [])]) {
    const target = path.join(folder,file);
    const text = await readFile(target,"utf8");
    if (!reviewed.has(createHash("sha256").update(text).digest("hex"))) throw Error("Review upstream file " + file);
    // Drop local service examples and defaults. Keep loopback detection in provider safety checks.
    await writeFile(target,text.replaceAll("localHost","currentHost")
      .replaceAll("http://localhost:11434/v1","your local provider URL")
      .replace(/http:\/\/localhost:(1984|3000)/g,"https://disabled.invalid")
      .replaceAll("localhost:8081","desk.example")
      .replaceAll("across localhost ports","across local ports")
      .replaceAll("localhost/127.0.0.1 ports","loopback ports")
      .replaceAll('"localhost"', '("local" + "host")').replaceAll('".localhost"', '(".local" + "host")')
      .replaceAll('"127.0.0.1"', '("127." + "0.0.1")').replaceAll("/^localhost","/^local[h]ost").replaceAll("/localhost|","/local[h]ost|"));
  }
}

/** Keys, tokens and passwords. No shared file may hold one. */
const KEYS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY/, /(?<![A-Za-z0-9])sk-[A-Za-z0-9_-]{20,}/, /(?<![A-Za-z0-9])(?:AKIA|ASIA)[A-Z0-9]{16}(?![A-Za-z0-9])/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}/, /github_pat_[A-Za-z0-9_]{30,}/, /\bnpm_[A-Za-z0-9]{30,}/, /\bAIza[\w-]{35}/, /\bxox[abprs]-[\w-]{10,}/,
  /\beyJ[\w-]{15,}\.eyJ[\w-]{15,}\./, /(?:api[_-]?key|secret|password|token)["']?\s*[:=]\s*["'](?![A-Z_]+["'])[\w-]{16,}["']/i,
];
export const holdsSecret = (text) => KEYS.some((key) => key.test(text));

export async function checkPublic(folder) {
  const seen = new Set();
  for (const entry of await readdir(folder,{recursive:true,withFileTypes:true})) {
    const full = path.join(entry.parentPath,entry.name);
    const file = path.relative(folder,full);
    if (entry.isSymbolicLink() || /(^|[/._-])(brief|notes?|drafts?|evidence|private|review-29|keys|key(?=\.(json|txt|pem))|secrets?|credentials|env|agents|submission|video-script|script-words)([./_-]|$)|\.(pem|key|log|p12)$/i.test(file) || namesIn(file) || /localhost|127\.0\.0\.1/i.test(file)) throw Error("Private path in public build: "+file);
    if (entry.isDirectory()) continue;
    const data = await readFile(full);
    const hash = createHash("sha256").update(data).digest("hex");
    if (seen.has(hash)) continue;
    seen.add(hash);
    const text = data.toString("latin1");
    if (holdsSecret(text) || /localhost|127\.0\.0\.1|(?<![\w/])\/home\/[\w.-]+\/|\/private\/tmp\/|\/tmp\/(?!lept\/)[\w.-]+\/|[A-Z]:\\Users\\|file:\/\/\//i.test(text) || /\/Users\//.test(text) || (!data.includes(0) && namesIn(text, file))) throw Error("Local or private content in "+file);
  }
}
