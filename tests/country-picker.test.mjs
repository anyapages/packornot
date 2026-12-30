import test from "node:test";
import assert from "node:assert/strict";
import { findCountries } from "../traveller/js/country-picker.js";

const options = [["AE", "United Arab Emirates"], ["GB", "United Kingdom"], ["US", "United States"], ["TR", "Türkiye"], ["IE", "Ireland"], ["IS", "Iceland"], ["ZA", "South Africa"]].map(([value, text]) => ({ value, text }));
const first = typed => findCountries(options, typed)[0]?.text;

test("a few letters, a code, an everyday name or a city finds the country", () => {
  for (const [typed, country] of [["ire", "Ireland"], ["turk", "Türkiye"], ["UK", "United Kingdom"], ["america", "United States"], ["Dubai", "United Arab Emirates"], ["ie", "Ireland"], ["afr", "South Africa"], ["london", "United Kingdom"], ["Irish", "Ireland"], ["british", "United Kingdom"], ["iri", "Ireland"]])
    assert.equal(first(typed), country, typed);
  assert.deepEqual(findCountries(options, "united").map(({ value }) => value), ["AE", "GB", "US"]);
  assert.equal(findCountries(options, "zzz").length, 0);
  assert.equal(findCountries(options, "").length, options.length);
});

test("country websites are found by the country code behind their name", () => {
  const desks = [{ value: "united_kingdom", text: "United Kingdom" }, { value: "japan", text: "Japan" }];
  const code = desk => ({ united_kingdom: "GB", japan: "JP" })[desk];
  assert.equal(findCountries(desks, "tokyo", code)[0].value, "japan");
  assert.equal(findCountries(desks, "england", code)[0].value, "united_kingdom");
});
