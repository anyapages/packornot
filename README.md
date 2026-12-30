<img src=".github/banner.png" alt="Pack or Not. Can I take painkillers through Singapore? Ava walks with her suitcase." width="100%">

# Pack or Not

Can I take painkillers through Singapore? Your agent asks each country's desk and brings back the official sentence, its link and its date.

Type it, say it or show it. Photos are read on your device.

## Run it

You need Node 22 or later. There is nothing to install.

```
node tools/build.mjs
node tools/serve.mjs
```

Open http://127.0.0.1:4900/. The 40 desks use the ports after it.

## How it works

1. You say what is in your bag and where you are going.
2. Your agent shows you the exact question and waits for your yes.
3. The country's desk opens the official page, finds the sentence and answers with the link and date.

Each desk is a separate website with its own agent and `agent-manifest.json`, so other agents can ask it too. The desk's code picks the rule. The AI never does. If the page cannot be read, the answer is “Check again before you fly”.

The chat follows a built-in script until you connect a model with Otari or your own key.

## Add your country

One official page and one sentence are enough. Use the form [Add my country](../../issues/new?template=new-country.yml) or [write the file](CONTRIBUTING.md). [Ten countries](countries/WANTED.md) are ready to start.

## Use it on your own site

- `examples/your-site.html` puts the question on your page.
- `examples/ask-a-desk.html` asks one country's desk from your code.

## Checks

```
node tools/build.mjs
node --test tests/*.test.mjs
node tests/page.e2e.mjs
node tests/access.e2e.mjs
```

## Good to know

The desks are unofficial. The rules were read in December 2026. This is not legal or medical advice.

## Thank you

This project began with one open door. [Cognizant AI Lab](https://github.com/cognizant-ai-labs/agentic-web) shared the browser runtime and the agent network that every desk here is built on. Thank you for giving it away, and for writing it so clearly.

Thank you also to the people behind these:

- [Otari](https://otari.ai/) from Mozilla.ai, which lets visitors bring their own AI and set their own limit.
- [three.js](https://threejs.org/), which draws the suitcase and the globe.
- [Tesseract](https://github.com/tesseract-ocr/tesseract), ONNX Runtime and TinyCLIP, which read a label without the photo leaving the device.
- [Natural Earth](https://www.naturalearthdata.com/) and [OurAirports](https://ourairports.com/), for the coastlines and airports.
- [Overpass](https://overpassfont.org/), the typeface, and [axe-core](https://github.com/dequelabs/axe-core), which helps keep the page usable for everyone.

And to the people who keep official travel pages up to date. You save somebody's holiday every day.

## Licence

The code is under Apache 2.0. The artwork, including Ava, is not. [NOTICE](NOTICE) lists the owner, the data and every licence.
