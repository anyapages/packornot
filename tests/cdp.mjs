// A very small Chrome DevTools client for the browser checks. No npm packages: it
// starts headless Chrome with a temporary profile, connects with Node's built-in
// WebSocket, and removes the profile when it stops.
//
// Chrome is found from the CHROME variable or the usual places. The browser checks are
// skipped, with a message, when there is no Chrome.
import { spawn } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const USUAL_PLACES = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
];

/** Every browser that runs now, with its folder. None outlives this program, however it ends. */
const running = new Map();
function closeAll() {
  for (const [child, profile] of running) {
    child.kill("SIGKILL");
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* the watcher below tries again */ }
  }
  running.clear();
}
process.on("exit", closeAll);
for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143], ["SIGHUP", 129]]) process.on(signal, () => process.exit(code));

/** A program that is killed outright runs no code of its own. This small shell sees that it is gone and tidies up. */
const WATCH = 'while kill -0 "$1" 2>/dev/null && kill -0 "$2" 2>/dev/null; do sleep 2; done; kill -9 "$2" 2>/dev/null; sleep 1; rm -rf "$3"';

export function findChrome() {
  const fromEnv = process.env.CHROME;
  if (fromEnv && existsSync(fromEnv)) return fromEnv;
  return USUAL_PLACES.find((place) => existsSync(place)) || null;
}

export class Browser {
  /**
   * :param options.offline: When true, Chrome resolves no host except this computer, so
   *   nothing can leave the machine even if a request is not intercepted.
   * :param options.publicName: A host name, such as "payables.test", that Chrome resolves
   *   to this computer. It lets a check open the local site under a name that is not
   *   localhost, as a visitor to a published site would.
   * :param options.httpsHosts: {host name: local port}. Chrome opens https on those names
   *   from this computer, accepts a certificate made for the check, and resolves nothing else.
   * :param options.secureOrigins: Origins Chrome treats as secure although they use http,
   *   so WebCrypto works under publicName.
   */
  static async start({ offline = false, publicName = "", secureOrigins = [], httpsHosts = {} } = {}) {
    const chrome = findChrome();
    if (!chrome) return null;
    const profile = await mkdtemp(path.join(os.tmpdir(), "payables-check-"));
    const child = spawn(chrome, [
      "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`,
      "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking",
      "--disable-component-update", "--disable-sync", "--window-size=1280,900",
      ...(offline ? [`--host-resolver-rules=${publicName ? `MAP ${publicName} 127.0.0.1, ` : ""}MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost`] : []),
      ...(Object.keys(httpsHosts).length ? ["--ignore-certificate-errors", `--host-resolver-rules=${Object.entries(httpsHosts).map(([name, port]) => `MAP ${name}:443 127.0.0.1:${port}`).join(", ")}, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1`] : []),
      ...(secureOrigins.length ? [`--unsafely-treat-insecure-origin-as-secure=${secureOrigins.join(",")}`] : []),
      "about:blank",
    ], { stdio: ["ignore", "ignore", "pipe"] });
    running.set(child, profile);
    spawn("/bin/sh", ["-c", WATCH, "watch", `${process.pid}`, `${child.pid}`, profile], { stdio: "ignore", detached: true }).unref();
    const wsUrl = await new Promise((resolve, reject) => {
      let text = "";
      const timer = setTimeout(() => reject(new Error("Chrome did not start in 20 seconds")), 20000);
      child.stderr.on("data", (data) => {
        text += data;
        const match = /DevTools listening on (ws:\/\/\S+)/.exec(text);
        if (match) {
          clearTimeout(timer);
          resolve(match[1]);
        }
      });
      child.on("exit", () => reject(new Error("Chrome exited before it was ready")));
    });
    const socket = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", () => reject(new Error("could not connect to Chrome")), { once: true });
    });
    return new Browser(child, socket, profile);
  }

  constructor(child, socket, profile) {
    this.child = child;
    this.socket = socket;
    this.profile = profile;
    this.nextId = 1;
    this.waiting = new Map();
    this.handlers = new Set();
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.waiting.has(message.id)) {
        const { resolve, reject } = this.waiting.get(message.id);
        this.waiting.delete(message.id);
        if (message.error) reject(new Error(`${message.error.message}`));
        else resolve(message.result);
      } else if (message.method) {
        for (const handler of this.handlers) handler(message);
      }
    });
  }

  send(method, params = {}, sessionId) {
    const id = this.nextId;
    this.nextId += 1;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }

  on(handler) {
    this.handlers.add(handler);
  }

  /**
   * Open a page and return helpers bound to it.
   */
  async page() { return this.watch((await this.send("Target.createTarget", { url: "about:blank" })).targetId); }

  /** The page inside a frame that comes from another site, once it is there. */
  async frame(address, timeoutMs = 10000) {
    for (const end = Date.now() + timeoutMs; Date.now() < end; await new Promise((resolve) => setTimeout(resolve, 100))) {
      const { targetInfos } = await this.send("Target.getTargets", { filter: [{ type: "iframe" }] });
      const found = targetInfos.find(({ url }) => url.startsWith(address));
      if (found) return this.watch(found.targetId);
    }
    throw new Error(`no frame from ${address}`);
  }

  async watch(targetId) {
    const { sessionId } = await this.send("Target.attachToTarget", { targetId, flatten: true });
    const send = (method, params) => this.send(method, params, sessionId);
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Network.enable");
    const requests = [];
    this.on((message) => {
      if (message.sessionId !== sessionId) return;
      if (message.method === "Network.requestWillBeSent") {
        const { request } = message.params;
        requests.push({ url: request.url, method: request.method, headers: request.headers, postData: request.postData || "" });
      }
    });
    const evaluate = async (expression) => {
      const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) {
        throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      }
      return result.result.value;
    };
    const waitFor = async (expression, label, timeoutMs = 30000) => {
      const end = Date.now() + timeoutMs;
      for (;;) {
        let value = false;
        try {
          value = await evaluate(expression);
        } catch {
          value = false; // the page may be reloading
        }
        if (value) return value;
        if (Date.now() > end) throw new Error(`timed out waiting for: ${label}`);
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
    };
    return { send, evaluate, waitFor, requests, sessionId, targetId, goto: (url) => send("Page.navigate", { url }) };
  }

  async stop() {
    try {
      this.socket.close();
    } catch { /* already closed */ }
    this.child.kill("SIGKILL");
    await new Promise((resolve) => setTimeout(resolve, 300));
    await rm(this.profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    running.delete(this.child);
  }
}
