import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { local, choose, out } from "./photo-fixtures.mjs";

const names = ["codeine","paracetamol","zolpidem","tramadol","pregabalin","amphetamine","methylphenidate","pseudoephedrine","dextromethorphan","lisdexamfetamine"];
const original = names.flatMap((name,i) => [
  [i<5 ? ["Power bank", (105+i)+" Wh"] : ["Power bank", (10+i)+"000 mAh","3.7 V"],
    "Is this a power bank?", (i<5 ? 105+i : (10+i)*37/10)+" Wh"],
  [[i%2 ? "Shampoo" : "Toothpaste", (80+i*5)+" ml"], "Is this a bottle or tube?", (80+i*5)+" ml"],
  [["Active ingredient", name, "20 mg"], "Is this the active ingredient?", name],
]);
const fresh = process.argv.includes("--fresh");
const held = names.map((_,i) => names[(i+7)%10]).flatMap((name,i) => [
  [i<5 ? ["Portable charger", (91+i)+",0 Wh"] : ["Portable charger", (20+i)+[" 000",",000",".000"][i%3]+" mAh","Cell 3.8 V"],
    "bank", (i<5 ? 91+i : (20+i)*38/10)+" Wh"],
  [[i%2 ? "Lotion" : "Conditioner", (62+i*7)+" ml"], "bottle", (62+i*7)+" ml"],
  [["Active substance", name, (15+i)+" mg"], "medicine", name],
]);
const cases = fresh ? held : original;
const { open, stop, problems } = await local();
try {
  const page = await open({width:390,height:844});
  const rows = [], counts = {};
  for (const variant of ["plain","side","dim","blur"]) {
    counts[variant] = {right:0, unsure:0, wrong:0};
    for (const [lines, question, value] of cases) {
      const seed = fresh ? 81013 + rows.length * 17 : 0;
      const start = performance.now();
      await choose(page, lines, variant, true, seed);
      const ms = Math.round(performance.now()-start);
      const title = await page.evaluate('document.querySelector("#check h2").textContent');
      const detail = await page.evaluate('document.querySelector("#photo-detail")?.textContent || ""');
      const expected = question.includes("bank") ? "This looks like a "+value+" power bank. Correct?" :
        question.includes("bottle") ? "This looks like a "+value+" bottle or tube. Correct?" : "Is the active ingredient "+value+"?";
      const result = !detail ? "unsure" : title === expected && detail === value ? "right" : "wrong";
      counts[variant][result]++;
      assert.equal(await page.evaluate('document.querySelectorAll("#check :checked, #check canvas").length'),0);
      rows.push({ms,seed,variant, lines, value, title, detail, result});
      console.log(variant, value, title, detail, result);
    }
    await writeFile(out+(fresh ? "fresh.json" : "readings.json"),JSON.stringify({counts,rows},null,2));
    console.log(counts);
  }
  assert.deepEqual(problems,[]);
  assert.ok(counts.plain.right >= 25);
  for (const count of Object.values(counts)) assert.equal(count.wrong,0);
} finally { await stop(); }
