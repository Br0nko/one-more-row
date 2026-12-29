const TAP_DISTANCE = 10; // CSS-Pixel
const TAP_TIME = 400; // ms
export const GLIDE = 90; // ms je Reihe, solange der Finger nach dem Wisch nach unten liegen bleibt

/**
 * Gesten auf dem Feld: tippen dreht, seitlich wischen schiebt, nach unten wischen und halten lässt
 * den Stein gleichmäßig sinken. Dabei lässt er sich weiter seitlich lenken, ein Zug nach oben hält ihn an.
 * onLower(fresh): eine Reihe tiefer; fresh ist nur der erste Schritt einer neuen Geste, die gleich nach unten
 * geht. Er darf einen aufliegenden Stein ablegen. getStone(): Nummer des Steins. Ist er abgelegt, endet die Geste.
 */
export function bindGestures(element, { getCellSize, getStone, onCommand, onLower }) {
  let g = null;
  let timer = 0;

  const halt = () => {
    clearInterval(timer);
    timer = 0;
  };
  const over = () => getStone() !== g.stone;

  function lower(fresh) {
    if (over()) halt();
    else onLower(fresh);
  }

  element.addEventListener('pointerdown', (e) => {
    if (g || e.button !== 0) return;
    element.setPointerCapture?.(e.pointerId);
    g = {
      id: e.pointerId, startX: e.clientX, startY: e.clientY, startTime: e.timeStamp,
      anchorX: e.clientX, anchorY: e.clientY, stone: getStone(), dragged: false, used: false,
    };
  });

  element.addEventListener('pointermove', (e) => {
    if (e.pointerId !== g?.id) return;
    if (Math.hypot(e.clientX - g.startX, e.clientY - g.startY) > TAP_DISTANCE) g.dragged = true;
    if (over()) {
      halt();
      return;
    }

    const step = Math.min(40, Math.max(20, getCellSize()));
    const dx = e.clientX - g.anchorX;
    const dy = e.clientY - g.anchorY;
    // Beim Sinken zählt die Richtung nicht mehr, dafür darf der Finger etwas mehr zittern
    const width = timer ? step * 1.25 : step;
    if (Math.abs(dx) >= width && (timer || Math.abs(dx) >= Math.abs(dy))) {
      const count = Math.trunc(dx / width);
      g.anchorX += count * width;
      if (!timer) g.anchorY = e.clientY;
      g.used = true;
      for (let i = 0; i < Math.abs(count); i++) onCommand(count < 0 ? 'left' : 'right');
    } else if (timer) {
      if (dy > 0) g.anchorY = e.clientY; // tiefster Punkt, von dort zählt der Zug nach oben
      else if (dy <= -step / 2) {
        halt();
        g.anchorY = e.clientY;
      }
    } else if (dy < 0) {
      g.anchorY = e.clientY;
    } else if (dy >= step) {
      const fresh = !g.used;
      g.used = true;
      g.anchorX = e.clientX;
      g.anchorY = e.clientY;
      timer = setInterval(lower, GLIDE, false);
      lower(fresh);
      if (over()) halt();
    }
  });

  element.addEventListener('pointerup', (e) => {
    if (e.pointerId !== g?.id) return;
    const tap = !g.dragged && e.timeStamp - g.startTime < TAP_TIME;
    halt();
    g = null;
    if (tap) onCommand('rotateCw');
  });

  for (const type of ['pointercancel', 'lostpointercapture']) {
    element.addEventListener(type, (e) => {
      if (e.pointerId !== g?.id) return;
      halt();
      g = null;
    });
  }

  // iOS ignoriert user-scalable=no
  element.ownerDocument.addEventListener('gesturestart', (e) => e.preventDefault());
  element.addEventListener('contextmenu', (e) => e.preventDefault());
}
