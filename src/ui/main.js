import { createRound, dispatch, isResting } from '../core/game.js';
import { activeCells } from '../core/rotation.js';
import {
  createRun, goEndless, leaveShop, openShop, playRun, roundInfo, startRound, takeLoot,
} from '../core/run.js';
import { unlock, updateVolumes } from './audio.js';
import { DEFEAT_TIME } from './backdrop.js';
import { createDirector } from './director.js';
import { drawEnd } from './hud.js';
import { applyTexts, getLang, setLang, t } from './i18n.js';
import { resetAwards, trackAwards } from './awards.js';
import { bindReset, drawBackup } from './backup.js';
import { drawCollection } from './collection.js';
import { drawHowto, openHowto, stopHowto, turnPage } from './howto.js';
import { currentHint, hintsOn, isOpenHint, seeHint, setHints, trackHints } from './hints.js';
import { bindInfo, hideInfo, pieceEntries, showInfo } from './info.js';
import { bindKeyboard } from './keyboard.js';
import { cancelKey, drawKeys, keyLabel } from './keymenu.js';
import { drawLab, labSetup } from './lab.js';
import { logRun } from './log.js';
import { bindMenuKeys, forgetPlace } from './menukeys.js';
import { moduleEntries } from './modules.js';
import { createMusic } from './music.js';
import { runOptions, trackProgress } from './progress.js';
import { drawNewRun } from './new-run.js';
import { createRenderer } from './renderer.js';
import { loadRun, saveRun } from './save.js';
import { drawMap, drawReward } from './screens.js';
import { setSetting, settings } from './settings.js';
import { closeWindows, drawShop, topWindow } from './shop.js';
import arcade from './songs/arcade.js';
import boss from './songs/boss.js';
import { sound } from './sound.js';
import { createSign } from './sprites.js';
import { getStats, newRecords, resetStats, saveTime, startStats, trackStats, trackTime } from './stats.js';
import { drawStats } from './stats-view.js';
import { addToasts, clearToasts, playToasts } from './toasts.js';
import { bindGestures } from './touch.js';

const LAB_COINS = 15; // damit das Sparschwein im Testmenü etwas tut
const LOOT_DELAY = 350; // ms, in denen ein Tipp noch keine Beute nimmt
const END_DELAY = 700; // ms, damit man den letzten Stein noch sieht

const $ = (id) => document.getElementById(id);

const renderer = createRenderer({
  field: $('field'), cabinet: $('cabinet'), board: $('board'),
  hold: $('hold-canvas'), next: $('next-canvas'),
});

const query = new URLSearchParams(location.search);

let run = loadRun(); // laufender Run, null in Runden aus dem Testmenü
let state = run?.current ?? null; // Runde, die gerade auf dem Feld liegt
const music = createMusic(arcade);
const director = createDirector({ renderer });
const SCREENS = ['start', 'newrun', 'statistics', 'howto', 'options', 'collection', 'lab', 'map', 'reward', 'shop', 'end']; // dazu 'game' ohne Karte davor
const PHASE_SCREEN = { map: 'map', round: 'game', reward: 'reward', shop: 'shop', won: 'end', lost: 'end' };
let screen = 'start';
let tab = 'game'; // offene Kategorie der Optionen
let endTimer = 0;
let lootFrom = 0; // ab wann die Beute anklickbar ist
let skipFrom = Infinity; // ab wann eine Eingabe die Animation des besiegten Bosses abkürzt
const TOAST_SCREENS = ['map', 'reward', 'shop', 'end']; // hier melden sich Erfolge und neue Inhalte
// ?seed=123 legt den ersten Run fest, z. B. zum Nachstellen eines Fehlers
let fixedSeed = query.get('seed');

function newSeed() {
  const seed = /^\d+$/.test(fixedSeed ?? '') ? Number(fixedSeed) >>> 0 : null;
  fixedSeed = null;
  return seed ?? crypto.getRandomValues(new Uint32Array(1))[0];
}

/** Lässt sich etwas fortsetzen? */
const running = () => (run ? run.phase !== 'lost' : state?.status === 'playing');

/** Wohin „Weiterspielen“ führt. */
const currentScreen = () => (run ? PHASE_SCREEN[run.phase] : 'game');

