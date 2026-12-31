// Startwerte einer Runde. createRound() kann jeden Wert überschreiben.
export const DEFAULTS = Object.freeze({
  cols: 8,
  visibleRows: 14,
  hiddenRows: 2, // Startzone über dem Feld; Reihe 0 ist ganz oben
  stones: 24,
  target: 500,
  preview: 5,
  pointsPerBlock: 5,
  spinMulti: 3, // Bonus, wenn ein eingedrehter Stein räumt, siehe isSpun()
  fullClearMulti: 5, // Bonus, wenn das Feld nach der Räumung ganz leer ist
  wall: null, // 'left' | 'right', siehe bosses.js
  wallCols: 0,
  tollRows: [],
  scrapRows: 0,
  scrapGaps: null, // [wenigste, meiste] Lücken je Reihe
  holds: null, // so oft darf man halten, null = beliebig
  darkEvery: 0, // bei jedem so vielten Stein ist das Feld dunkel (Stromausfall)
  rustEvery: 0, // jeder so vielte Stein lässt sich weder drehen noch halten
  pressEvery: 0, // nach so vielen Steinen sinkt die Decke
  fuseEvery: 0, // nach so vielen Steinen fällt das nächste Modul aus (Kurzschluss)
  slots: 5, // Plätze für Module, die werten
  level: 1, // Stufe des Bosses, 1 bis 3
});

export const MODULE_SLOTS = 5; // zu Beginn eines Runs, siehe slotsOf()
