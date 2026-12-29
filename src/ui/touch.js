const TAP_DISTANCE = 10; // CSS-Pixel
const TAP_TIME = 400; // ms
const FLICK_SPEED = 1.2; // CSS-Pixel pro ms; schneller nach unten zählt nicht als Senken

/**
 * Gesten auf dem Feld: seitlich wischen schiebt, tippen dreht, langsam ziehen senkt.
 * Ein schneller Wisch nach unten tut absichtlich nichts, abgelegt wird nur per Taste.
 */
export function bindGestures(element, { getCellSize, onCommand }) {
  let g = null;

  element.addEventListener('pointerdown', (e) => {
    if (g || e.button !== 0) return;
    element.setPointerCapture?.(e.pointerId);
    g = {
      id: e.pointerId, startX: e.clientX, startY: e.clientY, startTime: e.timeStamp,
      anchorX: e.clientX, anchorY: e.clientY, lastY: e.clientY, lastTime: e.timeStamp,
      dragged: false,
    };
  });

  element.addEventListener('pointermove', (e) => {
    if (e.pointerId !== g?.id) return;
    if (Math.hypot(e.clientX - g.startX, e.clientY - g.startY) > TAP_DISTANCE) g.dragged = true;

    const speed = (e.clientY - g.lastY) / Math.max(1, e.timeStamp - g.lastTime);
    g.lastY = e.clientY;
    g.lastTime = e.timeStamp;

    const step = Math.min(40, Math.max(20, getCellSize()));
    const dx = e.clientX - g.anchorX;
    const dy = e.clientY - g.anchorY;
    if (Math.abs(dx) >= step && Math.abs(dx) >= Math.abs(dy)) {
      const count = Math.trunc(dx / step);
      g.anchorX += count * step;
      g.anchorY = e.clientY;
      for (let i = 0; i < Math.abs(count); i++) onCommand(count < 0 ? 'left' : 'right');
    } else if (dy < 0 || speed > FLICK_SPEED) {
      g.anchorY = e.clientY;
    } else if (dy >= step) {
      const count = Math.trunc(dy / step);
      g.anchorY += count * step;
      g.anchorX = e.clientX;
      for (let i = 0; i < count; i++) onCommand('lower');
    }
  });

  element.addEventListener('pointerup', (e) => {
    if (e.pointerId !== g?.id) return;
    const tap = !g.dragged && e.timeStamp - g.startTime < TAP_TIME;
    g = null;
    if (tap) onCommand('rotateCw');
  });

  element.addEventListener('pointercancel', (e) => {
    if (e.pointerId === g?.id) g = null;
  });

  // iOS ignoriert user-scalable=no
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  element.addEventListener('contextmenu', (e) => e.preventDefault());
}
