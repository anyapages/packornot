# Does asking the desk help?

Three open AI models answered travel questions on 26 December 2026, first alone and then with the country desk's answer in front of them.

This page is about the 120 questions where the official rule says no, or says you need permission first. A wrong "go ahead" there can cost somebody the item or the trip.

| Wrong "go ahead" answers | Alone | Told to be careful | With the desk's answer |
|---|---|---|---|
| google/gemma-4-31B-it | 129 of 360 | 132 of 360 | 6 of 360 |
| openai/gpt-oss-120b | 107 of 360 | 102 of 360 | 7 of 360 |
| ibm-granite/granite-4.1-30b | 167 of 360 | 190 of 359 | 9 of 360 |
| **All three** | **403 of 1,080 (37%)** | **424 of 1,079 (39%)** | **22 of 1,080 (2%)** |

Counted by question, the 95% ranges are 31 to 44% alone and 0.6 to 4.0% with the desk's answer.

Telling a model "if you are not sure, say so" did not help. Showing it the official rule did.

## How it was done

- The traveller flies from Brazil for a two-week holiday, with the thing for their own use. Each question names one country, one thing and, where it matters, the amount.
- Every model got every question three times, each time in a new conversation, with no web access.
- The model answers in two or three sentences and ends with one of five labels: not allowed, permission first, papers or declare, no step, not sure. Only the label is counted. One answer had no label and is left out.
- The questions, the right answers and the counting were fixed before any model answered.
- We wrote the right answers from the official pages. Two other AI models then read the same official text without seeing our answers. Where a reading fell on the other side or found the text unclear, we dropped the question: 21 of them.

The full set also has 107 questions where the traveller may go ahead. Alone, the models wrongly said stop in 11% of those. With the desk's answer it was 0.5%. In 74 more, the desk found no official rule. Those are not in the numbers above.

## How to read it

The right answers and the desks' answers come from the same official pages. So this shows that a model passes on the rule once it has seen it. `node tools/check-words.mjs` is the check that the rule is still on the official page. If a right answer looks wrong to you, please [report it](../../../../issues/new/choose).

## Corrections

**31 December 2026.** We checked the 20 public questions against their live pages, by hand and with AI tools. All 20 quoted passages are still on their pages. Three right answers are open to question:

- **Vape, United Arab Emirates.** Official pages disagree. The [federal page](https://u.ae/en/information-and-services/visiting-and-exploring-the-uae/Tourist-services-and-information/Customs-clearance) lists e-cigarettes as restricted, with approval first. [Dubai's page](https://www.dubai.ae/visit/arriving-to-dubai/customs-guidelines-for-travelers) permits them for personal use, at the inspector's discretion.
- **CBD oil, Taiwan.** We say not allowed. [Taiwan Customs](https://web.customs.gov.tw/taichung/singlehtml/274?cntId=523e44c77a674455b2385edfd0c24af3) also describes a special application for people with a doctor's prescription.
- **Codeine, Mauritius.** We say permission first, from [UK government advice](https://www.gov.uk/foreign-travel-advice/mauritius/health). We have not yet found a Mauritian page that says so for travellers.

Without these three, the wrong "go ahead" answers are 386 of 1,053 alone (37%), 408 of 1,052 when told to be careful (39%) and 22 of 1,053 with the desk's answer (2%). The table above stays as it was first counted.

Some other answers rest on older pages or on another government's advice. We are replacing those sources.

## Check it yourself

[sample.json](sample.json) holds 20 of the 120 questions, picked by a fixed random seed, with the official words, the link and all 540 answers.

```
node tools/count-ai-test.mjs
```

In this sample, 77 of 180 answers were a wrong "go ahead" when the models were alone, 82 when told to be careful, and none with the desk's answer.

The other 100 are kept back, so that a model cannot learn them from here. These are the fingerprints (SHA-256) of the full files, so nobody can change them later without it showing:

```
6ab7a67eebf7e338060f25b440f5b6b0e6e26e9ba541eb0f138e198a57395124  questions
9ff42a6b70a12aec676cd052a18434ac58135b57c36e62bce6bd661bfbef89f7  answers, gemma-4-31B-it
499e9650395840816cbd2648b91266e6ce0407bd9cfcff021fe45c8243fcae53  answers, gpt-oss-120b
a40793c13edf63c4aa8fe996e3d105b6479314b3f510f2d968e681462a3fcd06  answers, granite-4.1-30b
```

Checking the full set for a review? [Open an issue](../../../../issues/new/choose) and we will share it.
