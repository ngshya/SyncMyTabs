const KATAKANA = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ';
const LATIN = '0123456789Z:.=*+<>|';
const FALLBACK = '0123456789ABCDEFGHJKLMNPRSTUVXYZ:.=*+<>|';
const FAMILY = '"Hiragino Kaku Gothic ProN", "MS Gothic", "Noto Sans Mono CJK JP", "Noto Sans CJK JP", monospace';
const SMITH = 'SMITH';
const PAD = 1.6; // sprite side over cell side, leaves room for the glow
const TIGHT = 1.12; // same, for the many glyphs without a glow: far fewer pixels to copy

export const fontFor = (size) => `bold ${size}px ${FAMILY}`;

function surface(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// Without a Japanese font every glyph is the same empty box: use Latin instead.
let hasKatakana;
function detectKatakana() {
  const shots = ['ｱ', 'ﾎ', 'ﾇ'].map((char) => {
    const canvas = surface(24, 24);
    const ctx = canvas.getContext('2d');
    ctx.font = fontFor(18);
    ctx.fillText(char, 2, 19);
    return canvas.toDataURL();
  });
  return new Set(shots).size === shots.length;
}

// Every glyph pre-rendered in three styles: drawing text each frame is far too slow.
export class Atlas {
  constructor(cell, theme, scale) {
    hasKatakana ??= detectKatakana();
    const glyphs = [...(hasKatakana ? KATAKANA + LATIN : FALLBACK)];
    this.count = glyphs.length;
    this.box = cell * PAD;
    this.sprite = Math.ceil(this.box * scale);
    this.tight = Math.min(this.sprite, Math.ceil(cell * TIGHT * scale));
    this.inset = Math.floor((this.sprite - this.tight) / 2);
    this.canvas = surface(this.sprite * Math.max(glyphs.length, SMITH.length), this.sprite * 3);
    const ctx = this.canvas.getContext('2d');
    ctx.font = fontFor(cell * 0.92 * scale);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const draw = (chars, row, color, glow) => {
      ctx.fillStyle = color;
      ctx.shadowColor = theme.body;
      ctx.shadowBlur = glow * scale;
      chars.forEach((char, i) => {
        ctx.save();
        ctx.translate((i + 0.5) * this.sprite, (row + 0.5) * this.sprite);
        // Mirrored, as on the screens of the film.
        if (KATAKANA.includes(char)) ctx.scale(-1, 1);
        ctx.fillText(char, 0, 0);
        ctx.restore();
      });
    };
    draw(glyphs, 0, theme.body, 0);
    draw(glyphs, 1, theme.head, cell * 0.45);
    draw([...SMITH], 2, theme.alt, 0);
  }

  // glyph is a number in 0..1, x and y the centre, size the side of the cell.
  draw(ctx, row, glyph, x, y, size) {
    this.#copy(ctx, row, Math.floor(glyph * this.count), x, y, size);
  }

  drawSmith(ctx, row, x, y, size) {
    this.#copy(ctx, 2, ((row % SMITH.length) + SMITH.length) % SMITH.length, x, y, size);
  }

  #copy(ctx, row, index, x, y, size) {
    const glows = row === 1;
    const inset = glows ? 0 : this.inset;
    const pixels = glows ? this.sprite : this.tight;
    const unit = (size * PAD) / this.sprite;
    const left = x - (size * PAD) / 2 + inset * unit;
    const top = y - (size * PAD) / 2 + inset * unit;
    ctx.drawImage(this.canvas, index * this.sprite + inset, row * this.sprite + inset, pixels, pixels, left, top, pixels * unit, pixels * unit);
  }
}
