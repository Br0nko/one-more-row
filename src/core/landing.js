import { fits, removeBlocks } from './board.js';
import { ABILITIES } from './effects.js';

/** Der Stein mit der größten Kontaktfläche direkt darunter, bei Gleichstand der linke. */
function stoneBelow(board, cells) {
  const own = new Set(cells.map(String));
  const contacts = new Map();
  for (const [x, y] of cells) {
    const block = board[y + 1]?.[x];
    if (!block || own.has(String([x, y + 1]))) continue;
    const entry = contacts.get(block.stone) ?? { block, count: 0, x };
    entry.count += 1;
    entry.x = Math.min(entry.x, x);
    contacts.set(block.stone, entry);
  }
  return [...contacts.values()].sort((a, b) => b.count - a.count || a.x - b.x)[0]?.block ?? null;
}

/** Jeder Block fällt für sich senkrecht nach unten. */
function crumble(board, cells) {
  const taken = new Set();
  const free = (x, y) => y < board.length && !board[y][x] && !taken.has(String([x, y]));
  const moves = [];
  for (const [x, y] of [...cells].sort((a, b) => b[1] - a[1])) {
    let to = y;
    while (free(x, to + 1)) to += 1;
    taken.add(String([x, to]));
    moves.push({ from: [x, y], to: [x, to] });
  }
  return moves;
}

/** Sprengt die Blöcke, auf denen der Stein direkt aufliegt; danach sinkt er als Ganzes nach. */
function dig(board, cells) {
  const own = new Set(cells.map(String));
  const blasted = cells
    .map(([x, y]) => ({ x, y: y + 1, block: board[y + 1]?.[x] }))
    .filter(({ x, y, block }) => block && !own.has(String([x, y])));
  const open = removeBlocks(board, blasted);
  let depth = 0;
  while (fits(open, cells.map(([x, y]) => [x, y + depth + 1]))) depth += 1;
  return { blasted, moves: cells.map(([x, y]) => ({ from: [x, y], to: [x, y + depth] })) };
}

/**
 * Was beim Landen vor dem Räumen passiert: erst Spiegel, dann Sand oder Bombe.
 * `board` ist das Feld ohne den Stein. Auch der Schattenstein nutzt diese Funktion.
 */
export function resolveLanding(board, cells, block) {
  let copied = null;
  if (ABILITIES[block.ability]?.copiesBelow) {
    const source = stoneBelow(board, cells);
    if (source?.ability && !ABILITIES[source.ability].copiesBelow) {
      copied = source.ability;
      block = { ...block, ability: copied, mirrored: true };
    }
  }
  let all = cells.map((cell) => ({ from: cell, to: cell }));
  let blasted = [];
  if (ABILITIES[block.ability]?.crumbles) all = crumble(board, cells);
  if (ABILITIES[block.ability]?.digs) ({ blasted, moves: all } = dig(board, cells));
  return {
    cells: all.map(({ to }) => to),
    block,
    copied,
    blasted,
    moves: all.filter(({ from, to }) => from[1] !== to[1]),
  };
}
