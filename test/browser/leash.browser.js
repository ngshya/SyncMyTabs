// Link leashing in a real tab group: which links the extension may take
// over from the page (link-leash-content.js).

const { describe, test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { launch, SKIP, sleep } = require("./helpers.js");

describe("link leashing", { skip: SKIP }, () => {
  let b;
  let p;

  before(async () => {
    b = await launch();
    p = await b.openSite("https://page.example/");
    await b.bg(async () => {
      const [t] = await chrome.tabs.query({ url: "https://page.example/*" });
      await chrome.tabs.group({ tabIds: [t.id] });
    });
    await p.reload(); // the content script asks about the group on load
    await sleep(500);
  });
  after(() => b && b.close());

  // Clicks a link to `href` on the page; returns the tabs it opened.
  async function click(href) {
    const list = () => b.bg(async () => (await chrome.tabs.query({})).map((t) => ({ id: t.id, url: t.pendingUrl || t.url })));
    const known = new Set((await list()).map((t) => t.id));
    await p.evaluate((href) => {
      const a = document.createElement("a");
      a.id = "link";
      a.target = "_blank";
      a.setAttribute("href", href);
      a.textContent = "link";
      document.getElementById("link")?.remove();
      document.body.append(a);
    }, href);
    await p.click("#link");
    await sleep(600);
    return (await list()).filter((t) => !known.has(t.id)).map((t) => t.url);
  }

  test("a web link in a grouped tab is opened by the extension", async () => {
    assert.deepEqual(await click("https://other.example/"), ["https://other.example/"]);
  });

  test("a page can't get the extension to open what the browser denies to pages", async () => {
    for (const href of ["chrome://version/", "file:///etc/hostname", "JavaScript:void 0", " data:text/html,hi"]) {
      const opened = await click(href);
      // The browser's own answer is no tab at all, or a blank one.
      assert.deepEqual(opened.filter((u) => u && !u.startsWith("about:blank")), [], href);
    }
    // For an extension's page it opens a tab that keeps the address but
    // shows its "blocked" page. (The extension opens its options by itself
    // on install: start from none.)
    const loaded = async () => {
      const found = [];
      for (const x of b.ctx.pages()) if (await x.locator("#syncNow").count()) found.push(x);
      return found;
    };
    for (const x of await loaded()) await x.close();
    await click(b.url("options.html"));
    assert.equal((await loaded()).length, 0, "the options page loaded");
  });
});
