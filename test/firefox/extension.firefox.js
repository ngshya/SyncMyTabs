// What could differ in Firefox: background scripts, bookmark roots, no tab
// groups, the new-tab override, ES modules and canvas in extension pages.
// The details of each feature are tested in Chromium (test/browser/).

const { describe, test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { launch, SKIP } = require("./helpers.js");

describe("Firefox", { skip: SKIP }, () => {
  let b;
  let options; // stays open: browser.* calls go through it
  let page;

  const store = (obj) => b.evaluate(options, `browser.storage.local.set(${JSON.stringify(obj)})`);
  const settings = (s) => store({ newtabSections: { focusSearch: false, singleNewTab: false, ...s } });

  before(async () => {
    b = await launch();
    options = await b.openPage("options.html");
    await b.until(options, `document.readyState === "complete" && typeof browser === "object"`);
    await store({ deviceName: "Firefox", themePreference: "black" });
    await settings({ matrixRain: true, matrixGlitches: false });
    await b.openSite("/alpha");
    await b.openSite("/beta");
    page = await b.openPage("newtab.html");
  });
  after(() => b && b.close());

  test("options and popup draw", async () => {
    assert.ok(await b.until(options, `document.querySelectorAll("select, input[type=range], textarea").length >= 5`));
    const popup = await b.openPage("popup.html");
    assert.ok(await b.until(popup, `document.body.innerText.trim().length > 20`));
  });

  test("the new tab page lists the open tabs", async () => {
    const sites = `[...document.querySelectorAll(".item")].map((x) => x.textContent).filter((t) => /Site/.test(t))`;
    await b.until(page, `${sites}.length === 2`);
    const titles = await b.evaluate(page, sites);
    assert.equal(titles.length, 2);
    assert.match(titles[0], /alpha/);
    assert.match(titles[1], /beta/);
  });

  test("sync writes its bookmarks", async () => {
    const tree = `(async () => {
      const [root] = await browser.bookmarks.search({ title: "SyncMyTabs" });
      const names = async (id) => (await Promise.all((await browser.bookmarks.getChildren(id)).map(async (k) => [k.title, ...(k.url ? [] : await names(k.id))]))).flat();
      return (await names(root.id)).some((t) => /alpha/.test(t));
    })()`;
    assert.ok(await b.until(options, tree, 20000));
  });

  test("Matrix rain: drawn, commands, bullet time, 3D", async () => {
    await b.show(page);
    assert.equal(await b.evaluate(page, "document.hidden"), false);
    // Sum of the picture's red and green, or null while it's hidden.
    const colour = `(() => {
      const c = document.getElementById("matrix");
      if (c.hidden) return null;
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      const s = { r: 0, g: 0 };
      for (let i = 0; i < d.length; i += 4) { s.r += d[i] * d[i + 3]; s.g += d[i + 1] * d[i + 3]; }
      return s;
    })()`;
    assert.ok(await b.until(page, `(({ r, g }) => g > 2 * r)(${colour})`), "green");
    await b.search(page, "/theme crimson");
    assert.ok(await b.until(page, `(({ r, g }) => r > 2 * g)(${colour})`), "crimson");

    const held = `document.documentElement.hasAttribute("data-bullet-time")`;
    await b.pointer(page, [{ type: "pointerMove", x: 700, y: 600 }, { type: "pointerDown", button: 0 }]);
    assert.ok(await b.until(page, held));
    await b.pointer(page, [{ type: "pointerUp", button: 0 }]);
    assert.equal(await b.evaluate(page, held), false);

    await b.search(page, "/3d on");
    assert.ok(await b.until(options, `browser.storage.local.get("newtabSections").then((s) => s.newtabSections.matrix3d)`));
    assert.ok(await b.until(page, `(${colour}).r > 0`), "3D draws");
  });

  test("Enter switches to the selected tab", async () => {
    await b.search(page, "Site /beta");
    assert.ok(await b.until(options, `browser.tabs.query({ active: true }).then((t) => t.some((x) => x.url.endsWith("/beta")))`));
  });

  test("Firefox's own new tab is ours, and moving the cursor to the search box leaves just one", async () => {
    await settings({ focusSearch: true, singleNewTab: true, matrixRain: false });
    await b.evaluate(options, `browser.tabs.create({}).then(() => null)`);
    const ours = `browser.tabs.query({}).then((t) => t.filter((x) => x.url.includes("newtab.html")))`;
    assert.ok(await b.until(options, `${ours}.then((t) => t.length === 1 && t[0].active && t[0].url.endsWith("?focus"))`));
  });

  test("no errors from the extension", () => assert.deepEqual(b.errors, []));
});
