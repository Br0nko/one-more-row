import { nextFocus } from './focus.js';
import { sound } from './sound.js';

// Menüs mit der Tastatur: Pfeile springen zum nächsten Element, Enter oder Leertaste wählt.
// Esc behandelt main.js, die Runde selbst keyboard.js. Neue Knöpfe funktionieren von selbst.
const DIRECTIONS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const CONTROLS = 'button, input, select, textarea';
const LISTS = '#collection-list, #stock-list, #newrun-list'; // scrollen für sich
const TILES = '#collection-list .tile, #stock-list button'; // zeigen beim Anspringen gleich ihre Beschreibung
const SCROLL = 70; // Pixel je Druck, wenn es nur etwas zu lesen gibt

let last = null; // { root, rect }: letzter Platz, falls das Element beim Neuzeichnen verschwindet

/** Neuer Bildschirm: Der alte Platz gilt nicht mehr. */
export function forgetPlace() {
  last = null;
}

const place = (el) => {
  const { left, right, top, bottom } = el.getBoundingClientRect();
  return { left, right, top, bottom, group: el.closest(LISTS), el };
};

/** Alles Bedienbare; weggescrollte Einträge einer Liste nur, wenn man schon in ihr ist. */
function targets(root, group) {
  return [...root.querySelectorAll(CONTROLS)].filter((el) => !el.disabled && el.getClientRects().length).map(place).filter((r) => {
    if (!r.group || r.group === group) return true;
    const box = r.group.getBoundingClientRect();
    const y = (r.top + r.bottom) / 2;
    return y > box.top && y < box.bottom;
  });
}

/** Diese Tasten braucht das Element selbst: Regler, Textfeld und Auswahl links/rechts. */
const keeps = (el, dir) => (dir === 'left' || dir === 'right') && el?.matches('input:not([type="checkbox"]), select, textarea');

/** Reine Übersichten haben nichts zum Anspringen und scrollen stattdessen. */
function scrolled(root, from, dir) {
  const box = root.querySelector('.deck-stats');
  if (!box || dir === 'left' || dir === 'right') return false;
  const { top, bottom } = box.getBoundingClientRect();
  const down = dir === 'down';
  const room = down ? box.scrollHeight - box.clientHeight - box.scrollTop : box.scrollTop;
  // von den Reitern nach unten oder vom Knopf darunter oder daneben nach oben
  if (room < 1 || (down ? from.bottom > top + 3 : from.top < Math.min(bottom, top + 40))) return false;
  box.scrollTop += down ? SCROLL : -SCROLL;
  return true;
}

function jump(target) {
  target.el.focus();
  last = { ...last, rect: place(target.el) };
  if (target.el.matches(TILES) && target.el.getAttribute('aria-pressed') !== 'true') target.el.click();
  if (!target.el.matches('.tile:not([data-key])')) sound.tap(); // die übrigen klicken schon selbst
}

function move(root, dir) {
  const active = root.contains(document.activeElement) && document.activeElement.matches(CONTROLS) ? document.activeElement : null;
  const from = active ? place(active) : last?.root === root ? last.rect : null;
  if (from && scrolled(root, from, dir)) return;
  const rects = targets(root, from?.group).filter((r) => r.el !== active);
  const target = from ? nextFocus(from, rects, dir) : rects.find((r) => !r.el.closest('.tabs')) ?? rects[0];
  if (!target) return;
  last = { root };
  jump(target);
}

/** Enter auf einem schon gewählten Eintrag führt weiter zu dem, was man damit tun kann. Unter „Module & Deck“ öffnet es die Details (ui/shop.js). */
function onward(root) {
  const next = ['#newrun-start', '#stock-apply', '#stock-close', '#collection-close']
    .flatMap((query) => [...root.querySelectorAll(query)]).find((el) => !el.disabled && el.getClientRects().length);
  next?.focus();
  sound.tap();
}

/** getRoot(): das offene Fenster oder null, solange die Runde läuft. turnPage(±1): blättert in der Anleitung. */
export function bindMenuKeys({ getRoot, turnPage }) {
  document.addEventListener('focusin', ({ target }) => {
    const root = getRoot();
    if (root?.contains(target) && target.matches(CONTROLS)) last = { root, rect: place(target) };
  });
  window.addEventListener('keydown', (e) => {
    const root = getRoot();
    if (!root || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const { activeElement: active } = document;
    const dir = DIRECTIONS[e.key];
    if (dir) {
      if (root.id === 'howto') {
        e.preventDefault();
        if (dir === 'left' || dir === 'right') turnPage(dir === 'right' ? 1 : -1);
        else move(root, dir === 'up' ? 'left' : 'right'); // die Knöpfe liegen nebeneinander
        return;
      }
      if (keeps(active, dir)) return;
      e.preventDefault();
      // Eine noch gehaltene Taste aus der Runde soll hier nichts auswählen
      if (e.repeat && !root.contains(active)) return;
      move(root, dir);
      return;
    }
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (e.repeat && active?.matches('button, input[type="checkbox"]')) {
      e.preventDefault(); // gehalten löst nichts mehrfach aus
    } else if (active?.matches('.picking #stock-list [aria-pressed="true"], #collection-list [aria-pressed="true"], [data-kind="modes"][aria-pressed="true"]')) {
      e.preventDefault();
      onward(root);
    } else if (e.key === 'Enter' && active?.matches('input[type="checkbox"]')) {
      e.preventDefault();
      active.click();
    }
  });
}
