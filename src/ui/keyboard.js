import { commandFor } from './keys.js';
import { settings } from './settings.js';

const REPEATABLE = new Set(['left', 'right', 'lower']);

/**
 * isActive: Läuft gerade eine Runde ohne Menü davor?
 * onCommand(command, fresh): fresh ist falsch, solange eine Taste nur gehalten wird
 */
export function bindKeyboard({ isActive, onCommand, onMenu }) {
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') {
      e.preventDefault(); // sonst schließt der Browser gleich noch das Fenster darunter
      if (!e.repeat) onMenu();
      return;
    }
    const command = commandFor(settings.keys, e.key.toLowerCase());
    if (!command || !isActive()) return;
    e.preventDefault();
    if (e.repeat && !REPEATABLE.has(command)) return;
    onCommand(command, !e.repeat);
  });
}
