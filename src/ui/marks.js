// Zerlegt Beschreibungen in Stücke, damit Punkte, Multi, Münzen, Steine und Plätze farbig werden.
// Rein, ohne DOM. Die Wörter stehen je Sprache in lang/ unter mark.<art>.
export const KINDS = ['points', 'multi', 'coins', 'stones', 'slots'];

/**
 * patterns: { art: Muster als Text } → [{ text, kind }], kind ist null für gewöhnlichen Text.
 * cap: Muster für Obergrenzen wie „max. +5“, sie bekommen die Art des ersten Werts.
 */
export function splitMarks(text, patterns, cap) {
  const finder = new RegExp(KINDS.map((kind) => `(?<${kind}>${patterns[kind]})`).concat(`(?<cap>${cap})`).join('|'), 'g');
  const parts = [];
  let last = 0;
  for (const match of text.matchAll(finder)) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index), kind: null });
    parts.push({ text: match[0], kind: KINDS.find((kind) => match.groups[kind] !== undefined) ?? parts.find((part) => part.kind)?.kind ?? null });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), kind: null });
  return parts;
}

/** Was eine Fähigkeit beeinflusst; bestimmt die Farbe ihres Tags. Ohne Eintrag bleibt er neutral. */
export const ABILITY_KIND = {
  crystal: 'points', resonance: 'points', battery: 'points',
  lead: 'points', twin: 'points', contrast: 'points', impact: 'points', spark: 'points', wax: 'points', thread: 'points',
  ember: 'multi', curse: 'multi',
  penny: 'coins', refill: 'stones',
};
