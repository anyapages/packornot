// Asks a site's robots.txt whether automated readers may open a page, as RFC 9309 sets out.
function pattern(path) {
  const end = path.endsWith("$");
  const body = (end ? path.slice(0, -1) : path).split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp(`^${body}${end ? "$" : ""}`);
}

/** :param text: robots.txt. :param agent: our name without a version. :param path: path and query. */
export function allowed(text, agent, path) {
  const groups = [];
  let naming = false;
  for (const raw of text.split(/\r?\n/)) {
    const [, field, value] = /^\s*([\w-]+)\s*:\s*(.*?)\s*$/.exec(raw.replace(/#.*/, "")) || [];
    if (!field) continue;
    const name = field.toLowerCase();
    if (name === "user-agent") {
      if (!naming) groups.push({ agents: [], rules: [] });
      groups.at(-1).agents.push(value.toLowerCase());
      naming = true;
    } else if (name === "allow" || name === "disallow") {
      naming = false;
      if (value && groups.length) groups.at(-1).rules.push({ allow: name === "allow", value });
    }
  }
  const mine = groups.filter(({ agents }) => agents.some((name) => name !== "*" && agent.includes(name)));
  const rules = (mine.length ? mine : groups.filter(({ agents }) => agents.includes("*"))).flatMap((group) => group.rules).filter(({ value }) => pattern(value).test(path));
  rules.sort((a, b) => b.value.length - a.value.length || Number(b.allow) - Number(a.allow));
  return rules[0]?.allow ?? true;
}

const KEEP_MS = 24 * 60 * 60 * 1000;

/** Reads each site's robots.txt once a day, before anything else is opened there. */
export class Robots {
  #kept = new Map();

  constructor({ get, now, agent }) { Object.assign(this, { get, now, agent }); }

  async may(url, signal) {
    let rules = this.#kept.get(url.host);
    if (!rules || rules.until < this.now()) {
      const answer = await this.get(`${url.origin}/robots.txt`, { headers: { "User-Agent": `${this.agent}/1.0` }, signal });
      // No such file means no rules. A server error means we cannot know, so we stay out.
      if (answer.status >= 500) throw new Error("robots.txt could not be read");
      rules = { text: answer.ok ? (await answer.text()).slice(0, 500000) : "", until: this.now() + KEEP_MS };
      this.#kept.set(url.host, rules);
    }
    return allowed(rules.text, this.agent, url.pathname + url.search);
  }
}
