// Schlüsselwörter für das Detailfenster im Shop. Rein, ohne DOM.
// Woran man sie im Text erkennt, steht je Sprache in lang/ unter key.<id>.find, so gelten sie auch für neue Inhalte.
export const KEYWORDS = ['clear', 'rows', 'empty', 'combo', 'multi', 'waiting', 'common', 'blasted', 'bomb', 'sand', 'curse', 'ability'];

/** find(id) liefert das Muster, skip ist das, worum es ohnehin geht (Fluch erklärt nicht Fluch). */
export const keywordsIn = (text, find, skip = null) => KEYWORDS.filter((id) => id !== skip && new RegExp(find(id)).test(text));

/** Diese gehören zu einer Spielweise und stehen in Beschreibungen als blaues Tag. */
const TAGGED = ['rows', 'empty', 'combo', 'waiting', 'common', 'blasted', 'bomb', 'sand', 'curse'];

/** Zerlegt Text in [{ text, key }], key ist null für gewöhnlichen Text. Ganze Wörter: „Fluchstein“, nicht nur „Fluch“. */
export function splitKeywords(text, find) {
  const finder = new RegExp(TAGGED.map((id) => `(?<${id}>\\p{L}*(?:${find(id)})\\p{L}*)`).join('|'), 'gu');
  const parts = [];
  let last = 0;
  for (const match of text.matchAll(finder)) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index), key: null });
    parts.push({ text: match[0], key: TAGGED.find((id) => match.groups[id] !== undefined) });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), key: null });
  return parts;
}
