import test from "node:test";
import assert from "node:assert/strict";
import { agree, suggestion } from "../traveller/js/photo-label.js";

test("local separators and independent energy checks", () => {
  for (const label of ["111,0 Wh","111.0Wh","30 000 mAh","30.000 mAh","30,000 mAh"])
    assert.equal(suggestion(label+"\nCell 3.7 V").value,111,label);
  for (const label of ["1,000 Wh","1.000 Wh","Lotion 1,000 ml","30.123 mAh 3.7 V","30.000 mAh 3.7 V 80 Wh","Power bank 1O5 Wh"])
    assert.ok(!suggestion(label)?.value,label);
  assert.equal(suggestion("10000 mAh 3.7 V 37,000 Wh").value,37);
  assert.equal(suggestion("30000 mAh 3,700 V 111 Wh").volts,3.7);
});

test("dosing instructions and mixed labels never produce a bottle size", () => {
  for (const text of ["5 ml","250 mg/5 ml","Bottle 250 mg/5 ml","Take 5 ml","Bottle dose 5 ml","Syrup 5 ml","Each tablet contains paracetamol 500 mg, codeine 8 mg"])
    assert.ok(!suggestion(text)?.value,text);
  assert.equal(suggestion("Lotion 75 ml").value,75);
});

test("inconsistent units, numbers, ingredients or factors require another answer", () => {
  const match = (a,b) => agree(suggestion(a),suggestion(b));
  assert.ok(match("111 Wh","111,0Wh"));
  assert.ok(!match("111 Wh","110 Wh"));
  assert.ok(!match("111 Wh","Shampoo 111 ml"));
  assert.ok(!match("30000 mAh 3.7 V","37000 mAh 3 V"));
  assert.ok(!match("Active ingredient codeine","Active ingredient paracetamol"));
});
