import test from "node:test";
import assert from "node:assert/strict";
import { readLabel } from "../traveller/js/label.js";

test("power labels require a capacity or cell voltage, never USB output", () => {
  assert.equal(readLabel("Power bank 30000 mAh\nOutput 5V"), null);
  assert.equal(readLabel("Power bank 30000 mAh\nCell 3.7 V\nOutput 5V").value, 111);
  assert.equal(readLabel("Power bank 30000 mAh 95 Wh\nNominal 3.7 V"), null);
  assert.equal(readLabel("Power bank 30,000 mAh\nCell 3.7 V").value,111);
  assert.equal(readLabel("Power bank 1,000 Wh"),null);
  assert.equal(readLabel("Power bank 99 Wh 101 Wh"), null);
  assert.equal(readLabel("Power bank 100,1 Wh").value, 100.1);
});
test("a dose or a nameless volume does not identify a toiletry", () => {
  assert.equal(readLabel("Lotion 200 ml").value,200);
  assert.equal(readLabel("200 ml"),null);
  assert.equal(readLabel("Medicine syrup 200 ml"),null);
});
