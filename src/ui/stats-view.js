import { heatColor } from './heat.js';
import { t } from './i18n.js';
import { PALETTE } from './palette.js';
import { COMBOS, getStats, hoursOf, RECORDS, statsSummary } from './stats.js';
import { GROUNDS } from './symbols.js';

// Fenster „Statistik“ aus dem Hauptmenü: Spielzeit, Runs, Rekorde, Combos, Summen und Siege je Spielweise. Gezählt wird in stats.js.

function make(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

function section(id, content) {
  const box = make('section', `stats-${id}`);
  box.append(make('h3', '', t(`stats.${id}`)), content);
  return box;
}

/** Kacheln mit großer Zahl; entries: [id, Wert] */
function numbers(id, entries) {
  const list = make('dl', 'stats-tiles');
  list.append(...entries.map(([key, value]) => {
    const tile = make('div', value ? '' : 'none');
    tile.append(make('dt', '', t(`stats.${key}`)), make('dd', '', value ?? '–'));
    return tile;
  }));
  return section(id, list);
}

/** Wie viele Combos wie lang wurden, in den Farben der Flamme am Feld. */
function combos(stats) {
  const box = numbers('combos', COMBOS.map((id) => [id, stats[id]]));
  box.querySelectorAll('dd').forEach((node, i) => { if (stats[COMBOS[i]]) node.style.color = PALETTE[heatColor(i + 2)]; });
  return box;
}

/** Balken in der Farbe der Spielweise, die erfolgreichste zuerst. */
function styleWins(styles) {
  const list = make('ul', 'stats-bars');
  list.append(...styles.map(({ id, wins, share }) => {
    const item = make('li', wins ? '' : 'none');
    const bar = make('i');
    bar.style.width = `${share * 100}%`;
    bar.style.background = PALETTE[GROUNDS[id].ground];
    item.append(make('span', '', t(`style.${id}`)), make('b', '', wins), bar);
    return item;
  }));
  return section('styles', list);
}

export function drawStats() {
  const stats = getStats();
  const { rate, styles } = statsSummary(stats);
  const pick = (ids) => ids.map((id) => [id, stats[id]]);
  const left = make('div');
  const right = make('div');
  left.append(
    numbers('all', [...pick(['runs', 'wins']), ['rate', rate === null ? null : `${rate} %`]]),
    numbers('records', pick(RECORDS)),
    combos(stats),
  );
  right.append(numbers('totals', pick(['rows', 'fullClears', 'spins'])), styleWins(styles));
  const { h, m } = hoursOf(stats.time);
  document.getElementById('stats-time').textContent = `${t('stats.time')} ${t(h ? 'time.hours' : 'time.minutes', { h, m })}`;
  document.getElementById('stats-list').replaceChildren(left, right);
}
