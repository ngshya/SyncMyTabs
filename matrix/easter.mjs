const CHANCE = 0.08;

// Decides, once per tab, whether something odd is going to happen and when.
export function rollEasterEgg(rng) {
  if (rng() >= CHANCE) return null;
  return { type: rng() < 0.5 ? 'smith' : 'dejavu', after: 5 + rng() * 15 };
}
