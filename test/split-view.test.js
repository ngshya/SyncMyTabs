// A tab in the browser's split view (splitViewId !== -1) is never closed,
// ungrouped or moved by anything the extension does on its own — see
// isInSplitView in sync-core.js.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { SimWorld } = require("./sim-env.js");
const { archiveEngineFor } = require("./archive-test-helpers.js");
const { orderEngineFor } = require("./order-test-helpers.js");
const { createNewtabEngine } = require("../newtab-core.js");

const split = (d, ...tabs) => Promise.all(tabs.map((t) => d.tabsApi.update(t.id, { splitViewId: 7 })));
const urls = async (d) => (await d.tabsApi.query({})).map((t) => t.url);

test("duplicate cleanup and auto-archive skip split tabs, still act on the others", async () => {
  const d = new SimWorld().addDevice({
    deviceName: "A",
    storage: { closeDuplicateTabs: true, archiveEnabled: true, archiveIdleDays: 0, archiveIdleHours: 0, archiveIdleMinutes: 1 },
  });
  const archive = archiveEngineFor(d);
  const a = await d.openTab("https://same.example/");
  const b = await d.openTab("https://same.example/");
  await split(d, a, b);
  await d.openTab("https://dup.example/");
  await d.openTab("https://dup.example/");
  await d.engine.closeMyDuplicateTabs();
  assert.deepEqual(await urls(d), ["https://same.example/", "https://same.example/", "https://dup.example/"]);

  await archive.reconcileArchive(); // baseline
  const realNow = Date.now;
  Date.now = () => realNow() + 10 * 60000;
  try {
    await archive.reconcileArchive();
  } finally {
    Date.now = realNow;
  }
  assert.deepEqual(await urls(d), ["https://same.example/", "https://same.example/"]);
});

test("tab order leaves a window with a split as it is", async () => {
  const d = new SimWorld().addDevice({ deviceName: "A", storage: { tabOrderEnabled: true } });
  const order = orderEngineFor(d, archiveEngineFor(d));
  const s = await d.openTab("chrome://settings/");
  const w = await d.openTab("https://web.example/");
  await split(d, s, w);
  await order.reorderNow();
  assert.deepEqual(await urls(d), ["chrome://settings/", "https://web.example/"]);
  for (const t of [s, w]) await d.tabsApi.update(t.id, { splitViewId: -1 });
  await order.reorderNow();
  assert.deepEqual(await urls(d), ["https://web.example/", "chrome://settings/"]);
});

test("one-new-tab-page-per-window doesn't close one in a split", async () => {
  const d = new SimWorld().addDevice({ deviceName: "A" });
  const old = await d.openTab("chrome://newtab/");
  await split(d, old);
  const keep = await d.openTab("chrome://newtab/");
  assert.deepEqual(await createNewtabEngine(d.env, d.engine).closeOtherNewTabPages(keep.id), []);
});
