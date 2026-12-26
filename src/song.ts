import { DEFAULT_DRUM_FX, DEFAULT_EFFECTS_LOOP, DEFAULT_PARAMS, createDefaultDrumState } from '@app/studio/studioState';
import { buildSampleSong, type Hits, type Placed, type SampleSong } from '@app/services/sampleSong';
import { createBuiltInPresets } from '@app/services/builtInPresets';
import { encodeShare } from '@app/services/shareLink';

// The song a person makes here, small enough to read. It becomes a whole Discobot project in `projectFile`,
// and everything heard and everything handed on is made from that.

export const DRUMS = [
  { id: 'openHH', name: 'Open hat' }, { id: 'closedHH', name: 'Closed hat' }, { id: 'clap', name: 'Clap' }, { id: 'kick', name: 'Kick' },
] as const;
export type Drum = typeof DRUMS[number]['id'];
export const PARTS = [{ id: 'drums', name: 'Drums' }, { id: 'bass', name: 'Bass' }, { id: 'chords', name: 'Chords' }, { id: 'melody', name: 'Melody' }] as const;
export type Part = typeof PARTS[number]['id'];
export type Section = Record<Part, boolean>;

export interface Song {
  name: string;
  tempo: number;
  // 0 is straight; 0.5 is as late as an off sixteenth goes here
  swing: number;
  // sixteen steps each: 0 is silent, 1 full, SOFT a quiet hit
  drums: Record<Drum, number[]>;
  // a row of BASS_STEPS for each of sixteen steps, or null
  bass: Array<number | null>;
  bright: number;
  pluck: number;
  // which steps of the scale a chord takes, counted from its own first note
  shape: number[];
  // the step of the scale each of the four bars' chords stands on
  chords: number[];
  rhythm: boolean[];
  long: boolean;
  // a row of TUNE_STEPS for each of thirty-two steps, or null
  melody: Array<number | null>;
  reverb: number;
  echo: number;
  duck: number;
  sections: Section[];
}
export const SOFT = 0.4;
export const SECTION_NAMES = ['Opening', 'Build', 'Main', 'Ending'];

