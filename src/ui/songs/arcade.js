// Hauptstück: 16 Takte in a-Moll, eigene Komposition.
// Noten: "A4:3" = Ton A4 für 3 Sechzehntel, "-:2" = Pause. Jeder Takt hat 16.
// Schlagzeug: ein Zeichen je Sechzehntel, k = Bassdrum, s = Snare, h = Hi-Hat.

const bass = (root, fifth, high) =>
  `${root}:3 ${root}:1 ${high}:2 ${root}:2 ${fifth}:2 ${root}:2 ${high}:2 ${fifth}:2`;

// Achtel statt Sechzehntel: ruhiger, weil die Spur fast immer läuft
const UP_DOWN = [0, 1, 2, 3, 2, 1, 2, 1];
const LEAP = [0, 2, 1, 3, 0, 2, 3, 1];
const arp = (chord, order) => order.map((i) => `${chord.split(' ')[i]}:2`).join(' ');

const BASS = {
  Am: bass('A2', 'E3', 'A3'),
  F: bass('F2', 'C3', 'F3'),
  C: bass('C3', 'G2', 'G3'),
  G: bass('G2', 'D3', 'G3'),
  Dm: bass('D3', 'A2', 'A3'),
  E: bass('E2', 'B2', 'E3'),
};
const CHORD = {
  Am: 'A3 C4 E4 A4',
  F: 'A3 C4 F4 A4',
  C: 'G3 C4 E4 G4',
  G: 'G3 B3 D4 G4',
  Dm: 'A3 D4 F4 A4',
  E: 'G#3 B3 E4 G#4',
  Em: 'G3 B3 E4 G4',
};

const BEAT = 'k.h.s.h.k.k.s.h.';
const BEAT_END = 'k.h.s.h.k.h.s.ss';
const DRIVE = 'k.hhs.h.k.hks.hh';
const HALF = 'k.....h.s.....h.';
const FILL = 'k.h.s.h.s.s.ssss';

export default {
  bpm: 112,
  bars: 16,
  // Aufbau über zwei Durchgänge: ein Zeichen je 4 Takte, '#' = Spur spielt, ohne Eintrag immer
  form: { arp: '.#######', melody: '..#.##.#' },
  tracks: {
    bass: [
      BASS.Am, BASS.F, BASS.C, BASS.G,
      BASS.Am, BASS.F, BASS.Dm, BASS.E,
      BASS.F, BASS.G, BASS.E, BASS.Am,
      BASS.Dm, BASS.F, BASS.E, 'E2:2 E3:2 G#2:2 E3:2 B2:2 E3:2 D3:2 B2:2',
    ],
    drums: [
      BEAT, BEAT, BEAT, BEAT_END,
      BEAT, BEAT, BEAT, BEAT_END,
      DRIVE, DRIVE, DRIVE, BEAT_END,
      HALF, HALF, BEAT, FILL,
    ],
    arp: [
      arp(CHORD.Am, UP_DOWN), arp(CHORD.F, UP_DOWN), arp(CHORD.C, UP_DOWN), arp(CHORD.G, UP_DOWN),
      arp(CHORD.Am, UP_DOWN), arp(CHORD.F, UP_DOWN), arp(CHORD.Dm, UP_DOWN), arp(CHORD.E, UP_DOWN),
      arp(CHORD.F, LEAP), arp(CHORD.G, LEAP), arp(CHORD.Em, LEAP), arp(CHORD.Am, LEAP),
      arp(CHORD.Dm, UP_DOWN), arp(CHORD.F, UP_DOWN), arp(CHORD.E, LEAP), arp(CHORD.E, LEAP),
    ],
    melody: [
      'A4:3 E5:3 G5:2 E5:6 -:2',
      'F5:3 E5:3 C5:2 A4:6 -:2',
      'G4:3 C5:3 E5:2 G5:4 E5:4',
      'D5:6 B4:2 G4:4 -:4',

      'A4:3 E5:3 G5:2 E5:6 -:2',
      'F5:3 A5:3 G5:2 F5:6 -:2',
      'D5:3 F5:3 A5:2 F5:4 D5:4',
      'E5:4 G#5:4 B5:6 -:2',

      'C6:4 A5:2 F5:2 A5:6 -:2',
      'B5:4 G5:2 D5:2 G5:6 -:2',
      'G5:3 E5:3 B4:2 E5:4 G5:4',
      'A5:10 -:2 E5:2 G5:2',

      'F5:3 D5:3 A4:2 D5:6 -:2',
      'A5:3 F5:3 C5:2 F5:6 -:2',
      'E5:2 -:2 E5:2 G#5:2 B5:4 G#5:4',
      'E5:8 -:4 E4:2 G#4:2',
    ],
  },
};
