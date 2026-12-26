import { EXAMPLE, SOFT, type Song } from './song';

export type Editor = 'kick' | 'clap' | 'closedHH' | 'openHH' | 'swing' | 'bass' | 'tone' | 'shape' | 'chords' | 'rhythm' | 'melody' | 'space' | 'duck' | 'sections' | 'finish';
export interface Lesson {
  title: string;
  text: string[];
  // What to try. Each is ticked by looking at the song, so there is more than one right answer.
  goals: Array<{ text: string; met(song: Song): boolean }>;
  editors: Editor[];
  // "Show Me": the song with this lesson's part filled in
  show?(song: Song): Song;
  whole?: boolean;
}

const hitAt = (row: number[], steps: number[]) => steps.every(step => row[step] > 0);
const count = (steps: Array<number | null>) => steps.filter(step => step !== null).length;
const tones = (steps: Array<number | null>) => new Set(steps.filter(step => step !== null)).size;
const drums = (song: Song, rows: Partial<Song['drums']>): Song => ({ ...song, drums: { ...song.drums, ...rows } });

export const LESSONS: Lesson[] = [
  {
    title: 'The pulse',
    text: ['A bar of music here is sixteen steps long. The machine plays them from left to right, then starts again.', 'Most dance music stands on one thing: a kick drum, evenly spaced. Four beats to a bar, and four steps to a beat.'],
    goals: [{ text: 'Put a kick on steps 1, 5, 9 and 13', met: song => hitAt(song.drums.kick, [0, 4, 8, 12]) }],
    editors: ['kick'], show: song => drums(song, { kick: EXAMPLE.kick }),
  },
  {
    title: 'The answer',
    text: ['A kick on its own only counts. A clap on the second and fourth beats answers it, and now there is a groove: low, high, low, high.', 'It is called the backbeat, and it is where people clap along.'],
    goals: [{ text: 'Put a clap on steps 5 and 13', met: song => hitAt(song.drums.clap, [4, 12]) }],
    editors: ['clap', 'kick'], show: song => drums(song, { clap: EXAMPLE.clap }),
  },
  {
    title: 'Between the beats',
    text: ['Hats fill the space between kicks. Put them exactly half way between and the beat starts to pull forward.', 'The open hat rings for longer. One is often enough.'],
    goals: [{ text: 'Put a closed or open hat on steps 3, 7, 11 and 15', met: song => [2, 6, 10, 14].every(step => song.drums.closedHH[step] > 0 || song.drums.openHH[step] > 0) }],
    editors: ['openHH', 'closedHH', 'clap', 'kick'], show: song => drums(song, { closedHH: EXAMPLE.closedHH.map(hit => (hit === 1 ? 1 : 0)) }),
  },
  {
    title: 'Feel',
    text: ['A machine plays every step equally hard and exactly on time. People do neither.', 'Press a lit step again to make it soft, and once more to clear it. Swing plays every second step a little late.'],
    goals: [
      { text: 'Make at least three hats soft', met: song => song.drums.closedHH.filter(hit => hit === SOFT).length >= 3 },
      { text: 'Turn swing up until you feel it lean', met: song => song.swing >= 0.1 },
    ],
    editors: ['closedHH', 'swing'], show: song => ({ ...drums(song, { closedHH: EXAMPLE.closedHH }), swing: EXAMPLE.swing }),
  },
  {
    title: 'One low note',
    text: ['The bass joins the drums to the tune. It can begin with a single note.', 'This song is in A minor, so A is home. The rows marked with a dot are A, low and high.'],
    goals: [
      { text: 'Start the bar on the low A', met: song => song.bass[0] === 0 },
      { text: 'Use it at least three times', met: song => song.bass.filter(row => row === 0).length >= 3 },
    ],
    editors: ['bass', 'kick'], show: song => ({ ...song, bass: EXAMPLE.bassOne }),
  },
  {
    title: 'Leave room',
    text: ['Kick and bass are both low, and when they play together the bass is harder to hear. Notes that fall between the kicks come through clearly, and make the two sound like one part.', 'Empty steps count too. A bass that never stops has no rhythm.'],
    goals: [
      { text: 'Play at least three bass notes on steps without a kick', met: song => song.bass.filter((row, step) => row !== null && !song.drums.kick[step]).length >= 3 },
      { text: 'Leave at least six steps empty', met: song => count(song.bass) > 0 && count(song.bass) <= 10 },
    ],
    editors: ['bass', 'kick'], show: song => ({ ...song, bass: EXAMPLE.bassGaps }),
  },
  {
    title: 'Five good notes',
    text: ['The rows are five notes of the scale: A, C, D, E and G, then A again. They go together in any order, so nothing you put here is wrong.', 'Moving away from A makes the ear wait. Coming back to it feels like arriving.'],
    goals: [
      { text: 'Use at least three different notes', met: song => tones(song.bass) >= 3 },
      { text: 'Keep an A on step 1', met: song => song.bass[0] === 0 || song.bass[0] === 5 },
    ],
    editors: ['bass'], show: song => ({ ...song, bass: EXAMPLE.bass }),
  },
  {
    title: 'Shape the sound',
    text: ['The same notes can growl or tap. A filter takes the top off a sound: turn Brightness up to let more of it through.', 'Pluck decides how quickly each note dies away. Low is a held note and high is a short one.'],
    goals: [
      { text: 'Move Brightness and listen to the bass change', met: song => Math.abs(song.bright - 0.35) > 0.08 },
      { text: 'Move Pluck until the bass sits well with the kick', met: song => Math.abs(song.pluck - 0.5) > 0.08 },
    ],
    editors: ['tone', 'bass'], show: song => ({ ...song, bright: EXAMPLE.bright, pluck: EXAMPLE.pluck }),
  },
  {
    title: 'Three at once',
    text: ['A chord is several notes played together. The plainest kind takes a note, skips one, takes the next, skips one, and takes one more.', 'Try notes that touch as well. They rub against each other, which is sometimes what you want.'],
    goals: [{ text: 'Build a chord from A, C and E', met: song => song.shape.join() === '0,2,4' }],
    editors: ['shape'], show: song => ({ ...song, shape: EXAMPLE.shape, rhythm: song.rhythm.some(Boolean) ? song.rhythm : EXAMPLE.plain }),
  },
  {
    title: 'Somewhere to go',
    text: ['Move that shape along the scale and you get other chords. Four of them, one to a bar, are enough for a whole song.', 'The bass follows by itself: each bar it starts from the note its chord is built on.'],
    goals: [
      { text: 'Choose at least three different chords', met: song => new Set(song.chords).size >= 3 },
      { text: 'Begin on A minor, so there is a home to leave', met: song => song.chords[0] === 0 },
    ],
    editors: ['chords'], show: song => ({ ...song, chords: EXAMPLE.chords }),
  },
  {
    title: 'When, not what',
    text: ['The same four chords can be a ballad or a house record. The difference is when they are played.', 'Chords that miss the beat push the music along. Held ones calm it down.'],
    goals: [
      { text: 'Play at least two chords in the bar', met: song => song.rhythm.filter(Boolean).length >= 2 },
      { text: 'Put at least one of them off the beat (not on 1, 5, 9 or 13)', met: song => song.rhythm.some((plays, step) => plays && step % 4 !== 0) },
    ],
    editors: ['rhythm', 'kick'], show: song => ({ ...song, rhythm: EXAMPLE.rhythm, long: false }),
  },
  {
    title: 'A tune',
    text: ['A tune is remembered for its shape and its gaps. Two bars are enough, with the second answering the first.', 'The ringed notes belong to the chord of the bar you are looking at. Land on those when you want to sound settled.'],
    goals: [
      { text: 'Write at least five notes', met: song => count(song.melody) >= 5 },
      { text: 'Use both bars', met: song => count(song.melody.slice(0, 16)) > 0 && count(song.melody.slice(16)) > 0 },
      { text: 'Leave more steps empty than full', met: song => count(song.melody) > 0 && count(song.melody) < 16 },
    ],
    editors: ['melody'], show: song => ({ ...song, melody: EXAMPLE.melody }),
  },
  {
    title: 'A room to play in',
    text: ['Everything so far sounds as if it were pressed against your ear. Reverb is the sound of a room, and pushes things away from you.', 'Echo repeats the tune, a little quieter each time. The bass gets almost none of either, because low notes blur.'],
    goals: [
      { text: 'Add some room', met: song => song.reverb >= 0.1 },
      { text: 'Add some echo', met: song => song.echo >= 0.1 },
    ],
    editors: ['space'], show: song => ({ ...song, reverb: EXAMPLE.reverb, echo: EXAMPLE.echo }),
  },
  {
    title: 'Out of the way',
    text: ['When the kick lands, the bass and chords can dip for a moment and come back. The kick sounds louder though nobody turned it up.', 'A little of this is hidden. A lot of it makes the whole song breathe.'],
    goals: [{ text: 'Turn Dip up until the chords breathe with the kick', met: song => song.duck >= 0.2 }],
    editors: ['duck', 'kick'], show: song => ({ ...song, duck: EXAMPLE.duck }),
  },
  {
    title: 'Not all at once',
    text: ['You have four bars with everything in them. A song is made by taking parts away, so that there is something to bring back.', 'Each section below lasts eight bars.'],
    goals: [
      { text: 'Leave the drums out of one section', met: song => song.sections.some(section => !section.drums) },
      { text: 'Keep one section where everything plays', met: song => song.sections.some(section => Object.values(section).every(Boolean)) },
    ],
    editors: ['sections'], show: song => ({ ...song, sections: EXAMPLE.sections }), whole: true,
  },
  {
    title: 'It is a song',
    text: ['Thirty-two bars, and you put every note of them there. Give it a name.', 'Open it in Discobot to carry on. Every part arrives as you left it, on an instrument you can take apart: the sound, the notes, the sections and the mix.'],
    goals: [{ text: 'Name your song', met: song => song.name.trim() !== '' && song.name !== 'My first song' }],
    editors: ['finish'], whole: true,
  },
];

