import { MODES } from '../core/run.js';
import { taskFor } from '../core/unlocks.js';
import { t } from './i18n.js';
import { choose, EXTRAS, progress, runOptions } from './progress.js';
import { createSign } from './sprites.js';

// Menü „Neuer Run“: oben die Spielarten (genau eine), darunter Zusätze (an oder aus).
// Neue Spielarten und Zusätze erscheinen von selbst. Das Fenster bleibt gleich groß, nur die Liste scrollt.
const $ = (id) => document.getElementById(id);
const SECTIONS = {
  modes: { ids: Object.keys(MODES), isOn: (id) => runOptions().mode === id, pick: (id) => choose({ mode: id }) },
  extras: { ids: EXTRAS, isOn: (id) => runOptions()[id], pick: (id) => choose({ [id]: !progress[id] }) },
};

/** Offene Aufgabe eines Eintrags, null wenn er frei ist. */
function openTask(id) {
  const task = taskFor('modes', id);
  return task === null || progress.done.includes(task) ? null : task;
}

function make(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

function mark() {
  for (const node of $('newrun-list').querySelectorAll('.choice')) {
    node.setAttribute('aria-pressed', SECTIONS[node.dataset.kind].isOn(node.dataset.id));
  }
}

function choice(kind, id) {
  const task = openTask(id);
  const node = make('button', task ? 'btn choice locked' : 'btn choice');
  node.type = 'button';
  node.dataset.kind = kind;
  node.dataset.id = id;
  node.append(createSign(id, 24, 'yellow'), make('b', '', t(`mode.${id}`)), make('small', '', t(task ? `task.${task}` : `mode.${id}.text`)));
  // Gesperrtes bleibt anspringbar, damit man in der Liste bis dorthin kommt
  if (task) node.setAttribute('aria-disabled', 'true');
  else {
    node.addEventListener('click', () => {
      SECTIONS[kind].pick(id);
      mark();
    });
  }
  return node;
}

function section(kind) {
  const node = make('div', 'choice-group');
  node.append(make('h3', '', t(`newRun.${kind}`)), ...SECTIONS[kind].ids.map((id) => choice(kind, id)));
  return node;
}

/** Blendet die Liste unten aus, solange dort noch etwas folgt. */
function markMore() {
  const list = $('newrun-list');
  list.classList.toggle('more', list.scrollHeight - list.scrollTop - list.clientHeight > 2);
}
$('newrun-list').addEventListener('scroll', markMore, { passive: true });
window.addEventListener('resize', markMore);

/** discards: Der Start würde einen laufenden Run verwerfen. */
export function drawNewRun(discards) {
  $('newrun-warning').hidden = !discards;
  $('newrun-list').replaceChildren(...Object.keys(SECTIONS).map(section));
  mark();
  $('newrun-list').scrollTop = 0;
  $('newrun-list').querySelector('[data-kind="modes"][aria-pressed="true"]').scrollIntoView({ block: 'nearest' });
  markMore();
}
