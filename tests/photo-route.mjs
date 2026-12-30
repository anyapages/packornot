import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { at, screen } from "./stand.mjs";
import { local, choose, out } from "./photo-fixtures.mjs";

const axe = await readFile("tests/axe/axe.min.js","utf8");
const { open, stop, problems, browser } = await local();
const checks = [];
let recording;
browser.on(({method,params}) => {
  if (method === "Network.requestWillBeSent" && recording) {
    const {url,method,postData,headers,hasPostData} = params.request;
    recording.push({url,method,postData,headers,hasPostData});
  }
  if (method === "Target.attachedToTarget" && params.waitingForDebugger) {
    const id = params.sessionId;
    browser.send("Network.enable",{},id).then(()=>browser.send("Runtime.runIfWaitingForDebugger",{},id));
  }
});
try {
  for (const width of [390,1280]) {
    const page = await open({width,height:width===390?844:900, setup:p=>p.send("Emulation.setTouchEmulationEnabled",{enabled:width===390})});
    await page.send("Target.setAutoAttach",{autoAttach:true,flatten:true,waitForDebuggerOnStart:true});
    const click = selector => page.click(selector);
    const set = (name,value) => page.evaluate(`(() => {
      const field=document.querySelector('[name="${name}"]');
      field.value="${value}";
      if(!field.value)throw Error("${name}");
      field.dispatchEvent(new Event("change",{bubbles:true}));
    })()`);
    const snap = async (name, fast=false) => {
      const hidden = await page.evaluate('!document.querySelector("#assistant").checkVisibility()');
      assert.equal(hidden, !["01-bag","10-result","typing"].includes(name),name);
      await page.shot(out+width+"-"+name+".png");
      if (fast) return;
      const fit = await page.evaluate("document.documentElement.scrollWidth <= innerWidth");
      const violations = await page.evaluate('axe.run(document,{resultTypes:["violations"]}).then(r=>r.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]))');
      console.log(width,name,fit,JSON.stringify(violations));
      checks.push({width,name,fit,violations});
    };
    await page.evaluate(axe+";0");
    if (width === 390) await page.evaluate('navigator.permissions.query=async()=>({state:"prompt"});navigator.mediaDevices.enumerateDevices=async()=>[{kind:"videoinput"}]');
    await page.send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
    await snap("01-bag");
    await click('.tool[aria-label="Show it"]');
    await page.waitFor('!!document.querySelector("input[capture]")',"camera option");
    assert.deepEqual(await page.evaluate('[...document.querySelectorAll("#check label")].map(label => [label.innerText.trim(),label.className])'),
      [[width === 390 ? "Take a photo" : "Choose photo", "primary"], [width === 390 ? "Choose photo" : "Take a photo", "quiet"]]);
    await snap("02-choose");
    recording = [];
    await choose(page,["Power bank","30000 mAh","3.7 V"],"plain",false);
    await snap("03-looking",true);
    await page.waitFor('!!document.querySelector("#photo-detail")',"bank");
    assert.match(await page.text(),/111 Wh/);
    await snap("04-confirm");
    await click(".photo-value .tool");
    await snap("05-change");
    await page.evaluate('document.querySelectorAll(".photo-edit input")[1].value="40000"');
    await click(".photo-edit .primary");
    assert.match(await page.text(),/148 Wh/);
    await snap("06-review");
    await click(at("confirm-label"));
    await set("from","DUB"); await set("to","australia"); await set("stop","singapore");
    await snap("07-trip");
    await click(at("check"));
    assert.equal((await page.text()).match(/148 Wh/g)?.length,2);
    assert.doesNotMatch(await page.text(),/111 Wh/);
    await snap("08-consent");
    const before = recording.length;
    await click(at("ask-both"));
    await snap("09-asking",true);
    await page.waitFor(screen("result"),"country replies",90000);
    await snap("10-result");
    assert.ok(await page.evaluate(`(() => {
      const scene = document.querySelector("#scene");
      const picture = scene.querySelector(".hook img");
      return scene.hasAttribute("data-rendered") || (picture.naturalWidth > 0 && picture.getBoundingClientRect().height > 0);
    })()`));
    const network = recording;
    recording = null;
    const requests = network.map(({method,url,postData,hasPostData},index) => {
      assert.doesNotMatch(JSON.stringify(network[index]),/LOCALONLY|image\/(?:png|jpeg);base64|111 Wh|30000 mAh|[A-Za-z0-9+/]{800,}/);
      if (url.startsWith("data:image/svg+xml")) return {method,url:"inline svg"};
      const {origin,pathname,search} = new URL(url);
      assert.match(origin,/^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
      assert.equal(search,"");
      if (index < before) assert.ok(origin === "http://127.0.0.1:4900" && pathname.startsWith("/look/read/"));
      if (method === "GET") {
        assert.ok(!postData && !hasPostData);
        return {method,url};
      }
      assert.equal(method,"POST");
      assert.ok(index >= before);
      assert.equal(url,"http://127.0.0.1:4900/demo-router/v1/chat/completions");
      const questions = JSON.parse(postData).messages.filter(m=>m.role==="user").map(m=>m.content);
      assert.equal(questions.length,1);
      const transit = "Only in the airport: power bank (148 Wh)?";
      const arrival = "Entering the country: power bank (148 Wh)?";
      assert.ok([transit,arrival,"Ask singapore_desk: “"+transit+"” Then Ask australia_desk: “"+arrival+"”"].includes(questions[0]));
      return {method,url,bytes:Buffer.byteLength(postData),questions};
    });
    assert.ok(network.some(r=>r.url.endsWith("eng.traineddata.gz")));
    await writeFile(out+width+"-network.json",JSON.stringify({before,requests},null,2));
    assert.equal(await page.evaluate('document.querySelectorAll(".desk-replies > details > summary").length'),2);
    await choose(page,["Shampoo","85 ml"]);
    await snap("11-bottle");
    await click(at("confirm-label"));
    assert.equal(await page.evaluate('document.querySelector(".capacity input").valueAsNumber'),85);
    await snap("12-airport");
    await choose(page,["Active ingredient","codeine","20 mg"]);
    await snap("13-ingredient");
    await click("#check .buttons .quiet");
    await snap("14-no");
    await choose(page,["Power bank","111 Wh","90 Wh"]);
    assert.match(await page.text("#check h2"),/numbers/);
    await snap("15-conflict");
    await choose(page,["Power bank","100 Wh","Shampoo 85 ml"]);
    assert.match(await page.text("#check h2"),/one label/);
    await snap("multiple");
    await choose(page,["Passport","99 Wh"]);
    assert.equal(await page.text("#check h2"),"Let's not use this one");
    await snap("16-private");
    for (const variant of ["side","dim","blur"]) {
      await choose(page,["Power bank","105 Wh"],variant);
      await snap(variant);
    }
    for (const variant of ["glare","finger","sticker"]) {
      await choose(page,["Power bank","111 Wh"],variant);
      assert.match(await page.text(),/New photo[\s\S]*Type it/);
      assert.equal(await page.evaluate('document.activeElement === document.querySelector("#check h2")'),true);
      await snap(variant);
    }
    await page.evaluate('Object.defineProperty(navigator,"onLine",{value:false, configurable:true})');
    await click('.tool[aria-label="Show it"]');
    await snap("offline");
    await page.evaluate('delete navigator.onLine; navigator.permissions.query=async()=>({state:"denied"})');
    await click('.tool[aria-label="Show it"]');
    await page.waitFor('document.querySelector("#check").innerText.includes("Camera blocked")',"permission help");
    await snap("blocked");
    await page.evaluate('navigator.permissions.query=async()=>({state:"prompt"});navigator.mediaDevices.enumerateDevices=async()=>[]');
    await click('.tool[aria-label="Show it"]');
    await snap("no-camera");
    await click("#check .plain");
    await snap("typing");
  }
  await writeFile(out+"access.json",JSON.stringify(checks,null,2));
  assert.deepEqual(problems,[]);
  assert.ok(checks.every(c=>c.fit && !c.violations.length));
} finally { await stop(); }
