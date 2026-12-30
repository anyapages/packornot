// A link that opens one desk with one question and one sentence. Both stand after the #, a
// part of an address that a browser never sends. The desk reads them with the same limits.
const LONGEST = { hash: 4000, request: 200, words: 640 };

/** The link, or nothing when something is missing or too long. */
export function deskCardLink(origin, request, words) {
  if (!origin || !request?.trim() || !words?.trim() || request.length > LONGEST.request || words.length > LONGEST.words) return "";
  const hash = `#card=${encodeURIComponent(JSON.stringify({ request, words }))}`;
  return hash.length > LONGEST.hash ? "" : `${new URL(origin).origin}/${hash}`;
}
