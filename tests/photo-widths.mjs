import { writeFile, readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { local, choose, out } from "./photo-fixtures.mjs";

const { open, stop, problems } = await local();
const sizes = [[320,568],[360,740],[375,667],[390,844],[412,915],[430,932],[844,390],[768,1024],[1280,900]];
try {
  const page = await open({opening:true});
  await page.evaluate((await readFile("tests/axe/axe.min.js","utf8"))+";0");
  const results = [];
  for (const step of ["opening","question","photo","change","recovery"]) {
    if (step === "question") { await page.click(".explore"); await page.click('[data-testid="game"]'); }
    if (step === "photo") await choose(page,["Power bank","111 Wh"]);
    if (step === "change") await page.click(".photo-value .tool");
    if (step === "recovery") await page.click(".photo-edit .buttons button:last-child");
    for (const [width,height] of sizes) {
      await page.send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
      await page.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(0))))");
      if (step === "question" && [320,844].includes(width)) await page.shot(out+width+"-bag.png");
      if (step === "photo") {
        assert.ok(await page.evaluate(`(() => {
          const pencil = document.querySelector(".photo-value .tool");
          const rect = pencil.getBoundingClientRect();
          return pencil.title === "Change the number" && pencil.ariaLabel === pencil.title &&
            rect.width >= 44 && rect.height >= 44 &&
            [...document.querySelectorAll("#check .buttons button")].map(b=>b.textContent).join() === "Yes,No";
        })()`));
      }
      if (step === "change") {
        assert.ok(await page.evaluate(`(() => {
          const [review,back,type] = [...document.querySelectorAll(".photo-edit button")].map(b => b.getBoundingClientRect());
          return review.top === back.top && type.top >= review.bottom;
        })()`));
      }
      const info = await page.evaluate(`(() => {
        const rect = s=>document.querySelector(s).getBoundingClientRect();
        const field = rect("#where");
        const tools = [...document.querySelectorAll(".top .tool")];
        return {overflow:document.documentElement.scrollWidth-innerWidth,
          end:Math.ceil(rect(".stage").bottom+scrollY),
          controls:Math.ceil(rect(".start").bottom+scrollY),
          tools:tools.map(t=>t.innerText.trim()),
          fits:tools.every(t=>{const r=t.getBoundingClientRect();return r.left>=field.right && r.bottom<=innerHeight && r.height>=44 && r.width>=44;})};
      })()`);
      const violations = await page.evaluate('axe.run(document,{resultTypes:["violations"]}).then(r=>r.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]))');
      results.push({step,width,height,...info,violations});
      console.log(step,width,height,info.end,info.controls,info.overflow,info.fits,JSON.stringify(violations));
    }
  }
  await writeFile(out+"widths.json",JSON.stringify(results,null,2));
  assert.deepEqual(problems,[]);
  for (const r of results) {
    assert.equal(r.overflow,0);
    assert.deepEqual(r.violations,[]);
    if (["opening","question"].includes(r.step) && (r.width<=600 || r.width===844)) assert.ok(r.end<=r.height+1);
    if (r.step==="question") {
      assert.deepEqual(r.tools,["Show it","Say it"]);
      assert.ok(r.fits);
    }
  }
} finally { await stop(); }
