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

  // Spezialformen aus dem Shop. Je vielseitiger, desto seltener (rarity, siehe RARITY)
  cross: { size: 3, color: 'red', rarity: 'uncommon', cells: [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]], alwaysAbility: true },
  bracket: { size: 3, color: 'pink', rarity: 'uncommon', cells: [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1]] },
  bigCorner: { size: 3, color: 'orange', rarity: 'uncommon', cells: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]] },
  corner: { size: 2, color: 'orange', rarity: 'rare', cells: [[0, 0], [0, 1], [1, 1]] },
  twig: { size: 2, color: 'green', rarity: 'rare', cells: [[0, 0], [1, 0]] },
  shortBar: { size: 3, color: 'violet', rarity: 'rare', cells: [[0, 1], [1, 1], [2, 1]] },
  slab: { size: 3, color: 'yellow', rarity: 'rare', cells: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]] },
  splinter: { size: 1, color: 'cyan', rarity: 'veryRare', cells: [[0, 0]] },
  longBar: { size: 5, color: 'pink', rarity: 'veryRare', cells: [[0, 2], [1, 2], [2, 2], [3, 2], [4, 2]] },
};

export const PIECE_COLORS = ['pink', 'red', 'orange', 'yellow', 'green', 'cyan', 'violet'];

export const BASE_SHAPES = ['bar', 'square', 'fork', 'hookLeft', 'hookRight', 'stepUp', 'stepDown'];
export const SPECIAL_SHAPES = Object.keys(SHAPES).filter((id) => SHAPES[id].rarity);

/** Gewicht der Spezialformen untereinander. Grundformen sind 'common', ihren Anteil legt shop.js fest. */
export const RARITY = { uncommon: 3, rare: 2, veryRare: 1 };
export const rarityOf = (shape) => SHAPES[shape].rarity ?? 'common';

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