// A lesson is of no use without what comes before it. Whoever jumps ahead gets the parts they went past,
// and only where they have nothing of their own.
export function fillBefore(song: Song, lesson: number): { song: Song; filled: string[] } {
  const filled: string[] = [];
  let next = song;
  const fill = (from: number, name: string, empty: boolean, patch: (song: Song) => Song) => { if (lesson >= from && empty) { next = patch(next); filled.push(name); } };
  fill(4, 'drums', Object.values(song.drums).every(row => row.every(hit => !hit)), song => ({ ...song, drums: { kick: EXAMPLE.kick, clap: EXAMPLE.clap, closedHH: EXAMPLE.closedHH, openHH: EXAMPLE.openHH }, swing: song.swing || EXAMPLE.swing }));
  fill(7, 'bass', count(song.bass) === 0, song => ({ ...song, bass: EXAMPLE.bass }));
  // The chord lesson is about which notes, so a rhythm to hear them in is always there.
  if (lesson >= 8 && !next.rhythm.some(Boolean)) next = { ...next, rhythm: lesson > 10 ? EXAMPLE.rhythm : EXAMPLE.plain };
  fill(9, 'chords', song.shape.length < 2, song => ({ ...song, shape: EXAMPLE.shape }));
  if (lesson >= 10 && new Set(next.chords).size === 1) { next = { ...next, chords: EXAMPLE.chords }; if (!filled.includes('chords')) filled.push('chords'); }
  fill(12, 'melody', count(song.melody) === 0, song => ({ ...song, melody: EXAMPLE.melody }));
  return { song: next, filled };
}
