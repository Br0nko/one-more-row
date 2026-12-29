import { fuseInfo } from '../core/game.js';
import { bossName, bossText, t } from './i18n.js';
import { mark, rich } from './rich.js';
import { createGhost, createIcon } from './sprites.js';

// Modulanzeige, während eines Bosses mit dem Geist davor: am PC eine Liste im linken Feld, auf dem Handy Symbole in der Tastenleiste.
const $ = (id) => document.getElementById(id);
let drawn = '';

/** Während der Auswertung zeigt state.fuse noch den Kurzschluss von vor dem Ablegen. */
const fuseOf = (state) => ('fuse' in state ? state.fuse : fuseInfo(state));

/** „ · aus“ oder „ · in 3“ hinter dem Namen eines Moduls. */
const fuseNote = (fuse, i) => (i === fuse?.off ? ` · ${t('fuseOff')}` : i === fuse?.next ? ` · ${t('fuseNext', { n: fuse.left })}` : '');

export function drawModules(state) {
  const { modules, charge, blasts, boss, config } = state;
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
      item.title = t(`module.${id}.text`);
      const name = document.createElement('b');
      name.textContent = t(`module.${id}`);
      const text = document.createElement('span');
      text.append(...rich(t(`module.${id}.text`)));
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
  for (const [id, stored, kind] of [['recycler', charge, 'points'], ['chain', blasts, 'multi']]) {
    const badge = $('modules-list').querySelector(`[data-module="${id}"] .charge`);
    if (badge) badge.replaceChildren(...(stored > 0 ? [mark(kind, `+${stored}`)] : []));
    $('modules-strip').querySelector(`[data-module="${id}"]`)?.classList.toggle('charged', stored > 0);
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

const storedNote = (stored) => (stored > 0 ? ` (+${stored})` : '');

/** Einträge fürs Nachlesen, siehe info.js */
export const moduleEntries = ({ modules, charge, blasts, boss, config, ...state }) => [
  ...(modules.length || boss ? [] : [{ title: `${t('modules')} 0/${config.slots}`, text: t('modulesEmpty') }]),
  ...(boss ? [{ title: bossName(boss, config.level), text: bossText(boss, config.level) }] : []),
  ...modules.map((id, i) => ({
    title: t(`module.${id}`) + fuseNote(fuseInfo({ modules, config, ...state }), i) + storedNote({ recycler: charge, chain: blasts }[id]),
    text: t(`module.${id}.text`),
  })),
];
