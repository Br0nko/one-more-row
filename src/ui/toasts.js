import { AWARDS } from './awards.js';
import { unlockedBy } from './collection.js';
import { t } from './i18n.js';
import { rankTag } from './rich.js';
import { sound } from './sound.js';
import { createAward } from './sprites.js';

// Kleine Pop-ups zwischen den Runden: Erfolge in Gold, neue Inhalte in Grün, eins nach dem anderen.
// Sie halten nichts auf. Ein Tipp holt das nächste, auf dem Feld warten sie bis nach der Runde.
const START = 450; // ms, damit erst das Fenster der Runde steht
const AWARD_TIME = 3000;
const UNLOCK_TIME = 2600;
const ITEM_TIME = 250; // mehr Zeit je neuem Inhalt
const LEAVE_TIME = 140;

const box = document.getElementById('toasts');
let queue = []; // { kind: 'award' | 'unlock', id }, bei unlock ist id die Aufgabe
let count = 0; // schon gezeigte der laufenden Reihe
let timer = 0;
let open = false;

function make(tag, className = '', ...content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...content);
  return node;
}

const headOf = (label, extra) => {
  const total = count + queue.length;
  return make('header', '', make('b', '', label), extra, ...(total > 1 ? [make('small', '', `${count}/${total}`)] : []));
};

function awardToast(id) {
  return make('div', 'toast toast-award', createAward(id, 56), make('div', '',
    headOf(t('awardNew'), rankTag(AWARDS[id].tier)), make('strong', '', t(`award.${id}`)), make('p', '', t(`award.${id}.text`))));
}

function unlockToast(task) {
  const items = unlockedBy(task);
  const icons = make('div', 'toast-icons', ...items.map(({ icon }, i) => {
    icon.style.setProperty('--i', i);
    return icon;
  }));
  return make('div', 'toast toast-unlock', headOf(t('unlocked'), make('span', '', t('fromNextRun'))), icons, make('p', '', items.map(({ name }) => name).join(', ')));
}

function next() {
  clearTimeout(timer);
  if (queue.length === 0) {
    box.firstChild?.classList.add('leaving');
    timer = setTimeout(hide, LEAVE_TIME);
    return;
  }
  const { kind, id } = queue.shift();
  count += 1;
  const isAward = kind === 'award';
  box.replaceChildren(isAward ? awardToast(id) : unlockToast(id));
  if (isAward) sound.award();
  else sound.unlock();
  timer = setTimeout(next, isAward ? AWARD_TIME : UNLOCK_TIME + unlockedBy(id).length * ITEM_TIME);
}

function hide() {
  clearTimeout(timer);
  box.replaceChildren();
  open = false;
  count = 0;
}

/** Erfolge kommen zuerst. */
export function addToasts(kind, ids) {
  queue.push(...ids.map((id) => ({ kind, id })));
  queue.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'award' ? -1 : 1));
}

/** Bei jedem Wechsel des Bildschirms: allowed heißt, dass hier Pop-ups erscheinen dürfen. */
export function playToasts(allowed) {
  if (!allowed) hide();
  else if (!open && queue.length > 0) {
    open = true;
    timer = setTimeout(next, START);
  }
}

export function clearToasts() {
  queue = [];
  hide();
}

box.addEventListener('click', next);
