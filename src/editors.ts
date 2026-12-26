import { h } from './dom';
import type { Editor } from './lessons';
import { BASS_STEPS, CHORD_NAMES, DISCOBOT, DRUMS, MIRRORBALL, PARTS, SECTION_NAMES, SOFT, TUNE_STEPS, bassMidi, chordMidi, letter, midiAt, nameOf, projectFile, sharePayload, tuneMidi, type Drum, type Song } from './song';
import { download, fileName } from './dom';

export interface Studio {
  song(): Song;
  // `run` names a slider, so that one pull of it is one step of Undo.
  change(next: Song, run?: string): void;
  taste(what: { drum: string; velocity: number } | { lane: number; notes: string[] }): void;
  say(text: string): void;
}
export interface Made { element: HTMLElement; paint(): void; bar?(bar: number): void }

// A row or block of keys, one Tab stop, moved through with the arrows.
function keys(rows: number, columns: number, label: string, cell: (row: number, column: number) => HTMLButtonElement) {
  const all = Array.from({ length: rows }, (_, row) => Array.from({ length: columns }, (_, column) => cell(row, column)));
  all.flat().forEach(button => { button.tabIndex = -1; });
  all[0][0].tabIndex = 0;
  const block = h('div', { class: 'keys', role: 'group', 'aria-label': label });
  const go = (button: HTMLButtonElement) => { for (const other of all.flat()) other.tabIndex = -1; button.tabIndex = 0; };
  block.addEventListener('focusin', event => { if (event.target instanceof HTMLButtonElement) go(event.target); });
  block.addEventListener('keydown', event => {
    const row = all.findIndex(line => line.includes(event.target as HTMLButtonElement)), column = row < 0 ? -1 : all[row].indexOf(event.target as HTMLButtonElement);
    const [down, right] = ({ ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] } as Record<string, number[]>)[event.key] ?? [];
    if (row < 0 || down === undefined) return;
    event.preventDefault();
    all[(row + down + rows) % rows][(column + right + columns) % columns].focus();
  });
  return { all, block };
}
const beatOf = (step: number) => String(Math.floor(step / 4) + 1);
const lane = (name: string, block: HTMLElement) => h('div', { class: 'lane' }, h('span', { class: 'lane-name' }, name), block);

function drumRow(studio: Studio, drum: Drum): Made {
  const name = DRUMS.find(item => item.id === drum)!.name;
  const { all, block } = keys(1, 16, name, (_, step) => h('button', { class: 'key', 'data-beat': beatOf(step), 'data-step': String(step), onClick: () => {
    const song = studio.song(), was = song.drums[drum][step], next = was === 0 ? 1 : was === 1 ? SOFT : 0;
    studio.change({ ...song, drums: { ...song.drums, [drum]: song.drums[drum].map((hit, index) => (index === step ? next : hit)) } });
    if (next) studio.taste({ drum, velocity: next });
  } }));
  return { element: lane(name, block), paint() {
    all[0].forEach((button, step) => { const hit = studio.song().drums[drum][step]; button.setAttribute('aria-pressed', String(hit > 0)); button.classList.toggle('soft', hit === SOFT); button.setAttribute('aria-label', `${name} step ${step + 1}${hit === SOFT ? ', soft' : ''}`); });
  } };
}

// Notes over sixteen steps, one at a time: high at the top.
function noteGrid(studio: Studio, options: { name: string; lane: number; rows: number; home: number[]; midi(row: number): number; read(song: Song): Array<number | null>; write(song: Song, steps: Array<number | null>): Song; first(): number; ringed?(row: number): boolean }): Made {
  const rowAt = (line: number) => options.rows - 1 - line;
  const { all, block } = keys(options.rows, 16, options.name, (line, column) => h('button', { class: 'key note', 'data-beat': beatOf(column), 'data-step': String(column), onClick: () => {
    const song = studio.song(), step = options.first() + column, row = rowAt(line), steps = [...options.read(song)], next = steps[step] === row ? null : row;
    steps[step] = next;
    studio.change(options.write(song, steps));
    if (next !== null) studio.taste({ lane: options.lane, notes: [nameOf(options.midi(row))] });
  } }));
  block.classList.add('grid');
  const names = h('div', { class: 'note-names', 'aria-hidden': 'true' }, ...all.map((_, line) => h('span', { class: options.home.includes(rowAt(line)) ? 'home' : '' }, letter(options.midi(rowAt(line))))));
  return { element: h('div', { class: 'lane tall' }, h('span', { class: 'lane-name' }, options.name), h('div', { class: 'grid-box' }, names, block)), paint() {
    const steps = options.read(studio.song());
    all.forEach((line, index) => line.forEach((button, column) => {
      const row = rowAt(index), on = steps[options.first() + column] === row;
      button.setAttribute('aria-pressed', String(on)); button.classList.toggle('ringed', options.ringed?.(row) ?? false);
      button.setAttribute('aria-label', `${options.name} ${nameOf(options.midi(row))} step ${options.first() + column + 1}`);
    }));
  } };
}

