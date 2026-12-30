# The country file

One file here is one country's desk. The build turns it into a website and an agent. `node tools/desk.mjs new <country>` starts one, and `node tools/desk.mjs check <file>` says what is missing. The smallest complete file is `examples/smallest-desk.json`.

A file is data only: no HTML, no code, no line breaks inside a text, 100 KB at most. A text that is shown has 400 characters at most.

## The country

| Field | What it holds |
|---|---|
| `desk` | A short lowercase name, such as `sri_lanka`. The file has the same name |
| `country`, `code`, `city` | Its English name, its two letters, the city of its main airport |
| `airport` | `code` (three letters), `icao` (four letters), `timeZone`, and `lat` and `lon` in degrees. The clock, the weather and the plane use them |
| `authority` | Who makes these rules |
| `contact` | Who a traveller can ask: `name` and `url`. `who` is the same office as it reads in a sentence. `medicines` is who to ask about medicine, if that is somebody else |

## The pages: `sources`

Each page has a short name that you choose.

| Field | What it holds |
|---|---|
| `name`, `url` | The authority and the page, and its https address |
| `by` | Only when another country wrote the page, such as `"the United Kingdom"`. The answer then says so |
| `dated` | How to find the date that the page states for itself: the words before it, then the date in one pair of brackets. Leave it out if the page gives none |
| `same`, `stated` | For a PDF: its SHA-256 fingerprint, and the date printed on it. If the file changes, a person has to read it again |
| `part` | For a list on a page: `from` and `to`, the words around it, and `same`, its fingerprint |
| `read` | The authority's own address for programs, if it has one beside the page |
| `data` | `true` when the page keeps its text as data for a script |
| `manual`, `readAt` | Why programs may not open the page, and the day a person read it. We never go round a refusal |

## The rules: `rules`

| Field | What it holds |
|---|---|
| `verdict` | `no`, `permission` (a permit before you travel), `papers` (something to carry, fill in or keep to), `fine`, or `ask` |
| `source`, `words` | The page, and the sentence copied exactly. Every verdict but `ask` needs both |
| `also` | More sentences of that page that the rule rests on |
| `translation` | The sentence in English, if it is in another language |
| `note` | One or two sentences of your own: the limit, the exception, what the page does not say |
| `label` | A few words in place of the usual ones. A `no` starts with "Not allowed", a permit starts with "Needs", and an `ask` may not sound like a permit |
| `bring` | Names from `papers`: what to carry |
| `apply` | When to apply: `words`, `source`, and `days` or `months` |
| `exceptFrom` | For a `no` that does not count for people who come from somewhere: two-letter codes, `"EU"`, `"EEA"`, or `"some"` when the page has a list |
| `needs` | Other pages that the note rests on |
| `cabin` | `true` when a quoted sentence says that it goes in hand luggage |
| `who` | Who to ask about this rule, if it is not the contact |

Use `ask` whenever the page does not settle it. It is a good answer. A wrong yes is the only answer that can hurt somebody.

## The things: `items`

`id`, `name`, `aliases` (what people call it) and `enter`, the rule for entering the country. `transit` is the rule for staying in the airport. Use the same `id` as the other files for the same thing.

`named` is the sentence that names this very thing, when the rule's own sentence does not, and `namedIn` is the rule it belongs to. `note` adds one sentence for this thing. `arrests: true` shows the file's `arrests` warning with it.

## When it depends: `questions`

A thing can lead to a question. Write `"enter": "?strength"`, and:

```
"strength": {"ask": "How much codeine is in it?", "help": "Look for “%” on the box.", "source": "ncd", "words": "…",
  "options": [{"say": "1% or less", "enter": "allowed"}, {"say": "more than 1%", "enter": "permit"}, {"say": "not sure", "enter": "unsure"}]}
```

Every question needs the answer "not sure", and "not sure" never leads to `fine`. `many: true` lets people choose several. `also` in an option lists other ways to say it. An option can lead to a second question. `look` shows where to find the value on the item, using `power-bank-mark` or `power-bank-energy`.

## Warnings and dates

- `papers`: what a rule in `bring` names, each with `name`, `source` and `words`.
- `arrests`: one official sentence about people who were stopped, with `source`, `words` and `note`.
- `changes`: a rule that begins on a known day: `from`, `say`, `source`, `words`, and a `verdict` with its `label`. `before` says in a few words what held until that day, if the authority says so in a sentence under `also`. The page shows a change for six months after its day. The desk uses it for trips on or after that day. The airlines' rules for batteries are added to every desk by the build, from `airline-rules/`.

What airports say about liquids at security is not a country's rule. It is in `airport-rules/liquids.json`, in the same form. There, `things` lists what security has a rule of its own for, such as a snow globe: its `name`, what we `say`, and the `rules` whose sentences are shown with it.