// A minor: the white keys from A. Steps count along it, seven to an octave.
const SCALE = [0, 2, 3, 5, 7, 8, 10], NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const midiAt = (step: number, home: number) => home + 12 * Math.floor(step / 7) + SCALE[((step % 7) + 7) % 7];
export const nameOf = (midi: number) => `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;
export const letter = (midi: number) => NAMES[midi % 12];
const BASS_HOME = 33, CHORD_HOME = 57, TUNE_HOME = 69;
// Five notes of the seven, which go with nearly everything: rows of the bass and the melody grids, low to high.
export const BASS_STEPS = [0, 2, 3, 4, 6, 7], TUNE_STEPS = [0, 2, 3, 4, 6, 7, 9, 10];
// Chords that stand high on the scale are played an octave down, so four in a row stay near each other.
const settled = (degree: number) => (degree > 3 ? degree - 7 : degree);
export const bassMidi = (row: number, chord = 0) => midiAt(BASS_STEPS[row] + settled(chord), BASS_HOME);
export const tuneMidi = (row: number) => midiAt(TUNE_STEPS[row], TUNE_HOME);
export const chordMidi = (degree: number, shape: number[]) => shape.map(step => midiAt(settled(degree) + step, CHORD_HOME));
export const CHORD_NAMES = ['A minor', 'B diminished', 'C major', 'D minor', 'E minor', 'F major', 'G major'];

const none = (count: number) => Array<null>(count).fill(null), quiet = () => Array<number>(16).fill(0);
export const newSong = (): Song => ({
  name: 'My first song', tempo: 112, swing: 0,
  drums: { kick: quiet(), clap: quiet(), closedHH: quiet(), openHH: quiet() },
  bass: none(16), bright: 0.35, pluck: 0.5, shape: [0], chords: [0, 0, 0, 0], rhythm: Array(16).fill(false), long: false, melody: none(32),
  reverb: 0, echo: 0, duck: 0,
  sections: SECTION_NAMES.map(() => ({ drums: true, bass: true, chords: true, melody: true })),
});

const at = (count: number, steps: Record<number, number>) => Array.from({ length: count }, (_, step) => steps[step] ?? null);
const hits = (full: number[], soft: number[] = []) => Array.from({ length: 16 }, (_, step) => (full.includes(step) ? 1 : soft.includes(step) ? SOFT : 0));
// What "Show Me" puts in, a part at a time.
export const EXAMPLE = {
  kick: hits([0, 4, 8, 12]), clap: hits([4, 12]), closedHH: hits([2, 6, 10, 14], [0, 3, 4, 7, 8, 11, 12, 15]), openHH: hits([]), swing: 0.22,
  bassOne: at(16, { 0: 0, 4: 0, 8: 0, 12: 0 }), bassGaps: at(16, { 0: 0, 3: 0, 6: 0, 10: 0, 14: 0 }), bass: at(16, { 0: 0, 3: 0, 6: 5, 10: 4, 14: 2 }),
  bright: 0.5, pluck: 0.7, shape: [0, 2, 4], chords: [0, 5, 2, 6], plain: Array.from({ length: 16 }, (_, step) => step === 0 || step === 8), rhythm: Array.from({ length: 16 }, (_, step) => [0, 3, 6, 11].includes(step)),
  melody: at(32, { 0: 3, 3: 4, 6: 5, 10: 4, 14: 3, 16: 2, 19: 3, 22: 1, 26: 2 }), reverb: 0.4, echo: 0.35, duck: 0.6,
  sections: [
    { drums: false, bass: false, chords: true, melody: true }, { drums: true, bass: false, chords: true, melody: false },
    { drums: true, bass: true, chords: true, melody: true }, { drums: false, bass: true, chords: true, melody: false },
  ] as Section[],
};

const number = (value: unknown, low: number, high: number, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : fallback);
// What was kept in this browser, checked: it may be from an older version of this page.
export function readSong(value: unknown): Song {
  const input = (value && typeof value === 'object' ? value : {}) as Record<string, any>, base = newSong();
  const list = <T>(from: unknown, length: number, read: (item: unknown) => T): T[] => Array.from({ length }, (_, index) => read(Array.isArray(from) ? from[index] : undefined));
  const row = (count: number) => (item: unknown) => (Number.isInteger(item) && (item as number) >= 0 && (item as number) < count ? item as number : null);
  const shape = [...new Set(Array.isArray(input.shape) ? input.shape.filter((step: unknown) => Number.isInteger(step) && (step as number) > 0 && (step as number) < 7) as number[] : [])].sort((a, b) => a - b);
  return {
    name: typeof input.name === 'string' && input.name.trim() ? input.name.slice(0, 60) : base.name,
    tempo: Math.round(number(input.tempo, 70, 160, base.tempo)), swing: number(input.swing, 0, 0.5, 0),
    drums: Object.fromEntries(DRUMS.map(({ id }) => [id, list(input.drums?.[id], 16, item => (item === 1 || item === SOFT ? item : 0))])) as Song['drums'],
    bass: list(input.bass, 16, row(BASS_STEPS.length)), bright: number(input.bright, 0, 1, base.bright), pluck: number(input.pluck, 0, 1, base.pluck),
    shape: [0, ...shape], chords: list(input.chords, 4, item => row(7)(item) ?? 0), rhythm: list(input.rhythm, 16, item => item === true), long: input.long === true,
    melody: list(input.melody, 32, row(TUNE_STEPS.length)), reverb: number(input.reverb, 0, 1, 0), echo: number(input.echo, 0, 1, 0), duck: number(input.duck, 0, 1, 0),
    sections: list(input.sections, 4, item => Object.fromEntries(PARTS.map(({ id }) => [id, (item as any)?.[id] !== false])) as Section),
  };
}

// How long a note on a step lasts: until the next one, but no longer than `most` steps.
const lengthAt = (steps: ReadonlyArray<unknown>, step: number, most: number) => {
  for (let count = 1; count < most; count++) if (step + count >= steps.length || (steps[step + count] !== null && steps[step + count] !== false)) return count;
  return most;
};
const placed = <T>(steps: T[], make: (value: NonNullable<T>, step: number) => Placed): Placed[] => steps.flatMap((value, step) => (value === null || value === false ? [] : [make(value as NonNullable<T>, step)]));

const LANE = { bass: 1, chords: 2, melody: 3 } as const;
const DRUM_ROWS = ['kick', 'snare', 'openHH', 'closedHH', 'ride', 'crash', 'snare2', 'clap'] as const;
export function toSampleSong(song: Song): SampleSong {
  const bars = [0, 1, 2, 3], drums: Hits = Object.fromEntries(DRUMS.map(({ id }) => [id, song.drums[id].flatMap((strength, step) => (strength ? [[step, strength]] : []))]));
  const lanes = {
    [LANE.bass]: bars.map(bar => placed(song.bass, (row, step) => [step, nameOf(bassMidi(row, song.chords[bar])), lengthAt(song.bass, step, 3), step % 4 === 0 ? 0.95 : 0.8])),
    [LANE.chords]: bars.map(bar => placed(song.rhythm, (_, step) => [step, chordMidi(song.chords[bar], song.shape).map(nameOf), lengthAt(song.rhythm, step, song.long ? 16 : 2), 0.8])),
    [LANE.melody]: bars.map(bar => placed(song.melody.slice((bar % 2) * 16, (bar % 2) * 16 + 16), (row, step) => [step, nameOf(tuneMidi(row)), 2, step % 4 === 0 ? 0.9 : 0.75])),
  };
  const send = (reverb: number, delay: number) => ({ fxSends: { reverb: song.reverb * reverb, delay: song.echo * delay, drive: 0, phaser: 0, chorus: 0 } });
  return {
    id: 'sixteen', name: song.name.trim() || 'My first song', genre: '', hint: '', tempo: song.tempo, drumSwing: song.swing, kit: 'tr-707', drumVolume: 1, level: 1.2,
    lanes: [
      { preset: 'builtin-bass-pluck', name: 'Bass', swing: true, sound: {
        filter: { frequency: Math.round(140 * 14 ** song.bright), envAmount: 0.25 + 0.5 * song.pluck }, filterEnvelope: { decay: 0.6 - 0.52 * song.pluck },
        envelope: { decay: 0.9 - 0.75 * song.pluck, sustain: 0.8 - 0.7 * song.pluck }, duck: song.duck, ...send(0.08, 0) } },
      { preset: 'builtin-keys-suitcase', name: 'Chords', swing: true, sound: { duck: song.duck * 0.8, ...send(0.7, 0.35) } },
      { preset: 'builtin-pluck-marimba', name: 'Melody', swing: true, sound: { gain: 2.2, ...send(0.8, 1) } },
    ],
    drumSends: { reverb: song.reverb * 0.2, delay: 0, drive: 0, phaser: 0, chorus: 0 },
    effects: { delay: { enabled: true, feedback: 0.4, mix: 0.4, sync: '1/8d' }, reverb: { enabled: true, decay: 2.1, mix: 0.4 } },
    scenes: song.sections.map((section, index) => ({
      id: `sixteen-${index + 1}`, name: SECTION_NAMES[index], color: ['blue', 'teal', 'pink', 'violet'][index], bars: 4, lanes, drums: bars.map(() => drums),
      mutes: { lanes: (['bass', 'chords', 'melody'] as const).filter(part => !section[part]).map(part => LANE[part]), drums: section.drums ? [] : [...DRUM_ROWS] },
    })),
    order: SECTION_NAMES.map((_, index) => [`sixteen-${index + 1}`, 2]),
  };
}

const presets = createBuiltInPresets();
function blankFile() {
  const pattern = { id: 'blank', name: 'Blank', steps: Array.from({ length: 16 }, () => ({ active: false, velocity: 0.7 })), bars: 1 };
  return { format: 'discobot-project', formatVersion: 1, project: { version: 1, revision: 0, savedPatterns: [], name: 'Blank', tempo: 120, drumState: createDefaultDrumState(), effectsLoop: DEFAULT_EFFECTS_LOOP, drumFx: DEFAULT_DRUM_FX, synths: [{ synthId: 1, pattern, patterns: [pattern], synthParams: DEFAULT_PARAMS, synthModelId: 'generic', synthModelParams: {} }], scenes: [], song: { entries: [], loop: false } } };
}
export function projectFile(song: Song): any {
  const file = buildSampleSong(blankFile(), presets, toSampleSong(song));
  if (!file) throw new Error('The song could not be made into a project.');
  return file;
}
export const DISCOBOT = 'https://iw978599.github.io/discobot/', MIRRORBALL = 'https://iw978599.github.io/discobot-mirrorball/';
export const sharePayload = (song: Song) => encodeShare(projectFile(song));
