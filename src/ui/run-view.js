import { LOOT, REWARDS, rerollPrice, roundInfo, stagesOf } from '../core/run.js';
import { slotsOf, slotted, tierOf } from '../core/effects.js';
import { offerTier, pieceTier, priceOf } from '../core/shop.js';
import { stonesLeft } from '../core/game.js';
import { STEP } from './backdrop.js';
import { bossName, shortText, t } from './i18n.js';
import { drawPiece, prepare } from './renderer.js';
import { described, rankTag, rich } from './rich.js';
import { rarityFrames, runFrames, shopFrames, STATIONS, TIER_ITEMS } from './run-demo.js';
import { settings } from './settings.js';
import { createGhost, createIcon, createSign } from './sprites.js';

// Zeichnet die Abläufe aus run-demo.js auf die Bühne von „So geht's“.
const $ = (id) => document.getElementById(id);
const FRAMES = { run: runFrames, shop: shopFrames, rarity: rarityFrames };
export const hasShow = (id) => id in FRAMES;

let timer = 0;
let ticker = 0;

export function stopShow() {
  clearTimeout(timer);
  clearInterval(ticker);
}

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function stone(piece) {
  const canvas = document.createElement('canvas');
  drawPiece(canvas, piece, 8);
  return canvas;
}

/** Bild auf einer kleinen Karte: Stein, Modul, Farbe, Fähigkeit oder das Zeichen der Art. */
function picture({ kind, ...item }) {
  if (kind === 'stone') return stone(item);
  if (kind === 'module') return createIcon('module', item.id, 24);
  if (kind === 'ability') return createIcon('ability', item.ability, 24);
  if (kind === 'color') {
    const swatch = el('i', 'swatch');
    swatch.style.background = `var(--c-${item.color})`;
    return swatch;
  }
  return createIcon('shop', kind, 24);
}

const line = (label, value) => el('p', '', el('span', '', label), el('b', '', value));

function drawMap({ run }) {
  const rounds = stagesOf(run)[run.stage].map((_, i) => {
    const { target, boss, level } = roundInfo(run, i);
    return el('p', boss ? 'boss' : '', ...(boss ? [createGhost(boss, 24)] : []),
      el('span', '', boss ? bossName(boss, level) : t('round', { n: i + 1 })), el('b', '', target));
  });
  return el('div', 'show-list', el('h3', '', t('stageOf', { n: run.stage + 1, total: stagesOf(run).length })), ...rounds);
}

function drawCoins({ run }) {
  const { reward } = run;
  return el('div', 'show-list',
    el('h3', '', t(roundInfo(run).boss ? 'coinsBoss' : 'won')),
    line(t(roundInfo(run).boss ? 'coinsBoss' : 'coinsWin'), `+${reward.win} ●`),
    line(t('coinsStones'), `+${reward.stones} ●`),
    line(t('coinsTotal'), `${run.coins} ●`));
}

/** Das Detailfenster eines Moduls im Kleinen. */
function drawDetail({ id }) {
  const node = el('div', 'show-detail', createIcon('module', id, 32), el('b', '', t(`module.${id}`)), el('p', '', ...described(shortText('module', id))));
  node.dataset.rank = tierOf(id);
  return node;
}

function drawLoot({ run, pick, look, details }) {
  const ranks = { module: tierOf(run.loot.module), stone: pieceTier(run.loot.stone) };
  const pictures = { coins: el('i', 'coin', '●'), module: createIcon('module', run.loot.module, 32), stone: stone(run.loot.stone) };
  const names = { coins: `+${REWARDS.loot} ●`, module: t('loot.module'), stone: t('shop.stone') };
  const cards = el('div', 'show-loot', ...LOOT.map((choice, i) => {
    const card = el('div', `show-card${i === look ? ' look' : ''}${i === pick || run.loot.taken?.includes(choice) ? ' pick' : ''}`, pictures[choice], el('span', '', names[choice]), el('b', '', t('take')));
    if (ranks[choice]) card.dataset.rank = ranks[choice];
    return card;
  }));
  if (!details) return cards;
  return el('div', 'show-shop', cards, look === undefined ? el('div', 'show-detail empty') : drawDetail({ id: run.loot.module }));
}

const drawCards = (run, { pick, look, blocked, marks = [], ranked }) => run.shop.offers.map((item, i) => {
  const card = el('div', `show-card${i === look ? ' look' : ''}${i === pick ? ' pick' : ''}${marks.includes(i) ? ' mark' : ''}${i === blocked ? ' blocked' : ''}${item.sold ? ' sold' : ''}`,
    createIcon('shop', item.kind, 16), el('div', 'show-picture', picture(item)), el('b', '', priceOf(run, item) ? `${priceOf(run, item)} ●` : t('free')));
  if (ranked) card.dataset.rank = offerTier(item);
  return card;
});

/** Shop eines Helfer-Beispiels, siehe helper-demo.js. */
export function drawHelper(id, { run, owned, slots, rolling, ...frame }) {
  if (run.loot) return drawLoot({ run, ...frame });
  const cost = rerollPrice(run);
  const icon = createIcon('module', id, 32);
  icon.classList.toggle('dim', !owned);
  const node = el('div', 'show-shop',
    el('div', 'show-head',
      icon,
      slots ? '' : el('span', `show-reroll${rolling ? ' pick' : ''}`, `${t('reroll')} · ${cost ? `${cost} ●` : t('free')}`),
      el('b', 'show-purse', `${run.coins} ●`)),
    el('div', 'show-cards', ...drawCards(run, frame)));
  if (slots) {
    const used = slotted(run.modules);
    node.append(el('div', 'show-slots', ...Array.from({ length: slotsOf(run.modules) }, (_, i) =>
      (used[i] ? createIcon('module', used[i], 32) : el('i')))));
  }
  return node;
}

