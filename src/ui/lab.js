import { BOSSES } from '../core/bosses.js';
import { MODULE_SLOTS } from '../core/config.js';
import { createStarterDeck } from '../core/deck.js';
import { ABILITIES, isHelper, MODULES } from '../core/effects.js';
import { createPiece, PIECE_COLORS, SHAPES } from '../core/pieces.js';
import { PRESETS, presetSetup } from '../core/presets.js';
import { bossName, t } from './i18n.js';
import { logText, readLog } from './log.js';
import { described } from './rich.js';
import { drawPiece } from './renderer.js';
import { createIcon } from './sprites.js';

// Testmenü für die Entwicklung, nur mit ?test in der Adresse: einzelne Runde mit freiem Deck.
const KEY = 'one-more-row.lab';
const $ = (id) => document.getElementById(id);

function load() {
  try {
    const { deck, modules, boss = null, level = 1 } = JSON.parse(localStorage.getItem(KEY));
    const valid = deck.length > 0 && deck.length <= createStarterDeck().length
      && deck.every((p) => p.shape in SHAPES && PIECE_COLORS.includes(p.color)
        && (p.ability === null || p.ability in ABILITIES))
      && modules.length <= MODULE_SLOTS && new Set(modules).size === modules.length
      && modules.every((id) => id in MODULES && !isHelper(id)) && (boss === null || boss in BOSSES) && [1, 2, 3].includes(level);
    if (valid) {
      return { deck: deck.map((p, i) => createPiece(`s${i + 1}`, p.shape, p)), modules, boss, level };
    }
  } catch { /* nichts oder Unlesbares gespeichert */ }
  return { ...presetSetup('starter'), boss: null, level: 1 };
}

let setup = load();
let selected = 0;

/** Deck, Module und Boss für createRound() */
export const labSetup = () => structuredClone(setup);

function button(label, pressed, onClick) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'btn';
  el.append(label);
  if (pressed !== null) el.setAttribute('aria-pressed', pressed);
  el.addEventListener('click', onClick);
  return el;
}

function change(next) {
  setup = { ...setup, ...next };
  selected = Math.min(selected, setup.deck.length - 1);
  try { localStorage.setItem(KEY, JSON.stringify(setup)); } catch { /* gilt nur bis zum Neuladen */ }
  drawLab();
}

const changePiece = (part) =>
  change({ deck: setup.deck.map((p, i) => (i === selected ? { ...p, ...part } : p)) });

/** Ersetzt den Inhalt und behält den Fokus auf der gleichen Taste. */
function fill(parent, children) {
  const index = [...parent.children].indexOf(document.activeElement);
  parent.replaceChildren(...children);
  parent.children[Math.min(index, parent.children.length - 1)]?.focus({ preventScroll: true });
}

function fillSelect(select, options, value) {
  select.replaceChildren(...options.map(([id, label]) => new Option(label, id, false, id === value)));
}

export function drawLab() {
  const runs = readLog();
  $('lab-log-title').textContent = t('labLog', { n: runs.length });
  $('lab-log').value = logText(runs);
  $('lab-log-copy').disabled = runs.length === 0;
  $('lab-log-copy').textContent = t('labCopy');

  const samePreset = (name) => JSON.stringify(presetSetup(name)) === JSON.stringify({ deck: setup.deck, modules: setup.modules });
  fill($('lab-presets'), Object.keys(PRESETS).map((name) =>
    button(t(`preset.${name}`), samePreset(name), () => change(presetSetup(name)))));

  $('lab-count').textContent = `(${setup.deck.length})`;
  fill($('lab-deck'), setup.deck.map((piece, i) => {
    const canvas = document.createElement('canvas');
    drawPiece(canvas, piece, 10);
    const el = button(canvas, i === selected, () => {
      selected = i;
      drawLab();
    });
    el.setAttribute('aria-label', `${i + 1}: ${piece.ability ? t(`ability.${piece.ability}`) : t('labNone')}`);
    return el;
  }));

  const piece = setup.deck[selected];
  fillSelect($('lab-boss'), [['', t('labNoBoss')], ...Object.keys(BOSSES).flatMap((id) => [1, 2, 3].map((level) => [`${id}-${level}`, bossName(id, level)]))], setup.boss ? `${setup.boss}-${setup.level}` : '');
  fillSelect($('lab-shape'), Object.keys(SHAPES).map((id) => [id, t(`shape.${id}`)]), piece.shape);
  fillSelect($('lab-ability'), [['', t('labNone')], ...Object.keys(ABILITIES).map((id) => [id, t(`ability.${id}`)])], piece.ability ?? '');
  fillSelect($('lab-color'), PIECE_COLORS.map((id) => [id, t(`color.${id}`)]), piece.color);
  $('lab-text').replaceChildren(...(piece.ability ? described(t(`ability.${piece.ability}.text`)) : []));
  $('lab-remove').disabled = setup.deck.length === 1;

  fill($('lab-modules'), Object.keys(MODULES).filter((id) => !isHelper(id)).map((id) => {
    const place = setup.modules.indexOf(id);
    const el = button('', place !== -1, () => change({
      modules: place === -1 ? [...setup.modules, id] : setup.modules.filter((m) => m !== id),
    }));
    const name = document.createElement('b');
    name.textContent = t(`module.${id}`);
    const text = document.createElement('span');
    text.append(...described(t(`module.${id}.text`)));
    const slot = document.createElement('i');
    slot.textContent = place === -1 ? '' : place + 1;
    el.append(createIcon('module', id, 24), name, slot, text);
    el.disabled = place === -1 && setup.modules.length >= MODULE_SLOTS;
    return el;
  }));
}

$('lab-boss').addEventListener('change', (e) => {
  const [boss, level] = e.target.value.split('-');
  change({ boss: boss || null, level: Number(level ?? 1) });
});
$('lab-shape').addEventListener('change', (e) => changePiece({ shape: e.target.value }));
$('lab-log-copy').addEventListener('click', async () => {
  $('lab-log').select();
  try {
    await navigator.clipboard.writeText($('lab-log').value);
    $('lab-log-copy').textContent = t('labCopied');
  } catch {
    // ohne https (Handy im WLAN) gibt es keine Zwischenablage: Text bleibt markiert
    $('lab-log-copy').textContent = t('labCopyManual');
  }
});
$('lab-ability').addEventListener('change', (e) => changePiece({ ability: e.target.value || null }));
$('lab-color').addEventListener('change', (e) => changePiece({ color: e.target.value }));
$('lab-remove').addEventListener('click', () => change({ deck: setup.deck.filter((_, i) => i !== selected) }));
