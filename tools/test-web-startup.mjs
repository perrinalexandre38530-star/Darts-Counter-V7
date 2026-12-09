import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const origin = new URL(process.argv[2] ?? "http://127.0.0.1:5173").origin;
const repetitions = Number(process.argv[3] ?? 3);
const budgetMs = Number(process.argv[4] ?? 30_000);
const chromium = process.env.MSS_CHROMIUM || "chromium";
assert.equal(new URL(origin).hostname, "127.0.0.1", "Le test attend un serveur local");
assert.ok(Number.isInteger(repetitions) && repetitions > 0);
assert.ok(Number.isFinite(budgetMs) && budgetMs > 0);

async function eventually(check, timeoutMs) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const value = await check();
    if (value) return value;
    await delay(200);
  }
  throw new Error(`Délai dépassé (${timeoutMs} ms)`);
}

function connect(url) {
  const socket = new WebSocket(url);
  const pending = new Map();
  let nextId = 0;
  let externalAttempts = 0;
  socket.onmessage = ({ data }) => {
    const response = JSON.parse(data);
    if (response.method === "Network.requestWillBeSent") {
      const url = response.params.request.url;
      if (/^https?:/.test(url) && !url.startsWith(origin + "/")) externalAttempts += 1;
    }
    const request = pending.get(response.id);
    if (!request) return;
    clearTimeout(request.timer);
    pending.delete(response.id);
    if (response.error) request.reject(new Error(response.error.message));
    else request.resolve(response.result);
  };
  return {
    socket,
    opened: new Promise((resolve, reject) => {
      socket.onopen = resolve;
      socket.onerror = () => reject(new Error("Connexion CDP impossible"));
    }),
    externalAttempts: () => externalAttempts,
    call(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = ++nextId;
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`Délai CDP sur ${method}`));
        }, budgetMs).unref();
        pending.set(id, { resolve, reject, timer });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
  };
}

const readiness = `(() => {
  const route = document.querySelector('#root [data-msc-route]');
  const interactive = [...(route?.querySelectorAll('button:not(:disabled), a[href], input') || [])]
    .some(element => element.getClientRects().length > 0);
  return {
    route: route?.getAttribute('data-msc-route') || null,
    ready: interactive && !/^Chargement\\.{0,3}$/i.test(route.innerText.trim()),
    online: navigator.onLine,
    marks: Object.fromEntries(performance.getEntriesByType('mark')
      .filter(mark => mark.name.startsWith('mss:boot:')).map(mark => [mark.name.slice(9), Math.round(mark.startTime)])),
    elapsedMs: Math.round(performance.now()),
    timeOrigin: performance.timeOrigin
  };
})()`;

async function scan(client, online, sample, type, path, previousTimeOrigin, expectedRoute) {
  const start = Date.now();
  let last;
  try {
    await eventually(async () => {
      try {
        const result = await client.call("Runtime.evaluate", { expression: readiness, returnByValue: true });
        last = result.result.value;
        return last?.ready && last.timeOrigin !== previousTimeOrigin &&
          (!expectedRoute || last.route === expectedRoute) &&
          last.marks?.["render-requested"] !== undefined;
      } catch (error) {
        if (/context|target navigated/i.test(error.message) && client.socket.readyState === WebSocket.OPEN) return false;
        throw error;
      }
    }, budgetMs);
    assert.equal(last.online, online);
    if (type !== "navigation") assert.ok(last.elapsedMs <= budgetMs, "Budget navigation → écran interactif dépassé");
    assert.ok(last.marks.entry <= last.marks["import-start"]);
    assert.ok(last.marks["import-start"] <= last.marks["import-ready"]);
    assert.ok(last.marks["import-ready"] <= last.marks["render-requested"]);
  } catch (error) {
    console.error(JSON.stringify({ online, sample, type, path, status: "failed", last, error: error.message }));
    throw error;
  }
  console.log(JSON.stringify({ online, sample, type, path, status: "pass", observedMs: Date.now() - start, ...last }));
  return last;
}

for (const online of [true, false]) {
  for (let sample = 1; sample <= repetitions; sample += 1) {
    const profile = await mkdtemp(join(tmpdir(), "mss-boot-"));
    const browser = spawn(chromium, [
      "--headless=new", "--disable-gpu", "--disable-dev-shm-usage", "--disable-background-networking",
      "--no-first-run", "--no-proxy-server",
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
      ...(process.env.MSS_CHROMIUM_NO_SANDBOX === "1" ? ["--no-sandbox"] : []),
      "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank",
    ], { stdio: "ignore" });
    let client;
    try {
      const port = await eventually(async () => {
        try { return (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split("\n")[0]; }
        catch { return null; }
      }, 12_000);
      const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      client = connect(pages.find(page => page.type === "page").webSocketDebuggerUrl);
      await client.opened;
      for (const domain of ["Network", "Runtime", "Page"]) await client.call(domain + ".enable");
      await client.call("Network.setBlockedURLs", { urls: ["https://*", "http://localhost/*", origin + "/api/*"] });
      await client.call("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, mobile: true, deviceScaleFactor: 1 });
      if (!online) {
        // The local shell is served over loopback. Backend traffic stays blocked in both cases.
        await client.call("Page.addScriptToEvaluateOnNewDocument", {
          source: "Object.defineProperty(navigator, 'onLine', { get: () => false });",
        });
      }
      await client.call("Page.navigate", { url: origin + "/" });
      const cold = await scan(client, online, sample, "cold", "/");
      await client.call("Page.reload");
      await scan(client, online, sample, "warm", "/", cold.timeOrigin);
      if (sample === 1) {
        await client.call("Page.navigate", { url: origin + "/#/auth/login" });
        await scan(client, online, sample, "navigation", "/#/auth/login", undefined, "auth_v7_login");
      }
      if (online && sample === 1 && process.env.MSS_TEST_CACHED_OFFLINE === "1") {
        await eventually(async () => {
          const worker = await client.call("Runtime.evaluate", {
            expression: "Boolean(navigator.serviceWorker?.controller)",
            returnByValue: true,
          });
          return worker.result.value;
        }, budgetMs);
        await client.call("Network.emulateNetworkConditions", {
          offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
        });
        await client.call("Page.navigate", { url: origin + "/" });
        await scan(client, false, sample, "cached-offline", "/");
      }
      console.log(JSON.stringify({ online, sample, blockedExternalAttempts: client.externalAttempts() }));
    } finally {
      client?.socket.close();
      if (browser.exitCode === null && browser.signalCode === null) {
        const stopped = once(browser, "exit");
        browser.kill();
        await Promise.race([stopped, delay(2_000)]);
      }
      await rm(profile, { recursive: true, force: true, maxRetries: 3 }).catch(() => undefined);
    }
  }
}
