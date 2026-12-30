import assert from "node:assert/strict";
import { resolve } from "node:path";
import { local } from "./photo-fixtures.mjs";

// Optionally use Cognizant AI Lab's actual watcher from a local checkout.
const driver = process.argv[2] && (await import(resolve(process.argv[2],"conformance/driver_scripts.mjs"))).DriverScripts;
const {open, stop, problems} = await local();
try {
  for (const width of [390,1280]) {
    const page = await open({width, height:844, opening:true});
    const visible = 'document.querySelector("#ns-input").checkVisibility()';
    await page.click('[aria-controls="assistant"]');
    await page.waitFor(visible, "chat input");
    assert.equal(await page.evaluate("document.activeElement.id"), "ns-input");
    if (driver) {
      await page.send("Runtime.addBinding",driver.bindingParams());
      const {frameTree} = await page.send("Page.getFrameTree");
      const {executionContextId:contextId} = await page.send("Page.createIsolatedWorld",{frameId:frameTree.frame.id,worldName:driver.WORLD});
      const run = async expression => {
        const {result,exceptionDetails} = await page.send("Runtime.evaluate",{expression,contextId,returnByValue:true});
        assert.ok(!exceptionDetails,exceptionDetails?.exception?.description);
        return result.value;
      };
      await run(driver.WATCHER);
      const {marks,reference} = JSON.parse(await run(driver.call("scan")));
      for (const key of ["input","send"]) {
        assert.ok(marks[key] != null && marks[key] === reference[key]);
        const rect = JSON.parse(await run(driver.call("rect",[marks[key]])));
        assert.ok(rect.visible && rect.hits);
      }
      console.log(width,"organiser watcher found both controls");
    }
    await page.type("Can I take Adderall to Japan?");
    await page.press("Enter");
    await page.waitFor('document.querySelector(".ns-consent")?.innerText.includes("Japan’s desk")',"local scripted consent");
    console.log(width,"fresh chat reached scripted consent");
  }
  assert.deepEqual(problems,[]);
} finally { await stop(); }
