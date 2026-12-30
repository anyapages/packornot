import { mkdir, readFile } from "node:fs/promises";
import { stand } from "./stand.mjs";

export const out = "review-30/photo2/";
export async function local() {
  await mkdir(out, { recursive: true });
  const sources = {};
  for (const name of ["photo", "photo-label", "check"]) sources["/js/"+name+".js"] = await readFile("traveller/js/"+name+".js");
  sources["/styles.css"] = await readFile("desk-kit/styles.css");
  return stand({ instead: name => name === "traveller" ? sources : {} });
}

// Synthetic labels created in the browser. The file name and extra text must stay local.
export async function choose(page, lines, variant = "plain", wait = true, seed = 0) {
  await page.click('.tool[aria-label="Show it"]');
  await page.evaluate('(' + (async (lines, variant, seed) => {
    const canvas = document.createElement("canvas");
    const rotation = variant === "side" ? (seed ? 1 + seed % 3 : 1) : 0;
    const vertical = rotation % 2;
    const font = seed ? ["Georgia", "Verdana", "Times New Roman"][Math.floor(seed / 3) % 3] : "Arial";
    const size = seed ? 48 + seed % 11 : 56;
    const x = seed ? 40 + seed % 56 : 48;
    canvas.width = vertical ? 420 : 1000;
    canvas.height = vertical ? 1000 : 420;
    const c = canvas.getContext("2d");
    c.translate(canvas.width/2, canvas.height/2);
    c.rotate(rotation * Math.PI/2);
    c.translate(-500,-210);
    c.fillStyle = variant === "dim" ? "#222" : "#fff";
    c.fillRect(0,0,1000,420);
    if (variant === "blur") c.filter = "blur(14px)";
    c.fillStyle = "#132232";
    c.font = size+"px "+font;
    lines.forEach((s,i) => c.fillText(s,x,85+i*90));
    if (["glare","sticker","finger"].includes(variant)) {
      c.fillStyle = {glare:"#fff",sticker:"#fc3",finger:"#b47755"}[variant];
      c.beginPath();
      c.roundRect(35,119,115,75,variant === "finger" ? 32 : 4);
      c.fill();
    }
    c.font = "24px "+font;
    c.fillText("LOCALONLY", 48, 390);
    const data = new DataTransfer();
    data.items.add(new File([await new Promise(r=>canvas.toBlob(r))],"LOCALONLY.png",{type:"image/png"}));
    const input = document.querySelector("#check input[type=file]");
    input.files = data.files;
    input.dispatchEvent(new Event("change",{bubbles:true}));
  }).toString()+')('+JSON.stringify(lines)+','+JSON.stringify(variant)+','+seed+')');
  if (wait) await page.waitFor('!["Looking","Show it"].includes(document.querySelector("#check h2")?.innerText)', "reading", 35000);
}
