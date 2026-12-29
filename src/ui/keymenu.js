import { t } from './i18n.js';
import { assignKey, commandFor, DEFAULT_KEYS, isUsable } from './keys.js';
import { setSetting, settings } from './settings.js';

// Tasten in den Optionen: Feld antippen, neue Taste drücken.
const $ = (id) => document.getElementById(id);
const SYMBOLS = { arrowleft: '←', arrowright: '→', arrowup: '↑', arrowdown: '↓' };
export const KEY_NAMES = {
  left: 'keyLeft', right: 'keyRight', rotateCw: 'keyRotate', rotateCcw: 'keyRotateBack', lower: 'keyLowerPlace', drop: 'keyDrop', hold: 'keyHold',
};
let waiting = null; // { command, slot }: Platz, der auf eine Taste wartet

export const keyLabel = (key) => (key === null ? '–' : key === ' ' ? t('space') : SYMBOLS[key] ?? key[0].toUpperCase() + key.slice(1));

export function drawKeys(focus = null) {
  $('keys-list').replaceChildren(...Object.entries(settings.keys).map(([command, slots]) => {
    const row = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = t(KEY_NAMES[command]);
    row.append(name, ...slots.map((key, slot) => {
      const active = waiting?.command === command && waiting.slot === slot;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn key';
      button.textContent = active ? '…' : keyLabel(key);
      button.setAttribute('aria-pressed', active);
      button.setAttribute('aria-label', `${name.textContent}, ${t('keySlot', { n: slot + 1 })}: ${key === null ? t('keyNone') : keyLabel(key)}`);
      button.addEventListener('click', () => {
        waiting = active ? null : { command, slot };
        say(t(waiting ? 'keyPress' : 'keyHint'));
        drawKeys({ command, slot });
      });
      if (focus?.command === command && focus.slot === slot) queueMicrotask(() => button.focus({ preventScroll: true }));
      return button;
    }));
    return row;
  }));
}

function say(text) {
  $('keys-hint').textContent = text;
}

/** Beendet das Warten, z. B. beim Verlassen der Optionen. */
export function cancelKey() {
  waiting = null;
  say(t('keyHint'));
}

// Fängt die Taste ab, bevor Menü und Spiel sie sehen
window.addEventListener('keydown', (e) => {
  if (!waiting) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  if (e.repeat) return;
  const place = waiting;
  const key = e.key.toLowerCase();
  // Beim Loslassen löst die Leertaste sonst den Knopf noch einmal aus
  window.addEventListener('keyup', (up) => up.preventDefault(), { capture: true, once: true });
  if (key === 'escape') {
    cancelKey();
    drawKeys(place);
    return;
  }
  const owner = commandFor(settings.keys, key);
  const next = assignKey(settings.keys, place.command, place.slot, key);
  if (!next) {
    say(isUsable(key) ? t('keyNeeded', { name: t(KEY_NAMES[owner]) }) : t('keyReserved'));
    return;
  }
  cancelKey();
  if (owner && owner !== place.command) say(t('keySwapped', { name: t(KEY_NAMES[owner]) }));
  setSetting('keys', next);
  drawKeys(place);
}, true);

$('keys-reset').addEventListener('click', () => {
  cancelKey();
  setSetting('keys', structuredClone(DEFAULT_KEYS));
  drawKeys();
});
