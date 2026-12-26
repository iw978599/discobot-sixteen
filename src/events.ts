import type { DrumHitMessage } from '@discobot/engine';
import type { DrumKitId, DrumState, EffectsLoopState, Scene, SynthParameters } from '@discobot/engine';
import { applySceneMutes, songBars } from '@app/services/songPlayback';
import { expandStepNotes } from '@app/services/noteScheduling';
import { swingLate } from '@app/services/drumScheduling';
import { drumHits } from '@app/services/wavExport';
import { projectFile, type Song } from './song';

// What a song plays, as a loop of things that happen at beats: made by Discobot's own reading of the
// project, so what is heard here is what the project will play there.
export interface NoteEvent { beat: number; lane: number; note: string; velocity: number; beats: number }
export interface HitEvent { beat: number; hit: Pick<DrumHitMessage, 'instrument' | 'settings' | 'velocity'> }
export interface Loop {
  beats: number; tempo: number; notes: NoteEvent[]; hits: HitEvent[]; kit: DrumKitId;
  lanes: Array<{ id: number; params: SynthParameters }>; effects: EffectsLoopState; drumSends: any; drumReturn: number;
}
// `whole` is the song with its sections; otherwise its four bars go round with every part in.
export function loopOf(song: Song, whole: boolean): Loop {
  const played = whole ? song : { ...song, sections: song.sections.map(() => ({ drums: true, bass: true, chords: true, melody: true })) };
  const project = projectFile(played).project, order = whole ? project.song : { entries: [{ sceneId: project.scenes[0].id, repeats: 1 }], loop: true };
  const bars: Scene[] = applySceneMutes(songBars(order, project.scenes), project.synths.map((synth: any) => ({ id: synth.synthId, muted: false, solo: false })));
  const tempo = song.tempo, beat = 60 / tempo, sixteenth = beat / 4, notes: NoteEvent[] = [];
  for (const synth of project.synths) bars.forEach((bar, at) => (bar.lanes[synth.synthId] ?? []).forEach((step, index) => {
    const late = swingLate(index * sixteenth, sixteenth, synth.swing ? project.drumSwing : 0);
    for (const one of expandStepNotes(step, synth.synthParams, sixteenth, tempo, () => 0)) notes.push({ beat: at * 4 + index / 4 + (late + one.offset) / beat, lane: synth.synthId, note: one.note, velocity: step.velocity, beats: one.duration / beat });
  }));
  const drumState = project.drumState as DrumState;
  const hits = drumHits({ tempo, bars, drumState, drumKitId: project.selectedDrumKitId, drumMasterVolume: project.drumMasterVolume, drumSwing: project.drumSwing }, bars.length, 4 * beat)
    .map((hit): HitEvent => ({ beat: hit.time / beat, hit: { instrument: hit.instrument, settings: hit.settings, velocity: hit.velocity } }));
  return {
    beats: bars.length * 4, tempo, notes: notes.sort((a, b) => a.beat - b.beat), hits: hits.sort((a, b) => a.beat - b.beat), kit: project.selectedDrumKitId,
    lanes: project.synths.map((synth: any) => ({ id: synth.synthId, params: synth.synthParams })), effects: project.effectsLoop, drumSends: project.drumFx.sends, drumReturn: project.drumFx.returnLevel,
  };
}
// The events of a loop that fall between two beats counted from the first time round, each with its own beat.
export function between<T extends { beat: number }>(events: T[], length: number, from: number, to: number): Array<{ event: T; beat: number }> {
  const found: Array<{ event: T; beat: number }> = [];
  for (let lap = Math.max(0, Math.floor(from / length) - 1); lap * length < to; lap++) for (const event of events) {
    const beat = lap * length + event.beat;
    if (beat >= from && beat < to) found.push({ event, beat });
  }
  return found;
}
