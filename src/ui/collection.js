import { BOSSES } from '../core/bosses.js';
import { ABILITIES, isHelper, MODULES, PLAYSTYLES, tierOf } from '../core/effects.js';
import { createPiece, RARITY, rarityOf, shapeCells, SHAPES } from '../core/pieces.js';
import { MIN_DECK, PRICES } from '../core/shop.js';
import { taskFor, TASKS } from '../core/unlocks.js';
import { awardProgress, AWARDS, hasAward } from './awards.js';
import { playDemo, stopDemo } from './demo-view.js';
import { CARD_IDS } from './helper-demo.js';
import { t } from './i18n.js';
import { progress } from './progress.js';
import { abilityTag, moduleTags, described, priceTag, rich, shapeTag, styleTags, tierTag } from './rich.js';
import { drawPiece } from './renderer.js';
import { sound } from './sound.js';
import { createAward, createGhost, createIcon, createSign } from './sprites.js';
import { explain } from './terms.js';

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
const moduleGroup = { tasks: 'modules', icon: (id) => createIcon('module', id, 32), name: 'module', text: text('module'), tier: tierOf };
/** Wirkung und Preis der Shopkarten, die einen Stein im Deck verändern. */
const cardText = (id) => t(`howto.shop.${id}`) + (id === 'remove' ? `, ${t('card.remove.more', { min: MIN_DECK })}` : '');
const cardPrice = (id) => t(`card.${id}`, { price: PRICES[id] ?? Math.min(...Object.values(PRICES.abilities)) + PRICES.giveAbility });
const cardTier = (id) => (id === 'copy' ? 'veryRare' : 'common');
const TIERS = ['common', ...Object.keys(RARITY)];
/** Von Normal bis Rarität, innerhalb einer Stufe in der bisherigen Reihenfolge. */
const byTier = (ids, tier) => [...ids].sort((a, b) => TIERS.indexOf(tier(a)) - TIERS.indexOf(tier(b)));

/** Statt eines Beispiels: das Symbol groß, bei Zählern mit Stand und Balken. */
function awardStill(id) {
  const box = document.createElement('div');
  const progress = awardProgress(id);
  box.className = 'award-still';
  box.append(createAward(id, 112));
  if (progress) {
    const label = document.createElement('b');
    const bar = document.createElement('i');
    label.textContent = `${progress.value}/${progress.goal}`;
    bar.style.setProperty('--part', `${(100 * progress.value) / progress.goal}%`);
    box.append(label, bar);
  }
  return box;
}

/** Die drei Stufen eines Bosses nebeneinander. */
function bossLevels(id) {
  const box = document.createElement('div');
  box.className = 'boss-levels';
  box.append(...t(`boss.${id}.levels`).split('|').map((value, i) => {
    const cell = document.createElement('span');
    const level = document.createElement('b');
    level.textContent = 'I'.repeat(i + 1);
    cell.append(level, value);
    return cell;
  }));
  return box;
}

// goals: Einträge sind Ziele, die man immer sieht, statt Inhalte, die eine Aufgabe freischaltet
const GROUPS = {
  abilities: { ids: byTier(Object.keys(ABILITIES), tierOf), icon: (id) => createIcon('ability', id, 32), name: 'ability', text: text('ability'), tier: tierOf },
  modules: { ids: PLAYSTYLES.flatMap((style) => byTier(Object.keys(MODULES).filter((id) => MODULES[id].style === style), tierOf)), ...moduleGroup },
  helpers: { ids: byTier(Object.keys(MODULES).filter(isHelper), tierOf), ...moduleGroup },
  shapes: { ids: Object.keys(SHAPES), icon: (id) => shapeIcon(id), still: (id) => shapeIcon(id, 32), name: 'shape', text: (id) => t('blocks', { n: shapeCells(id).length }), tier: rarityOf },
  cards: { ids: byTier(CARD_IDS, cardTier), icon: (id) => createIcon('shop', id, 32), name: 'shop', text: cardText, rank: cardTier, tags: (id) => [...(id === 'copy' ? [tierTag('veryRare')] : []), priceTag(cardPrice(id))] },
  bosses: { ids: Object.keys(BOSSES), icon: (id) => createGhost(id, 36), name: 'boss', text: (id) => t(`boss.${id}.more`), extra: bossLevels, wide: true },
  awards: { ids: byTier(Object.keys(AWARDS), (id) => AWARDS[id].tier), icon: (id) => createAward(id, 28), still: awardStill, name: 'award', text: text('award'), tier: (id) => AWARDS[id].tier, goals: true },
};
// Spielarten stehen im Menü „Neuer Run“, gemeldet werden sie wie alles andere
const NEWS = { ...GROUPS, modes: { ids: Object.values(TASKS).flatMap((task) => task.modes ?? []), name: 'mode', icon: (id) => createSign(id, 32) } };

