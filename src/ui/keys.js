// Tastenbelegung: Befehl → zwei Plätze mit e.key in Kleinbuchstaben oder null.
// Reine Funktionen; gespeichert wird die Belegung in settings.js.
export const DEFAULT_KEYS = {
  left: ['arrowleft', null],
  right: ['arrowright', null],
  rotateCw: ['arrowup', 'x'],
  rotateCcw: ['y', 'z'], // beide, weil sie auf englischen Tastaturen vertauscht sind
  lower: ['arrowdown', null],
  drop: [' ', null],
  hold: ['c', null],
};

// Esc öffnet das Menü, Tab braucht man zum Bedienen der Knöpfe, F-Tasten gehören dem Browser
const RESERVED = /^(escape|tab|control|alt|altgraph|meta|os|capslock|dead|process|unidentified|contextmenu|f\d+)$/;

export const isUsable = (key) => typeof key === 'string' && key.length > 0 && !RESERVED.test(key);

/** Befehl zu einer Taste oder null. */
export const commandFor = (keys, key) =>
  Object.keys(keys).find((command) => keys[command].includes(key)) ?? null;

/**
 * Belegt einen Platz. Gehört die Taste schon einem anderen Platz, tauschen beide.
 * Gibt null zurück, wenn die Taste nicht geht oder ein Befehl dadurch keine mehr hätte.
 */
export function assignKey(keys, command, slot, key) {
  if (!isUsable(key)) return null;
  const old = keys[command][slot];
  const next = Object.fromEntries(Object.entries(keys).map(([id, list]) => [id, list.map((k) => (k === key ? old : k))]));
  next[command][slot] = key;
  return Object.values(next).every((list) => list.some(Boolean)) ? next : null;
}

/** Prüft eine gespeicherte Belegung; bei Fehlern gilt die Vorgabe. */
export function readKeys(stored) {
  try {
    const keys = Object.fromEntries(Object.keys(DEFAULT_KEYS).map((id) => [id, [stored[id][0], stored[id][1]]]));
    const used = Object.values(keys).flat().filter((k) => k !== null);
    const valid = used.every(isUsable) && new Set(used).size === used.length
      && Object.values(keys).every((list) => list.some(Boolean));
    if (valid) return keys;
  } catch { /* fehlt oder ist unlesbar */ }
  return structuredClone(DEFAULT_KEYS);
}
