import { isHelper, slotsOf, slotted, tierOf } from '../core/effects.js';
import {
  buyOffer, canSell, moveModule, reroll, rerollPrice, sellModule,
} from '../core/run.js';
import { blockedReason, needsPiece, offerTier, priceOf, PRICES } from '../core/shop.js';
import { deckStats } from './deck-stats.js';
import { t } from './i18n.js';
import { abilityTag, colorTag, moduleTags, pieceTags, rankTag, rich, shapeTag, styleTag, styleTags } from './rich.js';
import { drawPiece } from './renderer.js';
import { sound } from './sound.js';
import { createIcon } from './sprites.js';
import { restart } from './tally.js';

// Shop mit vier Karten und einem eigenen Fenster für Module und Deck.
// Enthält keine Regeln: Ob etwas geht, sagt blockedReason().
const $ = (id) => document.getElementById(id);
let picking = null; // Fenster: null = nur ansehen, sonst die Karte, für die ein Stein gewählt wird
let selected = null; // Platz im Deck
let view = 'modules'; // Reiter im Fenster: 'modules' | 'helpers' | 'deck' | 'stats'
let module = null; // gewähltes Modul
let drawn = null; // { deal, seed, coins, sold }: was zuletzt zu sehen war, damit sich nur Neues bewegt

/** Schließt das Fenster mit Modulen und Deck. Gibt an, ob es offen war. */
export function closeStock() {
  const { open } = $('stock');
  if (open) $('stock').close();
  return open;
}

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

/** key hält den Fokus, wenn der Shop neu gezeichnet wird. */
function button(key, label, onClick, { disabled = false, name = null, className = '' } = {}) {
  const node = el('button', `btn ${className}`, label);
  node.type = 'button';
  node.dataset.key = key;
  node.disabled = disabled;
  if (name) node.setAttribute('aria-label', name);
  node.addEventListener('click', onClick);
  return node;
}

function pieceCanvas(piece, size) {
  const canvas = document.createElement('canvas');
  drawPiece(canvas, piece, size);
  return canvas;
}

const pieceName = ({ shape, color, ability }) =>
  [t(`shape.${shape}`), t(`color.${color}`), ability && t(`ability.${ability}`)].filter(Boolean).join(' · ');

const price = (coins) => (coins === 0 ? t('free') : `${coins}\u00a0●`); // das Zeichen rutscht nie allein in die nächste Zeile

/** Was auf einer Karte steht: Bild, Titel und Beschreibung. */
function face(item) {
  const { kind } = item;
  if (kind === 'module') {
    return { picture: createIcon('module', item.id, 32), title: [t(`module.${item.id}`), ...moduleTags(item.id)], text: t(`module.${item.id}.text`), name: t(`module.${item.id}`) };
  }
  if (kind === 'stone') {
    return {
      picture: pieceCanvas(item, 12), title: [pieceTags(item, true)], name: pieceName(item),
      text: t(item.ability ? `ability.${item.ability}.text` : 'noAbility'),
    };
  }
  if (kind === 'ability') {
    return { picture: createIcon('ability', item.ability, 32), title: [abilityTag(item.ability), ...styleTags(item.ability)], text: t(`ability.${item.ability}.text`), name: t(`ability.${item.ability}`) };
  }
  if (kind === 'color') {
    const name = t(`color.${item.color}`);
    return { picture: pieceCanvas({ shape: 'splinter', color: item.color, ability: null }, 32), title: [colorTag(item.color)], text: t('colorText'), name };
  }
  const title = t(`${kind}Title`); // remove, copy
  return { picture: createIcon('shop', kind, 32), title: [title], text: t(`${kind}Text`), name: title };
}

