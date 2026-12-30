// Optional transport for a machine without listening sockets. Chrome sends requests
// through Playwright. Node carries each over TLS to the same test server in memory.
import { duplexPair } from "node:stream";
import { connect } from "node:tls";
import { request } from "node:https";
import { createRequire } from "node:module";

export async function pipeBrowser(servers, tls) {
  const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || "playwright-core");
  const browser = await chromium.launch({executablePath:process.env.CHROME, args:["--single-process","--enable-unsafe-swiftshader"]});
  const listeners = [];
  function dispatch(method, params) { for (const fn of listeners) fn({ method, params }); }
  return {
    on(fn) { listeners.push(fn); },
    stop: () => browser.close(),
    async page() {
      const page = await browser.newPage({reducedMotion:"reduce"});
      const session = await page.context().newCDPSession(page);
      await session.send("Runtime.enable");
      for (const name of ["Runtime.exceptionThrown","Log.entryAdded"]) session.on(name, params => dispatch(name, params));
      await page.context().route("**/*", async route => {
        const input = route.request();
        // Playwright routes only the first request of a redirect chain.
        // Follow the test host’s same-origin redirect through TLS too.
        let url = new URL(input.url());
        for (let hop = 0; hop < 3; hop++) {
          const server = servers.get(url.hostname);
          if (!server || url.protocol !== "https:") return route.abort();
          const [client, peer] = duplexPair();
          server.emit("connection",peer);
          const response = await new Promise((resolve,reject) => {
            const req = request(url, {
              method:input.method(), headers:{...input.headers(),connection:"close"},
              createConnection: () => connect({socket:client,ca:tls.cert,servername:"check"}),
            }, res => {
              const chunks = [];
              res.on("data", chunk => chunks.push(chunk));
              res.on("end", () => {
                const {connection, "transfer-encoding": encoding, ...headers} = res.headers;
                resolve({status:res.statusCode,headers,body:Buffer.concat(chunks)});
              });
            });
            req.on("error",reject);
            req.end(input.postDataBuffer());
          });
          if (response.status !== 307) return route.fulfill(response);
          const next = new URL(response.headers.Location || response.headers.location, url);
          if (next.origin !== url.origin) throw Error("Unexpected redirect");
          url = next;
        }
        throw Error("Too many redirects");
      });
      return {
        send: (method,params) => session.send(method,params),
        goto: url => page.goto(url),
        evaluate: code => page.evaluate(code),
        async waitFor(code) {
          if (process.env.TRACE_HOST) console.log(code);
          const until = Date.now()+60000;
          while (true) {
            try {
              if (await page.evaluate(code)) return;
            } catch (error) {
              if (!error.message.includes("Execution context was destroyed")) throw error;
            }
            if (Date.now()>until) throw Error("Timed out waiting for "+code);
            await new Promise(resolve => setTimeout(resolve,80));
          }
        },
      };
    },
  };
}
