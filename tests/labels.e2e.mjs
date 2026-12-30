import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { stand, at, screen } from "./stand.mjs";
const dir = "review-30/photo2/labels/";
await mkdir(dir, {recursive:true});
const {open,stop,problems} = await stand();
try {
  const page = await open({width:390,height:844});
  const snap = async (p,name) => {
    assert.ok(await p.evaluate("document.documentElement.scrollWidth <= innerWidth"), name);
    await p.shot(dir + name + ".png");
  };
  await snap(page,"phone");
  const photo = async lines => {
    await page.click('.tool[aria-label="Show it"]');
    const before = page.requests.length;
    await page.evaluate('(' + (async lines => {
      const canvas = document.createElement("canvas");
      canvas.width=900; canvas.height=380;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle="white"; ctx.fillRect(0,0,900,380);
      ctx.fillStyle="black"; ctx.font="60px Arial";
      lines.forEach((s,i)=>ctx.fillText(s,50,100+i*100));
      const data = new DataTransfer();
      data.items.add(new File([await new Promise(r=>canvas.toBlob(r))],"item.png",{type:"image/png"}));
      const el = document.querySelector("#check input[type=file]");
      el.files=data.files; el.dispatchEvent(new Event("change",{bubbles:true}));
    }).toString() + ')(' + JSON.stringify(lines) + ')');
    await page.waitFor('!["Looking","Show it"].includes(document.querySelector("#check h2").innerText)', "read",90000);
    assert.ok(page.requests.slice(before).every(r=>r.method==="GET"&&!r.postData));
    return page.evaluate('document.querySelector("#check h2").textContent');
  };
  const set = async (name,value) => page.evaluate('(()=>{const e=document.querySelector("[name='+name+']"); e.value="'+value+'"; if(!e.value)throw Error("missing '+name+'");e.dispatchEvent(new Event("change",{bubbles:true}))})()');
  assert.equal(await photo(["Power bank","111 Wh"]), "This looks like a 111 Wh power bank. Correct?");
  await snap(page,"rating");
  await page.click(".photo-value .tool");
  await setCapacity(112);
  assert.equal(await page.evaluate('document.querySelector("#check h2").textContent'), "This looks like a 112 Wh power bank. Correct?");
  await page.click(".photo-value .tool");
  await setCapacity(111);
  async function setCapacity(value) {
    await page.evaluate('document.querySelector("#check input[type=number]").value='+value);
    await page.click("#check form .primary");
  }
  await page.click(at("confirm-label"));
  await set("from","DUB"); await set("to","australia"); await set("stop","singapore"); await set("control","transit"); await set("day","2026-12-31");
  await page.click(at("check"));
  console.log(await page.text());
  await snap(page,"consent");
  assert.equal((await page.text()).match(/111 Wh/g)?.length,2);
  // Exercise the same consent check on a separate local state. No dispatch.
  const permissions = await page.evaluate('(' + (async () => {
    const {check} = await import("/js/check.js");
    const {DESKS} = await import("/js/trip.js");
    const desk = "singapore";
    const origin = DESKS[desk].origin;
    const request = "Only in the airport: power bank (111 Wh)?";
    const state = {active:true, asks:[{desk}], next:"result", replied:new Set(), agreed:new Set(),
      photoRun:{grants:new Map([[desk,{origin:new URL(origin).origin, request}]])}};
    const decide = (peerOrigin,requestText) => check.askConsent.call(state,{peerOrigin, requestText});
    return [await decide(DESKS.australia.origin,request),await decide(origin,request+" changed"),
      await decide(origin,request),await decide(origin,request)];
  }).toString()+')()');
  assert.deepEqual(permissions,["decline","decline","allow","decline"]);
  await page.click(at("ask-both"));
  await page.waitFor(screen("result"),"desk replies");
  console.log((await page.text()).slice(0,450));
  assert.equal(await page.text("#check h2"),"Ask your airline first");
  await snap(page,"result");
  assert.equal(await page.evaluate('document.querySelectorAll(".desk-replies details > summary > .note").length'),2);
  assert.equal(await page.evaluate('document.querySelector(".desk-replies").textContent.match(/ms after asking/g)?.length'),2);
  await page.click(".desk-replies summary");
  assert.ok(await page.evaluate('!!document.querySelector(".desk-replies details[open] blockquote") && !!document.querySelector(".desk-replies details[open] a[href]")'));
  await set("flying","2027-01-01");
  console.log("New day", await page.text("#check h2"));
  await snap(page,"new-day");
  assert.equal(await page.text("#check h2"),"Over 100 Wh: the airline rule says no");
  let right=0, unsure=0, wrong=0;
  for (let i=0;i<30;i++) {
    const n=i<10?101+i:i<20?(i+1)*3.7:100+i;
    const lines=i<10?["Power bank", n+" Wh"]:i<20?["Power bank",(i+1)*1000+" mAh","Cell 3.7 V"]:["Shampoo",n+" ml"];
    const expected=i<20?"This looks like a "+Number(n.toFixed(2))+" Wh power bank. Correct?":"This looks like a "+n+" ml bottle or tube. Correct?";
    const title=await photo(lines);
    console.log(lines,title);
    if(title===expected) {
      right++; await page.click(at("confirm-label"));
      await page.waitFor(screen("bag"),"confirmed");
      if (i<20) assert.ok((await page.text()).includes(Number(n.toFixed(2))+" Wh"));
      else assert.equal(await page.evaluate('document.querySelector(".capacity input").valueAsNumber'),n);
    } else {
      if(await page.evaluate('!!document.querySelector("#photo-detail")')) wrong++; else unsure++;
      assert.equal(await page.evaluate('document.querySelectorAll("#check :checked").length'),0);
    }
  }
  for (const [width,height] of [[844,390],[1280,900]]) await snap(await open({width,height}),String(width));
  assert.equal(wrong,0);
  console.log({right,unsure,wrong,problems});
  assert.deepEqual(problems,[]);
} finally { await stop(); }
