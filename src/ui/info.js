import { t } from './i18n.js';
import { described, pieceTags, rich } from './rich.js';

// Effekte nachlesen: Mauszeiger darüber oder lange drücken.
const LONG_PRESS = 450; // ms, länger als ein Tippen in touch.js
const MOVE_LIMIT = 10;
const box = document.getElementById('info');

/** entries: [{ title, text, boss? }], bei Steinen piece statt title */
export function showInfo(entries, x, y) {
  if (!entries?.length) {
    hideInfo();
    return;
  }
  box.replaceChildren(...entries.map(({ title, piece, text, boss }) => {
    const b = document.createElement('b');
    b.append(piece ? pieceTags(piece) : title);
    const p = document.createElement('p');
    p.append(...(boss ? rich : described)(text));
    const entry = document.createElement('div');
    entry.append(b, p);
    return entry;
  }));
  box.classList.toggle('many', entries.length > 3); // im flachen Querformat zweispaltig
  box.hidden = false;
  const { width, height } = box.getBoundingClientRect();
  const above = y - height - 24;
  box.style.left = `${Math.max(6, Math.min(x - width / 2, innerWidth - width - 6))}px`;
  box.style.top = `${above >= 6 ? above : Math.max(6, Math.min(y + 24, innerHeight - height - 6))}px`;
}

export function hideInfo() {
  box.hidden = true;
}

/** Beschreibt einen Stein oder Block, oder null, wenn er keine Fähigkeit hat. */
export function pieceEntries(piece) {
  if (!piece?.ability && !piece?.rusty) return null;
  return [{ piece, text: [piece.rusty && t('rusty'), piece.ability && t(`ability.${piece.ability}.text`)].filter(Boolean).join('. ') }];
}

/** resolve(x, y) liefert die Einträge für einen Punkt im Fenster. */
export function bindInfo(element, resolve) {
  let timer = 0;
  let start = null;
  let opened = false;
  const cancel = () => {
    clearTimeout(timer);
    start = null;
  };
  const showAt = (x, y) => showInfo(resolve(x, y), x, y);

  element.addEventListener('pointerdown', (e) => {
    cancel();
    hideInfo();
    opened = false;
    if (e.pointerType === 'mouse') return;
    start = { x: e.clientX, y: e.clientY };
    timer = setTimeout(() => {
      const entries = resolve(start.x, start.y);
      if (!entries) return;
      opened = true;
      showInfo(entries, start.x, start.y);
    }, LONG_PRESS);
  });
  element.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') {
      if (e.buttons === 0) showAt(e.clientX, e.clientY);
    } else if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > MOVE_LIMIT) {
      cancel();
      hideInfo();
    }
  });
  for (const type of ['pointerup', 'pointercancel']) {
    element.addEventListener(type, (e) => {
      cancel();
      if (e.pointerType !== 'mouse') hideInfo();
    });
  }
  element.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') hideInfo();
  });
  // Nach langem Drücken soll die Taste nicht auch noch auslösen
  element.addEventListener('click', (e) => {
    if (!opened) return;
    opened = false;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  element.addEventListener('contextmenu', (e) => e.preventDefault());
}
