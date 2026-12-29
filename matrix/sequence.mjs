export const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];

// Returns a function to feed key names to; it answers true when the sequence completes.
export function createSequence(keys) {
  let recent = [];
  return (key) => {
    recent = [...recent, key.length === 1 ? key.toLowerCase() : key].slice(-keys.length);
    if (recent.length < keys.length || recent.some((k, i) => k !== keys[i])) return false;
    recent = [];
    return true;
  };
}
