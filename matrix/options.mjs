// From the page's flat settings (newtab-settings.js, matrix* keys) to what
// the engine reads — clamped, since storage can hold anything.
import { THEMES } from './themes.mjs';

export const LIMITS = { speed: [0.25, 3], density: [0.2, 1], phrases: 20, phrase: 40 };

const inside = (value, [min, max], fallback) => (Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback);

export function toOptions(settings) {
  return {
    pill: settings.matrixPill === 'blue' ? 'blue' : 'red',
    theme: Object.hasOwn(THEMES, settings.matrixColour) ? settings.matrixColour : 'green',
    view: settings.matrix3d ? '3d' : 'flat',
    speed: inside(settings.matrixSpeed, LIMITS.speed, 1),
    density: inside(settings.matrixDensity, LIMITS.density, 0.8),
    ambient: !!settings.matrixAmbient,
    pointer: !!settings.matrixPointer,
    bulletTime: !!settings.matrixBulletTime,
    easterEggs: !!settings.matrixGlitches,
    messages: !!settings.matrixMessages,
    quotes: !!settings.matrixQuotes,
    phrases: String(settings.matrixPhrases ?? '')
      .split('\n')
      .map((line) => [...line.replace(/\p{Cc}/gu, '').trim()].slice(0, LIMITS.phrase).join(''))
      .filter(Boolean)
      .slice(0, LIMITS.phrases),
  };
}
