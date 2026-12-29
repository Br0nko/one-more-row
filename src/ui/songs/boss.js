// Boss-Stück: 16 Takte in a-Moll, schneller und enger als das Hauptstück, eigene Komposition.
// Schema wie in arcade.js.

/** Treibender Bass: Grundton im Achtelpuls, zum Taktende eine Wendung. */
const pulse = (root, turn, last) => `${root}:2 ${root}:1 ${root}:1 ${turn}:2 ${root}:2 ${root}:2 ${root}:2 ${turn}:2 ${last}:2`;
const BASS = {
  Am: pulse('A2', 'C3', 'E3'),
  F: pulse('F2', 'A2', 'C3'),
  G: pulse('G2', 'B2', 'D3'),
  Dm: pulse('D3', 'F3', 'A2'),
  E: pulse('E2', 'G#2', 'B2'),
};

const CHORD = {
  Am: 'A3 E4 C4 A4',
  F: 'A3 F4 C4 A4',
  G: 'G3 D4 B3 G4',
  Dm: 'A3 F4 D4 A4',
  E: 'G#3 E4 B3 G#4',
};
const arp = (chord, order) => order.map((i) => `${chord.split(' ')[i]}:2`).join(' ');
const CIRCLE = [0, 2, 1, 3, 0, 2, 1, 2];
const CLIMB = [0, 2, 1, 3, 1, 2, 3, 1];

const MARCH = 'k..hs.h.k.k.s.h.';
const MARCH_END = 'k..hs.h.k.s.s.ss';
const RUSH = 'k.h.s.hhk.hks.hh';
const STOP = 'k.......s.......';
const FILL = 'k.s.k.s.ssk.ssss';

const LINE = ['Am', 'Am', 'F', 'E', 'Am', 'G', 'Dm', 'E', 'Dm', 'Am', 'F', 'G', 'F', 'Dm', 'E', 'E'];

export default {
  bpm: 126,
  bars: 16,
  layers: { bass: 0, drums: 0, arp: 1, melody: 3 },
  tracks: {
    bass: LINE.map((name) => BASS[name]),
    drums: [
      MARCH, MARCH, MARCH, MARCH_END,
      MARCH, MARCH, MARCH, MARCH_END,
      RUSH, RUSH, RUSH, MARCH_END,
      STOP, STOP, RUSH, FILL,
    ],
    arp: LINE.map((name, bar) => arp(CHORD[name], bar < 8 ? CIRCLE : CLIMB)),
    melody: [
      'E5:2 -:2 E5:1 F5:1 E5:2 C5:4 A4:4',
      'E5:2 -:2 E5:1 F5:1 E5:2 A5:6 -:2',
      'C6:3 A5:3 F5:2 A5:4 F5:4',
      'E5:3 G#5:3 B5:2 E5:6 -:2',

      'E5:2 -:2 E5:1 F5:1 E5:2 C5:4 A4:4',
      'D5:2 -:2 D5:1 E5:1 D5:2 G5:6 -:2',
      'F5:3 E5:3 D5:2 A5:4 F5:4',
      'E5:2 G#5:2 E5:2 B4:2 E5:6 -:2',

      'A5:4 F5:4 D5:4 F5:4',
      'E5:4 C5:4 A4:6 -:2',
      'F5:2 G5:2 A5:4 C6:4 A5:4',
      'B5:4 G5:4 D5:6 -:2',

      'C5:8 F5:8',
      'D5:8 A5:8',
      'G#5:2 -:2 G#5:2 B5:2 G#5:4 E5:4',
      'B4:2 E5:2 G#5:2 B5:2 E5:4 -:4',
    ],
  },
};