/** Neue Freischaltungen melden sich zwischen den Runden. */
function track(events) {
  addToasts('unlock', trackProgress(run, events));
}

/** Ohne Maus gelten die Gesten, sonst die eingestellten Tasten. */
const KEYBOARD = matchMedia('(hover: hover) and (pointer: fine)');

/** Hinweis für neue Spieler über dem Feld; im Testmenü keiner. */
function drawCoach() {
  const id = run && currentHint(state);
  $('coach').hidden = !id;
  if (!id) return;
  const keys = Object.fromEntries(Object.entries(settings.keys).map(([name, list]) => [name, keyLabel(list.find(Boolean))]));
  const own = `hint.${id}.${KEYBOARD.matches ? 'keys' : 'touch'}`;
  const text = t(own, keys);
  $('coach').textContent = text === own ? t(`hint.${id}`) : text;
}

function setRun(next) {
  run = next;
  track();
  saveRun(run);
}

function show(next) {
  clearTimeout(endTimer);
  skipFrom = Infinity;
  const arrived = next !== screen;
  screen = next;
  if (arrived) {
    lootFrom = performance.now() + LOOT_DELAY;
    forgetPlace();
  }
  cancelKey();
  hideInfo();
  closeWindows();
  stopHowto();
  music.setSong((run ? roundInfo(run).boss : state?.boss) ? boss : arcade);
  // Im Run läuft die Musik ohne Unterbrechung weiter, auch in Karte und Shop
  music.setMode(['game', 'map', 'reward', 'shop', 'end'].includes(next) ? 'game' : 'menu');
  if (run) document.documentElement.dataset.stage = run.stage % 8; // so viele Rahmenfarben gibt es
  else delete document.documentElement.dataset.stage;
  for (const id of SCREENS) $(id).hidden = id !== next;
  $('game').inert = next !== 'game';
  director.animate(next === 'game');

  if (next === 'start') drawStart();
  else if (next === 'newrun') drawNewRun(Boolean(run) && running());
  else if (next === 'statistics') drawStats();
  else if (next === 'howto') drawHowto();
  else if (next === 'options') drawOptions();
  else if (next === 'collection') drawCollection();
  else if (next === 'lab') drawLab();
  else if (next === 'map') drawMap(run);
  else if (next === 'reward') drawReward(run, pickLoot);
  else if (next === 'shop') drawShop(run, updateShop);
  else if (next === 'end') drawEnd(state, run);
  if (next === 'game') drawCoach();
  if (next === 'shop') $('shop-coach').hidden = !isOpenHint('shop');
  if (next === 'end') {
    const records = run ? newRecords(getStats()) : [];
    $('end-records').hidden = records.length === 0;
    $('end-records').textContent = `${t('record')}: ${records.map((id) => `${t(`stats.${id}`)} ${getStats()[id]}`).join(' · ')}`;
  }

  playToasts(Boolean(run) && TOAST_SCREENS.includes(next));

  // Im Shop bekommt keine Taste den Fokus, damit eine gedrückte Leertaste nichts auslöst
  const focus = {
    start: running() ? 'resume' : 'play', newrun: 'newrun-start', statistics: 'stats-close', howto: 'howto-next', options: 'options-close', collection: 'collection-close', map: 'map-start', reward: run?.loot ? null : 'reward-next', end: run?.phase === 'won' ? 'end-endless' : 'restart',
  }[next];
  if (focus) $(focus).focus();
  else document.activeElement?.blur();
}

function drawStart() {
  $('resume').hidden = !running();
  $('play').classList.toggle('btn-main', !running());
}

function drawOptions() {
  for (const btn of document.querySelectorAll('[data-tab]')) btn.setAttribute('aria-pressed', btn.dataset.tab === tab);
  for (const panel of document.querySelectorAll('[data-panel]')) panel.hidden = panel.dataset.panel !== tab;
  $('options-version').textContent = t('version', { n: document.querySelector('meta[name="version"]').content });
  drawKeys();
  drawBackup();
}

function updateShop(next) {
  logRun(run, next);
  setRun(next);
  drawShop(run, updateShop);
}

/** Nimmt eine Karte der Beute und geht gleich weiter in den Shop. */
function pickLoot(choice) {
  const next = takeLoot(run, choice);
  if (next === run) return;
  if (choice === 'coins') sound.coin();
  else sound.unlock();
  logRun(run, next);
  setRun(next);
  show(currentScreen()); // mit dem Beutesack bleibt noch eine Wahl
}

