// Das Feld ist eine Liste von Reihen (0 = oben); eine Zelle ist null oder ein Block.
// Block: { stone, pieceId, shape, color, ability }. `stone` zählt die abgelegten
// Steine der Runde, denn derselbe Deckstein kann mehrmals im Feld liegen.
export function createBoard(cols, rows) {
  return Array.from({ length: rows }, () => Array(cols).fill(null));
}

export function fits(board, cells) {
  return cells.every(
    ([x, y]) => y >= 0 && y < board.length && x >= 0 && x < board[y].length && !board[y][x],
  );
}

export function placeBlocks(board, cells, block) {
  const next = board.map((row) => [...row]);
  for (const [x, y] of cells) next[y][x] = { ...block };
  return next;
}

export function fullRows(board) {
  return board.flatMap((row, y) => (row.every(Boolean) ? [y] : []));
}

/** Entfernt Reihen, alles darüber rutscht nach. `removed` nennt jeden Block mit alter Position. */
export function clearRows(board, rows) {
  const removed = rows.flatMap((y) => board[y].map((block, x) => ({ x, y, block })));
  const kept = board.filter((_, y) => !rows.includes(y));
  return { board: [...createBoard(board[0].length, rows.length), ...kept], removed };
}

/** Belegte Nachbarn (oben, unten, links, rechts) einer Zellgruppe, jeder einmal. */
export function neighbours(board, cells) {
  const own = new Set(cells.map(String));
  const found = new Map();
  for (const [x, y] of cells) {
    for (const [nx, ny] of [[x, y - 1], [x, y + 1], [x - 1, y], [x + 1, y]]) {
      const block = board[ny]?.[nx];
      const key = String([nx, ny]);
      if (block && !own.has(key)) found.set(key, { x: nx, y: ny, block });
    }
  }
  return [...found.values()];
}

/** Höhe des Stapels in Reihen, Startreihen eingeschlossen. */
export function stackHeight(board) {
  const top = board.findIndex((row) => row.some(Boolean));
  return top === -1 ? 0 : board.length - top;
}

export function removeBlocks(board, blocks) {
  const next = board.map((row) => [...row]);
  for (const { x, y } of blocks) next[y][x] = null;
  return next;
}
