// Taktlogik der Musik ohne Web Audio, damit sie sich testen lässt.
export const STEPS_PER_BEAT = 4;
export const STEPS_PER_BAR = 16;

const NAMES = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };

/** "A4" → 69 */
export function noteToMidi(name) {
  const match = /^([A-G]#?)(\d)$/.exec(name);
  if (!match || !(match[1] in NAMES)) throw new Error(`Unbekannte Note: ${name}`);
  return NAMES[match[1]] + (Number(match[2]) + 1) * 12;
}

export const midiToFreq = (midi) => 440 * 2 ** ((midi - 69) / 12);

function parseNotes(bar) {
  let step = 0;
  const events = [];
  for (const token of bar.split(' ')) {
    const [name, length] = token.split(':');
    if (!(Number(length) > 0)) throw new Error(`Länge fehlt: ${token}`);
    if (name !== '-') events.push({ step, length: Number(length), midi: noteToMidi(name) });
    step += Number(length);
  }
  return { events, steps: step };
}

function parseDrums(bar) {
  const events = [...bar].flatMap((drum, step) => {
    if (drum === '.') return [];
    if (!'ksh'.includes(drum)) throw new Error(`Unbekanntes Schlagzeug: ${drum}`);
    return [{ step, length: 1, drum }];
  });
  return { events, steps: bar.length };
}

/** Übersetzt ein Stück in Ereignisse je Spur und Schritt: tracks[name][step] = [...] */
export function compileSong(song) {
  const steps = song.bars * STEPS_PER_BAR;
  const tracks = {};
  for (const [name, bars] of Object.entries(song.tracks)) {
    if (bars.length !== song.bars) throw new Error(`${name}: ${bars.length} statt ${song.bars} Takte`);
    tracks[name] = Array.from({ length: steps }, () => []);
    bars.forEach((bar, index) => {
      const parsed = name === 'drums' ? parseDrums(bar) : parseNotes(bar);
      if (parsed.steps !== STEPS_PER_BAR) throw new Error(`${name}, Takt ${index + 1}: ${parsed.steps} Schritte`);
      for (const event of parsed.events) tracks[name][index * STEPS_PER_BAR + event.step].push(event);
    });
  }
  return { steps, stepTime: 60 / song.bpm / STEPS_PER_BEAT, layers: song.layers, tracks };
}

/** Welche Spuren sollen klingen? Im Menü nur der Bass. */
export function audibleTracks(layers, { mode, combo }) {
  return Object.fromEntries(Object.entries(layers).map(([name, from]) => [
    name, mode === 'menu' ? name === 'bass' : combo >= from,
  ]));
}

/** Schritte bis zum nächsten Vielfachen von `grid`; 0, wenn `step` genau darauf liegt. */
export const stepsUntil = (step, grid) => (grid - (step % grid)) % grid;

// Tonleitern in Halbtönen über A
const PENTATONIC = [0, 3, 5, 7, 10];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const degree = (scale, i) => scale[i % scale.length] + 12 * Math.floor(i / scale.length);

/** Ton des n-ten zündenden Blocks: stets höher als der davor und passend zu a-Moll. */
export function igniteMidi(index, count, combo) {
  // viele Blöcke: tiefer anfangen und enger steigen, sonst wird es schrill
  if (count > 16) return noteToMidi('A2') + degree(MINOR, index);
  const lift = Math.min(Math.max(combo - 1, 0), 3);
  return noteToMidi('A3') + degree(PENTATONIC, index + lift);
}

/** Ton des n-ten Rechenschritts (Fähigkeit, Combo, Modul). */
export const stepMidi = (index) => noteToMidi('A4') + degree(PENTATONIC, index % 10);
