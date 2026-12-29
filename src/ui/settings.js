import { readKeys } from './keys.js';
import { SPEEDS } from './timeline.js';

const KEY = 'one-more-row.settings';
export const MAX_VOLUME = 10;

function defaults() {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return { speed: 'normal', shake: !calm, flash: !calm, bosses: !calm, effectsVolume: 7, musicVolume: 5, keys: readKeys() };
}

function load() {
  const out = defaults();
  try {
    const stored = JSON.parse(localStorage.getItem(KEY)) ?? {};
    out.keys = readKeys(stored.keys);
    if (stored.speed in SPEEDS) out.speed = stored.speed;
    for (const key of ['shake', 'flash', 'bosses']) if (typeof stored[key] === 'boolean') out[key] = stored[key];
    for (const key of ['effectsVolume', 'musicVolume']) {
      const volume = stored[key];
      if (Number.isInteger(volume) && volume >= 0 && volume <= MAX_VOLUME) out[key] = volume;
    }
  } catch { /* nichts oder Unlesbares gespeichert: Vorgaben behalten */ }
  return out;
}

/** Aktuelle Optionen; nur über setSetting() ändern. */
export const settings = load();

export function setSetting(key, value) {
  settings[key] = value;
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* gilt nur bis zum Neuladen */ }
}
