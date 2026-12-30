import { ABILITIES, MODULES } from './effects.js';

/**
 * Wertet eine Räumung als Kette einzelner Schritte aus.
 * Feste Reihenfolge: Steine, Eindrehen, leeres Feld, Combo, Module.
 *
 * removed: [{ x, y, block }], rows: Zahl geräumter Reihen,
 * combo: Combo-Schritte in Folge, diese Räumung eingeschlossen (1 = erste),
 * spin: Multi-Bonus für einen eingedrehten Stein, sonst 0,
 * fullClear: Multi-Bonus, wenn das Feld danach leer ist, sonst 0,
 * tollRows: Zeilen, deren Blöcke keine Punkte geben (Zöllner); Multi zählt trotzdem,
 * Schrott gibt keine Punkte und zählt für keine Fähigkeit und kein Modul, nur für die Reihe.
 * modules: Ids oder { id, as }, siehe acting(),
 * facts: weitere Angaben für Fähigkeiten und Module, siehe effects.js.
 */
export function scoreClear({
  removed, rows, combo, pointsPerBlock, modules = [], facts = {}, tollRows = [], spin = 0, fullClear = 0,
  abilityDefs = ABILITIES, moduleDefs = MODULES,
}) {
  let points = 0;
  let multi = 0;
  const steps = [];
  const apply = (source, { op, value }, id = null) => {
    if (op === 'points') points += value;
    else if (op === 'multi') multi += value;
    else if (op === 'times') multi = Math.ceil(multi * value); // Multi bleibt eine ganze Zahl
    else throw new Error(`Unbekannter Effekt: ${op}`);
    steps.push({ source, id, op, value, points, multi });
  };
  const own = removed.filter(({ block }) => !block.scrap);
  const paid = ({ y }) => !tollRows.includes(y);
  const context = () => ({ ...facts, removed: own, paid: own.filter(paid), rows, combo, points, multi });

  // 1. Steine: Grundwert, dann Fähigkeiten einmal je Stein, erst addieren, dann multiplizieren
  apply('blocks', { op: 'points', value: own.filter(paid).length * pointsPerBlock });
  apply('rows', { op: 'multi', value: rows });
  const stones = new Map();
  for (const entry of own) {
    const key = entry.block.stone;
    stones.set(key, [...(stones.get(key) ?? []), entry]);
  }
  const effects = [...stones.values()].flatMap((stoneBlocks) => {
    const id = stoneBlocks[0].block.ability;
    const run = (blocks) => (blocks.length && abilityDefs[id]?.onClear?.({ ...context(), stoneBlocks: blocks })) || [];
    return [
      ...run(stoneBlocks.filter(paid)).filter(({ op }) => op === 'points'),
      ...run(stoneBlocks).filter(({ op }) => op !== 'points'),
    ].map((effect) => ({ id, effect }));
  });
  for (const last of [false, true]) {
    for (const { id, effect } of effects) if ((effect.op === 'times') === last) apply('ability', effect, id);
  }

  // 2. Eindrehen, nach den Steinen, damit ein Fluch den Bonus nicht vervielfacht
  if (spin > 0) apply('spin', { op: 'multi', value: spin });

  // 3. Leeres Feld
  if (fullClear > 0) apply('fullClear', { op: 'multi', value: fullClear });

  // 4. Combo
  if (combo > 1) apply('combo', { op: 'multi', value: combo - 1 });

  // 5. Module von links nach rechts
  for (const entry of modules) {
    const { id, as = id } = typeof entry === 'string' ? { id: entry } : entry;
    for (const effect of moduleDefs[as]?.onClear?.(context()) ?? []) apply('module', effect, id);
  }

  return { points, multi, result: points * multi, steps };
}
