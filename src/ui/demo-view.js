import { ABILITIES, isHelper, MODULES, STARTER_DECK_SIZE } from '../core/effects.js';
import { fuseInfo, holdsLeft, landingPreview, stonesLeft } from '../core/game.js';
import { activeCells } from '../core/rotation.js';
import { STEP } from './backdrop.js';
import { SCENES, sceneFrames } from './demos.js';
import { CARD_IDS, cardFrames, helperFrames } from './helper-demo.js';
import { heatOf, heatScene } from './heat.js';
import { t } from './i18n.js';
import { keyLabel, KEY_NAMES } from './keymenu.js';
import { PALETTE } from './palette.js';
import { drawBoss, drawCeiling, drawPiece, drawCountdown, drawMarks, drawWalls, isDark, prepare, pressOf } from './renderer.js';
import { abilityTag, mark, stepLabel } from './rich.js';
import { drawCardShop, drawHelper } from './run-view.js';
import { settings } from './settings.js';
import { createIcon, drawBlock, drawGhost } from './sprites.js';

// Spielt die Beispiele aus demos.js auf einem kleinen Feld. Es gibt nur eine Bühne (#demo):
// „So geht's“ und die Sammlung holen sie sich jeweils an ihren Platz.
const $ = (id) => document.getElementById(id);
const BLOCK = 16;
const LIFT = 34; // der Geist schwebt höher, damit er auf dem kleinen Feld über den Reihen bleibt
const TOUCH = {
  left: 'touchMove', right: 'touchMove', rotateCw: 'touchRotate', rotateCcw: 'rotateBack', lower: 'touchLower', drop: 'touchDrop', hold: 'touchHold',
};
const SIDE = ['hold', 'blackout', 'warden', 'rust']; // zeigen Haltefeld und Vorschau

let timer = 0;
let ticker = 0; // bewegt den Boss im Hintergrund

/** Hält das Beispiel an. */
export function stopDemo() {
  clearTimeout(timer);
  clearInterval(ticker);
}

const touchOnly = () => matchMedia('(pointer: coarse)').matches;

/** Taste mit Befehl, auf dem Handy die Geste. */
function commandLabel(command) {
  if (touchOnly()) return [t(TOUCH[command])];
  const key = document.createElement('kbd');
  key.textContent = keyLabel(settings.keys[command].find((k) => k !== null));
  return [key, ' ', t(command === 'lower' ? 'keyLower' : KEY_NAMES[command])];
}

export function paintBoard(ctx, { state, lit = [] }, time) {
  const { cols, tollRows } = state.config;
  const hiddenRows = state.config.hiddenRows + pressOf(state).rows;
  const [width, height] = [cols * BLOCK, state.board.length * BLOCK];
  const unlit = isDark(state);
  ctx.fillStyle = PALETTE.black;
  ctx.fillRect(0, 0, width, height);
  drawWalls(ctx, state.config, height);
  ctx.fillStyle = PALETTE.wine;
  for (const y of tollRows) ctx.fillRect(0, y * BLOCK, width, BLOCK);
  if (state.boss) drawBoss(ctx, state, time, width, height, settings.flash, LIFT);
  ctx.fillStyle = PALETTE.night;
  if (!unlit) ctx.fillRect(0, 0, cols * BLOCK, hiddenRows * BLOCK);
  drawCeiling(ctx, state, cols * BLOCK);
  ctx.fillStyle = PALETTE.dusk;
  for (let y = hiddenRows; !unlit && y < state.board.length; y++) for (let x = 0; x < cols; x++) ctx.fillRect(x * BLOCK + 7, y * BLOCK + 7, 2, 2);
  const ghost = landingPreview(state);
  const doomed = new Set(ghost?.blasted.map(({ x, y }) => `${x},${y}`));
  state.board.forEach((row, y) => row.forEach((block, x) => {
    if (!block || unlit) return;
    ctx.globalAlpha = doomed.has(`${x},${y}`) ? 0.25 : 1;
    drawBlock(ctx, x * BLOCK, y * BLOCK, block);
    ctx.globalAlpha = 1;
  }));
  ctx.fillStyle = PALETTE.white;
  ctx.globalAlpha = 0.45;
  for (const y of lit) ctx.fillRect(0, y * BLOCK, cols * BLOCK, BLOCK - 1);
  ctx.globalAlpha = 1;
  ctx.fillStyle = PALETTE.yellow;
  for (const y of tollRows) for (const x of [0, width - 2]) ctx.fillRect(x, y * BLOCK + 1, 2, BLOCK - 3);
  if (ghost) {
    for (const [x, y] of ghost.cells) drawGhost(ctx, x * BLOCK, y * BLOCK, ghost.piece);
    if (!unlit) for (const [x, y] of activeCells(state.active)) drawBlock(ctx, x * BLOCK, y * BLOCK, state.active.piece);
  }
  drawMarks(ctx, heatScene(null, heatOf(state.combo), { width, height, top: hiddenRows * BLOCK }).flames);
  drawCountdown(ctx, state, width);
}