function newRun() {
  startStats();
  setRun(createRun({ seed: newSeed(), ...runOptions() }));
  show('map');
}

/** Bringt die aktuelle Runde aufs Feld. */
function enterRound() {
  director.reset();
  show('game');
  renderer.layout(state);
  director.show(state);
}

function startLab() {
  // Der gespeicherte Run bleibt liegen und ist nach dem Neuladen wieder da
  run = null;
  state = createRound({ seed: newSeed(), coins: LAB_COINS, ...labSetup() }).state;
  enterRound();
}

function resume() {
  if (currentScreen() === 'game') enterRound();
  else {
    show(currentScreen());
    // Hinter Abrechnung und Ergebnis ist die gespielte Runde zu sehen, auch nach dem Neuladen
    if (['reward', 'end'].includes(screen)) {
      renderer.layout(state);
      director.show(state);
    }
  }
}

const SOUNDS = { moved: 'move', lowered: 'lower', rotated: 'rotate', held: 'hold' };
const REJECT_PAUSE = 300; // ms
let lastReject = -Infinity;

function finishDrop() {
  if (state.status === 'playing') return;
  music.duck();
  sound[state.status]();
  const beaten = state.status === 'won' && director.defeat();
  if (!beaten) director.finish(state.status);
  if (beaten) skipFrom = performance.now() + 250; // nicht schon mit dem Druck, der den Stein ablegt
  endRound(beaten ? DEFEAT_TIME + 100 : END_DELAY);
}

function endRound(delay) {
  clearTimeout(endTimer);
  endTimer = setTimeout(show, delay, run ? currentScreen() : 'end');
}

/** Klang zu einem Ereignis. An der Wand brummt es einmal, nicht bei jeder Wiederholung. */
function playEvent({ type, command: tried }, fresh) {
  if (type !== 'rejected') {
    sound[SOUNDS[type]]?.();
    return;
  }
  const now = performance.now();
  const again = ['moved', 'lowered'].includes(tried) && (!fresh || now - lastReject < REJECT_PAUSE);
  lastReject = now;
  if (['rotated', 'held'].includes(tried) && state.active?.piece.rusty) sound.rust();
  else if (!again) sound.reject();
}

/** fresh: falsch, solange eine Taste nur gehalten wird */
function command(name, fresh = true) {
  hideInfo();
  if (director.busy) {
    director.skip();
    // Ungeduldiges Drücken soll die Auswertung abkürzen, nicht den nächsten Stein kosten
    if (name === 'drop') return;
  }
  // Schieben und Senken zählen nicht: Diese Tasten hält man oft noch gedrückt
  if (screen === 'game' && !['left', 'right', 'lower'].includes(name) && performance.now() >= skipFrom) {
    skipFrom = Infinity;
    endRound(60);
    return;
  }
  if (screen !== 'game' || state?.status !== 'playing') return;
  const before = state;
  let after;
  let events;
  if (run) {
    const out = playRun(run, name);
    ({ events } = out);
    after = out.run.current;
    logRun(run, out.run);
    trackStats(run, out.run, events);
    addToasts('award', trackAwards(out.run, events));
    trackHints(before, after, events);
    run = out.run;
    track(events);
    if (events.some((e) => ['landed', 'held'].includes(e.type))) saveRun(run);
  } else {
    ({ state: after, events } = dispatch(before, name));
  }
  state = after;
  drawCoach();
  if (events.some((e) => e.type === 'landed')) {
    director.drop(before, after, events, finishDrop);
    return;
  }
  for (const event of events) playEvent(event, fresh);
  director.show(after);
}

/**
 * Senken mit Taste oder Finger. Liegt der Stein auf, legt ein neuer Druck oder Wisch ihn ab. Gehalten nicht,
 * sonst ließe er sich nach dem Senken nicht mehr unter Überhänge schieben.
 */
function lower(fresh) {
  const place = fresh && !director.busy && state?.status === 'playing' && isResting(state);
  command(place ? 'drop' : 'lower', fresh);
}

/** Verlässt das Ergebnis; nach einem Sieg ist der Run damit wirklich vorbei. */
function leaveEnd() {
  if (run?.phase === 'won') {
    run = state = null;
    saveRun(null);
  }
  show('start');
}

