// Run-Protokoll für die Balance: bleibt nur in diesem Browser und lässt sich im
// Testmenü (?test) kopieren. Es enthält Kennungen statt Texte, ist also sprachneutral.
const KEY = 'one-more-row.log';
const MAX_RUNS = 30;

const stone = ({ shape, ability, color }) => [shape, ability, color].filter(Boolean).join('/');

/** Welche Karte der Beute wurde genommen? */
export function lootTaken(before, after) {
  if (after.modules.length > before.modules.length) return `module ${after.modules.at(-1)}`;
  if (after.deck.length > before.deck.length) return `stone ${stone(after.deck.at(-1))}`;
  return `coins +${after.coins - before.coins}`;
}

/** Was hat sich im Shop geändert? null bei Auswahl oder Umsortieren. */
export function shopChange(before, after) {
  const cost = before.coins - after.coins;
  const price = `${cost > 0 ? '-' : '+'}${Math.abs(cost)}`;
  if (after.shop.rerolls > before.shop.rerolls) return `reroll ${price}`;
  if (after.modules.length > before.modules.length) return `module ${after.modules.at(-1)} ${price}`;
  if (after.modules.length < before.modules.length) {
    return `sell ${before.modules.find((id) => !after.modules.includes(id))} ${price}`;
  }
  const index = before.deck.findIndex((p, i) => p !== after.deck[i]);
  if (after.deck.length < before.deck.length) return `remove ${stone(before.deck[index])} ${price}`;
  if (index >= 0) return `${before.deck[index].color === after.deck[index].color ? 'ability' : 'color'} ${stone(before.deck[index])} > ${stone(after.deck[index])} ${price}`;
  if (after.deck.length > before.deck.length) {
    const copied = after.shop.offers.some(({ kind, sold }, i) => kind === 'copy' && sold && !before.shop.offers[i].sold);
    return `${copied ? 'copy' : 'stone'} ${stone(after.deck.at(-1))} ${price}`;
  }
  return null;
}

/** Eine beendete Runde in einer Zeile. */
export function roundLine(run) {
  const { current } = run;
  const kind = `${run.mode === 'full' ? 'full ' : ''}${run.night ? 'night ' : ''}${run.endless ? 'endless ' : ''}`;
  const place = `${run.stage + 1}-${run.round + 1}${current.boss ? ` ${current.boss}` : ''}`;
  const end = current.status === 'won' ? 'won' : `lost(${current.reason})`;
  return `${place}: ${end} ${kind}${current.score}/${current.config.target}, stones ${current.placed}, combo ${current.bestCombo}, coins ${run.coins}`;
}

/** Fügt eine Zeile an den Run mit diesem Startwert an; end: 'won' | 'lost'. Endlos bleibt es beim Sieg. */
export function appendLine(runs, seed, line, end = null) {
  const last = runs.at(-1)?.seed === seed && (!runs.at(-1).end || (runs.at(-1).end === 'won' && end === 'won')) ? runs.at(-1) : { seed, end: null, lines: [] };
  const rest = last === runs.at(-1) ? runs.slice(0, -1) : runs;
  return [...rest, { ...last, end, lines: [...last.lines, line] }].slice(-MAX_RUNS);
}

export const logText = (runs) => runs
  .map(({ seed, end, lines }) => [`run ${seed} ${end ?? 'open'}`, ...lines.map((line) => `  ${line}`)].join('\n'))
  .join('\n');

export function readLog() {
  try {
    const runs = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(runs) && runs.every((r) => Array.isArray(r?.lines)) ? runs : [];
  } catch {
    return [];
  }
}

function append(...args) {
  try { localStorage.setItem(KEY, JSON.stringify(appendLine(readLog(), ...args))); } catch { /* dann eben ohne Protokoll */ }
}

/** Nach jedem Schritt des Runs aufrufen; schreibt nur, wenn es etwas zu berichten gibt. */
export function logRun(before, after) {
  const won = after.endless ? 'won' : null;
  if (before?.phase === 'round' && after.phase !== 'round') {
    append(after.seed, roundLine(after), won ?? (['won', 'lost'].includes(after.phase) ? after.phase : null));
  } else if (before?.phase === 'reward' && before.loot && after.phase === 'shop') {
    append(after.seed, `loot ${lootTaken(before, after)}`, won);
  } else if (before?.phase === 'shop' && after.phase === 'shop' && before !== after) {
    const change = shopChange(before, after);
    if (change) append(after.seed, `shop ${change}`, won);
  }
}