/** Rechnung und Hinweis unter dem Feld. */
const moduleName = (id) => t(`module.${id}`);

/** Was man vor dem Zug wissen muss: Steine, Münzen oder dass das Modul noch fehlt. */
const INFO = {
  stones: (state) => `${t('stones')} · ${stonesLeft(state)}`,
  coins: (state) => mark('coins', `${state.purse} ●`),
  without: (state, id) => t('helper.without', { name: moduleName(id) }),
};

function readoutLabel({ tally, command, state, stuck, debt, interest, leftover }, ability, id, info) {
  if (debt !== undefined) return [`${t('curseCost')} `, mark('coins', `${debt ? `−${debt}` : 0} ●`)];
  if (leftover) return [`${t('coinsStones')} `, mark('coins', t('gainCoins', { n: leftover }))];
  if (interest) return [`${t('module.interest')} `, mark('coins', t('gainCoins', { n: interest }))];
  if (info && !command && !tally) return [INFO[info](state, id)];
  if (tally?.step) return stepLabel(tally.step);
  if (tally?.coins) return [mark('coins', t('gainCoins', { n: tally.coins }))];
  if (tally?.stones) return [mark('stones', t('gainStones', { n: tally.stones }))];
  const off = fuseInfo(state)?.off ?? null;
  if (off !== null) return [`${t(`module.${state.modules[off]}`)} · ${t('fuseOff')}`];
  if (stuck) return [...commandLabel(command), ' ✕'];
  if (ability) return [abilityTag(ability)];
  return command ? commandLabel(command) : [];
}

function drawReadout(frame, ability, id, info) {
  const { tally } = frame;
  const sum = $('demo-sum');
  sum.hidden = !tally;
  if (tally) {
    $('demo-points').textContent = tally.points;
    $('demo-multi').textContent = tally.multi;
    $('demo-result').textContent = tally.result ?? '';
    $('demo-equals').hidden = $('demo-result').hidden = !tally.result;
  }
  $('demo-label').replaceChildren(...readoutLabel(frame, ability, id, info));
}

/** Haltefeld und Vorschau im Beispiel; beim Stromausfall bleiben verdeckte Plätze dunkel. */
function drawSide(state) {
  const seen = Math.min(3, state.config.preview);
  const holds = holdsLeft(state);
  const box = (label, pieces, dark = 0) => {
    const node = document.createElement('div');
    const name = document.createElement('span');
    name.className = 'label';
    name.textContent = label === 'hold' && holds !== null ? `${t(label)} ${holds}` : t(label);
    node.append(name, ...pieces.filter(Boolean).map((piece) => {
      const canvas = document.createElement('canvas');
      drawPiece(canvas, piece, 8);
      return canvas;
    }));
    for (let i = 0; i < dark; i++) node.append(document.createElement('i'));
    return node;
  };
  $('demo-side').replaceChildren(box('hold', [state.held]), box('next', state.queue.slice(0, seen), 3 - seen));
}

/** Das Deck über dem Feld; ohne mark bleiben die fehlenden Steine als leere Plätze sichtbar. */
function drawDeck({ deck, mark: counted }, state) {
  $('demo-deck').hidden = !deck;
  if (!deck) return;
  const [key, value] = Object.entries(counted ?? {})[0] ?? [];
  const cells = state.deck.map((piece) => {
    const canvas = document.createElement('canvas');
    drawPiece(canvas, piece, 8);
    canvas.classList.toggle('dim', Boolean(key) && ![value].flat().includes(piece[key]));
    return canvas;
  });
  while (cells.length < STARTER_DECK_SIZE) cells.push(document.createElement('i'));
  $('demo-deck').replaceChildren(...cells);
}

