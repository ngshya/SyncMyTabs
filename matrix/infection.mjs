const SPREAD_EVERY = 0.12;
const SPREAD_FOR = 6;
const MAX_SHARE = 0.4;

// Columns taken over by the agent: a contiguous range that grows, then shrinks.
export class Infection {
  from = 0;
  to = 0;
  time = -1;
  #tick = 0;

  constructor({ cols, rng }) {
    this.cols = cols;
    this.rng = rng;
  }

  get size() {
    return this.to - this.from;
  }

  has(col) {
    return col >= this.from && col < this.to;
  }

  resize(cols) {
    if (cols === this.cols) return;
    this.cols = cols;
    this.stop();
  }

  start() {
    if (this.size || !this.cols) return;
    this.from = Math.floor(this.rng() * this.cols);
    this.to = this.from + 1;
    this.time = 0;
    this.#tick = 0;
  }

  stop() {
    this.from = this.to = 0;
  }

  step(dt) {
    if (!this.size) return;
    this.time += dt;
    this.#tick += dt;
    while (this.#tick >= SPREAD_EVERY && this.size) {
      this.#tick -= SPREAD_EVERY;
      const left = this.rng() < 0.5;
      if (this.time > SPREAD_FOR) {
        if (left) this.from++;
        else this.to--;
      } else if (this.size < Math.floor(this.cols * MAX_SHARE)) {
        if ((left && this.from > 0) || this.to === this.cols) this.from--;
        else this.to++;
      }
    }
  }
}
