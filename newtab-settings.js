// ============================================================
// SyncMyTabs - newtab-settings.js
//
// The new tab page's settings, in ONE place: the storage key, every
// setting's default, and the labels the options page's "New tab page"
// card shows for them. Loaded as a plain script by both newtab.html (for
// newtab.js, newtab-bookmarks.js, newtab-matrix.js) and options.html (for
// newtab-options.js), so none of them keeps its own copy — adding a
// setting means adding one line to OPTIONS below, then reading it where
// it's used. Exposes a single global, `NewtabSettings`; module.exports at
// the bottom is a Node-only no-op in the pages (test/newtab-settings.test.js).
// ============================================================

const NewtabSettings = (function () {
  // Historical name: it started out holding only which tab sections show.
  const KEY = "newtabSections";

  // [key, default, label, group] — the order is the options card's order.
  // A boolean default is a checkbox; a number one, a number input (whole
  // numbers ≥ 1 — see newtab-options.js; readers clamp it themselves too);
  // a string one, a text area. An optional fifth element changes that:
  // { choices: [[value, label], …] } is a drop-down, { min, max, step } a
  // slider. The matrix* ones are read by newtab-matrix.js.
  const OPTIONS = [
    ["thisWindow", true, "Tabs in the current window", "Show"],
    ["otherWindows", true, "Tabs in your other windows", "Show"],
    ["archived", true, "Tabs auto-archived recently, to get them back with a click", "Show"],
    ["archivedDays", 7, "Auto-archived tabs: how many days back (1 = today only)", "Show"],
    ["bookmarksBar", false, "Bookmarks bar at the top (a copy of the browser's, so you can keep its own hidden)", "Show"],
    ["clockSeconds", true, "Seconds on the clock", "Look & feel"],
    ["clock24h", true, "24-hour clock (off: the browser language's own format, e.g. AM/PM)", "Look & feel"],
    ["focusSearch", true, "Put the cursor in the search box, not the address bar (the address bar then shows the page's own address)", "Behavior"],
    ["singleNewTab", true, "Keep just one new tab page per window (opening a new one closes the older ones)", "Behavior"],
    ["matrixRain", false, "Matrix rain in the background (dark and black themes only)", "Matrix rain"],
    ["matrixPill", "red", "Mode", "Matrix rain", { choices: [["red", "Red pill: everything"], ["blue", "Blue pill: just a slow, calm rain"]] }],
    ["matrixColour", "green", "Colour", "Matrix rain", { choices: ["green", "amber", "ice", "violet", "crimson", "mono"].map((c) => [c, c[0].toUpperCase() + c.slice(1)]) }],
    ["matrixSpeed", 1, "Speed", "Matrix rain", { min: 0.25, max: 3, step: 0.05 }],
    ["matrixDensity", 0.8, "Density", "Matrix rain", { min: 0.2, max: 1, step: 0.05 }],
    ["matrix3d", false, "3D: fly through the rain, steering with the mouse", "Matrix rain"],
    ["matrixAmbient", true, "Heavier at night, lighter by day", "Matrix rain"],
    ["matrixPointer", true, "Bends around the mouse; a click on an empty spot sends a shockwave", "Matrix rain"],
    ["matrixBulletTime", true, "Bullet time: hold the mouse button on an empty spot", "Matrix rain"],
    ["matrixGlitches", true, "Rare glitches", "Matrix rain"],
    ["matrixMessages", true, "Messages hidden in the rain", "Matrix rain"],
    ["matrixQuotes", true, "Include quotes from the Matrix films", "Matrix rain"],
    ["matrixPhrases", "", "Your own phrases (one per line, up to 20)", "Matrix rain"],
  ];

  const DEFAULTS = Object.fromEntries(OPTIONS.map(([key, value]) => [key, value]));

  function merge(saved) {
    return { ...DEFAULTS, ...(saved && typeof saved === "object" ? saved : {}) };
  }

  async function load() {
    try {
      const { [KEY]: saved } = await browser.storage.local.get(KEY);
      return merge(saved);
    } catch (e) {
      return { ...DEFAULTS };
    }
  }

  async function save(values) {
    await browser.storage.local.set({ [KEY]: merge(values) });
  }

  // Calls `callback(settings)` whenever the settings change — from the
  // options page, or another open new tab page.
  function onChange(callback) {
    browser.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes[KEY]) callback(merge(changes[KEY].newValue));
    });
  }

  return { KEY, OPTIONS, DEFAULTS, merge, load, save, onChange };
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = { NewtabSettings };
}
