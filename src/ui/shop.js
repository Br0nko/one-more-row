import { ABILITIES, isHelper, MODULES, slotsOf, slotted, tierOf } from '../core/effects.js';
import {
  buyOffer, canSell, moveModule, reroll, rerollPrice, sellModule,
} from '../core/run.js';
import { shapeCells } from '../core/pieces.js';
import { blockedReason, needsPiece, offerTier, priceOf, PRICES } from '../core/shop.js';
import { deckStats } from './deck-stats.js';
import { playDemo, stopDemo } from './demo-view.js';
import { shortText, t } from './i18n.js';
import { keywordsIn } from './keywords.js';
import { abilityTag, colorTag, moduleTags, pieceTags, described, rankTag, rich, sentence, shapeTag, styleTag, styleTags, tierTag } from './rich.js';
import { drawPiece } from './renderer.js';
import { sound } from './sound.js';
import { createIcon } from './sprites.js';
import { restart } from './tally.js';
import { explain } from './terms.js';

// Shop mit vier kurzen Karten, einem Detailfenster je Karte und einem eigenen Fenster für Module und Deck.
// Enthält keine Regeln: Ob etwas geht, sagt blockedReason().
const $ = (id) => document.getElementById(id);
const HOVER_DELAY = 120; // ms, damit auf dem Weg zum Verkaufen kein anderes Modul dazwischenkommt
let picking = null; // Fenster: null = nur ansehen, sonst die Karte, für die ein Stein gewählt wird
let selected = null; // Platz im Deck
let view = 'modules'; // Reiter im Fenster: 'modules' | 'helpers' | 'deck' | 'stats'
let module = null; // gewähltes Modul
let drawn = null; // { deal, seed, coins, sold }: was zuletzt zu sehen war, damit sich nur Neues bewegt

function closeStock() {
  $('stock').close();
}

const WINDOWS = ['term', 'detail', 'stock']; // das oberste zuerst

/** Das oberste offene Fenster oder null. */
export const topWindow = () => WINDOWS.map($).find((node) => node.open) ?? null;

export function closeWindows() {
  for (const id of WINDOWS) $(id).close();
}

$('detail').addEventListener('close', stopDemo);
$('detail-close').addEventListener('click', () => $('detail').close());

export function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

