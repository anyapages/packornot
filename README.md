<img src=".github/banner.png" alt="Pack or Not. Official packing rules for 40 countries. Ava walks with her suitcase." width="100%">

# Pack or Not

<a href="https://worldwideagenticweb.org/"><img src="traveller/open-agentic-web-participant.png" alt="World Wide Agentic Web. Participant, Open Agentic Web Challenge, 12 November to 11 January." width="120" align="right"></a>

Every border has its own rules. Pack or Not finds the official sentence about what's in your bag, with its link and date, before you fly.

**[Watch the film](https://www.youtube.com/watch?v=s6TZB4ERLkQ)** · **[Try it](https://packornot.vercel.app)** · **[Build desk 41](#desk-kit-build-desk-41)** · **[See it on Devpost](https://devpost.com/software/pack-or-not)**

Forty country desks, each its own website with its own agent, quoting official pages. Type it, say it or show it. Photos are read on your device.

| Result | What it shows |
|---|---|
| **37% to 2%** | wrong “go ahead” answers from three open AI models on 120 questions about things that are banned or need permission, before and after seeing the desk's answer. [See the test](evidence/ai-test/README.md) |
| **891 of 891** | quoted passages found on the 257 official pages that opened, 31 December 2026. Ten other pages refused or did not answer. [Full log](evidence/official-pages-2026-12-31.txt) |
| **29 to 38 seconds** | to ask all 40 desks about one bag, in three runs on 31 December 2026. 35 to 37 answered each time. The other official sites were slow or turn programs away, as Australia's does. On another connection it took up to 87 seconds. [Every run](evidence/tour-times.json) |
| **41 of 41** | live sites that pass the challenge organisers' own checker, 30 December 2026 |
| **1,200+ tests** | and 18 suites that use the sites in a real browser |

<img src=".github/forty.png" alt="One bag, 40 countries. The page says something in this bag is not allowed in at least 12 of 40 countries, and names the 3 desks that could not be read." width="100%">

## Why it matters

Travel and tourism added [$11.6 trillion](https://reports.weforum.org/docs/WEF_Travel_and_Tourism_Development_Index_2026.pdf) to the world economy in 2025 and supported 366 million jobs, about one in nine. Every border has its own rules, and getting one wrong is expensive. IATA [asked 49 airlines](https://www.iata.org/en/pressroom/2026-releases/10-30-iata-calls-for-fairer-approach-to-inadmissible-passengers/): one passenger refused at the border costs an airline about $4,000 on average in North Asia and about $14,000 in Europe. For a traveller, it can cost the medicine or the flight. Forget to declare food in New Zealand and the instant fine can be NZ$400, even if you didn't know the rule ([Ministry for Primary Industries](https://www.mpi.govt.nz/bring-send-to-nz/bringing-and-posting-items-to-nz/what-happens-if-you-fail-to-declare)).

## One question, one answer

Meet Ava, our cartoon traveller. She packed codeine tablets.

> **Ava:** Codeine tablets. I only change planes in Singapore.
>
> **Singapore's desk:** No approval needed in transit.
> “You do not need approval from us to carry personal medications containing controlled substances if you are only transiting through Singapore without clearing the Singapore immigration (i.e. staying only within the transit zone)”
>
> [Health Sciences Authority, Singapore](https://www.hsa.gov.sg/travelling-with-medication-and-medical-devices/personal-medications/). Page updated 23 October 2026.

## Right words, wrong trip

Ava changes her mind and books a hotel in Singapore. Now she must apply for approval first. But she still has the old sentence, and it is a real quote.

<img src=".github/singapore.png" alt="Singapore changed its answer: from no approval needed in transit, to permission first once Ava leaves the airport." width="100%">

Press **Try it on Singapore's site** under the new answer. Singapore's desk opens at its own address and asks one thing: “Will you go through passport control in Singapore with this medicine?”

- **You change planes and stay inside.** No. The sentence fits.
- **You have two tickets, so you collect your bag and check in again.** Yes. “Right words, wrong trip”, with the sentence that applies.
- **You go into the city on a long stop.** Yes, the same. The desk also shows what the authority says about leaving the medicine behind.
- **A delay turns into a hotel night.** Yes, if the hotel is past passport control.
- **You don't know.** The desk tells you what to ask your airline.

The desk compares the sentence with its latest check of the official page and shows the time. That check can be up to ten minutes old. An open card reads the page again after that. If only an older saved check is left, the desk says it can't tell. This needs no AI model and no key. It checks the words and the trip, not the person or the bag.

## Desk Kit: build desk 41

A travel tool today, a decentralised network of travel knowledge tomorrow. I built the first 40 country desks. The Desk Kit is open source, so anyone can build and maintain their own.

I'd quite like someone else to build number 41. 😂 Start with one official page and one sentence.

1. `node tools/desk.mjs new portugal` makes one file for your country. Fill in the lines marked `WRITE`.
2. `node tools/desk.mjs check countries/portugal.json` looks for your sentence, word for word, on the official page.
3. `node tools/desk.mjs try countries/portugal.json` opens the finished desk on your computer, with its own agent.

One country file becomes a website people can read and other agents can ask. [The guide](CONTRIBUTING.md) has every step, and [ten countries](countries/WANTED.md) are ready to start. No code? Send the page and the sentence with the form [Add my country](../../issues/new?template=new-country.yml).

## Run it

You need Node 22 or later. There is nothing to install.

```
node tools/build.mjs
node tools/serve.mjs
```

Before you put a copy online, write your own name and contact in `tools/operator.mjs`, and your own privacy notice and terms.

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

Most answers use a check of the page made when you ask, or in the ten minutes before. If a page cannot be read, the desk shows its last saved check with the date, or tells you to ask. A saved check never says that something is allowed. If the wording has changed or the check is over 30 days old, you see “Check again before you fly”. The visa shortcut uses dated copies.

Ava's trip, your own bag and the 40-desk check work without an AI model. To chat in your own words, choose **Set up Otari** to sign in and set a spending limit, or open **AI model settings** to use your own key.

## About 73,000 questions

40 countries × 76 things × 2 kinds of trip × 12 languages, counting English. That is about 73,000 questions, before anyone makes a typo. Nobody knows all of them. Somebody who lives there knows one country very well.

- **Know one country?** [Build its desk](#desk-kit-build-desk-41).
- **Got a wrong answer?** [Report a problem](../../issues/new/choose). Paste what you typed and what came back.
- **Did it save something from the airport bin?** Give it a star, so the next traveller finds it.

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

Each number at the top has its own check:

| Number | How to check it |
|---|---|
| 37% to 2% | `node tools/count-ai-test.mjs` counts a public sample of 20 questions. [The method and full counts](evidence/ai-test/README.md) are beside it. |
| Quoted passages | `node tools/check-words.mjs` opens the official pages again and prints the total. It takes about ten minutes. [The run of 31 December](evidence/official-pages-2026-12-31.txt), with every page it could not open. |
| 29 to 38 seconds | `node tools/time-tour.mjs` asks the live site and adds each run to [the log](evidence/tour-times.json). |
| 41 of 41 | `node conformance/check_site.mjs <address> --scripted-only` in the [organisers' repo](https://github.com/cognizant-ai-labs/agentic-web) |
| 1,200+ tests | `node --test tests/*.test.mjs` |

## Good to know

The desks cover 76 things across 40 countries, from chewing gum to drones. Where a desk has no rule for something, it says “No rule confirmed” and names who to ask.

The rules were read in December 2026 with AI help. This is an unofficial guide, not legal or medical advice.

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