function toggleMenu() {
  const open = topWindow();
  if (open) {
    open.close();
    return;
  }
  director.skip();
  if (screen === 'start' && running()) resume();
  else if (screen === 'end') leaveEnd();
  else if (['newrun', 'statistics', 'howto', 'options', 'collection', 'lab', 'map', 'shop'].includes(screen)) show('start');
  else if (screen === 'game' && state.status === 'playing') show('start');
}

function updateOptions() {
  for (const btn of document.querySelectorAll('[data-speed]')) {
    btn.setAttribute('aria-pressed', btn.dataset.speed === settings.speed);
  }
  $('opt-shake').checked = settings.shake;
  $('opt-flash').checked = settings.flash;
  $('opt-bosses').checked = settings.bosses;
  $('opt-hints').checked = hintsOn();
  $('opt-music').value = settings.musicVolume;
  $('opt-effects').value = settings.effectsVolume;
}

function updateTexts() {
  applyTexts();
  for (const btn of document.querySelectorAll('[data-lang]')) {
    btn.setAttribute('aria-pressed', btn.dataset.lang === getLang());
  }
  show(screen);
}

for (const btn of document.querySelectorAll('[data-lang]')) {
  btn.addEventListener('click', () => {
    setLang(btn.dataset.lang);
    updateTexts();
    btn.focus();
    director.refresh();
  });
}
for (const btn of document.querySelectorAll('[data-speed]')) {
  btn.addEventListener('click', () => {
    setSetting('speed', btn.dataset.speed);
    updateOptions();
  });
}
$('opt-shake').addEventListener('change', (e) => setSetting('shake', e.target.checked));
$('opt-flash').addEventListener('change', (e) => setSetting('flash', e.target.checked));
$('opt-bosses').addEventListener('change', (e) => setSetting('bosses', e.target.checked));
$('opt-hints').addEventListener('change', (e) => setHints(e.target.checked));
$('opt-music').addEventListener('input', (e) => {
  setSetting('musicVolume', Number(e.target.value));
  updateVolumes();
});
$('opt-effects').addEventListener('input', (e) => {
  setSetting('effectsVolume', Number(e.target.value));
  updateVolumes();
  sound.land(); // Hörprobe
});
$('options-open').addEventListener('click', () => {
  tab = 'game';
  updateOptions(); // die Hinweise erledigen sich von selbst
  show('options');
});
for (const btn of document.querySelectorAll('[data-tab]')) {
  btn.addEventListener('click', () => {
    tab = btn.dataset.tab;
    cancelKey();
    drawOptions();
    $('options').scrollTop = 0;
  });
}
$('options-close').addEventListener('click', () => show('start'));
bindReset(() => {
  run = state = null;
  clearToasts();
  resetStats();
  resetAwards();
  setHints(true);
  updateOptions();
  saveRun(null);
  delete document.documentElement.dataset.stage;
});
$('howto-open').addEventListener('click', () => {
  openHowto();
  show('howto');
});
$('howto-close').addEventListener('click', () => show('start'));
$('howto-back').addEventListener('click', () => turnPage(-1));
$('howto-next').addEventListener('click', () => {
  if (!turnPage(1)) show('start');
});
$('stats-open').addEventListener('click', () => show('statistics'));
$('stats-close').addEventListener('click', () => show('start'));
$('collection-open').addEventListener('click', () => show('collection'));
$('term-close').addEventListener('click', () => $('term').close());
$('collection-close').addEventListener('click', () => show('start'));
$('play').addEventListener('click', () => show('newrun'));
$('newrun-start').addEventListener('click', newRun);
$('newrun-back').addEventListener('click', () => show('start'));
$('resume').addEventListener('click', resume);
$('map-start').addEventListener('click', () => {
  setRun(startRound(run));
  state = run.current;
  enterRound();
});
$('map-menu').addEventListener('click', () => show('start'));
$('reward-next').addEventListener('click', () => {
  setRun(openShop(run));
  show('shop');
});
$('shop-leave').addEventListener('click', () => {
  seeHint('shop');
  setRun(leaveShop(run));
  show('map');
});
$('shop-menu').addEventListener('click', () => show('start'));
$('restart').addEventListener('click', () => (run ? show('newrun') : startLab()));
$('lab-open').hidden = !query.has('test');
$('lab-open').addEventListener('click', () => show('lab'));
$('lab-close').addEventListener('click', () => show('start'));
$('lab-start').addEventListener('click', startLab);
$('menu').addEventListener('click', toggleMenu);
$('end-menu').addEventListener('click', leaveEnd);
$('end-endless').addEventListener('click', () => {
  setRun(goEndless(run));
  show('reward');
});
bindInfo($('hold'), () => pieceEntries(state?.held));
bindInfo($('stone-info'), () => pieceEntries(state?.active?.piece));
bindInfo($('next-canvas').parentElement, (x, y) => {
  const index = renderer.previewAt(x, y);
  return index === null ? null : pieceEntries(state.queue[index]);
});
bindInfo($('field'), (x, y) => {
  const cell = renderer.cellAt(x, y);
  if (!cell || !state) return null;
  const onActive = state.active && activeCells(state.active).some((c) => String(c) === String(cell));
  return pieceEntries(onActive ? state.active.piece : state.board[cell[1]]?.[cell[0]]);
});
bindInfo($('modules-list'), (x, y) => {
  const item = document.elementFromPoint(x, y)?.closest('#modules-list li');
  // Vor den Modulen steht gegen Bosse dessen Eintrag
  return item && state ? [moduleEntries(state).filter(({ boss }) => !boss)[[...item.parentElement.children].indexOf(item)]] : null;
});
$('modules-strip').addEventListener('click', (e) => {
  const box = e.currentTarget.getBoundingClientRect();
  if ($('info').hidden) showInfo(moduleEntries(state), box.left + box.width / 2, box.top);
  else hideInfo();
});