/** key hält den Fokus, wenn der Shop neu gezeichnet wird. */
export function button(key, label, onClick, { disabled = false, name = null, className = '' } = {}) {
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

/** Kleine Formen größer, damit man sie erkennt. */
const isNarrow = () => matchMedia('(max-width: 640px), (max-height: 500px)').matches;
const iconSize = () => (isNarrow() ? 32 : 64);
const widthOf = (shape) => Math.max(...shapeCells(shape).map(([x]) => x)) + 1;
const lootSize = ({ shape }) => (widthOf(shape) > 4 ? 8 : 12); // höchstens 48 breit
function stoneSize({ shape }) {
  const wide = widthOf(shape);
  if (isNarrow()) return wide > 2 ? 12 : 20;
  return 24;
}

/** Was auf einer Karte steht: Bild und Name mit kurzer Wirkung, bei Steinen nur Tags, sonst ein Satz (line). Alles Weitere zeigt das Detailfenster. small: Bild für die niedrigen Karten der Beute */
export function face(item, small = false) {
  const { kind } = item;
  if (kind === 'module') {
    return { picture: createIcon('module', item.id, small ? 32 : iconSize()), title: [t(`module.${item.id}`)], text: shortText('module', item.id), name: t(`module.${item.id}`) };
  }
  if (kind === 'stone') {
    return {
      picture: pieceCanvas(item, small ? lootSize(item) : stoneSize(item)), title: [pieceTags(item)], name: pieceName(item),
    };
  }
  if (kind === 'ability') {
    return { picture: createIcon('ability', item.ability, iconSize()), title: sentence('abilityText', abilityTag(item.ability)), line: true, name: t(`ability.${item.ability}`) };
  }
  if (kind === 'color') {
    const name = t(`color.${item.color}`);
    return { picture: pieceCanvas({ shape: 'splinter', color: item.color, ability: null }, iconSize()), title: sentence('colorText', colorTag(item.color)), line: true, name };
  }
  const title = t(`${kind}Text`); // remove, copy
  return { picture: createIcon('shop', kind, iconSize()), title: [title], line: true, name: title };
}

/** Art der Karte mit Seltenheit, über dem Bild und im Detailfenster. */
export function kindLabel(item) {
  const rank = offerTier(item);
  const label = item.kind === 'module' ? t(isHelper(item.id) ? 'shop.helper' : 'shop.module') : item.kind === 'stone' ? t('stone') : null;
  return [createIcon('shop', item.kind, 16), label ? el('span', '', `${label} · `, rankTag(rank)) : el('span', rank ? 'rank' : '', t(`shop.${item.kind}`))];
}

/** Alles über eine Karte: Name mit Tags, volle Beschreibung, Schlüsselwörter und Beispiel. */
function about(run, item) {
  const { kind } = item;
  const ability = kind === 'stone' || kind === 'ability' ? item.ability : null;
  const slots = { used: slotted(run.modules).length, all: slotsOf(run.modules) };
  const tags = [];
  // Entfernen und Kopieren heißen schon im Kopf so, groß steht, was sie tun
  let title = [t(`howto.shop.${kind}`)];
  let text = t(`howto.shop.${kind}`);
  if (kind === 'module') {
    title = [t(`module.${item.id}`)];
    text = t(`module.${item.id}.text`);
    tags.push(...moduleTags(item.id));
  } else if (kind === 'stone') {
    title = [pieceTags(item)];
    tags.push(shapeTag(item.shape), colorTag(item.color), ...(ability ? [abilityTag(ability)] : []));
  }
  else if (kind === 'ability') title = [abilityTag(ability)];
  else if (kind === 'color') title = [colorTag(item.color)];
  const full = ability ? t(`ability.${ability}.text`) : text;
  if (ability) tags.push(...styleTags(ability));
  const own = (ABILITIES[ability] ?? MODULES[item.id])?.style; // dieses Tag erklärt schon das Schlüsselwort
  const words = keywordsIn(full, (key) => t(`key.${key}.find`), ability).filter((key) => key !== own);
  const keys = [
    ...tags.filter((node) => node !== ' ').map((node) => [node, explain(node.dataset.about, slots)]),
    ...words.map((key) => [t(`key.${key}`), explain(`key:${key}`)]),
  ];
  // Bei Steinen sagen die Tags schon alles, jedes hat unten seine Zeile
  return { title, lines: ['stone', 'remove', 'copy'].includes(kind) ? [] : ability ? [text, full] : [text], keys, demo: ability ?? item.id ?? (kind === 'stone' ? null : kind) };
}

/** Detailfenster. buy: { label, reason, run() } für Karten im Shop und in der Beute, null für Eigenes. */
export function showDetail(run, item, buy = null) {
  const { title, lines, keys, demo } = about(run, item);
  $('detail').dataset.rank = offerTier(item) ?? 'common';
  $('detail-kind').replaceChildren(...kindLabel(item));
  $('detail-coins').textContent = run.coins;
  const name = el('h2', '', ...title);
  name.id = 'detail-name';
  $('detail-text').replaceChildren(name, ...lines.map((line) => el('p', '', ...described(line))));
  $('detail-keys').replaceChildren(...keys.map(([word, text]) => el('div', '', el('dt', '', word), el('dd', '', ...rich(text)))));
  $('detail-still').hidden = demo !== null;
  $('detail-still').replaceChildren(...(demo ? [] : [pieceCanvas(item, 32)]));
  const apply = $('detail-buy');
  apply.hidden = !buy;
  apply.disabled = Boolean(buy?.reason);
  apply.textContent = buy?.label ?? '';
  apply.onclick = () => {
    $('detail').close();
    buy.run();
  };
  $('detail').showModal();
  if (demo) playDemo(demo, (stage) => $('detail-demo').append(stage));
  else if ($('detail').contains($('demo'))) $('demo').hidden = true;
  sound.tap();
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

  /** Das Detailfenster einer Karte; gekauft wird dort wie auf der Karte. */
  const openDetail = (i, buy) => {
    const item = shop.offers[i];
    const reason = blockedReason(run, item);
    const label = reason ? t(reason === 'sold' ? 'sold' : `reason.${reason}`) : `${t(needsPiece(item) ? 'pickStone' : 'buy')} ${price(priceOf(run, item))}`;
    showDetail(run, item, { label, reason, run: buy });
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
    const { picture, title, text, name, line } = face(item);
    const reason = blockedReason(run, item);
    const rank = offerTier(item);
    // Karten für einen Stein im Deck öffnen erst die Auswahl, bezahlt wird dort
    const buy = () => (needsPiece(item) ? openStock(i) : act(buyOffer(run, i)));
    // Die ganze Karte öffnet die Details, mit der Tastatur das Bild
    const look = button(`look${i}`, picture, () => openDetail(i, buy), { className: 'picture', name: `${t('details')}: ${name}` });
    const card = el(
      'li', `offer${item.sold ? ' sold' : ''}${item.sold && known[i] === false ? ' bought' : ''}`, el('span', 'kind', ...kindLabel(item)), look, el('b', line ? 'line' : '', ...title), ...(text ? [el('p', '', ...described(text))] : []),
      button(`offer${i}`, item.sold ? t('sold') : price(priceOf(run, item)), buy, {
        disabled: reason !== null, className: 'price', name: `${t(`shop.${item.kind}`)}: ${name}, ${priceOf(run, item)} ${t('coins')}`,
      }),
    );
    card.addEventListener('click', ({ target }) => {
      if (!target.closest('button')) openDetail(i, buy);
    });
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
  $('stock').classList.toggle('plain', view === 'stats');
  $('stock-piece').classList.toggle('low', view === 'deck');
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
  list.onpointerleave = null;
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

/** Antippen oder Enter auf Gewähltem öffnet die Details, das Anspringen mit den Pfeiltasten wählt nur aus. */
const opens = ({ detail, currentTarget }) => detail > 0 || currentTarget.getAttribute('aria-pressed') === 'true';

/** Die Maus zeigt schon beim Darüberfahren. Nur echte Bewegung zählt, sonst überstimmt eine ruhende Maus die Pfeiltasten. */
function onHover(node, show) {
  node.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) show();
  });
}

