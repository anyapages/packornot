<img src=".github/banner.png" alt="Pack or Not. Can I take painkillers through Singapore? Ava walks with her suitcase." width="100%">

# Pack or Not

Can I take painkillers through Singapore? Your agent asks each country's desk and brings back the official sentence, its link and its date.

There are 40 country desks. We run them, not the governments, and each one quotes its country's official pages.

Type it, say it or show it. Photos are read on your device.

## One question, one answer

> **You:** Codeine painkillers. I only change planes in Singapore.
>
> **Singapore's desk:** No approval needed in transit.
> “You do not need approval from us to carry personal medications containing controlled substances if you are only transiting through Singapore without clearing the Singapore immigration (i.e. staying only within the transit zone)”
>
> [Health Sciences Authority, Singapore](https://www.hsa.gov.sg/travelling-with-medication-and-medical-devices/personal-medications/). Page updated 23 October 2026.

## Run it

You need Node 22 or later. There is nothing to install.

```
node tools/build.mjs
node tools/serve.mjs
```

Open http://127.0.0.1:4900/. Each of the 40 desks gets its own port right after it.

## How it works

```mermaid
flowchart LR
  A[You ask] --> B[Your agent shows the question]
  B -->|You say yes| C[Country desk]
  C --> D[Official page]
  D -->|Exact sentence| C
  C -->|Rule, link and date| A
```

1. You say what is in your bag and where you are going.
2. Your agent shows you the exact question and waits for your yes.
3. The country's desk opens the official page, finds the sentence and answers with the link and date.

Each desk is a separate website with its own agent and `agent-manifest.json`, so other agents can ask it too. The desk's code picks the rule. The AI never does.

Most pages are read live. A few refuse programs, so a person reads them and the answer shows that date. Visa answers use a dated copy too. If a page changed, cannot be read or was last checked over 30 days ago, you see “Check again before you fly”.

Until you connect a real AI model, the chat follows a built-in script. In the chat, choose **Set up Otari** to sign in and set a spending limit, or open **AI model settings** to use your own key.

## Add your country

One official page and one sentence are enough. Use the form [Add my country](../../issues/new?template=new-country.yml) or [write the file](CONTRIBUTING.md). [Ten countries](countries/WANTED.md) are ready to start.

## Use it on your own site

- `examples/your-site.html` puts the question on your page.
- `examples/ask-a-desk.html` asks one country's desk from your code, after the visitor says yes:

```js
const desk = "http://localhost:4914";
const { ActionBridgeClient } = await import(`${desk}/runtime/action-transport.js`);
const bridge = new ActionBridgeClient(`${desk}/bridge/action-bridge.html`, "Japan");
await bridge.connect();
const { answers } = await bridge.request("execute", {
  name: "check_items",
  args: { request: "Entering the country: vape, paracetamol?", visit: "Entering the country" },
  requestId: crypto.randomUUID(), slyData: {},
});
```

Each answer holds the rule, the official sentence, its link and the date of the last check.

## Checks

```
node tools/build.mjs
node --test tests/*.test.mjs
node tests/page.e2e.mjs
node tests/access.e2e.mjs
```

The last two open Chrome. Set `CHROME` to its path if they cannot find it.

## Good to know

There are 40 countries and 75 things, from chewing gum to drones, and no desk has a rule for all of them. Where a desk has none, it says “No rule confirmed” and names who to ask.

The rules were read in December 2026. This is not legal or medical advice.

## Thank you

This project started with one open door. [Cognizant AI Lab](https://github.com/cognizant-ai-labs/agentic-web) shared the browser runtime and the agent network that every desk here is built on. Thank you for giving it away, and for writing it so clearly.

Thank you also to the people behind these:

- [Otari](https://otari.ai/) from Mozilla.ai, which lets visitors bring their own AI and set their own limit.
- [three.js](https://threejs.org/), which draws the suitcase and the globe.
- [Tesseract](https://github.com/tesseract-ocr/tesseract), ONNX Runtime and TinyCLIP, which read a label without the photo leaving the device.
- [Natural Earth](https://www.naturalearthdata.com/) and [OurAirports](https://ourairports.com/), for the coastlines and airports.
- [Overpass](https://overpassfont.org/), the typeface, and [axe-core](https://github.com/dequelabs/axe-core), which helps keep the page usable for everyone.

And to the people who keep official travel pages up to date. You save somebody's trip every day.

## Licence

The code is under Apache 2.0. The artwork, including Ava, is not. [NOTICE](NOTICE) lists the owner, the data and every licence.