let sliders = 0;
function slider(studio: Studio, name: string, ends: [string, string], read: (song: Song) => number, write: (song: Song, value: number) => Song, most = 1): Made {
  const id = `slider-${++sliders}`;
  const input = h('input', { type: 'range', id, min: '0', max: String(most), step: '0.01', onInput: () => studio.change(write(studio.song(), Number(input.value)), name) });
  const shown = h('output', { for: id });
  return { element: h('div', { class: 'slider' }, h('label', { for: id }, name), shown, input, h('div', { class: 'ends', 'aria-hidden': 'true' }, h('span', {}, ends[0]), h('span', {}, ends[1]))), paint() { const value = read(studio.song()); input.value = String(value); shown.textContent = `${Math.round(value / most * 100)}%`; } };
}
const together = (...made: Made[]): Made => ({ element: h('div', { class: 'stack' }, ...made.map(item => item.element)), paint() { made.forEach(item => item.paint()); }, bar(bar) { made.forEach(item => item.bar?.(bar)); } });

function shapeEditor(studio: Studio): Made {
  const { all, block } = keys(1, 7, 'Notes of the chord', (_, step) => h('button', { class: 'key wide', 'aria-label': letter(midiAt(step, 57)), disabled: false, onClick: () => {
    if (step === 0) { studio.say('A stays: it is the note this chord is built on.'); return; }
    const song = studio.song(), shape = song.shape.includes(step) ? song.shape.filter(item => item !== step) : [...song.shape, step].sort((a, b) => a - b);
    studio.change({ ...song, shape }); studio.taste({ lane: 2, notes: chordMidi(0, shape).map(nameOf) });
  } }, letter(midiAt(step, 57))));
  return { element: lane('Chord', block), paint() { all[0].forEach((button, step) => button.setAttribute('aria-pressed', String(studio.song().shape.includes(step)))); } };
}
function chordEditor(studio: Studio): Made {
  const bars = [0, 1, 2, 3].map(bar => {
    const select = h('select', { id: `chord-${bar}`, onChange: () => { const song = studio.song(), degree = Number(select.value); studio.change({ ...song, chords: song.chords.map((chord, index) => (index === bar ? degree : chord)) }); studio.taste({ lane: 2, notes: chordMidi(degree, song.shape).map(nameOf) }); } }, ...CHORD_NAMES.map((name, degree) => h('option', { value: String(degree) }, name)));
    const notes = h('p', { class: 'chord-notes' });
    return { select, notes, box: h('div', { class: 'chord' }, h('label', { for: `chord-${bar}` }, `Bar ${bar + 1}`), select, notes) };
  });
  return { element: h('div', { class: 'chords' }, ...bars.map(bar => bar.box)), paint() { bars.forEach((bar, index) => { const degree = studio.song().chords[index]; bar.select.value = String(degree); bar.notes.textContent = chordMidi(degree, studio.song().shape).map(letter).join(' '); }); }, bar(at) { bars.forEach((bar, index) => bar.box.classList.toggle('now', index === at)); } };
}
function rhythmEditor(studio: Studio): Made {
  const { all, block } = keys(1, 16, 'Chords', (_, step) => h('button', { class: 'key', 'data-beat': beatOf(step), 'data-step': String(step), 'aria-label': `Chord step ${step + 1}`, onClick: () => { const song = studio.song(); studio.change({ ...song, rhythm: song.rhythm.map((plays, index) => (index === step ? !plays : plays)) }); if (!song.rhythm[step]) studio.taste({ lane: 2, notes: chordMidi(song.chords[0], song.shape).map(nameOf) }); } }));
  const long = h('button', { class: 'switch', role: 'switch', onClick: () => { const song = studio.song(); studio.change({ ...song, long: !song.long }); } }, 'Hold each chord until the next');
  return { element: h('div', { class: 'stack' }, lane('Chords', block), long), paint() { all[0].forEach((button, step) => button.setAttribute('aria-pressed', String(studio.song().rhythm[step]))); long.setAttribute('aria-checked', String(studio.song().long)); } };
}
function melodyEditor(studio: Studio): Made {
  let half = 0;
  const grid = noteGrid(studio, { name: 'Melody', lane: 3, rows: TUNE_STEPS.length, home: [0, 5], midi: tuneMidi, first: () => half * 16, read: song => song.melody, write: (song, melody) => ({ ...song, melody }),
    ringed: row => { const song = studio.song(); return chordMidi(song.chords[half], song.shape).some(midi => midi % 12 === tuneMidi(row) % 12); } });
  const tabs = [0, 1].map(index => h('button', { class: 'half', onClick: () => { half = index; paint(); } }, `Bar ${index + 1}`));
  const paint = () => { grid.paint(); tabs.forEach((tab, index) => tab.setAttribute('aria-pressed', String(index === half))); };
  return { element: h('div', { class: 'stack' }, h('div', { class: 'halves', role: 'group', 'aria-label': 'Bar of the melody' }, ...tabs), grid.element), paint, bar(bar) { grid.element.dataset.away = String(bar % 2 !== half); tabs.forEach((tab, index) => tab.classList.toggle('now', index === bar % 2)); } };
}
function sectionEditor(studio: Studio): Made {
  const boxes = SECTION_NAMES.map((name, index) => {
    const buttons = PARTS.map(part => h('button', { class: 'part', 'aria-label': `${part.name} in ${name}`, onClick: () => { const song = studio.song(); studio.change({ ...song, sections: song.sections.map((section, at) => (at === index ? { ...section, [part.id]: !section[part.id] } : section)) }); } }, part.name));
    return { buttons, box: h('div', { class: 'section', role: 'group', 'aria-label': name }, h('h3', {}, name), ...buttons) };
  });
  return { element: h('div', { class: 'sections' }, ...boxes.map(item => item.box)), paint() { boxes.forEach((item, index) => item.buttons.forEach((button, at) => button.setAttribute('aria-pressed', String(studio.song().sections[index][PARTS[at].id])))); }, bar(bar) { boxes.forEach((item, index) => item.box.classList.toggle('now', index === Math.floor(bar / 8))); } };
}
function finishEditor(studio: Studio): Made {
  const name = h('input', { type: 'text', id: 'song-name', maxlength: 60, autocomplete: 'off', onInput: () => studio.change({ ...studio.song(), name: name.value }, 'name') });
  const discobot = h('a', { class: 'big', target: '_blank', rel: 'noopener' }, 'Open in Discobot'), ball = h('a', { class: 'plain', target: '_blank', rel: 'noopener' }, 'Watch It in Mirrorball');
  let link = '', turn = 0;
  const copy = h('button', { class: 'plain', onClick: () => { navigator.clipboard.writeText(link).then(() => studio.say('Link copied. Whoever opens it hears your song.'), () => studio.say('The link could not be copied here. Open it in Discobot and copy the address.')); } }, 'Copy Link');
  const save = h('button', { class: 'plain', onClick: () => download(new Blob([JSON.stringify(projectFile(studio.song()))], { type: 'application/json' }), `${fileName(studio.song().name)}.json`) }, 'Save Project File');
  return { element: h('div', { class: 'finish' }, h('label', { for: 'song-name' }, 'Name'), name, discobot, h('div', { class: 'more' }, ball, copy, save), h('p', { class: 'small' }, 'The song travels inside the link itself. Nothing is uploaded.')), paint() {
    if (document.activeElement !== name) name.value = studio.song().name;
    const mine = ++turn;
    void sharePayload(studio.song()).then(payload => { if (mine !== turn) return; link = `${DISCOBOT}#song=${payload}`; discobot.href = link; ball.href = `${MIRRORBALL}#song=${payload}`; });
  } };
}

