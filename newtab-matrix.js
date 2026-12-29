// ============================================================
// SyncMyTabs - newtab-matrix.js
//
// Optional "Matrix rain" behind the new tab page — the `matrixRain`
// setting (newtab-settings.js, off by default). Only ever drawn on a dark
// background (the dark or black theme, or "system" with the OS in dark
// mode): on a light page green rain just looks like noise. Kept well in
// the background so it never competes with the text in front of it: a
// canvas behind everything (newtab.html's #matrix, z-index -1), at low
// opacity, whatever effect is running.
//
// This file is only the wiring: when to run, mouse, keys, "/" commands.
// The rain and its effects live in matrix/ (ES modules, ported from
// ngshya/MatrixRainNewTab), imported the first time the rain is turned
// on — a page without it never loads them. Nothing runs while the page is
// hidden (requestAnimationFrame doesn't), and never for someone whose
// system asks for reduced motion.
//
// The canvas can't receive the mouse (it's behind the page), so presses are
// taken from the page itself, and only on empty spots: a quick click is a
// shockwave, a long one bullet time. Anything clickable, any text field and
// the scrollbar are left alone.
//
// Independent of the rest of the page: own file, own canvas, own
// listeners.
// ============================================================

(function () {
  const HOLD_MS = 180;
  const BUSY = "a, button, input, select, textarea, .row, .search-box, #bookmarksBar, #bookmarkMenus";
  const root = document.documentElement;
  const canvas = document.getElementById("matrix");
  const searchEl = document.getElementById("search");
  const hintEl = document.getElementById("matrixHint");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const darkScheme = window.matchMedia("(prefers-color-scheme: dark)");

  let settings = NewtabSettings.DEFAULTS;
  let running = false;
  let matrix = null; // matrix/'s modules + the engine, once loaded
  let loading = null;

  // Dark = the page background itself is dark, whatever made it so (an
  // explicit theme or the OS) — read from the real computed colour so it
  // follows theme.css without knowing its rules.
  function pageIsDark() {
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(getComputedStyle(document.body).backgroundColor);
    if (!m) return false;
    const [r, g, b] = m.slice(1).map(Number);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b < 80;
  }

  const wanted = () => settings.matrixRain && !reducedMotion.matches && pageIsDark();

  async function load() {
    const [engine, options, commands, rngs, easter, sequence] = await Promise.all(
      ["engine", "options", "commands", "rng", "easter", "sequence"].map((name) => import(`./matrix/${name}.mjs`))
    );
    const rng = rngs.createRng(Math.floor(Math.random() * 2 ** 32));
    matrix = {
      engine: new engine.Engine({ canvas, rng, settings: options.toOptions(settings) }),
      toOptions: options.toOptions,
      parse: commands.parse,
      HELP: commands.HELP,
      konami: sequence.createSequence(sequence.KONAMI),
    };
    // Once per page, rarely: an agent or a black cat, a little later.
    const egg = easter.rollEasterEgg(rng);
    if (egg) {
      setTimeout(() => {
        if (running && settings.matrixGlitches && settings.matrixPill !== "blue") run(egg);
      }, egg.after * 1000);
    }
  }

  async function update() {
    if (wanted() && !matrix) await (loading ??= load());
    const on = wanted(); // may have changed while loading
    canvas.hidden = !on;
    if (on) {
      matrix.engine.configure(matrix.toOptions(settings));
      if (!running) matrix.engine.start();
    } else if (running) {
      letGo();
      matrix.engine.stop();
    }
    running = on;
    showHint();
  }

  // ---- commands ----

  const actions = {
    set: ({ patch }) => NewtabSettings.save({ ...settings, ...patch }),
    say: ({ text }) => matrix.engine.say(text),
    quote: () => matrix.engine.quote(),
    smith: () => matrix.engine.smith(),
    dejavu: () => matrix.engine.dejaVu(),
  };
  const run = (command) => actions[command.type](command);

  const typed = () => (running ? matrix.parse(searchEl.value) : null);

  function showHint() {
    const asking = running && searchEl.value.trim() === "/";
    const command = typed();
    hintEl.textContent = command ? `${command.hint} ↵` : asking ? matrix.HELP : "";
    hintEl.hidden = !command && !asking;
    document.body.classList.toggle("matrix-command", !hintEl.hidden);
  }
  searchEl.addEventListener("input", showHint);

  function clearSearch() {
    searchEl.value = "";
    searchEl.dispatchEvent(new Event("input"));
  }

  // Before newtab.js's own page-wide keys: Enter on a command is ours.
  window.addEventListener(
    "keydown",
    (e) => {
      if (document.activeElement !== searchEl) return;
      if (e.key === "Escape") setTimeout(showHint); // newtab.js clears the box without an input event
      if (e.key !== "Enter" || e.isComposing) return;
      const command = typed();
      if (!command) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      clearSearch();
      run(command);
    },
    true
  );

  document.addEventListener("keyup", (e) => {
    if (!running || !matrix.konami(e.key)) return;
    clearSearch();
    matrix.engine.theOne();
  });

  // ---- mouse ----

  let pressed = false;
  let holdTimer = 0;

  function letGo() {
    clearTimeout(holdTimer);
    pressed = false;
    root.removeAttribute("data-bullet-time");
    if (matrix) matrix.engine.release();
  }

  const onEmptySpot = (e) => e.clientX < root.clientWidth && !(e.target.closest && e.target.closest(BUSY));

  document.addEventListener("mousedown", (e) => {
    if (!running || e.button !== 0 || !onEmptySpot(e)) return;
    e.preventDefault(); // no text selection while holding; the cursor stays in the search box
    pressed = true;
    matrix.engine.pointer(e.clientX, e.clientY);
    holdTimer = setTimeout(() => root.toggleAttribute("data-bullet-time", matrix.engine.hold()), HOLD_MS);
  });
  window.addEventListener("mouseup", (e) => {
    if (!pressed || e.button !== 0) return;
    letGo();
    if (running) matrix.engine.wave(e.clientX, e.clientY);
  });
  window.addEventListener("blur", letGo);
  window.addEventListener("mousemove", (e) => running && matrix.engine.pointer(e.clientX, e.clientY));
  root.addEventListener("mouseleave", () => running && matrix.engine.pointerGone());

  // ---- when to run ----

  window.addEventListener("resize", () => running && matrix.engine.resize());
  // Theme changes: theme.js stamps data-theme on <html>; "system" follows
  // the OS — both re-checked.
  new MutationObserver(update).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  darkScheme.addEventListener("change", update);
  reducedMotion.addEventListener("change", update);

  const apply = (next) => {
    settings = next;
    update();
  };
  NewtabSettings.onChange(apply);
  NewtabSettings.load().then(apply);
})();
