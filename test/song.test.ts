import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DrumCore, SynthCore, toVoiceParams } from '@discobot/engine';
import { localService } from '@app/services/localService';
import { decodeShare } from '@app/services/shareLink';
import { DEFAULT_DRUM_FX, DEFAULT_EFFECTS_LOOP, DEFAULT_PARAMS, createDefaultDrumState } from '@app/studio/studioState';
import { LESSONS, fillBefore } from '../src/lessons.ts';
import { between, loopOf } from '../src/events.ts';
import { chordMidi, letter, newSong, projectFile, readSong, sharePayload, type Song } from '../src/song.ts';

const finished = () => LESSONS.reduce((song: Song, lesson, index) => { const ready = fillBefore(song, index).song; return lesson.show ? lesson.show(ready) : ready; }, newSong());
const read = (file: unknown) => {
  localService.setDefaults({ synthParams: DEFAULT_PARAMS, drumState: createDefaultDrumState(), effectsLoop: DEFAULT_EFFECTS_LOOP, drumFx: DEFAULT_DRUM_FX });
  const answer = localService.readProjectFile(file);
  if (!answer.ok) assert.fail(answer.error);
  return answer.project;
};

test('there are sixteen lessons, none is done before it is begun, and Show Me does each', () => {
  assert.equal(LESSONS.length, 16);
  let song = newSong();
  LESSONS.forEach((lesson, index) => {
    song = fillBefore(song, index).song;
    assert.ok(lesson.goals.some(goal => !goal.met(song)), `${lesson.title} asks for something`);
    if (lesson.show) { song = lesson.show(song); for (const goal of lesson.goals) assert.ok(goal.met(song), `${lesson.title}: ${goal.text}`); }
  });
});
test('someone who goes in order is never given a part, and someone who jumps gets what was before', () => {
  let song = newSong();
  LESSONS.forEach((lesson, index) => { const { song: ready, filled } = fillBefore(song, index); assert.deepEqual(filled, [], lesson.title); song = lesson.show ? lesson.show(ready) : ready; });
  LESSONS.forEach((lesson, index) => { const { song: ready } = fillBefore(newSong(), index); assert.ok(lesson.goals.some(goal => !goal.met(ready)), `${lesson.title} still asks for something`); });
  assert.deepEqual(fillBefore(newSong(), 14).filled, ['drums', 'bass', 'chords', 'melody']);
});
test('the song is a whole Discobot project: thirty-two bars, every part named, nothing reported as damage', () => {
  const project = read(projectFile({ ...finished(), name: 'Rain on 5th <b>' }));
  assert.equal(project.name, 'Rain on 5th <b>');
  assert.deepEqual(project.synths.map(synth => synth.name), ['Bass', 'Chords', 'Melody']);
  assert.equal(project.song.entries.reduce((sum, entry) => sum + entry.repeats * 4, 0), 32);
  assert.deepEqual(project.scenes.map(scene => scene.name), ['Opening', 'Build', 'Main', 'Ending']);
  assert.equal(project.scenes[0].mutes?.drums?.kick?.muted, true);
  assert.equal(project.scenes[2].mutes?.drums?.kick?.muted, false);
});
test('an empty song, and one of random presses, can still be opened', () => {
  read(projectFile(newSong()));
  for (let seed = 1; seed < 40; seed++) {
    let at = seed; const next = (most: number) => { at = at * 48271 % 2147483647; return at % most; };
    const song = readSong({ tempo: 60 + next(120), swing: next(10) / 10, drums: { kick: Array.from({ length: 16 }, () => [0, 0.4, 1][next(3)]) }, bass: Array.from({ length: 16 }, () => next(9) - 2), chords: [next(9), next(7), next(7), next(7)], shape: [next(8), next(8), next(8)], rhythm: Array.from({ length: 16 }, () => next(2) === 1), long: next(2) === 1, melody: Array.from({ length: 32 }, () => next(12) - 3) });
    read(projectFile(song));
    assert.ok(loopOf(song, true).beats === 128);
  }
});
test('what was kept is checked, whatever it holds', () => {
  for (const bad of [null, 7, 'x', [], { drums: 4, shape: 'no', sections: [null], tempo: NaN, bass: { length: 1e9 } }]) assert.deepEqual(readSong(bad), readSong(newSong()), String(bad));
  const song = finished();
  assert.deepEqual(readSong(JSON.parse(JSON.stringify(song))), song);
});
test('a link carries the song', async () => {
  const payload = await sharePayload(finished());
  assert.ok(payload.length < 12000, `${payload.length} characters`);
  assert.equal(read(await decodeShare(payload)).synths.length, 3);
});
test('chords are the ones their names say', () => {
  assert.deepEqual([0, 5, 2, 6].map(degree => chordMidi(degree, [0, 2, 4]).map(letter).join(' ')), ['A C E', 'F A C', 'C E G', 'G B D']);
});
test('the loop plays on the beat, late where it swings, and goes round without a gap or a repeat', () => {
  const song = { ...finished(), swing: 0 }, loop = loopOf(song, false);
  assert.equal(loop.beats, 16);
  assert.deepEqual(loop.hits.filter(item => item.hit.instrument === 'kick').slice(0, 5).map(item => Number(item.beat.toFixed(6))), [0, 1, 2, 3, 4]);
  const swung = loopOf({ ...song, swing: 0.3 }, false).hits.filter(item => item.hit.instrument === 'closedHH');
  assert.ok(swung.some(item => item.beat % 0.25 > 0.01));
  const pieces = Array.from({ length: 400 }, (_, index) => between(loop.notes, loop.beats, index * 0.1, (index + 1) * 0.1)).flat(), once = between(loop.notes, loop.beats, 0, 40);
  assert.equal(pieces.length, once.length);
  const whole = loopOf(song, true);
  assert.equal(whole.hits.filter(item => item.beat < 32).length, 0, 'the opening has no drums');
  assert.ok(whole.hits.some(item => item.beat >= 32 && item.beat < 96));
});
test('the finished song sits under full scale before the limiter', () => {
  const loop = loopOf(finished(), false), rate = 24000, each = 60 / loop.tempo, frames = Math.ceil(8 * each * rate), mix = [new Float32Array(frames), new Float32Array(frames)];
  const heard: Record<string, number> = {};
  const add = (name: string, core: { process(left: Float32Array, right: Float32Array): void }) => {
    const own = [new Float32Array(frames), new Float32Array(frames)];
    for (let at = 0; at < frames; at += 128) core.process(own[0].subarray(at, at + 128), own[1].subarray(at, at + 128));
    heard[name] = Math.sqrt(own[0].reduce((sum, value) => sum + value * value, 0) / frames);
    own.forEach((channel, side) => channel.forEach((value, at) => { mix[side][at] += value; }));
  };
  const kit = new DrumCore(rate);
  for (const { beat, hit } of loop.hits) if (beat < 8) kit.trigger({ ...hit, kitId: loop.kit, time: beat * each });
  add('drums', kit);
  for (const { id, params } of loop.lanes) {
    const core = new SynthCore(rate); core.setParams(toVoiceParams(params, loop.tempo));
    loop.notes.forEach((note, index) => { if (note.lane === id && note.beat < 8) core.noteOn({ note: note.note, velocity: note.velocity, id: index, duration: note.beats * each, time: note.beat * each }); });
    add(`lane ${id}`, core);
  }
  const peak = 0.7 * mix[0].reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  console.log(`# levels ${Object.entries(heard).map(([name, value]) => `${name} ${value.toFixed(3)}`).join(', ')}; peak at the master ${peak.toFixed(2)}`);
  assert.ok(peak > 0.25 && peak < 1, `${peak}`);
  for (const [name, value] of Object.entries(heard)) assert.ok(value > 0.01, `${name} is heard`);
});
