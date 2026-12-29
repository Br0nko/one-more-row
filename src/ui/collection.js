import { BOSSES } from '../core/bosses.js';
import { ABILITIES, isHelper, MODULES } from '../core/effects.js';
import { createPiece, shapeCells, SHAPES } from '../core/pieces.js';
import { taskFor, TASKS } from '../core/unlocks.js';
import { playDemo, stopDemo } from './demo-view.js';
import { t } from './i18n.js';
import { progress } from './progress.js';
import { abilityTag, moduleTags, rich, shapeTag, styleTags } from './rich.js';
import { drawPiece } from './renderer.js';
import { createGhost, createIcon } from './sprites.js';

// Sammlung: je Kategorie ein Raster, darunter die Beschreibung des gewählten Eintrags.
// Gesperrtes nennt seine Aufgabe. Neue Inhalte erscheinen über GROUPS von selbst.
// Das Fenster ist immer gleich groß, nur das Raster scrollt. Daneben oder darunter läuft das Beispiel.
// still: Standbild statt Beispiel; wide: höheres Feld (Bosse)
// tasks: Art in TASKS, wenn sie anders heißt als die Kategorie
const $ = (id) => document.getElementById(id);

function shapeIcon(shape, cell = 8) {
  const canvas = document.createElement('canvas');
  drawPiece(canvas, createPiece('x', shape), cell);
  return canvas;
}

const text = (prefix) => (id) => t(`${prefix}.${id}.text`);
const moduleGroup = { tasks: 'modules', icon: (id) => createIcon('module', id, 32), name: 'module', text: text('module') };
const GROUPS = {
  abilities: { ids: Object.keys(ABILITIES), icon: (id) => createIcon('ability', id, 32), name: 'ability', text: text('ability') },
  modules: { ids: Object.keys(MODULES).filter((id) => !isHelper(id)), ...moduleGroup },
  helpers: { ids: Object.keys(MODULES).filter(isHelper), ...moduleGroup },
  shapes: { ids: Object.keys(SHAPES), icon: (id) => shapeIcon(id), still: (id) => shapeIcon(id, 32), name: 'shape', text: (id) => t('blocks', { n: shapeCells(id).length }) },
  bosses: { ids: Object.keys(BOSSES), icon: (id) => createGhost(id, 36), name: 'boss', text: (id) => t(`boss.${id}.more`).replace(/\b(I+) /g, '$1\u00a0'), wide: true },
};
// Spielarten stehen im Menü „Neuer Run“, gemeldet werden sie wie alles andere
const NEWS = { ...GROUPS, modes: { ids: Object.values(TASKS).flatMap((task) => task.modes ?? []), name: 'mode' } };

let shown = 'abilities'; // gewählte Kategorie
const picked = {}; // je Kategorie der gewählte Eintrag, sonst der erste

/** Offene Aufgabe eines Eintrags, null wenn er frei ist. */
function openTask(kind, id) {
  const task = taskFor(GROUPS[kind].tasks ?? kind, id);
  return task === null || progress.done.includes(task) ? null : task;
}

function drawDetail() {
  const id = picked[shown];
  const group = GROUPS[shown];
  const task = openTask(shown, id);
  for (const tile of $('collection-list').querySelectorAll('.tile')) tile.setAttribute('aria-pressed', tile.dataset.id === id);
  const still = task ? '?' : group.still?.(id);
  $('collection-still').hidden = !still;
  $('collection-still').replaceChildren(still ?? '');
  if (!still) playDemo(id, (stage) => $('collection-demo').append(stage));
  else {
    stopDemo();
    $('demo').hidden = true;
  }
  const name = document.createElement('b');
  const label = { abilities: abilityTag, shapes: shapeTag }[shown]?.(id) ?? t(`${group.name}.${id}`);
  name.append(label, ...(group.name === 'module' ? moduleTags(id) : []), ...(shown === 'abilities' ? styleTags(id) : []));
  const line = document.createElement('p');
  line.append(...(task ? [t(`task.${task}`)] : rich(group.text(id))));
  $('collection-detail').className = task ? 'collection-detail locked' : 'collection-detail';
  $('collection-detail').replaceChildren(name, line);
}

function tile(id) {
  const group = GROUPS[shown];
  const node = document.createElement('button');
  const name = document.createElement('span');
  const locked = openTask(shown, id) !== null;
  node.type = 'button';
  node.className = locked ? 'btn tile locked' : 'btn tile';
  node.dataset.id = id;
  name.textContent = t(`${group.name}.${id}`);
  node.setAttribute('aria-label', name.textContent + (locked ? `, ${t('locked')}` : ''));
  node.append(group.icon(id), name);
  node.addEventListener('click', () => {
    picked[shown] = id;
    drawDetail();
  });
  return node;
}

function tab(kind) {
  const { ids } = GROUPS[kind];
  const node = document.createElement('button');
  const count = document.createElement('small');
  node.type = 'button';
  node.className = 'btn';
  node.setAttribute('aria-pressed', kind === shown);
  count.textContent = `${ids.filter((id) => !openTask(kind, id)).length}/${ids.length}`;
  node.append(t(`group.${kind}`), count);
  node.addEventListener('click', () => {
    shown = kind;
    drawCollection();
    $('collection').scrollTop = 0;
    $('collection-tabs').children[Object.keys(GROUPS).indexOf(kind)].focus({ preventScroll: true });
  });
  return node;
}

/** Blendet das Raster unten aus, solange dort noch Einträge folgen. */
function markMore() {
  const list = $('collection-list');
  list.classList.toggle('more', list.scrollHeight - list.scrollTop - list.clientHeight > 2);
}
$('collection-list').addEventListener('scroll', markMore, { passive: true });
window.addEventListener('resize', markMore);

export function drawCollection() {
  const { ids } = GROUPS[shown];
  picked[shown] ??= ids[0];
  $('collection-count').textContent = t('tasksDone', { n: progress.done.length, total: Object.keys(TASKS).length });
  $('collection-tabs').replaceChildren(...Object.keys(GROUPS).map(tab));
  $('collection').dataset.kind = shown;
  $('collection').dataset.demo = GROUPS[shown].wide ? 'wide' : 'side';
  $('collection-list').replaceChildren(...ids.map(tile));
  drawDetail();
  $('collection-list').querySelector('[aria-pressed="true"]').scrollIntoView({ block: 'nearest' });
  markMore();
}

/** „Freigeschaltet: Sand, Nachbeben“ für die übergebenen Aufgaben. */
export const unlockedNames = (tasks) => tasks.flatMap((task) => Object.entries(NEWS)
  .flatMap(([kind, { name, ids, tasks: source = kind }]) => (TASKS[task][source] ?? []).filter((id) => ids.includes(id)).map((id) => t(`${name}.${id}`))));
