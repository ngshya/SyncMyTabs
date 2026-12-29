// The browser's native split view (two tabs side by side): nothing this
// extension does on its own may dissolve one. Needs the tabs split API
// (Chrome 155+) to set a split up; skipped on an older browser.

const { describe, test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { launch, SKIP, sleep } = require("./helpers.js");

describe("split view", { skip: SKIP }, () => {
  let b;
  let supported;

  before(async () => {
    b = await launch({ titles: { "https://left.example/": "Left", "https://other.example/": "Other" } });
    supported = await b.bg(() => typeof chrome.tabs.createSplit === "function");
    await b.openSite("https://other.example/");
    await b.openSite("https://left.example/");
    await b.closeStrayPages();
  });
  after(() => b && b.close());

  // The two sides, left to right, as short names ([] = no split).
  const sides = () =>
    b.bg(async () =>
      (await chrome.tabs.query({}))
        .filter((t) => t.splitViewId !== undefined && t.splitViewId !== -1)
        .map((t) => (/newtab/.test(t.url || t.pendingUrl) ? "newtab" : new URL(t.url || t.pendingUrl).host))
    );

  // What Brave's "New Split View" does: the new tab page beside this tab.
  const splitWithNewTab = () =>
    b.bg(async () => {
      const [left] = await chrome.tabs.query({ url: "https://left.example/*" });
      await chrome.tabs.update(left.id, { active: true });
      await chrome.tabs.create({ url: "chrome://newtab/", splitWithTabId: left.id, active: true });
    });
  const closeNewTabs = () =>
    b.bg(async () => {
      for (const t of await chrome.tabs.query({})) if (/newtab/.test(t.url)) await chrome.tabs.remove(t.id);
    });

  test("a new tab page opened in a split stays there, with both default-on settings", async (t) => {
    if (!supported) return t.skip("no tabs split API");
    await b.setSettings({ focusSearch: true, singleNewTab: true });
    await splitWithNewTab();
    await sleep(1500);
    assert.deepEqual(await sides(), ["left.example", "newtab"]);
  });

  test("another extension can open a new tab in the background and then pair it", async (t) => {
    if (!supported) return t.skip("no tabs split API");
    await closeNewTabs();
    await b.setSettings({ focusSearch: true, singleNewTab: true });
    // Worst case: the page has all the time to load before it's paired.
    for (const wait of [0, 100, 1000]) {
      const same = await b.bg(async (wait) => {
        const [left] = await chrome.tabs.query({ url: "https://left.example/*" });
        await chrome.tabs.update(left.id, { active: true });
        const { id } = await chrome.tabs.create({ windowId: left.windowId, index: left.index + 1, active: false });
        await new Promise((r) => setTimeout(r, wait));
        await chrome.tabs.createSplit([left.id, id]);
        await chrome.tabs.update(id, { active: true });
        await new Promise((r) => setTimeout(r, 1000));
        return (await chrome.tabs.get(id)).active;
      }, wait);
      assert.equal(same, true, `still the same tab, in front (${wait} ms)`);
      assert.deepEqual(await sides(), ["left.example", "newtab"], `${wait} ms`);
      await closeNewTabs();
    }
  });

  test("another new tab page in the window doesn't close the one in the split", async (t) => {
    if (!supported) return t.skip("no tabs split API");
    await b.setSettings({ focusSearch: false, singleNewTab: true });
    await closeNewTabs();
    await splitWithNewTab();
    await b.openNewtab();
    await sleep(800);
    assert.deepEqual(await sides(), ["left.example", "newtab"]);
    await closeNewTabs();
  });

  test("jumping to a tab from the new tab page in a split doesn't close that page", async (t) => {
    if (!supported) return t.skip("no tabs split API");
    await closeNewTabs();
    await splitWithNewTab();
    await sleep(800);
    const p = b.ctx.pages().find((x) => x.url().includes("newtab"));
    await p.fill("#search", "Other");
    await p.press("#search", "Enter");
    await sleep(600);
    assert.deepEqual(await sides(), ["left.example", "newtab"]);
    const active = await b.bg(async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0].title);
    assert.equal(active, "Other");
    await closeNewTabs();
  });

  test("the same address on both sides is left alone", async (t) => {
    if (!supported) return t.skip("no tabs split API");
    await b.setStorage({ closeDuplicateTabs: true });
    const p = await b.openSite("https://left.example/");
    await b.bg(async () => {
      const same = await chrome.tabs.query({ url: "https://left.example/*" });
      await chrome.tabs.move(same[1].id, { index: same[0].index + 1 });
      await chrome.tabs.createSplit(same.map((t) => t.id));
    });
    const opt = await b.openPage("options.html");
    await opt.click("#syncNow");
    await sleep(1000);
    assert.deepEqual(await sides(), ["left.example", "left.example"]);
    await opt.close();
    await p.close();
    await b.setStorage({ closeDuplicateTabs: false });
    assert.deepEqual(b.errors, []);
  });
});