/** Farbe der Kachel und der Beschreibung, wie im Shop. */
const rankOf = ({ rank, tier }, id) => (rank ?? tier)?.(id) ?? 'common';

let shown = 'abilities'; // gewählte Kategorie
const picked = {}; // je Kategorie der gewählte Eintrag, sonst der erste

/** Offene Aufgabe eines Eintrags, null wenn er frei ist. */
function openTask(kind, id) {
  const task = taskFor(GROUPS[kind].tasks ?? kind, id);
  return task === null || progress.done.includes(task) ? null : task;
}

/** Noch gesperrt oder noch nicht geschafft? */
const isClosed = (kind, id) => (GROUPS[kind].goals ? !hasAward(id) : openTask(kind, id) !== null);

/** Macht die Tags zu Knöpfen, die ihre Bedeutung zeigen. */
function linkTags(root) {
  for (const node of root.querySelectorAll('[data-about]')) {
    const link = document.createElement('button');
    link.type = 'button';
    link.className = 'tag-link';
    node.replaceWith(link);
    link.append(node);
    link.addEventListener('click', () => {
      const word = node.cloneNode(true);
      $('term-name').replaceChildren(word);
      $('term-text').replaceChildren(...rich(explain(node.dataset.about)));
      $('term').showModal();
      sound.tap();
    });
  }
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
  if (label.dataset) delete label.dataset.about; // der Eintrag selbst, erklärt steht er darunter
  const tags = group.tags?.(id) ?? (group.tier ? [tierTag(group.tier(id), group.goals ? 'award' : 'rank')] : []);
  name.append(label, ...(group.name === 'module' ? moduleTags(id) : []), ...(shown === 'abilities' ? styleTags(id) : []), ...tags.flatMap((node) => [' ', node]));
  const line = document.createElement('p');
  line.append(...(task ? [t(`task.${task}`)] : [...(['module', 'ability'].includes(group.name) ? described : rich)(group.text(id))]));
  $('collection-detail').className = isClosed(shown, id) ? 'collection-detail locked' : 'collection-detail';
  $('collection-detail').dataset.rank = task ? 'common' : rankOf(group, id);
  $('collection-detail').replaceChildren(name, line, ...(!task && group.extra ? [group.extra(id)] : []));
  linkTags($('collection-detail'));
}

function tile(id, i) {
  const group = GROUPS[shown];
  const node = document.createElement('button');
  const name = document.createElement('span');
  const locked = isClosed(shown, id);
  node.type = 'button';
  node.className = locked ? 'btn tile locked' : 'btn tile';
  node.dataset.id = id;
  node.dataset.rank = rankOf(group, id);
  node.style.setProperty('--i', i % 12);
  name.textContent = t(`${group.name}.${id}`);
  node.setAttribute('aria-label', name.textContent + (locked ? `, ${t(group.goals ? 'awardOpen' : 'locked')}` : ''));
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
  count.textContent = `${ids.filter((id) => !isClosed(kind, id)).length}/${ids.length}`;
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
  $('collection-tabs').replaceChildren(...Object.keys(GROUPS).map(tab));
  $('collection').dataset.kind = shown;
  $('collection').dataset.demo = GROUPS[shown].wide ? 'wide' : 'side';
  $('collection-list').replaceChildren(...ids.map(tile));
  drawDetail();
  $('collection-list').querySelector('[aria-pressed="true"]').scrollIntoView({ block: 'nearest' });
  markMore();
}

/** Was eine Aufgabe freigibt, mit Symbol und Namen, für die Meldung nach der Runde. */
export const unlockedBy = (task) => Object.entries(NEWS)
  .flatMap(([kind, { name, ids, icon, tasks: source = kind }]) => (TASKS[task][source] ?? []).filter((id) => ids.includes(id)).map((id) => ({ icon: icon(id), name: t(`${name}.${id}`) })));
