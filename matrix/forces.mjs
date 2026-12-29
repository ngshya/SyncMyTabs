const REACH = 130;
const PUSH = 46;
const WAVE_SPEED = 900;
const WAVE_WIDTH = 80;
const WAVE_LIFE = 1.5;
const MAX_WAVES = 4;

// Displaces drawn glyphs, in CSS pixels. The rain itself is not affected.
export class Forces {
  pointer = null;
  waves = [];

  // Reused for every glyph of every frame, to keep the garbage collector quiet.
  #out = { x: 0, y: 0, boost: 0, scramble: false };

  addWave(x, y) {
    this.waves.push({ x, y, age: 0, radius: 0 });
    if (this.waves.length > MAX_WAVES) this.waves.shift();
  }

  step(dt) {
    for (const wave of this.waves) {
      wave.age += dt;
      wave.radius = wave.age * WAVE_SPEED;
    }
    this.waves = this.waves.filter((wave) => wave.age < WAVE_LIFE);
  }

  clear() {
    this.pointer = null;
    this.waves = [];
  }

  apply(x, y) {
    const out = this.#out;
    out.x = x;
    out.y = y;
    out.boost = 0;
    out.scramble = false;
    if (this.pointer) {
      const dx = x - this.pointer.x;
      const dy = y - this.pointer.y;
      const distance = Math.hypot(dx, dy);
      if (distance < REACH && distance > 0) {
        const push = PUSH * (1 - distance / REACH) ** 2;
        out.x += (dx / distance) * push;
        out.y += (dy / distance) * push;
        out.boost = 0.25 * (1 - distance / REACH);
      }
    }
    for (const wave of this.waves) {
      const dx = x - wave.x;
      const dy = y - wave.y;
      const distance = Math.hypot(dx, dy) || 1;
      const closeness = 1 - Math.abs(distance - wave.radius) / WAVE_WIDTH;
      if (closeness <= 0) continue;
      const strength = closeness * (1 - wave.age / WAVE_LIFE);
      out.x += (dx / distance) * strength * 40;
      out.y += (dy / distance) * strength * 40;
      out.boost += strength * 0.8;
      out.scramble = true;
    }
    return out;
  }
}
