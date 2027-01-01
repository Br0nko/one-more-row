import { acting, MODULES } from '../core/effects.js';
import { fuseInfo } from '../core/game.js';
import { bossName, bossText, shortText, t } from './i18n.js';
import { described, mark, rich } from './rich.js';
import { createGhost, createIcon } from './sprites.js';

// Modulanzeige, während eines Bosses mit dem Geist davor: am PC eine Liste im linken Feld, auf dem Handy Symbole in der Tastenleiste.
const $ = (id) => document.getElementById(id);
let drawn = '';

/** Module, die bis zur nächsten Räumung etwas ansammeln, und was sie gerade brächten: { op, value } */
const STORING = ['recycler', 'chain', 'boiler', 'longBreath', 'floodgate', 'quicksand', 'crater', 'doubleCharge'];
const storedOf = (id, { charge, blasts, waited, drift }) => (STORING.includes(id) ? MODULES[id].onClear({ charge, blasts, waited, drift })[0] : undefined);

/** Während der Auswertung zeigt state.fuse noch den Kurzschluss von vor dem Ablegen. */
const fuseOf = (state) => ('fuse' in state ? state.fuse : fuseInfo(state));

/** „ · aus“ oder „ · in 3“ hinter dem Namen eines Moduls. */
const fuseNote = (fuse, i) => (i === fuse?.off ? ` · ${t('fuseOff')}` : i === fuse?.next ? ` · ${t('fuseNext', { n: fuse.left })}` : '');

export function drawModules(state) {
  const { modules, boss, config } = state;
  const fuse = fuseOf(state);
  // Nur bei Änderungen neu aufbauen, damit laufende Animationen nicht abreißen
  const key = JSON.stringify([modules, config.slots, window.innerWidth, window.innerHeight, boss, config.level, t('language'), window.devicePixelRatio]);
  if (key !== drawn) {
    drawn = key;
    const places = `${modules.length}/${config.slots}`;
    $('modules-count').textContent = places;
    $('modules-empty').hidden = modules.length > 0;
    $('modules-boss').hidden = !boss;
    if (boss) {
      const name = document.createElement('b');
      name.textContent = bossName(boss, config.level);
      const text = document.createElement('span');
      text.append(...rich(bossText(boss, config.level)));
      $('modules-boss').replaceChildren(createGhost(boss, 36), name, text);
    }
    const icons = document.createElement('span');
    const count = document.createElement('small');
    icons.className = 'strip-icons';
    icons.style.gridTemplateColumns = `repeat(${modules.length > 3 ? Math.ceil(modules.length / 2) : modules.length}, 16px)`;
    count.textContent = places;
    icons.append(...modules.map((id) => {
      const icon = createIcon('module', id, 16);
      icon.dataset.module = id;
      return icon;
    }));
    $('modules-strip').replaceChildren(...(boss ? [createGhost(boss, 24)] : []), ...(modules.length ? [icons] : []), count);
    $('modules-strip').setAttribute('aria-label', `${t('modules')} ${places}`);
    $('modules-list').replaceChildren(...modules.map((id) => {
      const item = document.createElement('li');
      item.dataset.module = id;
      const name = document.createElement('b');
      name.textContent = t(`module.${id}`);
      const text = document.createElement('span');
      text.append(...described(shortText('module', id))); // voll am Mauszeiger
      name.dataset.name = name.textContent;
      const badge = document.createElement('i');
      badge.className = 'charge';
      item.append(createIcon('module', id, 24), name, badge, text);
      return item;
    }));
    // Mit Erweiterungen kann es eng werden: dann nur die Namen, der Text steht am Mauszeiger
    const panel = $('modules-list').parentElement;
    panel.classList.remove('dense');
    panel.classList.toggle('dense', panel.scrollHeight > panel.clientHeight);
  }
  for (const parent of [$('modules-list'), $('modules-strip')]) {
    [...parent.querySelectorAll('[data-module]')].forEach((el, i) => {
      el.classList.toggle('fuse-off', i === fuse?.off);
      el.classList.toggle('fuse-next', i === fuse?.next && i !== fuse?.off);
      const name = el.querySelector('b');
      if (name) name.textContent = name.dataset.name + fuseNote(fuse, i);
    });
  }
  for (const { id, as } of acting(modules)) {
    const stored = storedOf(as, state);
    const badge = $('modules-list').querySelector(`[data-module="${id}"] .charge`);
    if (badge) badge.replaceChildren(...(stored ? [mark(stored.op, `+${stored.value}`)] : []));
    $('modules-strip').querySelector(`[data-module="${id}"]`)?.classList.toggle('charged', Boolean(stored));
  }
}

/** Lässt ein Modul aufleuchten, wenn es wirkt. */
export function pulseModule(id) {
  for (const el of document.querySelectorAll(`[data-module="${id}"]`)) {
    el.classList.remove('pulse');
    void el.offsetWidth; // Animation neu starten
    el.classList.add('pulse');
  }
}

const storedNote = (stored) => (stored ? ` (+${stored.value})` : '');

/** Einträge fürs Nachlesen, siehe info.js */
export const moduleEntries = ({ modules, boss, config, ...state }) => [
  ...(modules.length || boss ? [] : [{ title: `${t('modules')} 0/${config.slots}`, text: t('modulesEmpty') }]),
  ...(boss ? [{ title: bossName(boss, config.level), text: bossText(boss, config.level), boss }] : []),
  ...acting(modules).map(({ id, as }, i) => ({
    title: t(`module.${id}`) + fuseNote(fuseInfo({ modules, config, ...state }), i) + storedNote(storedOf(as, state)),
    text: t(`module.${id}.text`),
  })),
];
