# Add your country

**No code?** Send the official page and the sentence with the form [Add my country](../../issues/new?template=new-country.yml).

**Happy to write the file?** You need Node 22 or later.

1. `node tools/desk.mjs new portugal` starts `countries/portugal.json` and names two pages to begin with.
2. `node tools/desk.mjs check countries/portugal.json` lists what is missing, then looks for your sentence on the official page.
3. `node tools/desk.mjs try countries/portugal.json` opens the finished desk on your computer.

Send that one file as a pull request. `countries/README.md` explains every field.

## Find the right page

- Use the authority that decides, such as customs, the medicines agency or the ministry of agriculture.
- Search its site for “passenger”, “personal use” or “traveller”, in the country's language too.
- If the page does not settle it, write `ask` and say what is missing. That is a good answer.
- If the site refuses programs, read it yourself and fill in `manual` and `readAt`.

## Before you send it

- The page belongs to the authority.
- Your sentence is copied exactly, with its limits and exceptions.
- Nothing sounds like a yes unless the page says yes.
- Somebody who knows the language has read the translation, or you say that nobody has.

If a rule changed, use the form “A rule changed”. Please send code changes separately, with `node --test tests/*.test.mjs` passing. Add yourself to `CONTRIBUTORS.md` if you want to be thanked there. Files you send are shared under this repository's licence.
