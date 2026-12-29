// Die Rechnung über dem Feld: Punkte und Multi zählen hoch, prallen
// zusammen und werden zum Ergebnis.
const $ = (id) => document.getElementById(id);

export function restart(el, name) {
  el.classList.remove(name);
  void el.offsetWidth; // Animation neu starten
  el.classList.add(name);
}

export function hideTally() {
  $('tally').className = 'tally';
}

/** bump: 'points' oder 'multi' hebt die geänderte Zahl hervor, label nennt den Grund, als Liste von Texten und Knoten. */
export function showTally(points, multi, bump, label = []) {
  $('tally').className = 'tally counting';
  $('tally-points').textContent = points;
  $('tally-multi').textContent = multi;
  $('tally-label').replaceChildren(...label);
  if (bump) restart($(`tally-${bump}`), 'bump');
}

export function showCrash(duration) {
  $('tally').style.setProperty('--crash', `${duration}ms`);
  $('tally').classList.add('crash');
}

/** gains: was unter dem Ergebnis steht, z. B. „+1 Stein“ */
export function showResult(result, tier, gains = []) {
  $('tally').className = gains.length ? 'tally gains' : 'tally';
  $('tally-label').replaceChildren(...gains);
  $('tally-result').textContent = result;
  $('tally').dataset.tier = tier;
  restart($('tally'), 'result');
}
