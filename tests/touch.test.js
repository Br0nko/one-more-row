import assert from 'node:assert/strict';
import test from 'node:test';
import { bindGestures, GLIDE } from '../src/ui/touch.js';

/** Feld mit 30er Blöcken; resting: Der erste Schritt einer neuen Geste legt ab. */
function setup(t, { resting = false } = {}) {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const on = {};
  const log = [];
  let stone = 0;
  let time = 0;
  bindGestures({ addEventListener: (type, fn) => { on[type] = fn; }, ownerDocument: { addEventListener() {} } }, {
    getCellSize: () => 30, getStone: () => stone, onCommand: (name) => log.push(name),
    onLower: (fresh) => {
      if (fresh && resting) {
        log.push('drop');
        stone += 1;
      } else log.push('lower');
    },
  });
  const send = (type, x, y) => on[type]({ pointerId: 1, button: 0, clientX: x, clientY: y, timeStamp: (time += 20) });
  return {
    log, down: (x, y) => send('pointerdown', x, y), move: (x, y) => send('pointermove', x, y), up: () => send('pointerup', 0, 0),
    wait: (rows) => t.mock.timers.tick(rows * GLIDE), place: () => { stone += 1; }, take: () => log.splice(0),
  };
}

test('Nach unten wischen und halten senkt gleichmäßig, Loslassen hält an', (t) => {
  const f = setup(t);
  f.down(100, 100);
  f.move(100, 135);
  assert.deepEqual(f.take(), ['lower']);
  f.wait(4);
  assert.deepEqual(f.take(), Array(4).fill('lower'));
  f.move(100, 300); // weiter ziehen macht nicht schneller
  assert.deepEqual(f.take(), []);
  f.up();
  f.wait(5);
  assert.deepEqual(f.take(), []);
});

test('Beim Sinken lässt sich der Stein lenken, ein Zug nach oben hält ihn an', (t) => {
  const f = setup(t);
  f.down(100, 100);
  f.move(100, 135);
  f.take();
  f.move(140, 140);
  f.wait(1);
  assert.deepEqual(f.take(), ['right', 'lower']);
  f.move(140, 120);
  f.wait(3);
  assert.deepEqual(f.take(), []);
});

test('Ein neuer Wisch nach unten legt den aufliegenden Stein ab, der nächste sinkt nicht mit', (t) => {
  const f = setup(t, { resting: true });
  f.down(100, 100);
  f.move(100, 135);
  f.wait(5);
  f.move(100, 200);
  f.move(160, 200);
  assert.deepEqual(f.take(), ['drop']);
});

test('Wer erst schiebt oder weiter hält, legt nicht ab', (t) => {
  const f = setup(t, { resting: true });
  f.down(100, 100);
  f.move(135, 100);
  f.move(135, 140);
  f.wait(2);
  assert.deepEqual(f.take(), ['right', 'lower', 'lower', 'lower']);
});

test('Legt die Taste den Stein ab, endet das Sinken; Tippen dreht', (t) => {
  const f = setup(t);
  f.down(100, 100);
  f.move(100, 135);
  f.take();
  f.place();
  f.wait(3);
  assert.deepEqual(f.take(), []);
  f.up();
  f.down(50, 50);
  f.up();
  assert.deepEqual(f.take(), ['rotateCw']);
});
