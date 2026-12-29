const FORCE = 420;
const MAX = 500;
const GRAVITY = 620;

// Loose glyphs, in CSS pixels: knocked out of the rain, they fly, fall and go out.
export class Sparks {
  #items = [];

  constructor({ rng }) {
    this.rng = rng;
  }

  get size() {
    return this.#items.length;
  }

  #add(x, y, vx, vy, life) {
    if (this.#items.length >= MAX) this.#items.shift();
    this.#items.push({ x, y, vx, vy, life, age: 0, glyph: this.rng() });
  }

  burst(x, y, count) {
    const { rng } = this;
    for (let i = 0; i < count; i++) {
      const angle = rng() * 6.283;
      const speed = FORCE * (0.25 + 0.75 * rng());
      this.#add(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed - FORCE * 0.35, 0.7 + rng() * 0.9);
    }
  }

  drop(x, y) {
    const { rng } = this;
    this.#add(x, y, (rng() - 0.5) * 90, -rng() * 130, 0.9 + rng() * 0.8);
  }

  clear() {
    this.#items = [];
  }

  step(dt) {
    for (const item of this.#items) {
      item.age += dt;
      item.vy += GRAVITY * dt;
      item.x += item.vx * dt;
      item.y += item.vy * dt;
    }
    this.#items = this.#items.filter((item) => item.age < item.life);
  }

  forEach(visit) {
    for (const { x, y, age, life, glyph } of this.#items) visit(x, y, 1 - age / life, glyph);
  }
}