const markPressed = (node) => {
  for (const other of $('stock-list').children) other.setAttribute('aria-pressed', other === node);
};

const focusStock = (key) => $('stock').querySelector(`[data-key="${key}"]`)?.focus({ preventScroll: true });

function drawDeck(run, act, item) {
  const showPiece = (i) => {
    const piece = run.deck[i] ?? null;
    $('stock-piece').replaceChildren(...(piece ? pieceDetail(piece, item) : [t('stockHint')]));
  };
  let hovered = null;
  $('stock-list').replaceChildren(...run.deck.map((piece, i) => {
    const node = button(`deck${i}`, pieceCanvas(piece, 10), (e) => {
      const open = !item && opens(e);
      selected = i;
      drawStock(run, act);
      focusStock(`deck${i}`);
      if (open) showDetail(run, { kind: 'stone', ...piece, id: undefined }); // id meint sonst ein Modul
    }, {
      name: `${i + 1}: ${pieceName(piece)}`,
      disabled: item !== null && blockedReason(run, item, piece) === 'same',
    });
    node.setAttribute('aria-pressed', i === selected);
    onHover(node, () => {
      if (hovered === i) return;
      hovered = i;
      // Beim Wählen für eine Karte gilt erst der Klick, sonst wechselt der Stein auf dem Weg zum Knopf
      if (!item) {
        selected = i;
        markPressed(node);
      }
      showPiece(i);
    });
    return node;
  }));
  $('stock-list').onpointerleave = () => {
    hovered = null;
    showPiece(selected);
  };
  showPiece(selected);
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
  let hovered = null;
  let timer = 0;
  $('stock-list').replaceChildren(...(ids.length ? ids.map((id) => {
    const node = button(`module-${id}`, createIcon('module', id, 32), (e) => {
      const open = opens(e);
      module = id;
      drawStock(run, act);
      focusStock(`module-${id}`);
      if (open) showDetail(run, { kind: 'module', id });
    }, { name: t(`module.${id}`), className: 'tile' });
    node.append(el('span', '', t(`module.${id}`)));
    node.dataset.rank = tierOf(id);
    node.setAttribute('aria-pressed', id === module);
    onHover(node, () => {
      if (hovered === id) return;
      hovered = id;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!node.isConnected || module === id) return;
        module = id;
        markPressed(node);
        $('stock-piece').replaceChildren(moduleDetail(run, act, id, ids));
      }, HOVER_DELAY);
    });
    return node;
  }) : [el('p', 'empty', t('modulesEmpty'))]));
  $('stock-list').onpointerleave = () => {
    hovered = null;
    clearTimeout(timer);
  };
  $('stock-piece').replaceChildren(...(module ? [moduleDetail(run, act, module, ids)] : []));
}

/** Der gewählte Stein nur mit Tags, die Effekte erklärt das Detailfenster. Beim Verändern mit Vorher und Nachher. */
function pieceDetail(piece, item) {
  const picture = el('p', 'stock-picture', pieceCanvas(piece, 12));
  if (item?.kind === 'color' || item?.kind === 'ability') {
    const after = { ...piece, [item.kind]: item[item.kind] };
    picture.append('→', pieceCanvas(after, 12));
    return [picture, el('div', '', pieceTags(after))];
  }
  return [picture, pieceTags(piece)];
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
  return el('div', 'owned', el('b', '', name, ...moduleTags(id), ' ', tierTag(tierOf(id))), el('p', '', ...described(shortText('module', id))), actions);
}
