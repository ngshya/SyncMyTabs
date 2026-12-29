// The rain's drawing engine, ported from ngshya/MatrixRainNewTab (MIT, see
// LICENSE here) with these differences:
//   - the canvas is TRANSPARENT (cleared, never painted black): it sits
//     behind the new tab page at low opacity, over whatever dark background
//     the theme has. "Dim" therefore erases rather than paints black.
//   - no clock made of rain: the page keeps its own clock.
//   - no still picture for reduced motion: newtab-matrix.js never starts
//     the engine then.
import { Ballistics, GLOW, TAIL } from './ballistics.mjs';
import { DejaVu } from './dejavu.mjs';
import { effective } from './effective.mjs';
import { Forces } from './forces.mjs';
import { Governor } from './governor.mjs';
import { Infection } from './infection.mjs';
import { MessageDirector } from './messages.mjs';
import { QUOTES } from './quotes.mjs';
import { RainField } from './rain.mjs';
import { Sparks } from './sparks.mjs';
import { THE_ONE, THEMES } from './themes.mjs';
import { TimeControl } from './time-control.mjs';
import { Tunnel } from './tunnel.mjs';
import { Atlas, fontFor } from './atlas.mjs';

const CELL = 16;
const FAR_CELL = 10;
const FAR_LEVEL = 0.32;
const FAR_DENSITY = 0.6; // it has 2.5 times the cells, and is barely noticed
const HUSH = 0.35; // how dark the world gets in bullet time
const SEAM = 0.09; // how much the halves part, compared to how much they slide
const STILL = 0.3;
const INVISIBLE = 0.035;
const MAX_STEP = 0.05;
const HOUR_CHECK = 60; // seconds between looks at the hour (ambient)
const THE_ONE_SECONDS = 15;

const BODY = 0;
const HEAD = 1;

// Owns the canvas and the only animation loop of the page.
export class Engine {
  #frame = 0;
  #last = 0;
  #sinceHour = 0;
  #oneLeft = 0;

  constructor({ canvas, rng, settings }) {
    Object.assign(this, { canvas, rng, settings });
    this.ctx = canvas.getContext('2d');
    this.time = new TimeControl();
    this.whole = document.createElement('canvas');
    this.ballistics = new Ballistics({ rng });
    this.forces = new Forces();
    this.sparks = new Sparks({ rng });
    this.aim = { x: 0, y: 0 };
    this.governor = new Governor();
    this.options = this.#effective();
    const grid = { cols: 0, rows: 0 };
    this.near = new RainField({ ...grid, rng, density: this.options.density });
    this.far = new RainField({ ...grid, rng, density: this.options.density * FAR_DENSITY });
    this.messages = new MessageDirector({ ...grid, rng, phrases: [] });
    this.cat = new DejaVu(grid);
    this.infection = new Infection({ cols: 0, rng });
    this.configure(settings);
  }

