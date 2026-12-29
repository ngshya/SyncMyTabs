// Commands for the rain, typed in the page's search box after a "/" — so
// they can never be mistaken for a tab search, a tab number or a web search.
// `patch` is in the page's own settings keys (newtab-settings.js).
import { LIMITS } from './options.mjs';
import { THEMES } from './themes.mjs';

export const HELP = '/quote · /say <text> · /smith · /dejavu · /3d on|off · /pill red|blue · /theme <colour> · /speed <n> · /density <n>';

const set = (patch, hint) => ({ type: 'set', patch, hint });

const number = (key, setting) => (text) => {
  const value = /^\d+(\.\d+)?$/.test(text) ? Number(text) : NaN;
  const [min, max] = LIMITS[key];
  return value >= min && value <= max ? set({ [setting]: value }, `Set ${key} to ${value}`) : null;
};

const WITH_ARGUMENT = {
  theme: (a) => (Object.hasOwn(THEMES, a) ? set({ matrixColour: a }, `Switch to ${a}`) : null),
  pill: (a) => (['red', 'blue'].includes(a) ? set({ matrixPill: a }, `Take the ${a} pill`) : null),
  '3d': (a) => (a === 'on' ? set({ matrix3d: true }, 'Enter the rain') : a === 'off' ? set({ matrix3d: false }, 'Leave the rain') : null),
  speed: number('speed', 'matrixSpeed'),
  density: number('density', 'matrixDensity'),
};

const ALONE = { quote: 'A line from the films', smith: 'Release the agent', dejavu: 'A glitch' };

// null: not a rain command (the page treats the text as usual).
export function parse(input) {
  const [, head, rest] = /^\/(\S+)\s*(.*)$/s.exec(input.trim()) ?? [];
  if (!head) return null;
  const word = head.toLowerCase();
  if (!rest) return Object.hasOwn(ALONE, word) ? { type: word, hint: ALONE[word] } : null;
  if (word === 'say') return { type: 'say', text: rest, hint: `Write in the rain: ${rest}` };
  return Object.hasOwn(WITH_ARGUMENT, word) ? WITH_ARGUMENT[word](rest.toLowerCase()) : null;
}
