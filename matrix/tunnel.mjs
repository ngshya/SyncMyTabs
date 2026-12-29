const NEAR = 4;
const FAR = 32;
const HALF_WIDTH = 26;
const HALF_HEIGHT = 17;
const STREAMS = 260;

// The same rain seen from inside: streams in space, a camera moving forward.
export class Tunnel {
  constructor({ rng, density }) {
    this.rng = rng;
    this.camera = { x: 0, y: 0 };
    this.target = { x: 0, y: 0 };
    this.streams = [];
    this.setDensity(density);
  }

  setDensity(density) {
    const count = Math.round(STREAMS * density);
    this.streams.length = Math.min(this.streams.length, count);
    while (this.streams.length < count) this.streams.push(this.#spawn(NEAR + this.rng() * (FAR - NEAR)));
    this.#sort();
  }

  #spawn(z) {
    const { rng } = this;
    const length = 8 + Math.floor(rng() * 14);
    return {
      z, length,
      x: (rng() * 2 - 1) * HALF_WIDTH,
      y: rng() * (HALF_HEIGHT * 2 + length) - HALF_HEIGHT,
      speed: 4 + rng() * 9,
      seed: rng(),
    };
  }

  #sort() {
    this.streams.sort((a, b) => b.z - a.z);
  }

  // x and y in -1..1, relative to the centre of the screen.
  steer(x, y) {
    this.target = { x: x * 6, y: y * 3 };
  }

  step(dt) {
    const ease = 1 - Math.exp(-dt * 3);
    this.camera.x += (this.target.x - this.camera.x) * ease;
    this.camera.y += (this.target.y - this.camera.y) * ease;
    this.streams.forEach((stream, i) => {
      stream.z -= dt * 2.2;
      stream.y += stream.speed * dt;
      if (stream.y - stream.length > HALF_HEIGHT) stream.y = -HALF_HEIGHT;
      if (stream.z < NEAR) this.streams[i] = this.#spawn(FAR);
    });
    this.#sort();
  }

  forEach({ width, height }, visit) {
    const focal = height * 0.9;
    this.streams.forEach((stream, index) => {
      const scale = focal / stream.z;
      const x = width / 2 + (stream.x - this.camera.x) * scale;
      if (x < -scale || x > width + scale) return;
      // Fade in from the distance and out just before hitting the camera.
      const depth = Math.min(1, (FAR - stream.z) / 14 + 0.12) * Math.min(1, (stream.z - NEAR) / 3);
      const head = Math.floor(stream.y);
      for (let i = stream.length - 1; i >= 0; i--) {
        const y = height / 2 + (head - i - this.camera.y) * scale;
        if (y < -scale || y > height + scale) continue;
        const level = depth * (i === 0 ? 1 : 0.9 * (1 - i / stream.length));
        if (level > 0.03) visit(x, y, scale, level, i === 0, (stream.seed * (head - i + 97) * 7.13) % 1, index);
      }
    });
  }
}
