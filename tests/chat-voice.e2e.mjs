// Use the real local chat flow. Stub only the device recognition and speech interfaces.
import assert from "node:assert/strict";
import { stand } from "./stand.mjs";
const {open,sites,stop,problems} = await stand();
const source = `
window.saidText = [];
speechSynthesis.getVoices = () => [{lang:"en-GB",localService:true}];
speechSynthesis.speak = voice => saidText.push(voice.text);
speechSynthesis.cancel = () => window.cancelled = true;
window.SpeechSynthesisUtterance = class {constructor(text) {this.text=text;}};
window.SpeechRecognition = class extends EventTarget {
  processLocally = false;
  static async available() { return window.localMode ? "available" : "unavailable"; }
  start(){window.ear=this;}
  abort(){window.ear=null;}
  stop(){this.dispatchEvent(new Event("end"));}
};
window.answerMic = words => {
  const event = new Event("result"); event.results=[[{transcript:words}]];
  ear.dispatchEvent(event); ear.stop(); window.ear=null;
};`;
let page;
async function talk(text) {
  await page.click(".chat-talk");
  await page.waitFor("!!window.ear","mic");
  await page.evaluate("answerMic("+JSON.stringify(text)+")");
  await page.waitFor('document.querySelector("#ns-input").value.includes('+JSON.stringify(text)+')',"editable draft");
}
async function shot(name) {
  await page.evaluate('document.querySelector(".ns-inputbar").scrollIntoView({block:"center",behavior:"instant"})');
  assert.ok(await page.evaluate("document.documentElement.scrollWidth <= innerWidth"),name);
  await page.shot(name+".png");
}
try {
  page=await open({width:390,height:844,setup:p=>p.send("Page.addScriptToEvaluateOnNewDocument",{source})});
  await page.click(".chat-talk");
  await page.waitFor('!!document.querySelector(".chat-note button")',"privacy notice");
  assert.ok(!await page.evaluate("!!window.ear"));
  await page.click(".chat-note button");
  await page.evaluate('answerMic("Can I take Adderall to China?")');
  await page.waitFor('document.querySelector("#ns-input").value.includes("China")',"editable transcript");
  assert.equal(await page.evaluate('document.querySelectorAll(".ns-msg.user").length'),0);
  await shot("draft");
  await page.evaluate('window.localMode=true; document.querySelector("#ns-input").value="Can I take Adderall to Japan?"');
  await page.click("#ns-send");
  await page.waitFor('!!document.querySelector(".ns-consent [data-d=allow]")',"Japan consent");
  assert.match(await page.text(".ns-consent"),/Japan’s desk/);
  assert.ok(!page.requests.some(r=>r.url.startsWith(sites.japan)||r.url.startsWith(sites.china)));
  await page.click(".ns-consent [data-d=allow]");
  await page.waitFor('document.querySelector("#said").innerText.includes("cannot be imported into Japan")',"official words");
  await page.waitFor('!document.querySelector(".chat-listen").hidden',"listen");
  assert.deepEqual(await page.evaluate("saidText"),[]);
  await page.click(".chat-listen");
  assert.match(await page.evaluate("saidText[0]"),/ADHD medicine with amphetamine: Not allowed/);
  await page.click(".chat-listen");
  assert.ok(await page.evaluate("cancelled"));
  await shot("reply");
  await page.send("Emulation.setDeviceMetricsOverride",{width:320,height:740,deviceScaleFactor:1,mobile:true});
  await shot("small");
  await page.evaluate('speechSynthesis.getVoices=()=>[{lang:"en-GB",localService:false}]');
  await page.click(".chat-listen");
  assert.match(await page.text(".chat-note"), /Audio unavailable/);
  assert.equal(await page.evaluate("saidText.length"),1);
  await page.click(".chat-talk");
  await page.waitFor("!!window.ear","mic");
  await page.evaluate('ear.dispatchEvent(Object.assign(new Event("error"),{error:"not-allowed"}));window.ear=null');
  assert.match(await page.text(".chat-note"), /Type instead/);
  await talk("Can I take Adderall to China?");
  await page.click("#ns-send");
  await page.waitFor('!!document.querySelector(".ns-consent [data-d=decline]")',"second consent");
  await page.click(".ns-consent [data-d=decline]");
  await page.waitFor('document.querySelector(".ns-inputbar").dataset.turnActive==="false"',"decline");
  assert.ok(!page.requests.some(r=>r.url.startsWith(sites.china)));
  await page.click("#ns-newchat");
  assert.ok(await page.evaluate('document.querySelector(".chat-listen").hidden'));
  await page.send("Emulation.setDeviceMetricsOverride",{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  await page.goto(sites.japan+"/");
  await page.waitFor('!!document.querySelector(".chat-talk")',"country desk");
  await page.evaluate("window.localMode=true");
  await talk("Can I bring codeine?");
  await page.click("#ns-send");
  await page.waitFor('!document.querySelector(".chat-listen").hidden',"country reply");
  await page.click(".chat-listen");
  assert.ok(await page.evaluate("saidText[0].length > 0"));
  await shot("desk");
  await page.send("Page.addScriptToEvaluateOnNewDocument",{source:"window.SpeechRecognition=window.webkitSpeechRecognition=undefined"});
  await page.goto(sites.traveller+"/");
  await page.waitFor('!!document.querySelector(".chat-talk")',"typed fallback");
  await page.click(".chat-talk");
  assert.match(await page.text(".chat-note"), /Type instead/);
  assert.ok(await page.evaluate('!document.querySelector("#ns-input").disabled'));
  assert.deepEqual(problems,[]);
  console.log("PASS drafted, edited, allowed, read, stopped, followed up, declined, reset and spoke to one desk");
} finally { await stop(); }
