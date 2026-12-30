// New tab page extras in a real browser: search-box focus redirect, clock
// (bold, seconds), Matrix rain (dark only, off with reduced motion), and
// the options card that sets them.

const { describe, test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { launch, SKIP, sleep } = require("./helpers.js");

describe("new tab page extras", { skip: SKIP }, () => {
  let b;

  before(async () => {
    b = await launch();
    await b.openSite("https://one.example/");
    await b.closeStrayPages();
  });
  after(() => b && b.close());

  test("focusSearch: the page reopens itself as a new tab (same place) with ?focus and closes the original; off → stays put", async () => {
    await b.setSettings({ focusSearch: true });
    const tabsBefore = await b.bg(async () => (await chrome.tabs.query({})).length);
    const reborn = b.ctx.waitForEvent("page", { predicate: (pg) => /newtab\.html\?focus$/.test(pg.url()), timeout: 5000 });
    const p = await b.openNewtab({ waitFor: null });
    const indexBefore = await b.bg(async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0].index);
    const q = await reborn;
    await q.waitForSelector(".item");
    await sleep(300);
    assert.equal(p.isClosed(), true, "the original new tab is closed");
    assert.equal(await q.evaluate(() => document.activeElement.id), "search");
    const after = await b.bg(async () => {
      const all = await chrome.tabs.query({});
      const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      return { count: all.length, index: active.index, url: active.url };
    });
    assert.equal(after.count, tabsBefore + 1, "one new tab page, not two");
    assert.equal(after.index, indexBefore, "same place in the tab strip");
    assert.match(after.url, /newtab\.html\?focus$/);
    assert.ok(!(await q.locator(".item .title", { hasText: /newtab|New Tab/ }).count()), "the page doesn't list itself");
    await q.close();

    await b.setSettings({ focusSearch: false });
    const r = await b.openNewtab();
    await sleep(500);
    assert.equal(r.isClosed(), false);
    assert.doesNotMatch(r.url(), /\?focus/, "no redirect");
    await r.close();
  });

  test("singleNewTab: opening a new tab page closes the older one in the same window — also with focusSearch on", async () => {
    await b.setSettings({ singleNewTab: true, focusSearch: false });
    const newtabTabs = () => b.bg(async () => (await chrome.tabs.query({})).filter((t) => /newtab/.test(t.url || t.pendingUrl)).length);
    const first = await b.openNewtab();
    const second = await b.openNewtab();
    await sleep(600);
    assert.equal(first.isClosed(), true, "the older one closed");
    assert.equal(second.isClosed(), false, "the new one stays");
    assert.equal(await newtabTabs(), 1);

    // With the search-focus re-open as well: still exactly one, the newest.
    await b.setSettings({ focusSearch: true });
    const reborn = b.ctx.waitForEvent("page", { predicate: (pg) => /newtab\.html\?focus$/.test(pg.url()), timeout: 5000 });
    await b.openNewtab({ waitFor: null });
    const third = await reborn;
    await third.waitForSelector(".item");
    await sleep(800);
    assert.equal(second.isClosed(), true);
    assert.equal(third.isClosed(), false);
    assert.equal(await newtabTabs(), 1);
    await third.close();
    await b.setSettings({ singleNewTab: false, focusSearch: false });
  });

  test("options card: every setting in its group, defaults as documented", async () => {
    const opt = await b.openPage("options.html");
    await sleep(500);
    const mark = (input) => (input.type !== "checkbox" ? `=${input.value}:` : input.checked ? "x" : "-");
    const card = await opt.locator(".card").last().evaluate((c, markSrc) => {
      const mark = eval(markSrc);
      return Array.from(c.querySelectorAll(".section-title, label")).map((n) => (n.querySelector("input, select, textarea") ? mark(n.querySelector("input, select, textarea")) : "#") + n.textContent.trim().split(" ")[0]);
    }, mark.toString());
    // (focusSearch and singleNewTab are off here only because the test
    // helper turns them off; both default to on.)
    assert.deepEqual(card, ["#Show", "xTabs", "xTabs", "xTabs", "=7:Auto-archived", "-Bookmarks", "#Look", "xSeconds", "x24-hour", "#Behavior", "-Put", "-Keep", "#Matrix", "-Matrix", "=red:ModeRed", "=green:ColourGreenAmberIceVioletCrimsonMono", "=1:Speed", "=0.8:Density", "-3D:", "xHeavier", "xBends", "xBullet", "xRare", "xMessages", "xInclude", "=:Your"]);
    await opt.close();
  });

  test("clock: bold, 24-hour with seconds by default; both settings apply live", async () => {
    const p = await b.openNewtab();
    const time = () => p.evaluate(() => document.getElementById("time").textContent);
    assert.equal(await p.evaluate(() => getComputedStyle(document.getElementById("time")).fontWeight), "600");
    assert.match(await time(), /^\d{2}:\d{2}:\d{2}$/, "HH:MM:SS, even in an English (AM/PM) browser");
    await b.setSettings({ clockSeconds: false });
    await sleep(500);
    assert.match(await time(), /^\d{2}:\d{2}$/);
    await b.setSettings({ clock24h: false });
    await sleep(500);
    assert.match(await time(), /^\d{1,2}:\d{2}\s?(AM|PM)$/, "the browser language's own format (English here)");
    await p.close();
  });

  test("Matrix rain: never on a light page, drawn on dark and black, gone when off", async () => {
    await b.setSettings({ matrixRain: true });
    await b.setStorage({ themePreference: "light" });
    const p = await b.openNewtab();
    const rain = () =>
      p.evaluate(() => {
        const c = document.getElementById("matrix");
        const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
        let painted = 0;
        for (let i = 3; i < d.length; i += 4) if (d[i] > 0) painted++;
        return { hidden: c.hidden, painted };
      });
    await sleep(500);
    assert.equal((await rain()).hidden, true);
    await b.setStorage({ themePreference: "dark" });
    await sleep(1200);
    let r = await rain();
    assert.equal(r.hidden, false);
    assert.ok(r.painted > 1000, "something is drawn");
    await b.setStorage({ themePreference: "black" });
    await sleep(500);
    assert.equal((await rain()).hidden, false);
    await b.setSettings({ matrixRain: false });
    await sleep(500);
    assert.equal((await rain()).hidden, true);
    await p.close();
  });

  test("Matrix rain effects: click, hold, commands, colours, 3D, Konami — always in the background", async () => {
    await b.setStorage({ themePreference: "black" });
    await b.setSettings({ matrixRain: true, matrixGlitches: false });
    const p = await b.openNewtab();
    await p.waitForSelector("#matrix:not([hidden])", { state: "attached" });
    await sleep(800);
    const colour = () =>
      p.evaluate(() => {
        const c = document.getElementById("matrix");
        const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
        const sum = [0, 0, 0];
        for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += (d[i + k] * d[i + 3]) / 255;
        return { r: sum[0], g: sum[1], b: sum[2] };
      });
    const bullet = () => p.evaluate(() => document.documentElement.hasAttribute("data-bullet-time"));
    let c = await colour();
    assert.ok(c.g > 2 * c.r, "green rain");

    // An empty spot: hold = bullet time; the search box keeps the cursor.
    await p.mouse.move(1000, 700);
    await p.mouse.down();
    await sleep(1500);
    assert.equal(await bullet(), true);
    await p.mouse.up();
    assert.equal(await bullet(), false);
    assert.equal(await p.evaluate(() => document.activeElement.id), "search");
    // Holding something clickable isn't the rain's business.
    await p.hover(".group-header, .search-box");
    await p.mouse.down();
    await sleep(400);
    assert.equal(await bullet(), false);
    await p.mouse.up();

    const command = async (text) => {
      await p.fill("#search", text);
      assert.equal(await p.locator("#matrixHint").isVisible(), true, text);
      assert.equal(await p.locator("#webActions").isVisible(), false, text);
      await p.keyboard.press("Enter");
      assert.equal(await p.inputValue("#search"), "", text);
    };
    for (const t of ["/quote", "/smith", "/dejavu", "/say Hello there"]) await command(t);
    await sleep(500);
    await command("/theme crimson");
    await sleep(500);
    c = await colour();
    assert.ok(c.r > 2 * c.g, "crimson rain, applied live");
    await command("/3d on");
    await sleep(500);
    c = await colour();
    assert.ok(c.r > 0, "3D draws too");
    const saved = await b.bg(async () => (await chrome.storage.local.get("newtabSections")).newtabSections);
    assert.deepEqual([saved.matrixColour, saved.matrix3d], ["crimson", true]);
    // Not a command: an ordinary search.
    await p.fill("#search", "/nothing");
    assert.equal(await p.locator("#matrixHint").isVisible(), false);
    assert.equal(await p.locator("#webActions").isVisible(), true);
    await p.fill("#search", "");

    for (const key of ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"]) await p.keyboard.press(key);
    await sleep(500);
    c = await colour();
    assert.ok(c.g > 0.5 * c.r, "gold after the Konami code");
    const style = () =>
      p.evaluate(() => {
        const s = getComputedStyle(document.getElementById("matrix"));
        return [s.zIndex, s.opacity, s.pointerEvents];
      });
    assert.deepEqual(await style(), ["-1", "0.4", "none"], "black theme");
    await b.setStorage({ themePreference: "dark" });
    await p.waitForFunction(() => document.documentElement.dataset.theme === "dark");
    assert.deepEqual(await style(), ["-1", "0.2", "none"], "dark theme: fainter");
    assert.match(await p.textContent("#time"), /\d:\d\d/, "the page's own clock is untouched");
    await b.setSettings({ matrixRain: false, matrix3d: false, matrixColour: "green" });
    await p.close();
  });

  test("Matrix rain stays off for reduced motion", async () => {
    await b.setSettings({ matrixRain: true });
    const p = await b.ctx.newPage();
    await p.emulateMedia({ reducedMotion: "reduce" });
    await p.goto("chrome://newtab/");
    await p.waitForSelector(".item");
    await sleep(800);
    assert.equal(await p.evaluate(() => document.getElementById("matrix").hidden), true);
    await p.close();
    assert.deepEqual(b.errors, []);
  });
});
