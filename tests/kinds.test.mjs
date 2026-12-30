import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build, readCountries, readSites } from "../tools/build.mjs";


const out = await mkdtemp(join(tmpdir(), "kinds-"));
test.after(() => rm(out, { recursive: true, force: true }));
const countries = await readCountries();
await build({ sites: await readSites(), countries, out });
const load = name => import(join(out, name + ".js"));
const { KINDS, QUESTION, medicineQuestion, category, itemParts, classOf, clash } = await load("traveller/js/kinds");
const { DESKS } = await load("traveller/js/desks");
const { Search } = await load("traveller/js/search");
const map = JSON.parse(await readFile(join(out, "traveller/map/countries.json")));
const visit = "Entering the country";
const desks = new Map();
for (const { desk } of countries) {
  const { checkItemsAction } = await load(desk + "/js/rules-desk");
  const { SAVED } = await load(desk + "/js/rules");
  desks.set(desk, checkItemsAction(async () => ({ checks: SAVED, report() {} })));
}
const invented = Array.from({ length: 24 }, (_, i) => "Zyqw" + String.fromCharCode(97+i) + "flum");
test("invented names get one answer and each of the 280 choices leads to the relevant official page", async () => {
  assert.equal(desks.size, 40);
  assert.equal(KINDS.length, 7);
  for (const [desk, action] of desks) {
    const lighter = await action.execute({ request: "cigarette lighter", visit });
    assert.ok(!lighter.answers.some(a=>a.item === "cigarettes"),desk);
    const dose = await action.execute({ request: "my heart tablets", visit });
    assert.ok(!dose.answers.some(a=>a.item === "laptop"),desk);
    for (const request of invented) {
      const result = await action.execute({ request, visit });
      assert.deepEqual(result.answers, []);
      assert.equal(result.routes[0].question, QUESTION);
      assert.ok(result.say.startsWith("We found no rule about " + request + ". No rule was confirmed."));
      assert.ok(result.say.includes(DESKS[desk].customs));
      assert.doesNotMatch(result.say.replace(DESKS[desk].customs, ""), /allowed|yes|✓|\?/i);
      assert.ok(result.routes[0].choices.includes("Something else"));
      assert.equal(result.routes[0].choices.includes(KINDS[3]), DESKS[desk].ids.some(id => ["power-bank", "spare-batteries"].includes(id)));
      assert.ok(result.say.includes(request));
    }
    const request = invented[0];
    for (const [i, kind] of KINDS.entries()) {
      const { routes: [route], answers, say } = await action.execute({ request, visit, kind });
      assert.deepEqual(answers, []);
      assert.ok(say.includes(request) && say.includes(kind) && say.includes(route.url));
      assert.match(route.url, /^https:\/\//);
      if ([0,1,4,6].includes(i)) assert.equal(route.url, DESKS[desk].customs);
      else assert.ok(route.url.includes({2:"/liquids",3:"/batteries",5:"hand-luggage-restrictions"}[i]));
      if (i===6) assert.ok(say.startsWith("We found no rule about " + request + "."));
    }
  }
});

const lookalikes = [
  "orange juicer","banana slicer","apple corer","mango peeler","pineapple cutter","lemon squeezer",
  "garlic crusher","cheese grater","meat thermometer","fish scaler","egg separator","bread maker",
  "chocolate mould","potato masher","pepper mill","coffee grinder","fruit picker","ham slicer",
  "milk jug","beer mug","tea caddy","wine rack","honey dipper","soup bowl","sugar shaker",
  "vodka flask","juice carton","butter dish","water pistol","milk frother","egg timer",
  "toy steak","plush avocado","pretend bacon","plastic toy sausage","imitation cheese","replica mango",
  "strawberry leggings","banana costume","grape socks","apple hoodie","carrot jumper","peach scarf",
  "coffee apron","cherry earrings","pineapple print dress","chocolate scented candle","beer hat",
  "bottle for milk","a shirt with an apple on it","socks with bananas on them","flask for whisky",
  "coffee scoop", "tea strainer", "cheese board", "salt cellar", "pepper shaker",
  "wine stopper", "beer opener", "butter curler", "lemon zester", "carrot sharpener",
  "egg cup", "onion chopper", "fish slice", "milk pitcher", "tomato press",
  "meat grinder", "ham stand", "soup ladle", "bread bin", "rice paddle",
  "tea towel", "water jug", "juice press", "coffee machine", "wine cooler",
  "beer mat", "whisky glass", "rum flask", "vodka decanter", "sugar bowl",
  "chocolate fountain", "butter bell", "honey pot", "banana hanger", "fruit basket",
  "apple sticker", "mango keyring", "pear earrings", "peach cardigan", "orange blouse",
  "grape necklace", "pineapple shorts", "strawberry skirt", "cherry slippers", "lemon scarf",
  "toy fish", "plush carrot", "imitation ham", "pretend egg", "fake fruit",
  "empty perfume bottle", "empty shampoo bottle", "empty pill bottle", "case for cigarettes", "bag for apples",
  "flask for coffee", "jar for jam", "holder for eggs", "shirt with a pear", "hat with a lemon",
  "hot water bottle","milk churn","water tablets","apple watch strap","watercolour paints",
];
test("lookalikes ask instead of applying a contents rule or asking for ml", async () => {
  assert.equal(lookalikes.length, 117);
  // An actual watch may have a goods rule but the adjective cannot trigger liquids.
  for (const action of desks.values()) {
    const watch = await action.execute({ request: "waterproof watch", visit });
    assert.doesNotMatch(watch.say, /\bml\b/i);
    assert.ok(watch.answers.every(a=>a.item === "goods"));
  }
  for (const request of lookalikes) for (const [desk, action] of desks) {
    const result = await action.execute({ request, visit });
    if (request === "water tablets") assert.match(result.say, /active ingredient/);
    else assert.equal(result.routes?.[0]?.question, QUESTION, desk + " " + request + " " + result.say);
    assert.deepEqual(result.answers, []);
    assert.doesNotMatch(result.say, /\bml\b/i);
  }
});

test("one tool validates model choices and preserves independent answers", async () => {
  const action = desks.get("japan");
  const request = invented.slice(0,2).join(" and ");
  assert.deepEqual(action.inputSchema.properties.kind.enum, KINDS);
  const leaving = await action.execute({request:"zyqzz from Dublin to Tokyo",visit,kind:KINDS[2]});
  assert.equal(new URL(leaving.routes[0].url).hostname,"www.dublinairport.com");
  for (const bad of [{kind:"toString"},{kind:null},{kinds:["Medicine","allow"]},{kinds:["Medicine"]}])
    await assert.rejects(action.execute({ request, visit, ...bad }), TypeError);
  for (const request of ["cigarette lighter", "diesel", "lighter fuel"]) {
    const reply = await action.execute({ request, visit });
    assert.match(reply.routes[0].security.url, /^https:\/\/www\.faa\.gov\//);
  }
  const kinds = [KINDS[1], KINDS[3]];
  assert.deepEqual((await action.execute({ request, visit, kinds })).routes.map(r => r.kind), kinds);
  for (const separator of [" and ", ", ", " + ", "; "]) {
    const mixed = await action.execute({ request: "codeine" + separator + invented[0], visit });
    assert.deepEqual(mixed.answers.map(a => a.item), ["codeine"]);
    assert.equal(mixed.routes[0].question, QUESTION);
  }
  assert.deepEqual((await action.execute({ request: "codeine", visit, kind: KINDS[6] })).answers.map(a => a.item), ["codeine"]);
  for (const [word,i] of [["Gruyère",0],["furosemide",1],["atorvastatin",1],["laptop",3],["cigarillos",4],["pliers",5],["bullion",6]]) assert.equal(category(word), KINDS[i],word);
});

// Exercise the search controller with the built map and catalogue, without opening a socket.
test("search retains the traveller’s words across taps and keeps two items separate", async () => {
  class Element {
    children = [];
    set textContent(value) { this.children = [value]; }
    get textContent() { return this.children.map(child => child.textContent ?? child).join(""); }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
    setAttribute() {}
    all() { return [this, ...this.children.flatMap(child => child.all?.() || [])]; }
  }
  globalThis.document = { createElement: () => new Element(), body: { toggleAttribute() {}, removeAttribute() {} } };
  const search = Object.assign(Object.create(Search.prototype), {
    check: { world: { load: async () => map, desksFor: id => countries.filter(c => c.items.some(item => item.id === id)).map(c => c.desk) }, airports: new Map(), packed: [] },
    told: new Element(), box: {}, menu: {}, show(options) { this.told.textContent = ""; this.options = options; },
  });
  const look = async text => { search.box.value = text; await search.look(); };
  for (const text of [...invented, ...lookalikes]) {
    await look(text + " to Japan");
    if (text === "water tablets") assert.match(search.told.textContent, /active ingredient/);
    else assert.ok(search.told.textContent.startsWith("We found no rule about "), text + " " + search.told.textContent);
    assert.doesNotMatch(search.told.textContent, /\bml\b|allowed|yes/i);
  }
  for (const name of ["codeine", "ephedrine", "dihydrocodeine", "pseudoephedrine", "pholcodine", "nyquil"]) {
    await look("Acme (" + name + ") 5 mg tabs to Japan");
    assert.ok(!search.told.textContent.includes(QUESTION), name);
    assert.ok(search.options.some(option => option.sure), name);
  }
  await look("my heart tablets to Japan");
  assert.match(search.told.textContent, /Medicine/);
  await look("a laptop to Japan");
  assert.match(search.told.textContent, /Has a battery/);
  const buttons = () => search.told.all().filter(element => element.onclick);
  for (const { place, customs } of Object.values(DESKS)) {
    await look(invented[0] + " to " + place);
    assert.equal(search.told.all().find(element => element.href)?.href, customs, place);
    assert.equal(buttons().at(-1).textContent, "Something else");
  }
  await look(invented[0] + " and " + invented[1] + " to Japan");
  assert.deepEqual(buttons().map(b => b.textContent), Array(2).fill(["Medicine", "Battery", "Something else"]).flat());
  buttons()[0].onclick();
  buttons().find(b => b.textContent === "Battery").onclick();
  assert.match(search.told.textContent, /active ingredient.*Wh rating/);
  assert.equal(search.told.textContent.split("We found no rule").length, 2);
  await look("wool cardigan to Japan");
  assert.match(search.told.textContent, /Clothes/);
  buttons()[0].onclick();
  assert.ok(buttons().some(b => b.textContent === "Medicine"));
  for (const word of ["apixaban","water tablets","blood pressure pills","blood thinners"]) {
    await look(word + " to Japan");
    assert.match(search.told.textContent, /active ingredient|days’ supply/, word);
  }
  for (const size of ["50 ml","2l","25cl","3 oz"]) {
    await look("zyqzz " + size + " in hand luggage to Japan");
    assert.match(search.told.textContent, /airport/, size);
    for (const bag of ["checked", "in the suitcase"]) {
      await look("shampoo " + size + " " + bag + " to Japan");
      assert.doesNotMatch(search.told.textContent + search.options.map(o => o.text).join(" "), /airport|security|departure/i);
    }
  }
});

test("medicine cues ask for details and ordinary words stay out", async () => {
  for (const request of ["apixaban","captopril","fluvastatin","telmisartan","timolol","rabeprazole","ampicillin","erythromycin","oxazepam","hydrocodone","midazolam","blood thinners","water tablets","heart pills","blood pressure pills"]) {
    const reply = await desks.get("japan").execute({ request, visit });
    assert.match(reply.say, /active ingredient|days’ supply/, request);
    assert.deepEqual(reply.answers, []);
  }
  for (const word of ["April","April showers","April calendar","APRIL","april's diary","mycology","statin poster","water bottle","captopril case","apixaban holder"])
    assert.equal(medicineQuestion(word), "", word);
});

test("container sizes only trigger follow-ups in hand luggage", async () => {
  for (const size of ["20ml","0.1 l","10 cl","3 oz"]) {
    for (const bag of ["in hand luggage","in my carry-on","checked","in the suitcase",""]) {
      const request = "Zyqzz " + size + " " + bag;
      const reply = await desks.get("japan").execute({ request, visit });
      assert.equal(/airport/i.test(reply.say), /hand|carry/.test(bag), request);
    }
  }
});

test("every desk's names and aliases survive brands, amounts, notes and short forms", async () => {
  const failures = new Set();
  for (const { desk, items } of countries) {
    const action = desks.get(desk);
    const { ingredients } = await load(desk + "/js/item-names");
    for (const [, name] of ingredients) {
      const request = name + " Acme tabs (5 mg)";
      const result = await action.execute({ request, visit });
      if (!result.answers.length || result.routes?.length || clash(request)) failures.add(request);
    }
    for (const { name, id, aliases } of items) {
      for (const word of [name, ...aliases]) {
        // A tablet can be a dose. Senegal's device alias needs more context.
        if (word === "tablet" && id === "laptop") {
          assert.ok(!(await action.execute({ request: "tablet pills", visit })).answers.some(a => a.item === id));
          continue;
        }
        const wrappers = word === name
          ? [word + " tabs", "Acme " + word + " caps (10 mg)", "2 meds [" + word + "]", "Acme (" + word + ") 5 mg pills", "12 " + word + ", with prescription"]
          : ["Acme " + word + " tabs (10 mg)"];
        for (const request of wrappers) {
          const result = await action.execute({ request, visit });
          if (!result.answers.some(answer => answer.item === id) || result.routes?.length || clash(request))
            failures.add(request);
        }
      }
    }
  }
  assert.deepEqual([...failures], []);
});

test("notes and numbers stay attached and several unknowns share one answer", async () => {
  const action = desks.get("japan");
  for (const request of ["12", "stored dry", "for my son", "with a doctor's note"]) {
    assert.ok(!(await action.execute({ request, visit })).routes, request);
  }
  for (const note of ["12", "30 caps", "2 mg", "prescription enclosed", "in original packaging", "kept cold", "flying out of Maui", "stored dry", "for my son", "with a doctor's note", "from home", "for climbing", "(packed, sealed)", "[dry, cool]"]) {
    const first = invented[0] + ", " + note;
    const request = first + ", " + invented[1];
    assert.deepEqual(itemParts(request), [first, invented[1]]);
    const result = await action.execute({ request, visit });
    assert.equal(result.say.split("We found no rule").length, 2);
    assert.deepEqual(result.routes.map(route => route.text), [first, invented[1]]);
  }
});

test("ordinary heads route to a page with the class shown and no verdict", async () => {
  const action = desks.get("japan");
  for (const [word, title] of Object.entries({
    jumpers:"Clothes", loafers:"Shoes", sketchbooks:"Books and paper", bangles:"Jewellery",
    mascara:"Cosmetics", spatulas:"Kitchen things", cables:"Cables", tripods:"Cameras",
    dolls:"Toys", skateboards:"Sports kit", prams:"Baby things", lentils:"Dry food",
    pesto:"Oils and sauces", orchids:"Plants and seeds", trowels:"Tools",
  })) {
    const request = word + ", for my daughter";
    assert.equal(classOf(request)?.title, title, word);
    const result = await action.execute({ request, visit });
    assert.deepEqual(result.answers, [], word);
    assert.ok(result.say.includes(title), result.say);
    assert.match(result.routes[0].url, /^https:\/\//);
    assert.doesNotMatch(result.say, /allowed/i);
  }
});

test("scripted chat completion uses the existing desk tool and cannot invent categories or override rules", async () => {
  const action = desks.get("japan");
  const { handleDemoRouter } = await load("traveller/js/demo-router");
  const tool = { name: "website_" + action.name, parameters: action.inputSchema };
  const play = async (request, kind) => {
    const bodyText = JSON.stringify({ tools: [{ type: "function", function: tool }], messages: [{ role: "user", content: request }] });
    const reply = JSON.parse(handleDemoRouter({ method: "POST", bodyText }).body);
    const call = reply.choices[0].message.tool_calls[0].function;
    assert.equal(call.name, tool.name);
    return action.execute({ ...JSON.parse(call.arguments), kind });
  };
  assert.equal((await play(invented[0], "Medicine")).routes[0].kind, "Medicine");
  await assert.rejects(play(invented[0], "allowed"), TypeError);
  assert.equal((await play("codeine tabs", "Something else")).answers[0].item, "codeine");
});
