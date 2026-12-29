import { createBoard } from '../src/core/board.js';
import { dispatch, createRound } from '../src/core/game.js';
import { createPiece } from '../src/core/pieces.js';

/**
 * Runde, in der nur die genannten Formen vorkommen (Reihenfolge erzwungen).
 * Ohne den Bonus fürs leere Feld, damit kleine Testfelder nur ihr eigenes Thema prüfen (full-clear.test.js).
 */
export function roundWith(shapes, { fullClearMulti = 0, ...rest } = {}) {
  const options = { fullClearMulti, ...rest };
  const pieces = shapes.map((s, i) => createPiece(`t${i}`, s));
  const { state } = createRound({ seed: 1, deck: [createPiece('fill', shapes.at(-1))], ...options });
  const queue = [...pieces.slice(1), ...state.queue].slice(0, Math.max(5, pieces.length - 1));
  // Den ersten Stein über einen regulären Zug holen, damit er an der Startposition steht.
  const first = createRound({ seed: 1, deck: [pieces[0]], ...options }).state.active;
  return { ...state, active: first, queue };
}

/** Feld aus Text, unten bündig: '#' ist ein Block, '.' leer. */
export function boardFrom(lines, cols = 8, rows = 16) {
  const board = createBoard(cols, rows);
  lines.forEach((line, i) => [...line].forEach((c, x) => {
    if (c === '#') {
      board[rows - lines.length + i][x] = {
        stone: 0, pieceId: 'x', shape: 'square', color: 'red', ability: null,
      };
    }
  }));
  return board;
}

export const boardText = (board, count) =>
  board.slice(-count).map((r) => r.map((b) => (b ? '#' : '.')).join(''));

export function play(state, ...commands) {
  const events = [];
  for (const command of commands) {
    const out = dispatch(state, command);
    state = out.state;
    events.push(...out.events);
  }
  return { state, events };
}

export const times = (n, command) => Array(n).fill(command);
