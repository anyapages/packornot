import assert from "node:assert/strict";
import { at, screen } from "./stand.mjs";
import { local, choose } from "./photo-fixtures.mjs";
import { suggestion, privatePhoto } from "../traveller/js/photo-label.js";

for (const text of [
  "Power bank 10000 mAh 3.7 V 80 Wh", "Power bank 30000 mAh Output 5V",
  "Power bank 10000 mAh 20000 mAh 3.7 V 37 Wh", "Power bank 99 Wh 101 Wh",
  "Power bank 1000 mAh 3.7 V 4 V", "Lotion 100 ml 120 ml",
  "Power bank 37 Wh Shampoo 90 ml", "Tablets 20 mg", "Blue oval pill",
  "Solpadeine", "Active ingredient: Codeine and paracetamol", "Inactive ingredient: codeine",
  "Syrup 90 ml", "Active ingredient: Ritalin", "Codeine tablets\nActive ingredient: unknown",
]) assert.ok(!suggestion(text)?.value,text);
for (const text of ["Passport 80 Wh","Credit card 99 ml","1234 5678 9012 3456"]) assert.equal(suggestion(text).error,privatePhoto);
assert.equal(suggestion("30,000 mAh 3.7 V\nOutput 5 V").value,111);
assert.equal(suggestion("Codeine\nActive ingredient: paracetamol 20 mg").value,"paracetamol");
assert.equal(suggestion("Tube 85 ml").value,85);

const { open, stop, problems } = await local();
try {
  const page = await open({width:390,height:844});
  await page.evaluate(`(() => {
    window.buffers = [];
    const create = document.createElement.bind(document);
    document.createElement = (...args) => {
      const el = create(...args);
      if (args[0]==="canvas") buffers.push(el);
      return el;
    };
    window.closedReaders = 0;
    const terminate = Worker.prototype.terminate;
    Worker.prototype.terminate = function(){ closedReaders++; return terminate.call(this); };
  })()`);
  await page.evaluate('document.querySelector("#where").focus()');
  await page.press("Tab");
  assert.equal(await page.focused(),"Show it");
  await page.press("Tab");
  assert.equal(await page.focused(),"Say it");
  const first = page.requests.length;
  await choose(page,["Active ingredient","codeine"]);
  assert.equal(await page.text("#photo-detail"),"codeine");
  assert.ok(await page.evaluate("closedReaders===1 && buffers.length>=4 && buffers.slice(1).every(c=>!c.width || !c.height)"));
  for (const name of ["Change the number","Yes","No"]) {
    await page.press("Tab");
    assert.equal(await page.focused(),name);
  }
  await page.evaluate('document.querySelector(".photo-value .tool").focus()');
  await page.press("Enter");
  await page.evaluate('document.querySelector(".photo-edit select").value="paracetamol"');
  await page.click(".photo-edit .primary");
  assert.equal(await page.text("#photo-detail"),"paracetamol");
  assert.equal(await page.evaluate('document.querySelectorAll("#check :checked").length'),0);
  await page.click(at("confirm-label"));
  assert.deepEqual(await page.evaluate('[...document.querySelectorAll("[name=item]:checked")].map(e=>e.value)'),["paracetamol"]);
  await page.evaluate('document.querySelector("[name=to]").value="australia"; document.querySelector("[name=to]").dispatchEvent(new Event("change"))');
  await page.click(at("check"));
  assert.match(await page.text(),/paracetamol/);
  assert.doesNotMatch(await page.text(),/codeine/i);
  assert.ok(page.requests.slice(first).every(r=>r.method==="GET" && !r.postData && !r.url.includes("localhost:")));
  await page.click(at("ask-both"));
  await page.waitFor(screen("result"),"single country answer");
  const bodies = page.requests.slice(first).map(r=>r.postData).filter(Boolean).map(s=>JSON.parse(s).messages.filter(m=>m.role==="user").map(m=>m.content)).flat();
  assert.ok(bodies.length && bodies.every(q=>q.includes("paracetamol") && !/codeine|LOCALONLY/i.test(q)));
  const grants = await page.evaluate(`(async () => {
    const {check}=await import("/js/check.js"), {DESKS}=await import("/js/trip.js");
    const desk="australia", origin=new URL(DESKS[desk].origin).origin, request="Entering the country: paracetamol?";
    const state={active:true,asks:[{desk}],next:"result",replied:new Set(),agreed:new Set(),photoRun:{grants:new Map([[desk,{origin,request}]])}};
    const decide=(peerOrigin,requestText)=>check.askConsent.call(state,{peerOrigin,requestText});
    return [await decide(DESKS.singapore.origin,request),await decide(origin,"Entering the country: codeine?"),await decide(origin,request),await decide(origin,request)];
  })()`);
  assert.deepEqual(grants,["decline","decline","allow","decline"]);
  await page.evaluate("window.FaceDetector=class { async detect(){return [{}]} }");
  await choose(page,["Power bank","100 Wh"]);
  assert.equal(await page.text("#check h2"),privatePhoto);
  await page.click("#check .plain");
  assert.equal(await page.evaluate("document.activeElement.id"),"where");
  // Pause the second PNG conversion (the first is the synthetic input).
  await page.evaluate(`(() => {
    delete window.FaceDetector;
    const encode = HTMLCanvasElement.prototype.toBlob;
    let calls = 0;
    HTMLCanvasElement.prototype.toBlob = function(cb, ...args) {
      if (++calls !== 2) return encode.call(this,cb,...args);
      return encode.call(this, blob => { window.resumePhoto = () => cb(blob); }, ...args);
    };
  })()`);
  await choose(page,["Power bank","111 Wh"],"plain",false);
  await page.waitFor('typeof window.resumePhoto === "function"', "pending conversion");
  await page.click("#check .plain");
  await page.evaluate('resumePhoto()');
  await page.evaluate('new Promise(resolve => requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
  assert.equal(await page.evaluate("document.activeElement.id"),"where");
  assert.ok(await page.evaluate('document.querySelector("#assistant").checkVisibility()'));
  assert.deepEqual(problems,[]);
  console.log("Passed label, cleanup, correction, one-site consent, simulated face and typing checks.");
} finally { await stop(); }