const drawDeck = (deck, target, fresh) => el('div', 'show-deck', ...deck.map((piece, i) =>
  el('div', i === target ? 'pick' : i === fresh ? 'fresh' : '', stone(piece))));

/** Kauf einer Karte, die einen Stein im Deck verändert, siehe cardFrames(). */
export const drawCardShop = ({ run, target, fresh, ...frame }) => el('div', 'show-shop show-card-shop',
  el('div', 'show-cards', ...drawCards(run, frame)),
  el('div', 'show-head', el('span', '', t('shopDeck', { n: run.deck.length })), el('b', 'show-purse', `${run.coins} ●`)),
  drawDeck(run.deck, target, fresh));

function drawShop({ run, pick, look, target, fresh, rolling, deck }) {
  const cards = drawCards(run, { pick, look, ranked: true });
  const head = el('div', 'show-head',
    el('span', `show-reroll${rolling ? ' pick' : ''}`, t('reroll')),
    el('span', 'show-modules', ...run.modules.map((id) => createIcon('module', id, 24))),
    el('b', 'show-purse', `${run.coins} ●`));
  const node = el('div', 'show-shop', head, el('div', 'show-cards', ...cards));
  if (look !== undefined) node.append(drawDetail(run.shop.offers[look]));
  else if (deck) {
    node.append(el('small', '', t('shopDeck', { n: run.deck.length })), drawDeck(run.deck, target, fresh));
  }
  return node;
}

/** Alle vier Stufen untereinander, je mit drei Beispielen; tier hebt eine hervor. */
const drawRarity = ({ tier }) => el('div', 'show-ranks', ...Object.entries(TIER_ITEMS).map(([rank, items]) => {
  const row = el('div', tier && tier !== rank ? 'dim' : '', rankTag(rank), ...items.map((item) => el('div', 'show-rank', picture(item))));
  row.dataset.rank = rank;
  return row;
}));

/** Kleines Feld mit Punktestand daneben. Bleibt über die Bilder einer Runde stehen. */
function createBoard({ board }, paint) {
  const canvas = document.createElement('canvas');
  const ctx = prepare(canvas, board.state.config.cols * 16, board.state.board.length * 16, Math.max(1, Math.round(devicePixelRatio)));
  const score = el('b');
  const bar = el('i');
  const stones = el('b');
  const start = performance.now();
  let current = board;
  const redraw = () => paint(ctx, current, settings.bosses ? performance.now() - start : 1000);
  if (board.state.boss && settings.bosses) ticker = setInterval(redraw, STEP);
  const { target } = board.state.config;
  return {
    node: el('div', 'show-board', canvas, el('div', '',
      el('span', '', t('score')), score, el('div', 'show-bar', bar), el('span', '', `${t('target')} ${target}`),
      el('span', 'gap', t('stones')), stones)),
    update({ board: next }) {
      current = next;
      redraw();
      score.textContent = next.state.score;
      bar.style.width = `${Math.min(100, (next.state.score / target) * 100)}%`;
      stones.textContent = stonesLeft(next.state);
    },
  };
}

/** Leiste mit den Stationen einer Etappe; ein Tipp springt dorthin. */
function drawTrack(id, jump) {
  $('howto-track').hidden = id !== 'run';
  if (id !== 'run') return;
  const signs = { round1: '1', round2: '2', shop: '●', loot: createSign('loot') };
  const labels = { round1: t('round', { n: 1 }), round2: t('round', { n: 2 }), shop: t('shop'), boss: t('boss'), loot: t('howto.run.loot.name') };
  $('howto-track').replaceChildren(...STATIONS.map((name, i) => {
    const node = el('button', 'btn', name === 'boss' ? createGhost('toll', 24) : signs[name]);
    node.type = 'button';
    node.setAttribute('aria-label', labels[name]);
    node.addEventListener('click', () => jump(i));
    return node;
  }));
}

const VIEWS = { map: drawMap, coins: drawCoins, loot: drawLoot, shop: drawShop, rarity: drawRarity };

/** Spielt einen Ablauf in Schleife. values: Zahlen für die Texte, paint: zeichnet das kleine Feld */
export function playShow(id, values, paint) {
  stopShow();
  const frames = FRAMES[id]();
  let board = null;
  let text = null;
  const show = (i) => {
    clearTimeout(timer);
    const frame = frames[i];
    if (frame.view !== 'board') {
      clearInterval(ticker);
      board = null;
      $('howto-view').replaceChildren(VIEWS[frame.view](frame));
    } else {
      if (!board || frames[i - 1]?.station !== frame.station) {
        clearInterval(ticker);
        board = createBoard(frame, paint);
        $('howto-view').replaceChildren(board.node);
      }
      board.update(frame);
    }
    if (frame.text !== text) $('howto-card-text').replaceChildren(...rich(t(text = frame.text, values)));
    [...$('howto-track').children].forEach((node, n) => node.setAttribute('aria-pressed', n === frame.station));
    timer = setTimeout(show, frame.ms, (i + 1) % frames.length);
  };
  drawTrack(id, (station) => {
    board = null;
    show(frames.findIndex((frame) => frame.station === station));
  });
  show(0);
}
