const MUTATIONS_PER_CELL = 0.35;
const SLOWEST = 3.5;
const SPEED_RANGE = 13; // fastest over slowest

// Grid of falling streams, one to three per column. Positions are in cells, time in seconds.
export class RainField {
  constructor({ cols, rows, density, rng }) {
    this.rng = rng;
    this.density = density;
    this.cols = 0;
    this.rows = 0;
    this.streams = [];
    this.resize(cols, rows);
  }

  resize(cols, rows) {
    const known = this.cols;
    this.cols = cols;
    this.rows = rows;
    this.glyphs = Float32Array.from({ length: cols * rows }, () => this.rng());
    this.levels = new Float32Array(cols * rows);
    this.heads = new Uint8Array(cols * rows);
    this.streams = this.streams.filter(({ col }) => col < cols);
    for (let col = known; col < cols; col++) {
      const count = 1 + Math.floor(this.rng() ** 1.5 * 3);
      for (let i = 0; i < count; i++) this.streams.push(this.#spawn(col, true));
    }
    this.#paint();
  }

  #spawn(col, anywhere) {
    const { rng, rows } = this;
    // Many short streams, a few very long ones.
    const length = 4 + rng() ** 2 * Math.max(8, rows * 0.95);
    const gap = rng() * rows * (0.25 + (1 - this.density) * 4);
    return {
      col,
      length,
      y: anywhere ? rng() * (rows + length + gap) - gap : -gap,
      // Even on a logarithmic scale: as many crawlers as sprinters.
      speed: SLOWEST * SPEED_RANGE ** rng(),
      strength: 0.55 + 0.45 * rng(),
      // Each stream surges and slackens in its own rhythm, and sometimes gets stuck.
      sway: 0.25 + rng() * 0.6,
      rhythm: 0.6 + rng() * 3.5,
      phase: rng() * 6.28,
      stall: 0,
    };
  }

  step(dt) {
    if (!(dt > 0) || !this.cols || !this.rows) return;
    this.streams.forEach((stream, i) => {
      if (stream.stall > 0) {
        stream.stall -= dt;
        return;
      }
      if (this.rng() < dt * 0.12) stream.stall = 0.08 + this.rng() * 0.45;
      const before = Math.floor(stream.y);
      stream.phase += stream.rhythm * dt;
      stream.y += stream.speed * (1 + stream.sway * Math.sin(stream.phase)) * dt;
      for (let row = Math.max(0, before + 1); row <= Math.min(this.rows - 1, Math.floor(stream.y)); row++) {
        this.glyphs[row * this.cols + stream.col] = this.rng();
      }
      if (stream.y - stream.length > this.rows) this.streams[i] = this.#spawn(stream.col, false);
    });
    const mutations = this.glyphs.length * MUTATIONS_PER_CELL * dt;
    for (let i = 0; i < mutations; i++) this.glyphs[Math.floor(this.rng() * this.glyphs.length)] = this.rng();
    this.#paint();
  }

  // Streams of a column may overlap: the brightest wins.
  #paint() {
    const { cols, rows, levels, heads } = this;
    levels.fill(0);
    heads.fill(0);
    for (const { col, y, length, strength } of this.streams) {
      const head = Math.floor(y);
      for (let row = Math.max(0, Math.ceil(y - length)); row <= Math.min(rows - 1, head); row++) {
        const cell = row * cols + col;
        const level = row === head ? 0.6 + 0.4 * strength : 0.9 * strength * (1 - (y - row) / length);
        if (level > levels[cell]) levels[cell] = level;
        if (row === head) heads[cell] = 1;
      }
    }
  }

  // Is the front of a stream passing here?
  isHeadNear(col, row) {
    const { cols, rows, heads } = this;
    for (let r = Math.max(0, row - 1); r <= Math.min(rows - 1, row + 1); r++) if (heads[r * cols + col]) return true;
    return false;
  }

  glyph(col, row) {
    return this.glyphs[row * this.cols + col];
  }

  forEach(visit) {
    const { cols, levels, heads } = this;
    for (let cell = 0; cell < levels.length; cell++) {
      if (levels[cell] > 0.03) visit(cell % cols, Math.floor(cell / cols), levels[cell], heads[cell] === 1);
    }
  }
}