$('drop').addEventListener('click', () => command('drop'));
$('menu').append(createSign('menu'));
$('rotate-back').append(createSign('rotateBack'));
$('rotate-back').addEventListener('click', () => command('rotateCcw'));

// nach bindInfo(), damit langes Drücken das Halten unterdrücken kann
$('hold').addEventListener('click', () => command('hold'));

bindKeyboard({
  isActive: () => screen === 'game',
  onCommand: (name, fresh) => (name === 'lower' ? lower(fresh) : command(name, fresh)),
  onMenu: toggleMenu,
});
bindMenuKeys({
  getRoot: () => (screen === 'game' ? null : topWindow() ?? $(screen)),
  turnPage,
});
bindGestures($('field'), {
  getCellSize: () => renderer.cellSize, getStone: () => (screen === 'game' ? state?.placed : null), onCommand: command, onLower: lower,
});

// Erlaubt der Browser Ton ohne Eingabe, spielt die Musik sofort. Sonst ab der ersten Eingabe,
// mit der Maus schon beim Drücken; auf iOS nach jeder Unterbrechung neu
function startAudio() {
  unlock();
  music.start();
}
for (const type of ['pointerdown', 'pointerup', 'keydown', 'click']) window.addEventListener(type, startAudio, true);
startAudio();

// Spielzeit zählt nur im Run, nicht in den Menüs und nicht im Testmenü
const RUN_SCREENS = Object.values(PHASE_SCREEN);
for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => trackTime(Boolean(run) && RUN_SCREENS.includes(screen)), true);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveTime(); });

// Wer die Animation vor der Beute wegtippt, soll dort nicht aus Versehen etwas nehmen oder öffnen
$('loot-cards').addEventListener('click', (e) => {
  if (performance.now() < lootFrom) e.stopPropagation();
}, true);

// Leiser Klick für Knöpfe ohne eigenen Klang; Shop und Beute haben welche
window.addEventListener('click', (e) => {
  const btn = e.target.closest?.('button');
  if (btn && !btn.closest('#game, #loot') && !btn.dataset.key) sound.tap();
}, true);

// auch die Vorschau: Beim Drehen des Handys steht ihre Größe erst nach dem Feld fest
const sizes = new ResizeObserver(director.refresh);
for (const el of [$('field'), $('next-canvas').parentElement]) sizes.observe(el);
window.addEventListener('resize', director.refresh); // auch bei geänderter Pixeldichte
document.fonts.ready.then(director.refresh);

document.documentElement.classList.add('ready'); // vor dem ersten Bildschirm, Unsichtbares bekommt keinen Fokus
updateTexts();
updateOptions();
