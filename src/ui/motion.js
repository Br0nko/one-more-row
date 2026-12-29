// Kurze Bewegungen im Feld als reine Funktionen: Fallspur, Nachrutschen, Rundenende.
// Sie laufen neben dem Spiel her und halten keine Eingabe auf. Zeiten in ms.

export const TRAIL_TIME = 130;
export const END_TIME = 480; // kürzer als die Pause vor der Abrechnung
const SLIDE_ROW = 30;
const SLIDE_MAX = 150;

/** Spur eines fallen gelassenen Steins: je Spalte [x, von, bis] in Reihen, ab 2 Reihen Fallhöhe. */
export function trailOf(cells, distance) {
  if (distance < 2) return [];
  const tops = new Map();
  for (const [x, y] of cells) tops.set(x, Math.min(y, tops.get(x) ?? Infinity));
  return [...tops].map(([x, y]) => [x, y - distance, y]);
}

/** Um wie viele Reihen jede Reihe nach dem Räumen gerutscht ist, Index = neue Reihe. */
export function slideOf(rows, height) {
  const gone = new Set(rows);
  const shifts = Array(height).fill(0);
  let shift = 0;
  for (let y = height - 1; y >= 0; y--) {
    if (gone.has(y)) shift += 1;
    else shifts[y + shift] = shift;
  }
  return shifts;
}

export const slideTime = (rows) => Math.min(SLIDE_MAX, 60 + rows.length * SLIDE_ROW);

/** Rest des Weges von 1 bis 0, beschleunigt wie im Fall. */
export const leftOf = (age, time) => 1 - Math.min(1, Math.max(0, age) / time) ** 2;

/** Von unten gezählte Reihen, die das Rundenende schon erreicht hat. */
export const reachOf = (age, height) => Math.floor(Math.min(1, Math.max(0, age) / END_TIME) * height);
