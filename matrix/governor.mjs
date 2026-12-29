const SLOW_MS = 24;
const PATIENCE = 120;
const PAUSE_MS = 250;

// Trades detail for smoothness on slow machines: 2 full, 1 no far layer, 0 also lower resolution.
export class Governor {
  level = 2;
  #average = 16;
  #slow = 0;

  sample(ms) {
    if (ms > PAUSE_MS) return;
    this.#average += (ms - this.#average) * 0.05;
    this.#slow = this.#average > SLOW_MS ? this.#slow + 1 : 0;
    if (this.#slow >= PATIENCE && this.level > 0) {
      this.level--;
      this.#slow = 0;
      this.#average = 16;
    }
  }
}
