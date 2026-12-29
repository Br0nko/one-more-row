import { PLAYSTYLES } from '../core/effects.js';
import { t } from './i18n.js';
import { getStats } from './stats.js';

// Fenster „Statistik“ aus dem Hauptmenü. Gezählt wird in stats.js.
const STATS = ['wins', 'furthest', 'bestClear', 'bestRound', 'bestCombo', 'rows', 'fullClears', 'spins'];

function make(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

/** Bestwerte und Zähler über alle Runs. */
function statsTable() {
  const stats = getStats();
  const list = make('dl', 'summary stats-table');
  list.append(...STATS.map((id) => {
    const row = make('div');
    row.append(make('dt', '', t(`stats.${id}`)), make('dd', '', id === 'wins' ? `${stats.wins}/${stats.runs}` : stats[id]));
    return row;
  }));
  return list;
}

function styleWins() {
  const { styles } = getStats();
  const box = make('div', 'style-wins');
  const list = make('ul');
  list.append(...PLAYSTYLES.filter((id) => id !== 'generic').map((id) => {
    const item = make('li', styles[id] ? '' : 'none', t(`style.${id}`));
    item.append(make('b', '', styles[id] ?? 0));
    return item;
  }));
  box.append(make('h3', '', t('stats.styles')), list);
  return box;
}

export function drawStats() {
  document.getElementById('stats-list').replaceChildren(statsTable(), styleWins());
}
