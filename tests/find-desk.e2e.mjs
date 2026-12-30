import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const japan = JSON.parse(await readFile(new URL("../countries/japan.json", import.meta.url)));
const output = execFileSync(process.execPath, ["tools/find-desk.mjs", "japan"], { encoding: "utf8", timeout: 30000 });
assert.ok(output.includes(japan.rules.stimulant.words));
assert.ok(output.includes(japan.sources[japan.rules.stimulant.source].url));
console.log("PASS Japan returned the saved official sentence and its source through the bridge");
