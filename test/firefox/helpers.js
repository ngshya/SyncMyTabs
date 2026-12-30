// ============================================================
// Shared setup for the Firefox tests: the built extension in a real
// headless Firefox, driven over WebDriver BiDi, the protocol Firefox itself
// speaks — Playwright can't load extensions in Firefox. Nothing to install
// but Firefox: Node has the WebSocket client.
//
//   npm run test:firefox        (FIREFOX_PATH=/path/to/firefox if not in PATH)
//
// BiDi may not navigate to moz-extension: pages, so tabs are opened the way
// the browser's own interface does (gBrowser, in the "chrome" scope); hence
// the system-access switches below. The profile is a throwaway one.
// ============================================================

const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { build } = require("../../scripts/build.js");

const BIN = process.env.FIREFOX_PATH || "firefox";
const found = spawnSync(BIN, ["--version"]).status === 0;
// A skipped suite on CI would look like a passing one.
if (!found && process.env.CI) throw new Error("Firefox not found: its tests can't run");
const SKIP = found ? false : "Firefox not found — install it or set FIREFOX_PATH";

const UUID = "11111111-2222-4333-8444-555555555555"; // fixed, so page addresses are known
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function writePrefs(profile, extensionId) {
  const prefs = {
    "extensions.webextensions.uuids": JSON.stringify({ [extensionId]: UUID }),
    "ui.prefersReducedMotion": 0,
    "browser.shell.checkDefaultBrowser": false,
    "browser.aboutwelcome.enabled": false,
    "datareporting.policy.dataSubmissionEnabled": false,
    "app.update.enabled": false,
    "extensions.getAddons.cache.enabled": false,
    "services.settings.server": "data:,#remote-settings-dummy/v1",
  };
  const lines = Object.entries(prefs).map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`);
  fs.writeFileSync(path.join(profile, "user.js"), lines.join("\n"));
}

function bidiAddress(firefox) {
  return new Promise((resolve, reject) => {
    let log = "";
    const timer = setTimeout(() => reject(new Error(`Firefox didn't start: ${log}`)), 45000);
    firefox.on("error", reject);
    firefox.stderr.on("data", (d) => {
      log += d;
      const m = /WebDriver BiDi listening on (ws:\S+)/.exec(log);
      if (!m) return;
      clearTimeout(timer);
      resolve(`${m[1]}/session`);
    });
  });
}

async function launch() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "syncmytabs-firefox-"));
  const extDir = build(path.join(tmp, "build")).firefox;
  const profile = path.join(tmp, "profile");
  fs.mkdirSync(profile);
  const manifest = JSON.parse(fs.readFileSync(path.join(extDir, "manifest.json"), "utf8"));
  writePrefs(profile, manifest.browser_specific_settings.gecko.id);

  // The "web": each of these is a page titled "Site <path>".
  const sites = ["/alpha", "/beta"];
  const server = http.createServer((req, res) => {
    res.setHeader("content-type", "text/html");
    res.end(`<title>Site ${sites.find((s) => s === req.url) || "(unknown)"}</title>`);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));

  const firefox = spawn(
    BIN,
    ["--headless", "--no-remote", "--profile", profile, "--remote-debugging-port", "0", "--remote-allow-system-access", "about:blank"],
    { env: { ...process.env, HOME: profile, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: "1" } }
  );
  const close = async () => {
    const gone = new Promise((r) => firefox.once("exit", r));
    firefox.kill();
    server.close();
    await Promise.race([gone, sleep(5000)]);
  };

  try {
    const ws = new WebSocket(await bidiAddress(firefox));
    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = () => reject(new Error("BiDi connection failed"));
    });

    const errors = []; // the extension's own, from any page or the background
    const pending = new Map();
    let lastId = 0;
    ws.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      if (m.id) {
        const { resolve, reject, timer } = pending.get(m.id);
        clearTimeout(timer);
        if (m.type === "error") reject(new Error(`${m.error}: ${m.message}`));
        else resolve(m.result);
      } else if (m.method === "log.entryAdded" && m.params.level === "error") {
        const from = m.params.stackTrace?.callFrames[0]?.url ?? "";
        if (from.startsWith("moz-extension:")) errors.push(`${m.params.text} @ ${from}`);
      }
    };
    const send = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = ++lastId;
        const timer = setTimeout(() => reject(new Error(`timeout: ${method}`)), 20000);
        pending.set(id, { resolve, reject, timer });
        ws.send(JSON.stringify({ id, method, params }));
      });

    // Runs an expression (as text) and returns its value, promises awaited.
    const evaluate = async (context, expression) => {
      const r = await send("script.evaluate", {
        expression: `(async () => JSON.stringify(await (${expression})))()`,
        target: { context },
        awaitPromise: true,
      });
      if (r.type === "exception") throw new Error(r.exceptionDetails.text);
      return r.result.value === undefined ? undefined : JSON.parse(r.result.value);
    };

    // Calls a function (as text) with string arguments.
    const call = async (context, fn, ...args) => {
      const r = await send("script.callFunction", {
        functionDeclaration: fn,
        arguments: args.map((value) => ({ type: "string", value })),
        target: { context },
        awaitPromise: true,
      });
      if (r.type === "exception") throw new Error(r.exceptionDetails.text);
    };

    await send("session.new", { capabilities: {} });
    await send("session.subscribe", { events: ["log.entryAdded"] });
    await send("webExtension.install", { extensionData: { type: "path", path: extDir } });
    const chromeWindow = (await send("browsingContext.getTree", { "moz:scope": "chrome" })).contexts[0].context;
    const tabs = async () => (await send("browsingContext.getTree")).contexts;

    const open = async (url) => {
      const known = new Set((await tabs()).map((c) => c.context));
      await call(chromeWindow, `(url) => { gBrowser.selectedTab = gBrowser.addTrustedTab(url); }`, url);
      for (let i = 0; i < 100; i++) {
        await sleep(100);
        const tab = (await tabs()).find((c) => !known.has(c.context) && c.url.startsWith(url));
        if (tab) return tab.context;
      }
      throw new Error(`tab never opened: ${url}`);
    };

    // Polls an expression until it's truthy; returns its last value.
    const until = async (context, expression, ms = 10000) => {
      const end = Date.now() + ms;
      for (;;) {
        const value = await evaluate(context, expression).catch(() => undefined);
        if (value || Date.now() > end) return value;
        await sleep(100);
      }
    };

    return {
      errors,
      open,
      until,
      evaluate,
      close,
      // Brings an extension page's tab to the front: in a background one Firefox slows
      // requestAnimationFrame down further and further, to many seconds.
      async show(context) {
        await evaluate(context, `browser.tabs.getCurrent().then((t) => browser.tabs.update(t.id, { active: true })).then(() => null)`);
        await until(context, `!document.hidden`);
      },
      openPage: (file) => open(`moz-extension://${UUID}/${file}`),
      openSite: (p) => open(`http://127.0.0.1:${server.address().port}${p}`),
      pointer: (context, actions) => send("input.performActions", { context, actions: [{ type: "pointer", id: "mouse", actions }] }),
      // Types into the search box and presses a real Enter.
      async search(context, text) {
        await call(
          context,
          `(text) => { const s = document.getElementById("search"); s.focus(); s.value = text; s.dispatchEvent(new Event("input", { bubbles: true })); }`,
          text
        );
        const actions = ["keyDown", "keyUp"].map((type) => ({ type, value: "\uE007" }));
        await send("input.performActions", { context, actions: [{ type: "key", id: "keyboard", actions }] });
      },
    };
  } catch (e) {
    await close();
    throw e;
  }
}

module.exports = { launch, SKIP };