/** Helfer wirken im Shop: dort läuft ihr Beispiel statt auf dem Feld. */
function playHelper(id) {
  const frames = helperFrames(id);
  $('demo-sum').hidden = true;
  const run = (i) => {
    const { note, owned } = frames[i];
    $('demo-shop').replaceChildren(drawHelper(id, frames[i]));
    const line = document.createElement('span');
    if (note) line.textContent = note.kind ? `${t(`shop.${note.kind}`)} · ${t('helper.count', note.vars)}` : t(note.key);
    $('demo-label').replaceChildren(t(owned ? 'helper.with' : 'helper.without', { name: moduleName(id) }), document.createElement('br'), line);
    timer = setTimeout(run, frames[i].ms, (i + 1) % frames.length);
  };
  run(0);
}

/** Karten, die einen Stein verändern: Auswahl im Deck und was daraus wird. */
function playCard(id) {
  const frames = cardFrames(id);
  $('demo-sum').hidden = true;
  const run = (i) => {
    $('demo-shop').replaceChildren(drawCardShop(frames[i]));
    $('demo-label').replaceChildren(t(frames[i].note));
    timer = setTimeout(run, frames[i].ms, (i + 1) % frames.length);
  };
  run(0);
}

/** Spielt das Beispiel id in Schleife auf der Bühne; place(bühne) setzt sie an ihren Platz. */
export function playDemo(id, place) {
  stopDemo();
  place($('demo'));
  $('demo').hidden = false;
  const helper = id in MODULES && isHelper(id);
  const card = CARD_IDS.includes(id);
  $('demo-shop').hidden = !helper && !card;
  $('demo-board').hidden = helper || card;
  $('demo-side').hidden = !SIDE.includes(id);
  if (helper || card) {
    $('demo-modules').hidden = $('demo-deck').hidden = true;
    (helper ? playHelper : playCard)(id);
    return;
  }
  $('demo-modules').hidden = !SCENES[id].some((scene) => scene.modules);
  const canvas = $('demo-board');
  const scenes = SCENES[id].map((scene) => ({ scene, frames: sceneFrames(scene) }));
  const { boss, config: { cols, wall, wallCols } } = scenes[0].frames[0].state;
  $('demo-modules').classList.toggle('apart', boss !== null); // Platz für den Geist
  $('demo-modules').classList.toggle('corner', id in MODULES);
  const rows = scenes[0].frames[0].state.board.length;
  drawDeck(SCENES[id][0], scenes[0].frames[0].state);
  const scale = Math.max(1, Math.round((rows > 8 ? 1 : 2) * devicePixelRatio)); // hohe Felder halb so groß
  const ctx = prepare(canvas, (cols + wallCols) * BLOCK, rows * BLOCK, scale);
  if (wall === 'left') ctx.translate(BLOCK * wallCols, 0);
  const start = performance.now();
  let current = null;
  // ohne bewegte Bosse (Optionen) steht der Geist still
  const paint = () => paintBoard(ctx, current, settings.bosses ? performance.now() - start : 1000);
  if (boss && settings.bosses) ticker = setInterval(paint, STEP);
  const steps = scenes.flatMap(({ scene, frames }) => frames.map((frame) => ({ frame, scene })));
  const run = (i) => {
    const { frame, scene } = steps[i];
    current = frame;
    paint();
    drawReadout(frame, id in ABILITIES ? id : scene.pieces[0].ability, id, scene.info);
    if (SIDE.includes(id)) drawSide(frame.state);
    const icons = scene.modules ?? [];
    if ($('demo-modules').dataset.order !== String(icons)) {
      $('demo-modules').dataset.order = String(icons);
      $('demo-modules').replaceChildren(...icons.map((m) => createIcon('module', m, 32)));
    }
    [...$('demo-modules').children].forEach((icon, n) => {
      const step = frame.tally?.step;
      icon.classList.toggle('on', step?.id === icons[n] || Boolean(frame.tally?.gainers?.includes(icons[n])) || (Boolean(frame.leftover) && icons.length > 0) || Boolean(step && step.source === scene.lights) || frame.debt !== undefined || Boolean(frame.interest));
      icon.classList.toggle('off', fuseInfo(frame.state)?.off === n);
    });
    timer = setTimeout(run, frame.ms, (i + 1) % steps.length);
  };
  run(0);
}
