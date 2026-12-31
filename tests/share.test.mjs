import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { readCountries } from "../tools/build.mjs";
import { checkPublic } from "../tools/share.mjs";
import { pack } from "../tools/pack.mjs";

const countries = await readCountries();
const sites = Object.fromEntries(["traveller",...countries.map(c => c.desk)].map(key => [key, "https://"+key.replaceAll("_","-")+".preview.test"]));
async function temp(t) {
  const out = await mkdtemp(path.join(tmpdir(),"share-"));
  t.after(() => rm(out,{recursive:true,force:true}));
  return out;
}

test("all 41 canonical addresses, cards and partner links follow the sites file", async t => {
  const out = await temp(t);
  await pack({sites,out,one:true});
  const read = file => readFile(path.join(out,file),"utf8");
  const titles = new Set(), descriptions = new Set();
  for (const [key,url] of Object.entries(sites)) {
    const base = "_sites/"+key+"/";
    const html = await read(base+"index.html");
    assert.equal(html.match(/<summary>How it works<\/summary>/g)?.length, 1, key);
    assert.equal(html.match(/<span>Unofficial guide<\/span>/g)?.length, 1, key);
    assert.doesNotMatch(html, /Agent replies are scripted|Both replies are scripted/);
    const title = html.match(/<title>(.*?)<\/title>/)[1];
    const description = html.match(/name="description" content="([^"]+)"/)[1];
    titles.add(title);
    descriptions.add(description);
    assert.match(description,/unofficial/i);
    const app = JSON.parse(await read(base+"site.webmanifest"));
    assert.equal(app.name,title);
    assert.equal(app.display, base.endsWith("traveller/") ? "standalone" : undefined);
    for (const tag of [`rel="canonical" href="${url}/"`,`property="og:url" content="${url}/"`,`property="og:image" content="${url}/share.png"`,`property="og:title" content="${base.endsWith("traveller/") ? title + ": one bag, 40 countries’ rules" : title}"`,`property="og:description" content="${description}"`, 'property="og:image:alt"', 'property="og:image:width" content="1200"', 'property="og:image:height" content="630"', 'name="twitter:card" content="summary_large_image"']) assert.ok(html.includes(tag),tag);
  }
  assert.equal(titles.size,41);
  assert.equal(descriptions.size,41);
  const example = await read("_sites/traveller/run-a-desk.html");
  assert.ok(!example.includes(sites.japan));
  assert.ok(example.includes(sites.traveller));
  const links = JSON.parse(await read("_sites/traveller/links.json")).networks.bag_check;
  for (const {desk} of countries) assert.equal(links[desk+"_desk"],sites[desk]+"/"+desk+"_desk");
  for (const [key,url] of Object.entries(sites)) {
    const base = "_sites/"+key+"/";
    assert.equal(await read(base+"robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${url}/sitemap.xml\n`);
    const pages = [...(await read(base+"sitemap.xml")).matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
    assert.equal(pages[0], url+"/");
    for (const page of pages) assert.ok((await read(base+(page.slice(url.length+1) || "index.html"))).includes("<html"), page);
    const guide = await read(base+"llms.txt");
    assert.match(guide, /^# /);
    assert.match(guide, /unofficial/);
    for (const each of key === "traveller" ? Object.values(sites) : [url, sites.traveller]) assert.ok(guide.includes(`](${each}/)`), each);
  }
  assert.match(await read("404.html"),/href="\/"/);
  assert.match(await read("_sites/traveller/index.html"),/<noscript>.*Turn on JavaScript/);
  const png = await readFile(path.join(out,"share.png"));
  assert.ok(png.length<300000);
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1200,630]);
  const ico = await readFile(path.join(out,"favicon.ico"));
  assert.deepEqual([ico[6],ico[7],ico[22],ico[23]],[16,16,32,32]);
  const apple = await readFile(path.join(out,"apple-touch-icon.png"));
  assert.deepEqual([apple.readUInt32BE(16),apple.readUInt32BE(20)],[180,180]);
  const app = await readFile(path.join(out,"_sites/traveller/icon-512.png"));
  assert.deepEqual([app.readUInt32BE(16),app.readUInt32BE(20)],[512,512]);
});

test("reject local hosts in the site map and inside any public file, including binary assets",async t => {
  const out = await temp(t);
  for (const host of ["localhost","127.0.0.1"]) {
    await assert.rejects(pack({sites:{...sites,japan:"https://"+host},out,one:true}), /Local/);
    await writeFile(path.join(out,"picture.dat"),"\0"+host);
    await assert.rejects(checkPublic(out),/Local/);
  }
});

test("reject private filenames, key material, local paths and the owner's name",async t => {
  const out = await temp(t);
  for (const file of ["BRIEF-SHARE.md","notes.txt",".env.local","private.json","evidence","draft.html","key.pem"]) {
    await writeFile(path.join(out,file),"");
    await assert.rejects(checkPublic(out),/Private/);
    await rm(path.join(out,file));
  }
  for (const text of [["","Users","person","demo"].join("/"),["","home","person","file"].join("/"),["-----BEGIN","PRIVATE KEY-----"].join(" "),"sk-"+"a".repeat(32),String.fromCharCode(65,110,121,97)]) {
    await writeFile(path.join(out,"copy.svg"),text);
    await assert.rejects(checkPublic(out),/private/);
  }
});

test("only the traveller footer offers the desk directory and optional participant badge", async t => {
  const { publishPages } = await import("../tools/share.mjs");
  const { mkdir } = await import("node:fs/promises");
  const out = await temp(t);
  const home = path.join(out, "traveller");
  await mkdir(home);
  const files = ["index.html", "box.html", "saved.html", "run-a-desk.html"];
  for (const badge of [false, true]) {
    if (badge) await writeFile(path.join(home, "badge.png"), "fixture");
    for (const file of files) await writeFile(path.join(home, file), "<body><main></main></body>");
    await publishPages(out, sites, [], "Guide");
    for (const file of files) {
      const html = await readFile(path.join(home, file), "utf8");
      const app = file === "index.html";
      assert.equal(html.includes("desks.html"), app);
      if (app) assert.match(html, /<summary>How it works<\/summary>[^]*desks.html[^]*<\/details>/);
      assert.equal(html.includes("badge.png"), app && badge);
      assert.equal(html.includes("Part of the first open agentic web"), app && badge);
      if (badge && app) assert.match(html, /<\/main><footer[^]*href="https:\/\/cognizant-agenticweb.devpost.com\/"/);
    }
  }
});