/** run: Zustand, change(run): neuen Zustand übernehmen und neu zeichnen lassen */
export function drawShop(run, change) {
  const { shop } = run;
  const active = document.activeElement;
  const focused = $('shop').contains(active) ? active.dataset.key : null;
  const act = (next, done = sound.buy) => {
    if (next === run) {
      sound.reject();
      return;
    }
    done();
    change(next);
  };
  const openStock = (index) => {
    picking = index;
    selected = null;
    view = run.modules.length ? 'modules' : 'deck';
    drawStock(run, act);
    $('stock').showModal();
    $('stock-list').scrollTop = 0;
    // zum Wählen gleich ins Deck, sonst bleibt der Fokus auf „Zurück“
    if (index !== null) $('stock-list').querySelector('button:enabled')?.focus({ preventScroll: true });
  };

  const deal = [run.seed, run.stage, run.round, shop.rerolls].join();
  const fresh = drawn?.deal !== deal;
  const known = fresh ? [] : drawn.sold;
  if (drawn?.seed === run.seed && drawn.coins !== run.coins) restart($('shop-coins'), 'bump');
  else $('shop-coins').classList.remove('bump'); // sonst liefe es beim Wiederkommen erneut
  drawn = { deal, seed: run.seed, coins: run.coins, sold: shop.offers.map(({ sold }) => Boolean(sold)) };
  $('shop-offers').classList.toggle('deal', fresh);

  $('shop-coins').textContent = run.coins;
  $('shop-offers').replaceChildren(...shop.offers.map((item, i) => {
    const { picture, title, text, name } = face(item);
    const reason = blockedReason(run, item);
    const rank = offerTier(item);
    const label = item.kind === 'module' ? t(isHelper(item.id) ? 'shop.helper' : 'shop.module') : item.kind === 'stone' ? t('stone') : null;
    const kind = el('span', 'kind', createIcon('shop', item.kind, 16),
      label ? el('span', '', `${label} · `, rankTag(rank)) : el('span', rank ? 'rank' : '', t(`shop.${item.kind}`)));
    // Karten für einen Stein im Deck öffnen erst die Auswahl, bezahlt wird dort
    const buy = () => (needsPiece(item) ? openStock(i) : act(buyOffer(run, i)));
    const card = el(
      'li', `offer${item.sold ? ' sold' : ''}${item.sold && known[i] === false ? ' bought' : ''}`, kind, el('div', 'picture', picture), el('b', '', ...title), el('p', item.kind === 'stone' && !item.ability ? 'plain' : '', ...rich(text)),
      button(`offer${i}`, item.sold ? t('sold') : price(priceOf(run, item)), buy, {
        disabled: reason !== null, className: 'price', name: `${t(`shop.${item.kind}`)}: ${name}, ${priceOf(run, item)} ${t('coins')}`,
      }),
    );
    if (rank) card.dataset.rank = rank;
    card.style.setProperty('--i', i);
    if (reason && reason !== 'sold') card.append(el('small', '', t(`reason.${reason}`)));
    return card;
  }));

  const cost = rerollPrice(run);
  $('shop-reroll').replaceChildren(button('reroll', `${t('reroll')} ${cost ? price(cost) : t('free')}`, () => act(reroll(run), sound.reroll), {
    disabled: run.coins < cost, name: `${t('reroll')}, ${cost} ${t('coins')}`,
  }));
  $('stock-open').textContent = `${t('stock')} ${slotted(run.modules).length}/${slotsOf(run.modules)}`;
  $('stock-open').onclick = () => openStock(null);

  if ($('stock').open) drawStock(run, act);
  if (focused) $('shop').querySelector(`[data-key="${focused}"]`)?.focus({ preventScroll: true });
}

/** Inhalt der Reiter; wertende Module und Helfer getrennt, weil nur die einen sortiert werden. */
const stockTabs = (run) => {
  const modules = slotted(run.modules);
  const helpers = run.modules.filter(isHelper);
  return {
    modules: { ids: modules, label: t('group.modules'), count: `${modules.length}/${slotsOf(run.modules)}` },
    helpers: { ids: helpers, label: t('group.helpers'), count: helpers.length },
    deck: { label: t('deck'), count: run.deck.length },
    stats: { label: t('stockStats') },
  };
};

function drawStock(run, act) {
  const item = run.shop.offers[picking] ?? null;
  const tabs = stockTabs(run);
  if (item) view = 'deck';
  else if (view === 'helpers' && !tabs.helpers.ids.length) view = 'modules';
  if (selected >= run.deck.length) selected = null;
  $('stock-title').textContent = t(item ? `shop.${item.kind}` : 'stock');
  $('stock-coins').textContent = run.coins;

  $('stock').classList.toggle('picking', item !== null);
  $('stock').classList.toggle('counting', view === 'stats');
  $('stock-piece').hidden = view === 'stats';
  $('stock-tabs').hidden = item !== null;
  $('stock-tabs').replaceChildren(...Object.entries(tabs).map(([id, { label, count, ids }]) => {
    const node = button(`tab-${id}`, label, () => {
      view = id;
      drawStock(run, act);
      $('stock-list').scrollTop = 0;
      focusStock(`tab-${id}`);
    }, { disabled: id === 'helpers' && !ids.length });
    if (count !== undefined) node.append(el('small', '', String(count)));
    node.setAttribute('aria-pressed', id === view);
    return node;
  }));

  const list = $('stock-list');
  const { scrollTop } = list; // bleibt beim Auswählen, Sortieren und Verkaufen stehen
  list.className = { deck: 'lab-deck', stats: 'deck-stats' }[view] ?? 'collection-list';
  if (view === 'deck') drawDeck(run, act, item);
  else if (view === 'stats') drawStats(run);
  else drawModules(run, act, tabs[view].ids);
  list.scrollTop = scrollTop;

  $('stock-close').textContent = t(item ? 'cancel' : 'back');
  $('stock-close').onclick = closeStock;
  const apply = $('stock-apply');
  apply.hidden = !item;
  if (!item) return;
  const piece = run.deck[selected] ?? null;
  apply.textContent = `${t(`apply.${item.kind}`)} ${price(priceOf(run, item))}`;
  apply.disabled = !piece || blockedReason(run, item, piece) !== null;
  apply.onclick = () => {
    const next = buyOffer(run, picking, selected);
    if (next !== run) closeStock();
    act(next);
  };
}

