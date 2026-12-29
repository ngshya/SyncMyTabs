// Heaviest at 2 in the morning, lightest at 2 in the afternoon.
export function ambient(hour) {
  const night = (1 + Math.cos(((hour - 2) / 24) * 2 * Math.PI)) / 2;
  return { density: 0.6 + 0.4 * night, brightness: 0.7 + 0.3 * night };
}
