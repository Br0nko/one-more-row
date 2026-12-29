// Wohin eine Pfeiltaste im Menü springt, allein aus den Rechtecken der Bedienelemente. Rein und getestet.
// Rechteck: { left, right, top, bottom, group }; group ist die scrollende Liste, in der es liegt, sonst null.
const TOLERANCE = 3; // Rahmen dürfen sich leicht überlappen

const gap = (a1, a2, b1, b2) => Math.max(0, b1 - a2, a1 - b2);
const middle = (a, b) => (a + b) / 2;
const least = (list, score) => list.reduce((best, item) => (best === null || score(item) < score(best) ? item : best), null);

/** Abstand quer zur Richtung: erst die Lücke, dann die Mitten. */
const besideX = (from) => (r) => gap(from.left, from.right, r.left, r.right) * 100 + Math.abs(middle(from.left, from.right) - middle(r.left, r.right));
const besideY = (from) => (r) => gap(from.top, from.bottom, r.top, r.bottom) * 100 + Math.abs(middle(from.top, from.bottom) - middle(r.top, r.bottom));

/** Nächste Zeile darüber oder darunter, darin das Element, das am besten darunter passt. */
function vertical(from, rects, down) {
  const ahead = rects.filter((r) => (down ? r.top >= from.bottom - TOLERANCE : r.bottom <= from.top + TOLERANCE));
  const near = least(ahead, (r) => (down ? r.top : -r.bottom));
  if (!near) return null;
  return least(ahead.filter((r) => r.top < near.bottom && r.bottom > near.top), besideX(from));
}

/** Nächstes Element links oder rechts; level: nur auf gleicher Höhe. */
function horizontal(from, rects, right, level) {
  const ahead = rects.filter((r) => (right ? r.left >= from.right - TOLERANCE : r.right <= from.left + TOLERANCE));
  if (!level) return least(ahead, (r) => besideY(from)(r) + gap(from.left, from.right, r.left, r.right));
  return least(ahead.filter((r) => gap(from.top, from.bottom, r.top, r.bottom) === 0 && Math.min(from.bottom, r.bottom) - Math.max(from.top, r.top) > TOLERANCE),
    (r) => gap(from.left, from.right, r.left, r.right) * 100 + besideY(from)(r));
}

/** dir: 'up' | 'down' | 'left' | 'right'. Gibt eines der Rechtecke zurück oder null. Hoch und runter laufen am Rand um. */
export function nextFocus(from, rects, dir) {
  const own = from.group ? rects.filter((r) => r.group === from.group) : [];
  const others = rects.filter((r) => !own.includes(r));
  if (dir === 'left' || dir === 'right') {
    const right = dir === 'right';
    return horizontal(from, own, right, true) ?? horizontal(from, others, right, true) ?? horizontal(from, others, right, false);
  }
  const down = dir === 'down';
  const edge = { ...from, top: down ? -Infinity : Infinity, bottom: down ? -Infinity : Infinity };
  return vertical(from, own, down) ?? vertical(from, others, down) ?? vertical(edge, others, down);
}
