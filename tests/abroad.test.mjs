// Questions in Chinese, Japanese and Thai, which put no spaces between words. A name that is
// part of a longer word is asked about or named as unknown, and is never taken for granted.
//   node --test tests/abroad.test.mjs
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { build, readCountries, readSites } from "../tools/build.mjs";

const countries = await readCountries();
const out = await mkdtemp(path.join(os.tmpdir(), "abroad-"));
await build({ sites: await readSites(), countries, out });
test.after(() => rm(out, { recursive: true, force: true }));
const js = (name) => import(pathToFileURL(path.join(out, "traveller/js", name)));
const { asTyped, find, makeIndex, medical, plain } = await js("find.js");
const { ITEMS } = await js("trip.js");
const { PLACES_ABROAD, THINGS_ABROAD } = await js("abroad.js");
const { countries: places } = JSON.parse(await readFile(path.join(out, "traveller/map/countries.json"), "utf8"));
const index = makeIndex({ items: ITEMS, countries: places });
const ids = (list) => list.map(({ id }) => id);
const read = (text) => { const { hits, items, countries: to, near, unknown } = find(text, index); return { items: ids(hits.length ? hits : items), to: ids(to), near: ids(near), unknown: unknown.map((word) => asTyped(text, word)) }; };

test("whole questions in Chinese, Japanese and Thai", () => {
  for (const [text, item, to] of [
    ["充电宝没有3C标识，从北京飞上海可以带吗？", "power-bank", "CN"], ["中国 充电宝", "power-bank", "CN"], ["日本にコデインを持ち込めますか？", "codeine", "JP"], ["日本 コデイン", "codeine", "JP"], ["ญี่ปุ่น โคเดอีน", "codeine", "JP"],
    ["可以帶行動電源去日本嗎", "power-bank", "JP"], ["我可以带10000mAh充电宝去韩国吗", "power-bank", "KR"], ["能带电子烟去泰国吗", "vape", "TH"], ["タイに電子タバコを持って行けますか", "vape", "TH"], ["เอาพาวเวอร์แบงก์ไปจีนได้ไหม", "power-bank", "CN"],
    ["นำบุหรี่ไฟฟ้าเข้าสิงคโปร์ได้หรือไม่", "vape", "SG"], ["韓国からコデインを日本へ", "codeine", "JP"], ["無人機可以帶去印度嗎", "drone", "IN"], ["日本酒を台湾に", "alcohol", "TW"], ["ﾓﾊﾞｲﾙﾊﾞｯﾃﾘｰ 中国", "power-bank", "CN"], ["codeineを日本に", "codeine", "JP"],
  ]) assert.deepEqual(read(text), { items: [item], to: [to], near: [], unknown: [] }, text);
});

test("a name inside a longer word is never taken for granted", () => {
  for (const [text, near, unknown] of [["芒果汁", ["fruit"], "芒果汁"], ["น้ำมะม่วง", ["fruit"], "น้ำมะม่วง"], ["อยากเอาหมูปิ้งไปญี่ปุ่น", ["meat", "pork"], "หมูปิ้ง"], ["ネクタイ", [], "ネクタイ"], ["ジヒドロコデイン", [], "ジヒドロコデイン"], ["甲基安非他命", [], "甲基安非他命"], ["ขนมจีน", [], "ขนมจีน"], ["酒店", [], "酒店"]]) {
    const found = read(text);
    assert.deepEqual([found.items, found.near, found.unknown], [[], near, [unknown]], text);
  }
  assert.deepEqual(read("พาวเวอร์แบ๊งค์ไปจีน"), { items: [], to: ["CN"], near: ["power-bank"], unknown: [] }, "a letter wrong is asked about");
});

test("what is not in the bag is not found in it", () => {
  assert.deepEqual(read("没有肉的泡面到澳大利亚").items, ["snacks"]);
  assert.deepEqual(read("肉なしのカップ麺をオーストラリアに").items, ["snacks"]);
  assert.deepEqual(read("ไม่มีเนื้อ มาม่า ไปออสเตรเลีย").items, ["snacks"]);
});

test("every translated name leads to a thing or a country we hold", () => {
  for (const [english, ...names] of THINGS_ABROAD) {
    const owners = index.filter(({ kind, names: own }) => kind === "item" && own.includes(plain(english)));
    assert.ok(owners.length, english);
    for (const name of names.join(" ").split(" ").filter(Boolean)) { const found = read(name); assert.ok(owners.every(({ id }) => found.items.includes(id)), `${name}: ${found.items}`); }
  }
  for (const { country_code: _, ...place } of places.filter(({ desk }) => desk)) {
    assert.ok(PLACES_ABROAD[place.id], place.name);
    for (const name of PLACES_ABROAD[place.id].split(" ")) assert.ok(find(`${name} コデイン`, index).countries.some(({ id }) => id === place.id), `${name}: ${place.name}`);
  }
});

test("the traveller's own writing comes back whole, and only a medicine is asked for its label", () => {
  for (const text of ["โคมไฟลาวา", "はちみつ", "ガラスのコップ", "Lava Lamp"]) assert.equal(read(text).unknown.join(" "), text === "ガラスのコップ" ? "ガラス コップ" : text, text);
  for (const text of ["降压药", "血圧の薬", "ยาความดัน", "my heart tablets"]) assert.ok(medical(text, index), text);
  for (const text of ["充电宝", "モバイルバッテリー", "พาวเวอร์แบงก์", "อยากไปญี่ปุ่น", "power bnk"]) assert.ok(!medical(text, index), text);
});
