import { fits } from './board.js';
import { shapeCells } from './pieces.js';

// Verschiebungen [dx, dy], die beim Drehen der Reihe nach versucht werden:
// höchstens 2 Felder seitlich oder 1 nach oben, nie nach unten.
export const KICKS = [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0]];

/** Die Zellen des aktiven Steins im Feld. */
export function activeCells({ piece, x, y, rot }) {
  return shapeCells(piece.shape, rot).map(([cx, cy]) => [x + cx, y + cy]);
}

/** dir: 1 im Uhrzeigersinn, -1 dagegen. top: oberste erlaubte Reihe. Gibt null zurück, wenn nichts passt. */
export function rotate(board, active, dir, top = 0) {
  const rot = (active.rot + dir + 4) % 4;
  for (const [dx, dy] of KICKS) {
    const turned = { ...active, rot, x: active.x + dx, y: active.y + dy };
    const cells = activeCells(turned);
    if (fits(board, cells) && cells.every(([, y]) => y >= top)) return turned;
  }
  return null;
}
