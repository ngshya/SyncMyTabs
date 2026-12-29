import { ambient } from './ambient.mjs';

// What the rain should actually do, given the settings, the pill and the hour.
export function effective(settings, hour) {
  const { density, brightness } = settings.ambient ? ambient(hour) : { density: 1, brightness: 1 };
  const out = { ...settings, density: settings.density * density, brightness };
  if (settings.pill === 'red') return out;
  return {
    ...out,
    speed: out.speed * 0.45,
    density: out.density * 0.5,
    pointer: false,
    bulletTime: false,
    messages: false,
    easterEggs: false,
  };
}
