const BODY = [
  '#................#..#.',
  '#................####.',
  '.#...............#o#o#',
  '.##..............#####',
  '..##################..',
  '...#################..',
  '...################...',
  '...################...',
];
const LEGS = [
  ['...###..##...##.###...', '...##...##...##..##...', '..##....##..##....##..'],
  ['....###.##....####....', '.....##.##....###.....', '.....####......##.....'],
];
const PASS = 3.4;
const PAUSE = 0.7;

function sprite(lines, scale) {
  const at = (x, y) => lines[Math.floor(y / scale)]?.[Math.floor(x / scale)] ?? '.';
  const cells = [];
  for (let y = 0; y < lines.length * scale; y++) {
    for (let x = 0; x < lines[0].length * scale; x++) {
      const pixel = at(x, y);
      if (pixel === '.') continue;
      const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => at(x + dx, y + dy) === '.' || x + dx < 0 || y + dy < 0);
      cells.push([x, y, pixel === 'o' ? 'eye' : edge ? 'edge' : 'body']);
    }
  }
  return cells;
}

// A black cat walks by. Then it does it again, exactly the same.
export class DejaVu {
  time = -1;

  constructor({ cols, rows }) {
    this.resize(cols, rows);
  }

  get active() {
    return this.time >= 0;
  }

  resize(cols, rows) {
    this.cols = cols;
    this.rows = rows;
    const scale = cols >= 80 && rows >= 40 ? 2 : 1;
    this.width = BODY[0].length * scale;
    this.top = rows - (BODY.length + LEGS[0].length) * scale;
    this.frames = LEGS.map((legs) => sprite([...BODY, ...legs], scale));
  }

  start() {
    if (!this.active) this.time = 0;
  }

  stop() {
    this.time = -1;
  }

  step(dt) {
    if (!this.active) return;
    this.time += dt;
    if (this.time > 2 * PASS + PAUSE) this.stop();
  }

  forEach(visit) {
    if (!this.active) return;
    const second = this.time >= PASS + PAUSE;
    const progress = (second ? this.time - PASS - PAUSE : this.time) / PASS;
    if (progress > 1) return;
    const x = Math.floor(progress * (this.cols + this.width)) - this.width;
    for (const [dx, dy, kind] of this.frames[Math.floor(progress * 16) % this.frames.length]) {
      const col = x + dx;
      const row = this.top + dy;
      if (col >= 0 && col < this.cols && row >= 0) visit(col, row, kind);
    }
  }
}