export function makeEditor(editor: Editor, studio: Studio): Made {
  switch (editor) {
    case 'kick': case 'clap': case 'closedHH': case 'openHH': return drumRow(studio, editor);
    case 'swing': return slider(studio, 'Swing', ['Straight', 'Loose'], song => song.swing, (song, swing) => ({ ...song, swing }), 0.5);
    case 'bass': return noteGrid(studio, { name: 'Bass', lane: 1, rows: BASS_STEPS.length, home: [0, 5], midi: row => bassMidi(row), first: () => 0, read: song => song.bass, write: (song, bass) => ({ ...song, bass }) });
    case 'tone': return together(slider(studio, 'Brightness', ['Dark', 'Bright'], song => song.bright, (song, bright) => ({ ...song, bright })), slider(studio, 'Pluck', ['Held', 'Short'], song => song.pluck, (song, pluck) => ({ ...song, pluck })));
    case 'shape': return shapeEditor(studio);
    case 'chords': return chordEditor(studio);
    case 'rhythm': return rhythmEditor(studio);
    case 'melody': return melodyEditor(studio);
    case 'space': return together(slider(studio, 'Room', ['Close', 'Far away'], song => song.reverb, (song, reverb) => ({ ...song, reverb })), slider(studio, 'Echo', ['None', 'A lot'], song => song.echo, (song, echo) => ({ ...song, echo })));
    case 'duck': return slider(studio, 'Dip', ['Steady', 'Breathing'], song => song.duck, (song, duck) => ({ ...song, duck }));
    case 'sections': return sectionEditor(studio);
    case 'finish': return finishEditor(studio);
  }
}