const focusStock = (key) => $('stock').querySelector(`[data-key="${key}"]`)?.focus({ preventScroll: true });

function drawDeck(run, act, item) {
  $('stock-list').replaceChildren(...run.deck.map((piece, i) => {
    const node = button(`deck${i}`, pieceCanvas(piece, 10), () => {
      selected = i;
      drawStock(run, act);
      focusStock(`deck${i}`);
    }, {
      name: `${i + 1}: ${pieceName(piece)}`,
      disabled: item !== null && blockedReason(run, item, piece) === 'same',
    });
    node.setAttribute('aria-pressed', i === selected);
    return node;
  }));
  const piece = run.deck[selected] ?? null;
  $('stock-piece').replaceChildren(...(piece ? pieceDetail(piece, item) : [t('stockHint')]));
}

/** Was im Deck steckt, das Häufigste zuerst und hervorgehoben. */
function drawStats(run) {
  const stats = deckStats(run);
  const group = (name, tag, rest = []) => {
    const entries = stats[name].map(({ id, count, most }) => el('li', most ? 'most' : '', tag(id), el('b', '', String(count))));
    return el('section', '', el('h3', '', t(`stockStats.${name}`)), entries.length + rest.length ? el('ul', '', ...entries, ...rest) : el('p', '', t('stockStats.none')));
  };
  const plain = stats.plain ? [el('li', '', t('noAbility'), el('b', '', String(stats.plain)))] : [];
  $('stock-list').replaceChildren(group('style', styleTag), group('color', colorTag), group('shape', shapeTag), group('ability', abilityTag, plain));
}

/** Module als Symbole in ihrer Reihenfolge, darunter das gewählte mit seinen Knöpfen. */
function drawModules(run, act, ids) {
  if (!ids.includes(module)) module = ids[0] ?? null;
  $('stock-list').replaceChildren(...(ids.length ? ids.map((id) => {
    const node = button(`module-${id}`, createIcon('module', id, 32), () => {
      module = id;
      drawStock(run, act);
      focusStock(`module-${id}`);
    }, { name: t(`module.${id}`), className: 'tile' });
    node.append(el('span', '', t(`module.${id}`)));
    node.dataset.rank = tierOf(id);
    node.setAttribute('aria-pressed', id === module);
    return node;
  }) : [el('p', 'empty', t('modulesEmpty'))]));
  $('stock-piece').replaceChildren(...(module ? [moduleDetail(run, act, module, ids)] : []));
}

/** Beschreibung des gewählten Steins, beim Verändern mit Vorher und Nachher. */
function pieceDetail(piece, item) {
  const picture = el('p', 'stock-picture', pieceCanvas(piece, 12));
  if (item?.kind === 'color' || item?.kind === 'ability') {
    const after = { ...piece, [item.kind]: item[item.kind] };
    picture.append('→', pieceCanvas(after, 12));
    return [picture, el('div', '', pieceTags(after))];
  }
  const text = piece.ability ? rich(t(`ability.${piece.ability}.text`)) : [t('noAbility')];
  return [picture, el('div', '', pieceTags(piece), el('p', '', ...text))];
}

/** Das gewählte Modul mit Verkauf, bei wertenden Modulen auch zum Sortieren. */
function moduleDetail(run, act, id, ids) {
  const i = run.modules.indexOf(id);
  const name = t(`module.${id}`);
  const actions = el('div', 'owned-actions');
  if (!isHelper(id)) {
    actions.append(
      button('move-left', '←', () => act(moveModule(run, i, -1), sound.move), { disabled: ids[0] === id, name: `${name}: ${t('moveLeft')}` }),
      button('move-right', '→', () => act(moveModule(run, i, 1), sound.move), { disabled: ids.at(-1) === id, name: `${name}: ${t('moveRight')}` }),
    );
  }
  const sellable = canSell(run, i);
  actions.append(button('sell', sellable ? `${t('sell')}  +${price(PRICES.sell)}` : t('slotsInUse'), () => act(sellModule(run, i), sound.coin), {
    disabled: !sellable, name: `${name}: ${t('sell')}, ${PRICES.sell} ${t('coins')}`,
  }));
  return el('div', 'owned', el('b', '', name, ...moduleTags(id)), el('p', '', ...rich(t(`module.${id}.text`)), ' · ', rankTag(tierOf(id))), actions);
}