  #effective() {
    const now = new Date();
    return effective(this.settings, now.getHours() + now.getMinutes() / 60);
  }

  configure(settings) {
    this.settings = settings;
    this.#applyOptions();
    this.resize();
  }

  #applyOptions() {
    this.options = this.#effective();
    const { density, messages, quotes, phrases, view, pointer } = this.options;
    this.near.density = density;
    this.far.density = density * FAR_DENSITY;
    this.messages.setPhrases(messages ? [...(quotes ? QUOTES : []), ...phrases] : []);
    if (!pointer) this.forces.clear();
    if (view === '3d') {
      this.tunnel ??= new Tunnel({ rng: this.rng, density });
      this.tunnel.setDensity(density * (this.governor.level === 2 ? 1 : 0.6));
    } else this.tunnel = null;
  }

  resize() {
    const { canvas, governor } = this;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.scale = Math.min(devicePixelRatio || 1, 2) * (governor.level === 0 ? 0.6 : 1);
    canvas.width = Math.round(this.width * this.scale);
    canvas.height = Math.round(this.height * this.scale);
    const cols = Math.ceil(this.width / CELL);
    const rows = Math.ceil(this.height / CELL);
    if (cols !== this.near.cols || rows !== this.near.rows) {
      this.near.resize(cols, rows);
      this.far.resize(Math.ceil(this.width / FAR_CELL), Math.ceil(this.height / FAR_CELL));
      this.messages.resize(cols, rows);
      this.cat.resize(cols, rows);
      this.infection.resize(cols);
    }
    this.#buildAtlases();
  }

  #buildAtlases() {
    const theme = this.#oneLeft > 0 ? THE_ONE : THEMES[this.settings.theme];
    const key = `${theme.body} ${this.scale}`;
    if (key === this.atlasKey) return;
    this.atlasKey = key;
    this.theme = theme;
    this.atlas = new Atlas(CELL, theme, this.scale);
    this.farAtlas = new Atlas(FAR_CELL, theme, this.scale);
    // Close glyphs in the 3D view are much larger than a cell.
    this.bigAtlas = new Atlas(CELL * 2.5, theme, this.scale);
  }

  start() {
    this.stop();
    this.#last = performance.now();
    this.#frame = requestAnimationFrame(this.#tick);
  }

  stop() {
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.release();
  }

  pointer(x, y) {
    this.aim = { x, y };
    if (this.options.pointer) this.forces.pointer = { x, y };
    this.tunnel?.steer((x / this.width) * 2 - 1, (y / this.height) * 2 - 1);
  }

  pointerGone() {
    this.forces.pointer = null;
    this.tunnel?.steer(0, 0);
  }

  wave(x, y) {
    if (!this.options.pointer) return;
    this.forces.addWave(x, y);
    this.sparks.burst(x, y, 40);
  }

  hold() {
    if (!this.options.bulletTime) return false;
    this.time.hold();
    return true;
  }

  release() {
    this.time.release();
  }

  say(text) {
    this.messages.show(text);
  }

  quote() {
    this.messages.show(QUOTES[Math.floor(this.rng() * QUOTES.length)]);
  }

  smith() {
    this.infection.start();
  }

  dejaVu() {
    this.cat.start();
  }

  theOne() {
    this.#oneLeft = THE_ONE_SECONDS;
    this.#buildAtlases();
    this.forces.addWave(this.width / 2, this.height / 2);
  }

  #tick = (now) => {
    this.#frame = requestAnimationFrame(this.#tick);
    const elapsed = Math.max(0, now - this.#last);
    this.#last = now;
    const { level } = this.governor;
    this.governor.sample(elapsed);
    if (this.governor.level !== level) {
      this.#applyOptions();
      this.resize();
    }
    this.#step(Math.min(MAX_STEP, elapsed / 1000));
    this.#draw();
  };

  #step(real) {
    const dt = real * this.time.step(real);
    const falling = dt * this.options.speed;
    if (this.tunnel) this.tunnel.step(falling);
    else {
      this.near.step(falling);
      if (this.governor.level === 2) this.far.step(falling * 0.8);
    }
    this.forces.step(dt);
    // Bullets keep their own time: that is the whole point.
    this.ballistics.step(real, dt, this.time.held, this.aim, this);
    this.sparks.step(dt);
    this.messages.step(dt);
    this.cat.step(dt);
    this.infection.step(dt);
    this.#sinceHour += real;
    if (this.#sinceHour > HOUR_CHECK) {
      this.#sinceHour = 0;
      this.#applyOptions();
    }
    if (this.#oneLeft > 0) {
      this.#oneLeft -= real;
      if (this.#oneLeft <= 0) this.#buildAtlases();
    }
  }

  #draw() {
    const { ctx, whole, canvas, ballistics } = this;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    const broken = ballistics.bullets.some((bullet) => Math.abs(ballistics.slip(bullet)) > STILL);
    // The rain hardly moves in bullet time: its picture lasts a few frames,
    // while shards and light are drawn on every one.
    const fresh = broken && this.time.scale < 0.1 && this.#wholeAge < 2 && whole.width === canvas.width && whole.height === canvas.height;
    this.#wholeAge = fresh ? this.#wholeAge + 1 : 0;
    if (!fresh) this.#drawScene();
    if (broken) {
      if (!fresh) this.#copyScene();
      ctx.clearRect(0, 0, this.width, this.height);
      this.#drawShards(ballistics.bullets.length);
    } else {
      this.#wholeAge = Infinity;
      for (const bullet of ballistics.bullets) this.#drawLight(bullet);
    }
    ctx.globalAlpha = 1;
  }

  #wholeAge = Infinity;

  #copyScene() {
    const { canvas, whole } = this;
    if (whole.width !== canvas.width || whole.height !== canvas.height) Object.assign(whole, { width: canvas.width, height: canvas.height });
    const copy = whole.getContext('2d');
    copy.clearRect(0, 0, whole.width, whole.height);
    copy.drawImage(canvas, 0, 0);
  }

  #drawScene() {
    const { ctx } = this;
    ctx.clearRect(0, 0, this.width, this.height);
    this.#hideUnder = this.#hidden();
    if (this.tunnel) this.#drawTunnel();
    else {
      if (this.governor.level === 2) this.#drawFar();
      this.#drawNear();
    }
    this.#drawCat();
    this.#drawMessages();
    this.#drawSparks();
    this.#dimWorld();
  }

  #hideUnder = new Set();

  // Cells where something else is drawn on top of the rain.
  #hidden() {
    const cells = new Set();
    this.cat.forEach((col, row) => cells.add(row * this.near.cols + col));
    for (const { col, row, pitch } of this.messages.cells()) {
      for (let i = 0; i < pitch; i++) for (let j = 1 - pitch; j < pitch; j++) cells.add((row + j) * this.near.cols + col + i);
    }
    return cells;
  }

  #glyph(atlas, size, x, y, level, row, glyph) {
    const { ctx } = this;
    const at = this.forces.apply(x, y);
    if (level + at.boost < INVISIBLE) return;
    ctx.globalAlpha = Math.min(1, (level + at.boost * Math.min(1, level * 2)) * this.options.brightness);
    atlas.draw(ctx, row, at.scramble ? (glyph + this.rng()) % 1 : glyph, at.x, at.y, size);
  }

  #drawFar() {
    const { far } = this;
    far.forEach((col, row, level) => {
      const x = (col + 0.5) * FAR_CELL;
      const y = (row + 0.5) * FAR_CELL;
      if (this.#hideUnder.has(Math.floor(y / CELL) * this.near.cols + Math.floor(x / CELL))) return;
      this.#glyph(this.farAtlas, FAR_CELL, x, y, level * FAR_LEVEL, BODY, far.glyph(col, row));
    });
  }

  #drawNear() {
    const { near, infection } = this;
    near.forEach((col, row, level, head) => {
      if (this.#hideUnder.has(row * near.cols + col)) return;
      const x = (col + 0.5) * CELL;
      const y = (row + 0.5) * CELL;
      const shown = level;
      if (infection.has(col)) this.#smith(this.atlas, row, x, y, CELL, shown);
      else this.#glyph(this.atlas, CELL, x, y, shown, head ? HEAD : BODY, near.glyph(col, row));
    });
  }

  #smith(atlas, row, x, y, size, level) {
    const at = this.forces.apply(x, y);
    this.ctx.globalAlpha = level;
    atlas.drawSmith(this.ctx, row, at.x, at.y, size);
  }

  #drawTunnel() {
    const { infection, tunnel } = this;
    const infected = infection.size / Math.max(1, infection.cols);
    tunnel.forEach(this, (x, y, size, level, head, glyph, index) => {
      if (this.#hideUnder.has(Math.floor(y / CELL) * this.near.cols + Math.floor(x / CELL))) return;
      const atlas = size > CELL * 1.5 ? this.bigAtlas : this.atlas;
      const shown = level;
      if (infected && (index * 0.618) % 1 < infected) this.#smith(atlas, Math.floor(y / size), x, y, size, shown);
      else this.#glyph(atlas, size, x, y, shown, head ? HEAD : BODY, glyph);
    });
  }

  // A faint glow behind a glyph, so shapes read from afar.
  #backlight(col, row, alpha) {
    const { ctx } = this;
    const at = this.forces.apply((col + 0.5) * CELL, (row + 0.5) * CELL);
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.fillStyle = this.theme.body;
    ctx.fillRect(at.x - CELL / 2, at.y - CELL / 2, CELL, CELL);
  }

  #drawCat() {
    this.cat.forEach((col, row, kind) => {
      if (kind === 'body') return;
      this.#backlight(col, row, kind === 'eye' ? 0.9 : 0.25);
      this.#glyph(this.atlas, CELL, (col + 0.5) * CELL, (row + 0.5) * CELL, 1, kind === 'eye' ? HEAD : BODY, this.near.glyph(col, row));
    });
  }

  #drawMessages() {
    const { ctx } = this;
    const cells = this.messages.cells();
    if (!cells.length) return;
    ctx.save();
    ctx.fillStyle = this.theme.head;
    ctx.shadowColor = this.theme.body;
    ctx.shadowBlur = 12 * this.scale;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const { col, row, pitch, char } of cells) {
      const size = CELL * pitch;
      const x = col * CELL + size / 2;
      const y = (row + 0.5) * CELL;
      const at = this.forces.apply(x, y);
      if (char === null) {
        ctx.globalAlpha = 0.8;
        this.atlas.draw(ctx, HEAD, this.rng(), at.x, at.y, size * 0.9);
      } else {
        ctx.globalAlpha = 1;
        ctx.font = fontFor(size * 0.95);
        ctx.fillText(char, at.x, at.y);
      }
    }
    ctx.restore();
  }

  #drawSparks() {
    this.sparks.forEach((x, y, level, glyph) => {
      this.ctx.globalAlpha = level;
      this.atlas.draw(this.ctx, level > 0.55 ? HEAD : BODY, glyph, x, y, CELL);
    });
  }

  // So that the light of the bullets stands out.
  #dimWorld() {
    const hush = HUSH * Math.min(1, Math.max(0, 1 - this.time.scale));
    if (hush < 0.01) return;
    this.ctx.globalCompositeOperation = 'destination-out';
    this.ctx.globalAlpha = hush;
    this.ctx.fillStyle = '#000';
    this.ctx.fillRect(0, 0, this.width, this.height);
    this.ctx.globalCompositeOperation = 'source-over';
  }

  // The picture after that many cuts, messages included. Each cut slides two halves of the picture
  // left by the ones before, so it breaks their light as well. One copy of the
  // canvas is enough for all of them: copies are the slow part.
  #drawShards(cuts) {
    const { ctx, ballistics, whole, width, height } = this;
    if (!cuts) {
      ctx.globalAlpha = 1;
      ctx.drawImage(whole, 0, 0, width, height);
      return;
    }
    const bullet = ballistics.bullets[cuts - 1];
    const { x, y, ux, uy } = bullet;
    const slip = ballistics.slip(bullet);
    if (Math.abs(slip) <= STILL) this.#drawShards(cuts - 1);
    else {
      const far = 2 * (width + height);
      for (const side of [-1, 1]) {
        const apart = side * Math.abs(slip) * SEAM;
        ctx.save();
        ctx.translate(ux * slip * side - uy * apart, uy * slip * side + ux * apart);
        ctx.beginPath();
        ctx.moveTo(x - ux * far, y - uy * far);
        ctx.lineTo(x + ux * far, y + uy * far);
        ctx.lineTo(x + ux * far - uy * far * side, y + uy * far + ux * far * side);
        ctx.lineTo(x - ux * far - uy * far * side, y - uy * far + ux * far * side);
        ctx.clip();
        this.#drawShards(cuts - 1);
        ctx.restore();
      }
    }
    this.#drawLight(bullet);
  }

  // The light shows the code that was already there, in the dark between columns.
  #drawLight(bullet) {
    const { ctx, ballistics, far, farAtlas } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const { ux, uy, rest, travelled } = bullet;
    const { x, y } = ballistics.position(bullet);
    const leak = ballistics.leak(bullet);
    if (leak > 0.01) {
      this.#beam(x, y, ux, uy, travelled, 26, leak * 0.4, this.theme.body);
      this.#beam(x, y, ux, uy, travelled, 1 + leak * 2, leak, this.theme.head);
    }
    const fade = Math.max(0, 1 - rest * 2.5);
    if (!fade) {
      ctx.restore();
      return;
    }
    for (let behind = 0; behind < TAIL; behind += FAR_CELL) {
      const col = Math.floor((x - ux * behind) / FAR_CELL);
      const middle = Math.floor((y - uy * behind) / FAR_CELL);
      const spread = Math.ceil(GLOW / FAR_CELL);
      for (let row = middle - spread; row <= middle + spread; row++) {
        if (col < 0 || row < 0 || col >= far.cols || row >= far.rows) continue;
        const dx = (col + 0.5) * FAR_CELL - x;
        const dy = (row + 0.5) * FAR_CELL - y;
        const level = ballistics.heat(bullet, -(dx * ux + dy * uy), dy * ux - dx * uy);
        if (level < INVISIBLE) continue;
        ctx.globalAlpha = level;
        farAtlas.draw(ctx, level > 0.3 ? HEAD : BODY, far.glyph(col, row), x + dx, y + dy, FAR_CELL);
      }
    }
    const tail = Math.min(travelled, TAIL * 1.6);
    this.#beam(x, y, ux, uy, tail, 34, fade * 0.45, this.theme.body, true);
    this.#beam(x, y, ux, uy, tail, 2, fade, this.theme.head, true);
    ctx.restore();
  }

  // A soft strip of light ending at x, y. The colour fades towards its sides,
  // and with tail also towards its start.
  #beam(x, y, ux, uy, length, half, level, colour, tail = false) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(uy, ux));
    const steps = tail ? 40 : 1;
    const across = ctx.createLinearGradient(0, -half, 0, half);
    across.addColorStop(0, `${colour}00`);
    across.addColorStop(0.5, colour);
    across.addColorStop(1, `${colour}00`);
    ctx.fillStyle = across;
    for (let i = 0; i < steps; i++) {
      ctx.globalAlpha = level * ((steps - i) / steps) ** 2;
      const reach = tail ? half * this.ballistics.taper((i + 0.5) * length / steps) : half;
      ctx.save();
      ctx.scale(1, reach / half);
      ctx.fillRect(-(i + 1) * length / steps, -half, length / steps, half * 2);
      ctx.restore();
    }
    ctx.restore();
  }
}
