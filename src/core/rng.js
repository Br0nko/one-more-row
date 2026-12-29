// Zufall mit Startwert (Mulberry32). Der Zustand ist eine Zahl und liegt im
// Spielzustand; jede Funktion gibt den neuen Zustand zurück.
export function nextRandom(rng) {
  const next = (rng + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, rng: next };
}

export function shuffle(items, rng) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const roll = nextRandom(rng);
    rng = roll.rng;
    const j = Math.floor(roll.value * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return { items: out, rng };
}

/** Leitet aus einem Startwert und beliebigen Angaben einen eigenen Startwert ab. */
export function deriveSeed(seed, ...parts) {
  let hash = seed >>> 0;
  for (const char of parts.join('/')) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 0x85ebca6b);
    hash ^= hash >>> 13;
  }
  hash = Math.imul(hash, 0xc2b2ae35);
  return (hash ^ (hash >>> 16)) >>> 0;
}
