const SLOW = 0.04;
const SURGE = 2.8;

// Bullet time: how fast the world runs compared to the clock on the wall.
export class TimeControl {
  scale = 1;
  held = false;

  hold() {
    this.held = true;
  }

  release() {
    if (this.held && this.scale < 0.5) this.scale = SURGE;
    this.held = false;
  }

  step(dt) {
    const target = this.held ? SLOW : 1;
    this.scale += (target - this.scale) * (1 - Math.exp(-dt * (this.held ? 7 : 2.5)));
    return this.scale;
  }
}
