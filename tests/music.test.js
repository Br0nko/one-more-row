import assert from 'node:assert/strict';
import test from 'node:test';
import {
  audibleTracks, compileSong, igniteMidi, midiToFreq, noteToMidi, STEPS_PER_BAR, stepMidi, stepsUntil,
} from '../src/ui/sequencer.js';
import arcade from '../src/ui/songs/arcade.js';
import boss from '../src/ui/songs/boss.js';

const A_MINOR = new Set([9, 11, 0, 2, 4, 5, 7]);
const on = (mode) => Object.entries(audibleTracks(arcade.tracks, mode)).filter(([, v]) => v).map(([k]) => k);

test('Notennamen und Frequenzen', () => {
  assert.equal(noteToMidi('A4'), 69);
  assert.equal(noteToMidi('C4'), 60);
  assert.equal(midiToFreq(57), 220);
  assert.throws(() => noteToMidi('H4'));
});

test('Beide Stücke haben vier gleich lange Spuren und denselben Aufbau über zwei Durchgänge', () => {
  for (const [data, seconds] of [[arcade, 68.6], [boss, 61]]) {
    const song = compileSong(data); // wirft bei falscher Takt- oder Schrittzahl
    assert.deepEqual(Object.keys(song.tracks).sort(), ['arp', 'bass', 'drums', 'melody']);
    for (const steps of Object.values(song.tracks)) assert.equal(steps.length, 512);
    assert.ok(Math.abs(song.steps * song.stepTime - seconds) < 0.1);
    assert.deepEqual(data.form, arcade.form);
    // Bass und Schlagzeug immer, das Arpeggio ab Takt 5, die Melodie in jedem zweiten Teil etwa
    const playing = (name) => Array.from({ length: 8 }, (_, i) => (song.tracks[name].slice(i * 64, (i + 1) * 64).flat().length > 0 ? '#' : '.')).join('');
    assert.deepEqual(['bass', 'drums', 'arp', 'melody'].map(playing), ['########', '########', '.#######', '..#.##.#']);
  }
});

test('Falsch lange Takte fallen auf', () => {
  assert.throws(() => compileSong({ ...arcade, bars: 1, form: { bass: '#' }, tracks: { bass: ['A2:15'] } }), /15 Schritte/);
  assert.throws(() => compileSong({ ...arcade, bars: 2, form: { bass: '#' }, tracks: { bass: ['A2:16'] } }), /Takte/);
});

test('Tonhöhen: a-Moll, Gis nur über E-Dur, je Spur im passenden Bereich', () => {
  const range = { bass: [40, 57], arp: [55, 69], melody: [64, 84] };
  // Takte über E-Dur
  const dominants = [[arcade, [7, 14, 15]], [boss, [3, 7, 14, 15]]];
  for (const [data, dominant] of dominants) {
    const song = compileSong(data);
    for (const [name, [low, high]] of Object.entries(range)) {
      assert.ok(song.tracks[name].flat().length > 0, name);
      song.tracks[name].forEach((events, step) => {
        for (const { midi } of events) {
          assert.ok(midi >= low && midi <= high, `${name} ${midi}`);
          const isGSharp = midi % 12 === 8 && dominant.includes(Math.floor(step / STEPS_PER_BAR) % data.bars);
          assert.ok(A_MINOR.has(midi % 12) || isGSharp, `${name}, Schritt ${step}`);
        }
      });
    }
  }
});

test('Im Run spielt das ganze Stück, im Menü nur der Bass', () => {
  assert.deepEqual(on('game'), ['bass', 'drums', 'arp', 'melody']);
  assert.deepEqual(on('menu'), ['bass']);
});

test('Einsätze liegen auf Schlag und Taktende', () => {
  assert.deepEqual([0, 1, 3, 4].map((s) => stepsUntil(s, 4)), [0, 3, 1, 0]);
  assert.deepEqual([0, 1, 15, 16].map((s) => stepsUntil(s, 16)), [0, 15, 1, 0]);
});

test('Jeder zündende Block klingt höher und passt zu a-Moll', () => {
  for (const count of [8, 16, 24, 32, 40]) {
    for (const combo of [1, 2, 9]) {
      const notes = Array.from({ length: count }, (_, i) => igniteMidi(i, count, combo));
      assert.ok(notes.every((n, i) => A_MINOR.has(n % 12) && (i === 0 || n > notes[i - 1])));
      assert.ok(midiToFreq(notes.at(-1)) < 7000);
    }
  }
  assert.ok(Array.from({ length: 20 }, (_, i) => stepMidi(i)).every((n) => A_MINOR.has(n % 12)));
});
