// Steinformen als Datenliste. `cells` sind [x, y] in einem size × size großen
// Kasten, um dessen Mitte gedreht wird. Die Blockzahl ist beliebig.
export const SHAPES = {
  bar: { size: 4, color: 'pink', cells: [[0, 1], [1, 1], [2, 1], [3, 1]] },
  square: { size: 2, color: 'red', cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  fork: { size: 3, color: 'green', cells: [[1, 0], [0, 1], [1, 1], [2, 1]] },
  hookLeft: { size: 3, color: 'yellow', cells: [[0, 0], [0, 1], [1, 1], [2, 1]] },
  hookRight: { size: 3, color: 'cyan', cells: [[2, 0], [0, 1], [1, 1], [2, 1]] },
  stepUp: { size: 3, color: 'orange', cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
  stepDown: { size: 3, color: 'violet', cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },

  // Spezialformen aus dem Shop
  splinter: { size: 1, color: 'cyan', cells: [[0, 0]] },
  corner: { size: 2, color: 'orange', cells: [[0, 0], [0, 1], [1, 1]] },
  longBar: { size: 5, color: 'pink', cells: [[0, 2], [1, 2], [2, 2], [3, 2], [4, 2]] },
  cross: { size: 3, color: 'red', cells: [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]], alwaysAbility: true },
};

export const PIECE_COLORS = ['pink', 'red', 'orange', 'yellow', 'green', 'cyan', 'violet'];

export const BASE_SHAPES = ['bar', 'square', 'fork', 'hookLeft', 'hookRight', 'stepUp', 'stepDown'];
export const SPECIAL_SHAPES = ['splinter', 'corner', 'longBar', 'cross'];

/** Zellen einer Form nach `rot` Vierteldrehungen im Uhrzeigersinn. */
export function shapeCells(shape, rot = 0) {
  const { size, cells } = SHAPES[shape];
  let out = cells;
  for (let i = 0; i < rot; i++) out = out.map(([x, y]) => [size - 1 - y, x]);
  return out;
}

/** Ein Stein im Deck. Form, Farbe und Fähigkeit sind unabhängig voneinander. */
export function createPiece(id, shape, { color = SHAPES[shape].color, ability = null } = {}) {
  return { id, shape, color, ability };
}
