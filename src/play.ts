import { audioEngine } from '@app/hooks/browserAudio';
import { toVoiceParams, type DrumWorkletMessage, type LanesWorkletMessage } from '@discobot/engine';
import { between, loopOf, type Loop } from './events';
import type { Song } from './song';

// Plays the song round and round through Discobot's own sound engine while it is being changed. Every edit
// is heard from the next moment that has not been handed to the engine yet, about a tenth of a second on.
const AHEAD = 0.12, EVERY_MS = 25, LANES = 5;

export class Player {
  playing = false;
  private loop: Loop;
  private whole = false;
  private ready: Promise<void> | null = null;
  private synths: AudioWorkletNode | null = null;
  private drums: AudioWorkletNode | null = null;
  private lanes = new Map<number, ReturnType<typeof audioEngine.createLane>>();
  private kit: ReturnType<typeof audioEngine.createLane> | null = null;
  // The moment on the audio clock of beat 0, and the beat up to which everything has been handed over.
  private origin = 0; private cursor = 0; private timer = 0; private ids = 1;
  constructor(song: Song) { this.loop = loopOf(song, false); }

  private lane(message: LanesWorkletMessage) { this.synths?.port.postMessage(message); }
  private drum(message: DrumWorkletMessage) { this.drums?.port.postMessage(message); }
  private open(): Promise<void> {
    return this.ready ??= audioEngine.loadWorklet().then(() => {
      const context = audioEngine.getContext();
      this.synths = new AudioWorkletNode(context, 'lanes-processor', { numberOfInputs: 0, numberOfOutputs: LANES, outputChannelCount: Array(LANES).fill(2) });
      this.drums = new AudioWorkletNode(context, 'drum-processor', { numberOfOutputs: 3, outputChannelCount: [2, 2, 2] });
      audioEngine.setEffectsLoop(this.loop.effects);
      for (const { id } of this.loop.lanes) { const lane = audioEngine.createLane('synth'); lane.setVolume(1); this.synths.connect(lane.input, id - 1); this.lanes.set(id, lane); }
      this.kit = audioEngine.createLane('drums', ['delay', 'reverb']); this.kit.setVolume(1);
      this.drums.connect(this.kit.input, 0); this.drums.connect(this.kit.taps.delay!, 1); this.drums.connect(this.kit.taps.reverb!, 2);
      this.settle();
    }).catch(cause => { this.ready = null; throw cause; });
  }
  // Every lane's sound and sends as the song has them now.
  private settle() {
    const { loop } = this;
    audioEngine.setEffectsTempo(loop.tempo);
    for (const { id, params } of loop.lanes) { this.lane({ lane: id, message: { type: 'params', params: toVoiceParams(params, loop.tempo) } }); this.lanes.get(id)?.setSends(params.fxSends, params.fxReturn); }
    this.kit?.setSends(loop.drumSends, loop.drumReturn);
  }
  set(song: Song, whole = this.whole) {
    const now = this.beat, before = this.loop, turned = whole !== this.whole;
    this.whole = whole; this.loop = loopOf(song, whole);
    if (!this.playing) { this.settle(); return; }
    if (turned) { this.silence(); this.start(); }
    else if (before.tempo !== this.loop.tempo) this.origin = audioEngine.getContext().currentTime - now * 60 / this.loop.tempo;
    this.settle();
  }
  // Where the music is, in beats since it began; below 0 just before it starts.
  private get beat() { return this.playing ? (audioEngine.getContext().currentTime - this.origin) * this.loop.tempo / 60 : 0; }
  // Where it is in its loop, for what is lit on the page.
  get position(): { beat: number; bar: number } | null {
    if (!this.playing) return null;
    const context = audioEngine.getContext(), beat = this.beat - (context.outputLatency || context.baseLatency || 0) * this.loop.tempo / 60;
    if (beat < 0) return null;
    const at = beat % this.loop.beats;
    return { beat: at, bar: Math.floor(at / 4) };
  }
  private start() { this.origin = audioEngine.getContext().currentTime + 0.08; this.cursor = 0; this.fill(); }
  private fill() {
    const { loop } = this, each = 60 / loop.tempo, to = this.beat + AHEAD / each, when = (beat: number) => this.origin + beat * each;
    // A page that was put to sleep carries on from now and does not play what it missed.
    if (to - this.cursor > 1) this.cursor = this.beat;
    for (const { event, beat } of between(loop.notes, loop.beats, this.cursor, to)) this.lane({ lane: event.lane, message: { type: 'noteOn', note: event.note, velocity: event.velocity, id: this.ids++, duration: event.beats * each, time: when(beat) } });
    for (const { event, beat } of between(loop.hits, loop.beats, this.cursor, to)) {
      this.drum({ type: 'hit', ...event.hit, kitId: loop.kit, time: when(beat) });
      if (event.hit.instrument === 'kick') for (const { id, params } of loop.lanes) if ((params.duck ?? 0) > 0) this.lanes.get(id)?.duck(when(beat), params.duck!);
    }
    this.cursor = Math.max(this.cursor, to);
  }
  private silence() { for (const { id } of this.loop.lanes) this.lane({ lane: id, message: { type: 'allNotesOff' } }); this.drum({ type: 'stopAll' }); }
  async play() {
    if (this.playing) return;
    if (!await audioEngine.ensureReady()) throw new Error('This browser has not let the page make sound yet. Press Play again.');
    await this.open();
    this.playing = true; this.start();
    this.timer = window.setInterval(() => this.fill(), EVERY_MS);
  }
  stop() { if (!this.playing) return; this.playing = false; clearInterval(this.timer); this.silence(); }
  // One note or drum on its own, as something is put in while nothing plays.
  async taste(what: { drum: string; velocity: number } | { lane: number; notes: string[] }) {
    if (this.playing) return;
    try {
      if (!await audioEngine.ensureReady()) return;
      await this.open();
      if ('drum' in what) { const hit = this.loop.hits.find(item => item.hit.instrument === what.drum); if (hit) this.drum({ type: 'hit', ...hit.hit, velocity: what.velocity, kitId: this.loop.kit }); }
      else for (const note of what.notes) this.lane({ lane: what.lane, message: { type: 'noteOn', note, velocity: 0.85, id: this.ids++, duration: 0.3 } });
    } catch { /* a taste that cannot be heard is no loss */ }
  }
}
