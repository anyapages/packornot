import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { OWNER, CONTACT, profiles, repository } from "./operator.mjs";

export function operator(sites) {
  const hosts = Object.values(sites).map(url => new URL(url).hostname);
  if (hosts.every(host => host.endsWith(".test"))) return { OWNER: "Test operator", CONTACT: "guide@example.test" };
  const details = { OWNER: OWNER.trim(), CONTACT: CONTACT.trim() };
  if (hosts.some(host => !["localhost", "127.0.0.1", "[::1]"].includes(host)) &&
      Object.entries(details).some(([key, value]) => !value || value.toUpperCase() === key))
    throw Error("Set OWNER and CONTACT in tools/operator.mjs before building for public addresses");
  return { OWNER: details.OWNER || "OWNER", CONTACT: details.CONTACT || "CONTACT" };
}

export const social = !profiles.length ? "" : '<nav class="profiles" aria-label="Social profiles">' +
  profiles.map(([label, url]) => `<a href="${url}" target="_blank" rel="me noopener">${label}</a>`).join("") + "</nav>";

export function links(base = "", codeLink = false) {
  return `<nav class="legal-links" aria-label="Site information"><a href="${base}privacy.html">Privacy</a>
    <a href="${base}terms.html">Terms</a><a href="${base}sources.html">Sources and licences</a>${codeLink ? `<a href="${repository}">Code</a><a href="${repository}/issues/new/choose">Report a problem</a>` : ""}</nav>`;
}

// Include references inside dependencies as well as live endpoints. Never open these URLs.
async function inventory(root, out, sites) {
  const hosts = new Set(["www.apache.org"]);
  const seen = new Set();
  const own = new Set(Object.values(sites).map(url => new URL(url).hostname));
  for (const dir of [out, path.join(root, "live"), ...["countries","airport-rules","airline-rules","entry-rules"].map(d => path.join(root,d))]) {
    for (const file of await readdir(dir, { recursive: true })) {
      if (!/\.(?:html|m?js|json|css|svg|txt)$/.test(file)) continue;

      const text = await readFile(path.join(dir, file), "utf8");
      if (seen.has(text)) continue;
      seen.add(text);
      for (const [, host] of text.matchAll(/https?:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi))
        if (!own.has(host.toLowerCase())) hosts.add(host.toLowerCase());
    }
  }
  return [...hosts].sort().join(", ");
}

export async function legalPages(root, out, sites, details, name, escape, codeLink) {
  const home = path.join(out, "traveller");
  const read = file => readFile(path.join(root, file), "utf8");
  const footer = `<footer>${links("", codeLink)}</footer>`;
  const page = (file, title, body) => writeFile(path.join(home, file), `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | ${escape(name)}</title><link rel="stylesheet" href="styles.css">
<body class="legal"><main><a href="./">${escape(name)}</a><h1>${file === "privacy.html" && !body.includes("data-starter") ? "Private by design" : title}</h1>
${body}</main>${footer}</body></html>`);
  for (const [file, title] of [["privacy.html","Privacy"],["terms.html","Terms"]]) {
    const template = await read("traveller/" + file);
    await page(file, title, template.replace("%PROFILES%", social).replace(/%(NAME|OWNER|CONTACT)%/g, (_, key) => escape(key === "NAME" ? name : details[key])));
  }
  const directory = path.join(home, "desks.html");
  await writeFile(directory, (await readFile(directory,"utf8")).replace("</html>", footer + "</html>"));
  const notice = await read("NOTICE");
  const hosts = await inventory(root, out, sites);
  const link = (url, label) => `<a href="${url}">${label}</a>`;
  const OGL = link("https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/", "Open Government Licence v3.0");
  const list = rows => `<dl class="credits">${rows.map(([term, text]) => `<div><dt>${term}</dt><dd>${text}</dd></div>`).join("")}</dl>`;
  await page("sources.html", "Sources and licences", `<p>The <a href="desks.html">country directory</a> lists the official pages and when we checked them. None of the organisations below made or approved this site.</p>
<h2>Live information</h2>
${list([
    ["Weather", "US National Weather Service. Public domain."],
    ["Travel advice", `UK Foreign Office, on GOV.UK. ${OGL}.`],
    ["Airport delays", "US Federal Aviation Administration. Public domain."],
    ["Tokyo trains", "Tokyo Metropolitan Bureau of Transportation, through the Public Transportation Open Data Center. CC BY 4.0."],
    ["Singapore taxis", "Land Transport Authority, on data.gov.sg. Singapore Open Data Licence v1.0."],
    ["Thai road reports", "iTIC Foundation, Thailand. CC BY 4.0."],
  ])}
<h2>Maps and names</h2>
${list([
    ["Map", "Natural Earth. Public domain."],
    ["Airports", "OurAirports. Public domain."],
    ["Country codes", "Wikidata. CC0."],
    ["Medicine names", `Adapted from a UK public Medicines A to Z. Contains public sector information licensed under the ${OGL}.`],
    ["Item names", "emojilib by Mu-An Chiou, MIT, with other public word lists."],
  ])}
<h2>Artwork and software</h2>
${list([
    ["Artwork", `Ava, the suitcase and the plane are copyright ${escape(details.OWNER)}.`],
    ["Letters", "Overpass. SIL Open Font License 1.1."],
    ["Moving suitcase", "three.js. MIT."],
    ["Photo check", "ONNX Runtime Web, TinyCLIP and Tesseract, on your device."],
    ["Agent tools", `From ${link("https://github.com/cognizant-ai-labs/agentic-web", "Cognizant AI Lab’s agentic-web")}. Apache License 2.0.`],
  ])}
<details id="notice"><summary>Full credits and permissions</summary><pre>${escape(notice)}</pre></details>
<details id="hosts"><summary>Outside services and addresses</summary>
<p>Our server reads official sources and feeds from aviationweather.gov, www.gov.uk, nasstatus.faa.gov, api-public.odpt.org, api.data.gov.sg and event.longdo.com. Opening a link yourself shares your IP address directly.</p>
<p>AI connections go directly to the provider you choose, including custom addresses. Your browser chooses its speech service.</p>
<p>This index includes links, examples and library references, even when no connection is made.</p><ul class="hosts">${hosts.split(", ").map(host => `<li>${host}</li>`).join("")}</ul></details>
<details><summary>Apache License 2.0</summary><pre>${escape(await read("LICENSE")).replaceAll("http:", "http&#58;")}</pre></details>`);
}
