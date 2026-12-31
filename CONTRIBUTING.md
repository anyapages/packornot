# Add your country

**No code?** Send the official page and the sentence with the form [Add my country](../../issues/new?template=new-country.yml).

**Happy to write the file?** You need [Node](https://nodejs.org) 22 or later. Both ways need a free GitHub account. One thing, such as cheese or a drone, is a finished contribution.

1. `node tools/desk.mjs new portugal` starts `countries/portugal.json` and names two pages to begin with.
2. `node tools/desk.mjs check countries/portugal.json` lists what is missing, then looks for your sentence on the official page.
3. `node tools/desk.mjs try countries/portugal.json` opens the finished desk on your computer.

`countries/README.md` explains every field.

## What the check tells you

| It says | What it means |
|---|---|
| `PASS` | Ready to send |
| `FIX` | Change this line in your file, then run it again |
| `WAIT` | An official page was down. Your file may be fine. Try later, or send it and say so |
| `look` | A website no other desk uses. We confirm whose it is, so tell us how you know |

## Send it

On GitHub, open your copy of this repository (Fork), add your country file and choose “Contribute”, then “Open pull request”. Step 2 also updates `countries/checks.json` by itself. Send that file too, and leave it as it is. Tell us in the message who read the translation, or that nobody has.

Prefer no pull request? Open the form [Add my country](../../issues/new?template=new-country.yml) with the official page and the exact sentence. We make the file.

For a country in the EU, the tool fills in the EU’s own rule on meat and cheese, with its official page. Step 2 checks that sentence like any other.

## Your country has a desk already?

You can make it better. This is the most useful help from somebody who lives there or speaks the language.

1. `node tools/desk.mjs try countries/italy.json` checks every sentence on its official page and opens the desk.
2. Read the sentences and their English. Is one wrong, old or unclear? Is there a better page?
3. Change the file, run the same command again and send it as a pull request. A small correction is welcome.

## Find the right page

- Use the authority that decides, such as customs, the medicines agency or the ministry of agriculture. The government’s own website links to it.
- Search its site for “passenger”, “personal use” or “traveller”, in the country's language too. Many authorities also have the page in English, so you can start there.
- If the page does not settle it, write `ask` and say what is missing. That is a good answer.
- If the site refuses programs, read it yourself and add two lines to that source: `"manual": "The site refuses programs"` and `"readAt": "YYYY-MM-DD"`, the day you read it.

## Before you send it

- The page belongs to the authority.
- Your sentence is copied exactly, with its limits and exceptions.
- Nothing sounds like a yes unless the page says yes.
- Somebody who knows the language has read the translation, or your message says that nobody has.

If a rule changed, use the form “A rule changed”. Please send code changes separately, with `node --test tests/*.test.mjs` passing. Add yourself to `CONTRIBUTORS.md` if you want to be thanked there. Files you send are shared under this repository's licence.
