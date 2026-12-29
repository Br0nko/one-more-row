import { createBoard } from './board.js';
import { deriveSeed } from './rng.js';

// Bosse stören das Feld. Jeder ändert nur Werte der Runde (state.config), je nach Stufe andere:
// 1 = Anfang, 2 = Mitte, 3 = Ende des Runs, siehe bossLevel().
const at = (level, ...values) => values[level - 1];

export const BOSSES = {
  // wall, wallCols: gesperrte Randspalten; das Spielfeld ist wirklich schmaler, die Anzeige zeichnet die Mauer daneben
  wall: ({ cols, visibleRows, level }, seed) => ({
    cols: cols - at(level, 1, 2, 2), visibleRows: visibleRows - at(level, 0, 0, 2), wall: seed % 2 ? 'left' : 'right', wallCols: at(level, 1, 2, 2),
  }),
  blackout: ({ level }) => ({ preview: at(level, 2, 1, 0) }),
  // tollRows: Zeilen (0 = oben), deren Blöcke keine Punkte geben
  toll: ({ hiddenRows, visibleRows, level }) => ({ tollRows: at(level, [2], [2, 4], [2, 4, 6]).map((n) => hiddenRows + visibleRows - n) }),
  // scrapRows: Reihen mit Schrott, die zu Beginn schon liegen
  scrap: ({ level }) => ({ scrapRows: at(level, 2, 3, 5) }),
  // holds: so oft darf man in der Runde halten (null = beliebig)
  warden: ({ level }) => ({ holds: at(level, 6, 3, 0) }),
  // rustEvery: jeder so vielte Stein lässt sich nicht drehen
  rust: ({ level }) => ({ rustEvery: at(level, 5, 4, 3) }),
  // pressEvery: nach so vielen Steinen sinkt die Decke um eine Reihe
  press: ({ level }) => ({ pressEvery: at(level, 8, 6, 4) }),
  // fuseEvery: nach so vielen Steinen fällt das nächste Modul aus
  fuse: ({ level }) => ({ fuseEvery: at(level, 8, 6, 4) }),
};

/** Kommt nur im Vollen Run und dort erst ab Etappe 3, weil er ohne Module nichts stört. */
export const LATE_BOSS = 'fuse';

/** Stufe 1 bis 3, gleichmäßig über den Run verteilt; stage ab 0. */
export const bossLevel = (stage, stages) => 1 + Math.floor((stage * 3) / stages);

/** Leeres Feld, beim Schrottplatz mit Schrott: je Reihe eine Lücke, immer zwei Reihen übereinander dieselbe. */
export function startBoard({ cols, hiddenRows, visibleRows, scrapRows }, seed) {
  const board = createBoard(cols, hiddenRows + visibleRows);
  let gap = -1;
  for (let n = 0; n < scrapRows; n++) {
    if (n % 2 === 0) {
      const next = deriveSeed(seed, 'scrap', n) % cols;
      gap = next === gap ? (next + 1) % cols : next;
    }
    const block = { stone: -1 - n, pieceId: 'scrap', shape: null, color: 'steel', ability: null, scrap: true };
    board[board.length - 1 - n] = board[0].map((_, x) => (x === gap ? null : { ...block }));
  }
  return board;
}
