// Two small helpers. Everything they put on the page is plain text, never markup.
export function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

export function button(text, className, onPress) {
  const element = node("button", text, className);
  element.type = "button";
  element.addEventListener("click", onPress);
  return element;
}

/** Hash the displayed text exactly, including punctuation and spaces. No network request. */
export async function digest(words) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(words));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function matchesSentence(words, expected) {
  return await digest(words) === expected;
}

export function quotation({ words, lang, url, checkedAt, sha256 }) {
  if (!words) return [];
  const text = node("blockquote", words);
  if (lang) text.lang = lang;
  const more = node("details", undefined, "proof");
  more.append(node("summary", "Check this quotation against our saved copy"));
  if (!url || !checkedAt || !sha256) {
    more.append(node("p", "No saved copy to compare. Check the official page."));
    return [text, more];
  }
  const status = node("output");
  const check = button("Check", "quiet", async () => {
    try {
      status.textContent = await matchesSentence(text.textContent, sha256)
        ? "Match. Our copy is unchanged."
        : "Mismatch. Check the official page before relying on this copy.";
    } catch {
      status.textContent = "This browser could not compare the words.";
    }
  });
  const journal = node("details", undefined, "journal");
  journal.append(node("summary", "Journal of this quotation"), node("code", `SHA-256 ${sha256}`));
  more.append(node("p", url), node("p", `Read on ${checkedAt.slice(0, 10)} UTC`), journal,
    node("p", "A match means the words above are the same as our saved copy for that day. The law may have changed since then."),
    check, status);
  return [text, more];
}
