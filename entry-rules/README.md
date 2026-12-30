# Entry rules

Does this passport need a visa for a short visit? One file for each of the 40 destinations in `countries/`, with the official sentence, its address and the day we read it.

It covers ordinary passports, for tourism or a short visit. It does not cover work, study, children travelling alone, refugee documents or other passport types.

## The four answers

| Answer | Meaning |
| --- | --- |
| `visa_needed` | A visa is needed. `onArrival` or `online` says when it can be had at the border or as an e-Visa. |
| `no_visa` | No visa for a short visit. The longest stay is in `days` or `months`. |
| `online_permission` | No visa, but an approval before the trip. `name` is its official name. |
| `ask_first` | We could not settle it from an official text. Show the link and let the person ask. |

`ask_first` is the default. A passport or a day we do not know never becomes `no_visa`.

## One file

```json
{
  "desk": "japan", "code": "JP", "home": ["JP"],
  "sources": {"list": {"name": "...", "url": "...", "dated": "2025-09-01", "readAt": "2026-12-26"}},
  "groups": [{"answer": "no_visa", "days": 15, "source": "list", "words": "...", "passports": ["TH"],
              "onlyIf": "The passport is an ICAO-standard ePassport.", "onlyIfWords": "...", "otherwise": "visa_needed"}],
  "everyoneElse": {"answer": "visa_needed", "source": "visa", "words": "..."},
  "apply": {"url": "..."}
}
```

- `dated` is the date the page or law gives. `null` means the page shows no date.
- `words` is the official sentence or table line, copied and not translated. `wordsFor` holds one sentence for each passport when the page is written that way (Türkiye).
- `onlyIf` must be shown with the answer. If the condition is not met, the answer is `otherwise`.
- `days: null` means the source gives no number. `daysNote` says so. Never fill in a number.
- `per: 180` with `days: 90` means 90 days in any 180.
- `until` is the last day of a temporary scheme. The day after, the answer is `ask_first`.
- `basis` means the source is a full official list and this passport is not on it. That is our reading of the list, not a sentence on the page.
- `exceptions` helps people who hold another visa or a residence permit. `transit` is about airport transit. `suspended` is about schemes that stopped. `passportValidity` is about the passport itself. Each is there only when the source says it.
- `apply.url` is the official page to read before applying. Some of these pages refuse automated reading. They are links only.

More fields that some files have:

- `everyoneElse.list` is the name of the list that a passport is not on, such as "visa list". The page then says "Not on Singapore's visa list" and never "No visa needed".
- `apply.name` is the name of the authority or portal behind `apply.url`. `apply.online` is a separate official page for an e-Visa or online permission, and `apply.centres` one where official visa centres are found. `slots` is the authority's own sentence about where appointment times are shown. Each is a link for a person. No program signs in, searches or books there.
- `stayFrom` and `onlyIfFrom` name another source, when the number of days or the condition stands on a different page than `words`.
- `translation` is our own English reading of `words`, shown as ours.
- `passportValidity[].for` limits a sentence about the passport to some passports.

Fields of a source that say how it is read again:

- `read` is the authority's own address for programs, when the page itself is made for people only. The link on the card stays `url`.
- `part` is `{"from", "to", "same"}`. A long list is checked by the fingerprint of the text between two headings, so a change anywhere in the list is noticed.
- `same` is the fingerprint of a whole PDF.
- `data: true` means the page keeps its text in script data.
- `manual` says why only a person can open this page. It is never fetched. `readAt` is the day a person read it, and after 30 days the answer becomes "Check again".

`finland`, `iceland`, `italy`, `poland` and `switzerland` say `"uses": "schengen"`. Their shared rules are in `schengen.json`: the EU list, the Visa Code times to apply, and the European Commission's sentence that ETIAS is not in operation.

`passports.json` is the list of passports. `XK` for Kosovo is not an ISO code. The EU uses it.

`appointments.json` holds what VFS Global says about free appointments. Link to booking sites. Never sign in to one, search one or automate one.

## Using it

```js
import {answer, notes, applyDates} from "./answer.mjs";
answer(japan, "TH", "2027-02-10", {schengen, passports});
notes(ireland, "IN", "2027-02-10", {schengen, passports});
applyDates("2027-07-15", schengen.applyTimes);
```

`applyDates` gives the first and last ordinary day to hand in a Schengen application, from Article 9(1) of the Visa Code.

## Checking

```
node --test tests/entry-rules.test.mjs tests/entry-real.test.mjs
node tools/check-words.mjs --visa
```

The second line opens each official page, looks for every sentence and list, and prints the pages that a person has to open. `tests/entry-real.test.mjs` compares each desk with `answer.mjs`, for every passport on six different days.

To build the sites without any visa part, set `"visa": false` in `name.json`, or build once with `VISA=off node tools/build.mjs`.

Rules change. Read the source again before relying on a file whose `readAt` is old, and look first at the ones with an `until` date.
