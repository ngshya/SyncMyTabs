// The new tab page's settings (newtab-settings.js): one key, one list of
// defaults, shared by every page that reads or writes them.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { NewtabSettings } = require("../newtab-settings.js");

test("defaults: tab sections (archived: 7 days), seconds and search focus on; bookmarks bar and matrix rain off", () => {
  assert.deepEqual(NewtabSettings.DEFAULTS, {
    thisWindow: true,
    otherWindows: true,
    archived: true,
    archivedDays: 7,
    bookmarksBar: false,
    clockSeconds: true,
    clock24h: true,
    focusSearch: true,
    singleNewTab: true,
    matrixRain: false,
    matrixPill: "red",
    matrixColour: "green",
    matrixSpeed: 1,
    matrixDensity: 0.8,
    matrix3d: false,
    matrixAmbient: true,
    matrixPointer: true,
    matrixBulletTime: true,
    matrixGlitches: true,
    matrixMessages: true,
    matrixQuotes: true,
    matrixPhrases: "",
  });
});

test("saved values win over defaults; missing or junk values fall back to them", () => {
  assert.equal(NewtabSettings.merge({ clockSeconds: false }).clockSeconds, false);
  assert.equal(NewtabSettings.merge({ clockSeconds: false }).thisWindow, true);
  assert.deepEqual(NewtabSettings.merge(undefined), NewtabSettings.DEFAULTS);
  assert.deepEqual(NewtabSettings.merge("junk"), NewtabSettings.DEFAULTS);
});

test("every option has a label and a group, and keys are unique", () => {
  const keys = NewtabSettings.OPTIONS.map(([key]) => key);
  assert.equal(new Set(keys).size, keys.length);
  for (const [key, value, label, group, control] of NewtabSettings.OPTIONS) {
    if (control && control.choices) assert.ok(control.choices.some(([v]) => v === value), key);
    else if (control) assert.ok(value >= control.min && value <= control.max, key);
    else if (typeof value === "string") assert.equal(value, "", key);
    else assert.ok(typeof value === "boolean" || (Number.isInteger(value) && value >= 1), key);
    assert.ok(label && group, key);
  }
});
