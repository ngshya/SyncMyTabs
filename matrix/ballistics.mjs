const SPEED = 2400;
const FIRST_SHOT = 0.45;
const MARGIN = 140;
const HEAL = 0.8;
const MIN_ANGLE = 0.13;
const MAX_ANGLE = 0.38;
const BEAT = 0.12; // nothing moves yet
const SLIDE = 0.6;
const MAX_OPEN = 3;
export const TAIL = 560;
export const GLOW = 58;

// Bullets live in real time while the rain is in slow motion. Each one cuts the
// whole picture along its path. After a moment the two halves slide along the
// cut, and they join again in the time of the rain. The bullet itself is never
// drawn, only the light it leaves on the code. CSS pixels, seconds.
export class Ballistics {
  bullets = [];
  fired = 0;
  #wait = FIRST_SHOT;

  constructor({ rng }) {
    this.rng = rng;
  }

  clear() {
    this.bullets = [];
  }

  fire(target, { width }) {
    const { rng } = this;
    const side = rng() < 0.5 ? 1 : -1;
    const angle = (rng() < 0.5 ? 1 : -1) * (MIN_ANGLE + rng() * (MAX_ANGLE - MIN_ANGLE));
    const ux = Math.cos(angle) * side;
    const uy = Math.sin(angle);
    const before = ((side > 0 ? target.x : width - target.x) + MARGIN) / Math.abs(ux);
    this.bullets.push({ x: target.x - ux * before, y: target.y - uy * before, ux, uy, travelled: 0, total: (width + 2 * MARGIN) / Math.abs(ux), rest: 0, healed: 0, reach: (rng() < 0.5 ? 1 : -1) * (34 + rng() * 20) });
    this.fired++;
  }

  position({ x, y, ux, uy, travelled }) {
    return { x: x + ux * travelled, y: y + uy * travelled };
  }

  landed(bullet) {
    return bullet.travelled >= bullet.total;
  }

  step(real, world, held, target, view) {
    if (!held) this.#wait = FIRST_SHOT;
    else {
      this.#wait -= real;
      if (this.#wait <= 0) {
        this.fire(target, view);
        this.#wait = 1.1 + this.rng() * 0.7;
      }
    }
    for (const bullet of this.bullets) {
      if (this.landed(bullet)) bullet.rest += real;
      bullet.travelled = Math.min(bullet.total, bullet.travelled + SPEED * real);
      bullet.healed += world;
    }
    // The oldest cuts close by themselves, or a long wait would shred everything.
    const open = this.bullets.filter((bullet) => this.landed(bullet));
    for (const bullet of open.slice(0, -MAX_OPEN)) bullet.healed += real * 1.5;
    this.bullets = this.bullets.filter((bullet) => !this.landed(bullet) || bullet.healed < HEAL);
  }

  // How far each half has moved along the path, in opposite directions.
  slip({ reach, rest, healed }) {
    const out = 1 - (1 - Math.min(1, Math.max(0, (rest - BEAT) / SLIDE))) ** 4;
    const back = Math.min(1, healed / HEAL);
    return reach * out * (1 - back * back * (3 - 2 * back));
  }

  // How bright the crack between the halves is, from 0 to 1.
  leak(bullet) {
    return (Math.abs(this.slip(bullet) / bullet.reach)) ** 0.5 * (0.12 + 0.88 * Math.exp(-Math.max(0, bullet.rest - BEAT) * 3.5));
  }

  // A pointed tip: how wide the light is, from 0 to 1.
  taper(behind) {
    return Math.min(1, Math.sqrt(Math.max(0, behind) / 90));
  }

  // Light on the code at a distance behind the bullet and across its path.
  heat({ rest }, behind, across) {
    if (behind < 0 || behind > TAIL) return 0;
    const near = Math.max(0, 1 - Math.abs(across) / (GLOW * this.taper(behind) + 1));
    return near ** 2 * (1 - behind / TAIL) ** 1.5 * Math.max(0, 1 - rest * 5);
  }
}
