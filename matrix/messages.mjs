const FORM = 2;
const HOLD = 4.5;
const DISSOLVE = 1.6;
const ROWS = [0.72, 0.86]; // the page's clock and search box own the top
const MAX_LINES = 2;

const lengthOf = (text) => [...text].length;

function wrap(text, width) {
  const lines = [''];
  for (const word of text.split(/\s+/)) {
    const line = lines.at(-1);
    if (!line) lines[lines.length - 1] = word;
    else if (lengthOf(line) + 1 + lengthOf(word) <= width) lines[lines.length - 1] = `${line} ${word}`;
    else lines.push(word);
  }
  return lines.length <= MAX_LINES && lines.every((line) => lengthOf(line) <= width) ? lines : null;
}

// Now and then a few columns stop and spell something.
export class MessageDirector {
  #bag = [];

  constructor({ rng, phrases, cols, rows }) {
    Object.assign(this, { rng, phrases, cols, rows });
    this.current = null;
    this.wait = 3 + rng() * 5;
  }

  setPhrases(phrases) {
    if (JSON.stringify(phrases) === JSON.stringify(this.phrases)) return;
    this.phrases = phrases;
    this.#bag = [];
  }

  resize(cols, rows) {
    if (cols === this.cols && rows === this.rows) return;
    Object.assign(this, { cols, rows, current: null });
    this.#bag = [];
  }

  #layout(text) {
    if (this.rows < 13) return null;
    for (const pitch of [2, 1]) {
      const lines = wrap(text, Math.floor((this.cols - 2) / pitch));
      if (lines) return { lines, pitch };
    }
    return null;
  }

  // Shuffled, and nothing comes back until everything has been shown.
  next() {
    if (!this.#bag.length) {
      this.#bag = this.phrases.filter((text) => this.#layout(text));
      for (let i = this.#bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [this.#bag[i], this.#bag[j]] = [this.#bag[j], this.#bag[i]];
      }
    }
    return this.#bag.pop() ?? null;
  }

  show(text) {
    const layout = this.#layout(text);
    if (!layout) return false;
    const { lines, pitch } = layout;
    const top = Math.floor(this.rows * ROWS[Math.floor(this.rng() * ROWS.length)]);
    this.current = {
      age: 0,
      letters: lines.flatMap((line, i) => {
        const chars = [...line];
        const left = Math.floor((this.cols - chars.length * pitch) / 2);
        return chars.map((char, j) => ({ char, pitch, row: top + i * 3, col: left + j * pitch, locks: this.rng() * FORM, fades: FORM + HOLD + this.rng() * DISSOLVE }));
      }).filter(({ char }) => char.trim()),
    };
    return true;
  }

  step(dt) {
    if (this.current) {
      this.current.age += dt;
      if (this.current.age > FORM + HOLD + DISSOLVE) {
        this.current = null;
        this.wait = 10 + this.rng() * 15;
      }
      return;
    }
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 10;
    this.showNext();
  }

  showNext() {
    const phrase = this.next();
    if (phrase) this.show(phrase);
  }

  // char is null while the letter is still scrambling.
  cells() {
    if (!this.current) return [];
    const { age, letters } = this.current;
    return letters.filter((l) => age < l.fades).map(({ char, col, row, pitch, locks }) => ({ col, row, pitch, char: age >= locks ? char : null }));
  }

  covers(col, row) {
    return !!this.current && this.current.letters.some((l) => Math.abs(l.row - row) < l.pitch && col >= l.col && col < l.col + l.pitch && this.current.age < l.fades);
  }
}
