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

/** Sprengt die Blöcke, auf denen der Stein direkt aufliegt; danach sinkt er als Ganzes nach. times: so oft */
function dig(board, cells, times) {
  const own = new Set(cells.map(String));
  const blasted = cells
    .map(([x, y]) => ({ x, y: y + 1, block: board[y + 1]?.[x] }))
    .filter(({ x, y, block }) => block && !own.has(String([x, y])));
  const open = removeBlocks(board, blasted);
  let depth = 0;
  while (fits(open, cells.map(([x, y]) => [x, y + depth + 1]))) depth += 1;
  const sunk = cells.map(([x, y]) => [x, y + depth]);
  const more = times > 1 && blasted.length > 0 ? dig(open, sunk, times - 1) : null;
  return {
    blasted: [...blasted, ...(more?.blasted ?? [])],
    moves: cells.map((from, i) => ({ from, to: more?.moves[i].to ?? sunk[i] })),
  };
}

/**
 * Was beim Landen vor dem Räumen passiert: erst Spiegel, dann Sand oder Bombe.
 * `board` ist das Feld ohne den Stein, digs sagt, wie oft Bomben sprengen. Auch der Schattenstein nutzt diese Funktion.
 */
export function resolveLanding(board, cells, block, digs = 1) {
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
  if (ABILITIES[block.ability]?.digs) ({ blasted, moves: all } = dig(board, cells, digs));
  return {
    cells: all.map(({ to }) => to),
    block,
    copied,
    blasted,
    moves: all.filter(({ from, to }) => from[1] !== to[1]),
  };
}
