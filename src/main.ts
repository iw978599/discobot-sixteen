import '@fontsource-variable/gabarito';
import './style.css';
import { h } from './dom';
import { LESSONS, fillBefore } from './lessons';
import { makeEditor, type Made, type Studio } from './editors';
import { newSong, readSong, type Song } from './song';
import { Player } from './play';

// Kept in this browser only, under a name of this page's own.
const KEEP = 'discobot_sixteen_v1';
interface Kept { song: Song; lesson: number; done: boolean[] }
function kept(): Kept {
  let from: any = null;
  try { from = JSON.parse(localStorage.getItem(KEEP) ?? 'null'); } catch { /* nothing readable: a new start */ }
  return { song: from ? readSong(from.song) : newSong(), lesson: Number.isInteger(from?.lesson) && LESSONS[from.lesson] ? from.lesson : 0, done: LESSONS.map((_, index) => from?.done?.[index] === true) };
}
let { song, lesson, done } = kept();
const player = new Player(song);
let past: Song[] = [], lastRun = '', saving = 0;
const save = () => { clearTimeout(saving); saving = window.setTimeout(() => { try { localStorage.setItem(KEEP, JSON.stringify({ song, lesson, done })); } catch { /* a private window keeps nothing */ } }, 250); };

const app = document.getElementById('app')!;
const status = h('p', { class: 'status', role: 'status' }), say = (text: string) => { status.textContent = text; };
const BEATS = ['Drums', 'Bass', 'Harmony', 'Song'];
const lessonKeys = LESSONS.map((item, index) => h('button', { class: 'lesson-key', 'data-beat': String(Math.floor(index / 4) + 1), title: item.title, onClick: () => { go(index); } }, String(index + 1)));
const heading = h('h2', { tabindex: '-1' }), words = h('div', { class: 'words' }), goals = h('ul', { class: 'goals' }), machine = h('div', { class: 'machine' });
const playButton = h('button', { class: 'play', onClick: () => { void toggle(); } }, 'Play');
const showButton = h('button', { onClick: () => { const show = LESSONS[lesson].show; if (show) { studio.change(show(song)); say('Filled in. Change anything you like, or press Undo to have yours back.'); } } }, 'Show Me');
const undoButton = h('button', { onClick: () => { const was = past.pop(); if (!was) return; song = was; lastRun = ''; settle(); say('Undone.'); } }, 'Undo');
const nextButton = h('button', { class: 'next', 'aria-label': 'Next Lesson', onClick: () => go(lesson + 1) }, 'Next', h('span', { class: 'word' }, ' Lesson'));
const tempo = h('input', { type: 'range', id: 'tempo', min: '70', max: '160', step: '1', onInput: () => studio.change({ ...song, tempo: Number(tempo.value) }, 'tempo') }), tempoWords = h('output', { for: 'tempo' });
let made: Made[] = [];

const studio: Studio = {
  song: () => song,
  change(next, run = '') {
    if (!run || run !== lastRun) { past.push(song); past = past.slice(-60); }
    lastRun = run; song = next; settle();
  },
  taste: what => { void player.taste(what); },
  say,
};
function paint() {
  for (const item of made) item.paint();
  const met = LESSONS[lesson].goals.map(goal => goal.met(song));
  [...goals.children].forEach((row, index) => { row.classList.toggle('met', met[index]); row.querySelector('.mark')!.textContent = met[index] ? 'Done' : 'To do'; });
  if (met.every(Boolean) && !done[lesson]) { done[lesson] = true; say(lesson === LESSONS.length - 1 ? 'That is all sixteen.' : 'That is it. Keep changing it for as long as you like, then go on.'); }
  lessonKeys.forEach((button, index) => { button.classList.toggle('done', done[index]); if (index === lesson) button.setAttribute('aria-current', 'step'); else button.removeAttribute('aria-current'); button.setAttribute('aria-label', `Lesson ${index + 1}, ${LESSONS[index].title}${done[index] ? ', done' : ''}`); });
  nextButton.classList.toggle('ready', done[lesson]);
  undoButton.disabled = past.length === 0; tempo.value = String(song.tempo); tempoWords.textContent = `${song.tempo} BPM`;
  playButton.textContent = player.playing ? 'Stop' : 'Play';
}
function settle() { player.set(song, LESSONS[lesson].whole === true); paint(); save(); }
function go(index: number, moved = true) {
  if (!LESSONS[index]) return;
  lesson = index;
  const item = LESSONS[index], { song: ready, filled } = fillBefore(song, index);
  if (ready !== song) { past.push(song); song = ready; lastRun = ''; }
  say(filled.length ? `You had no ${filled.join(' or ')} yet, so there are some here to play along with.` : '');
  heading.textContent = item.title;
  words.replaceChildren(...item.text.map(text => h('p', {}, text)));
  goals.replaceChildren(...item.goals.map(goal => h('li', {}, h('span', { class: 'mark' }), h('span', {}, goal.text))));
  made = item.editors.map(editor => makeEditor(editor, studio));
  machine.replaceChildren(...made.map(one => one.element));
  showButton.hidden = !item.show; nextButton.hidden = index === LESSONS.length - 1;
  document.title = `${item.title} - Sixteen`;
  settle();
  if (moved) { heading.focus({ preventScroll: true }); scrollTo({ top: 0 }); }
}
async function toggle() {
  try { if (player.playing) player.stop(); else await player.play(); } catch (cause) { say(cause instanceof Error ? cause.message : 'The sound could not be started.'); }
  paint();
}

let lit = -1, litBar = -1;
function follow() {
  requestAnimationFrame(follow);
  const at = player.position, step = at ? Math.floor(at.beat * 4) % 16 : -1, bar = at ? at.bar : -1;
  if (bar !== litBar) { litBar = bar; for (const item of made) item.bar?.(bar); }
  if (step === lit) return;
  lit = step;
  lessonKeys.forEach((button, index) => button.classList.toggle('lit', index === step));
  for (const button of machine.querySelectorAll<HTMLElement>('[data-step]')) button.classList.toggle('lit', Number(button.dataset.step) === step);
}

const startOver = h('button', { class: 'over', onClick: () => { past.push(song); song = newSong(); done = LESSONS.map(() => false); go(0); say('A new song. Undo brings the last one back.'); } }, 'Start Over');
app.append(
  h('header', {}, h('h1', {}, 'Sixteen'), h('p', {}, 'Make a first song, one step at a time, on ', h('a', { href: 'https://iw978599.github.io/discobot/' }, 'Discobot'), "'s instruments."), startOver),
  h('nav', { 'aria-label': 'Lessons' }, ...BEATS.map((name, beat) => h('div', { class: 'beat' }, h('span', { class: 'beat-name' }, name), h('div', { class: 'four' }, ...lessonKeys.slice(beat * 4, beat * 4 + 4))))),
  h('main', {}, h('section', { class: 'reading' }, heading, words, h('h3', {}, 'Try this'), goals), h('section', { class: 'making', 'aria-label': 'The machine' }, machine, h('div', { class: 'tempo' }, h('label', { for: 'tempo' }, 'Tempo'), tempo, tempoWords))),
  h('footer', {}, playButton, status, undoButton, showButton, nextButton),
);
addEventListener('keydown', event => { if (event.key === ' ' && !(event.target instanceof HTMLElement && event.target.closest('button, input, select, a'))) { event.preventDefault(); void toggle(); } });
addEventListener('pagehide', () => { try { localStorage.setItem(KEEP, JSON.stringify({ song, lesson, done })); } catch { /* as above */ } });
go(lesson, false);
follow();
document.documentElement.dataset.ready = 'true';
