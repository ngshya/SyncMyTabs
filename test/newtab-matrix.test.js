// The Matrix rain's pure parts (matrix/): "/" commands, settings → engine
// options, and that every effect module runs through a few seconds.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { NewtabSettings } = require("../newtab-settings.js");

const load = (name) => import(`../matrix/${name}.mjs`);

test("only an exact, valid \"/\" command is one; anything else stays a search", async () => {
  const { parse } = await load("commands");
  assert.deepEqual(parse("/theme amber").patch, { matrixColour: "amber" });
  assert.deepEqual(parse("/pill blue").patch, { matrixPill: "blue" });
  assert.deepEqual(parse("/3d ON").patch, { matrix3d: true });
  assert.deepEqual(parse("/speed 1.5").patch, { matrixSpeed: 1.5 });
  assert.equal(parse("/say Hello there").text, "Hello there");
  for (const type of ["quote", "smith", "dejavu"]) assert.equal(parse(`/${type}`).type, type);
  for (const no of ["", "/", "quote", "theme amber", "/theme pink", "/speed 99", "/smith now", "/constructor", "/3d constructor", "12"]) {
    assert.equal(parse(no), null, no);
  }
});

test("command patches and options use settings that exist; junk in storage is clamped", async () => {
  const { parse } = await load("commands");
  const { toOptions } = await load("options");
  for (const c of ["/theme ice", "/pill red", "/3d off", "/speed 1", "/density 1"]) {
    for (const key of Object.keys(parse(c).patch)) assert.ok(key in NewtabSettings.DEFAULTS, key);
  }
  const { THEMES } = await load("themes");
  const colours = NewtabSettings.OPTIONS.find(([k]) => k === "matrixColour")[4].choices.map(([v]) => v);
  assert.deepEqual(colours, Object.keys(THEMES));

  const o = toOptions(NewtabSettings.merge({ matrixColour: "constructor", matrixSpeed: 99, matrixDensity: "x", matrixPhrases: " one \n\ntwo\n" }));
  assert.deepEqual([o.theme, o.speed, o.density, o.phrases], ["green", 3, 0.8, ["one", "two"]]);
  assert.equal(o.pill, "red");
});

test("the blue pill is calm: slower, sparser, no reactions", async () => {
  const { effective } = await load("effective");
  const { toOptions } = await load("options");
  const calm = effective(toOptions(NewtabSettings.merge({ matrixPill: "blue", matrixAmbient: false })), 12);
  assert.ok(calm.speed < 1 && calm.density < 0.8);
  assert.deepEqual([calm.pointer, calm.bulletTime, calm.messages], [false, false, false]);
});

test("bullet time: slow while held; a bullet is fired, cuts, and heals after release", async () => {
  const { TimeControl } = await load("time-control");
  const { Ballistics } = await load("ballistics");
  const { createRng } = await load("rng");
  const time = new TimeControl();
  const shots = new Ballistics({ rng: createRng(1) });
  const view = { width: 1000, height: 700 };
  time.hold();
  let slipped = 0;
  for (let i = 0; i < 90; i++) {
    shots.step(1 / 60, time.step(1 / 60) / 60, true, { x: 500, y: 300 }, view);
    for (const b of shots.bullets) slipped = Math.max(slipped, Math.abs(shots.slip(b)));
  }
  assert.ok(time.scale < 0.1 && shots.fired > 0 && slipped > 5);
  time.release();
  for (let i = 0; i < 240; i++) shots.step(1 / 60, time.step(1 / 60) / 60, false, { x: 500, y: 300 }, view);
  assert.equal(shots.bullets.length, 0);
});

test("the agent, the cat and a message all start and end", async () => {
  const rng = (await load("rng")).createRng(2);
  const infection = new (await load("infection")).Infection({ cols: 80, rng });
  const cat = new (await load("dejavu")).DejaVu({ cols: 80, rows: 50 });
  const messages = new (await load("messages")).MessageDirector({ cols: 80, rows: 50, rng, phrases: [] });
  infection.start();
  cat.start();
  assert.equal(messages.show("There is no spoon."), true);
  for (let i = 0; i < 60; i++) for (const x of [infection, cat, messages]) x.step(1 / 30);
  assert.ok(infection.size > 1 && cat.active && messages.cells().length > 0);
  for (let i = 0; i < 900; i++) for (const x of [infection, cat, messages]) x.step(1 / 30);
  assert.ok(infection.size === 0 && !cat.active && messages.cells().length === 0);
});
