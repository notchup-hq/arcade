// Night Spot on its own page. Two pictures of the same city, each a canvas for the skyline and one on top
// for the marks, with one real button over each so a keyboard can play: the arrow keys move a gold
// crosshair and Enter or Space taps where it is. Every city starts covered; the cover's Start button is
// outside the pictures, so starting is never a guess. A run is cities against a clock that gets shorter;
// the score is the cities cleared. The level lives in the link (?level=hard); the daily run, one a day,
// is remembered in js/memory.js. Help and the hall of fame open in dialogs, and the clock waits.

import { neonColours } from '../../js/attract.js';
import { sharpCanvas } from '../../js/canvas.js';
import { dialogOpen, wireDialogs } from '../../js/dialogs.js';
import { createFame } from '../../js/fame.js';
import { GRACE_MS, holdButton } from '../../js/grace.js';
import { pickLevel } from '../../js/levels.js';
import { consoleLogo } from '../../js/logo.js';
import { createLoop } from '../../js/loop.js';
import { memory } from '../../js/memory.js';
import { dayOf } from '../../js/scores.js';
import { initSettings } from '../../js/settings.js';
import { sfx } from '../../js/sound.js';
import { H, LEVELS, PENALTY_MS, W, begin, dailySeed, limitMs, newRun, nextCity, step, tap } from './rules.js';
import { drawCity, drawMarks, unitsAt } from './scene.js';

const GAME = 'night-spot';
const ORDER = 'high';        // more cities cleared is better
const CAPTION = 24;          // a picture's caption, as in spot.css
const GAP = 8;
const RING_MS = 350;         // a ring scales in this long (not at all with less motion)
const CROSS_MS = 600;
const MISSED_MS = 450;       // between one missed change and the next, on a time-out
const BEAT_MS = 900;         // a cleared city rests this long before the next cover
const PEN_MS = 900;          // "−5 s" shows this long
const KEY_STEP = 12;         // the crosshair's step, in picture units
const LOW_MS = 10000;
const NAMES = { easy: 'Easy', medium: 'Medium', hard: 'Hard', daily: 'Daily' };

const $ = (id) => document.getElementById(id);
const ui = {
  frame: $('frame'),
  spot: $('spot'),
  plates: [...document.querySelectorAll('.plate')],
  cover: $('cover'),
  coverTitle: $('cover-title'),
  coverText: $('cover-text'),
  go: $('go'),
  result: $('result'),
  resultTitle: $('result-title'),
  resultText: $('result-text'),
  hide: $('hide'),
  again: $('again'),
  peek: $('peek'),
  score: $('score'),
  badge: $('badge'),
  time: $('time'),
  timeLabel: $('time-label'),
  found: $('found'),
  status: $('status'),
  help: $('help'),
  fame: $('fame'),
  scores: $('scores'),
  scoresCaption: $('scores-caption'),
  dialog: $('initials'),
  levelBox: document.querySelector('.levels'),
  levels: [...document.querySelectorAll('input[name="level"]')],
};
const badge = consoleLogo(ui.badge);
const colours = neonColours();
const still = window.matchMedia('(prefers-reduced-motion: reduce)');
const phone = window.matchMedia('(max-width: 30rem)'); // as in spot.css
const scenes = ui.plates.map((p) => p.querySelector('.scene'));
const overlays = ui.plates.map((p) => p.querySelector('.marks'));

let level = pickLevel(ui.levels, Object.keys(LEVELS), (next) => { level = next; build(); }, () => !runOn());
let run;
let marks = [];      // rings and crosses on both pictures
let cursor = null;   // the keyboard's crosshair, or null while a pointer plays
let size = { w: 0, h: 0 };
let timers = [];
let animating = 0;
let shownTime = '';

const fame = createFame({
  dialog: ui.fame,
  table: ui.scores,
  caption: ui.scoresCaption,
  initials: ui.dialog,
  board: () => `${GAME}:${level}`,
  order: ORDER,
  label: () => NAMES[level],
  score: { head: 'Cities', cell: String },
});

const say = (text) => { ui.status.textContent = text; };
const cities = (n) => `${n} ${n === 1 ? 'city' : 'cities'}`;
const seconds = (ms) => (Math.max(0, ms) / 1000).toFixed(1);
const later = (fn, ms) => timers.push(setTimeout(fn, ms));
/** A run is on from Start until it ends, also between two cities. */
const runOn = () => run.status === 'playing' || (run.cleared > 0 && run.status !== 'over');

// --- the pictures ---------------------------------------------------------------------------------

function paintScenes() {
  if (!size.w) return;
  scenes.forEach((canvas, i) => drawCity(sharpCanvas(canvas, size.w, size.h), size.w, size.h, i ? run.tonight : run.last, colours));
  paintMarks();
}

function paintMarks() {
  if (!size.w) return;
  const now = performance.now();
  let moving = false;
  const shown = marks.map((m) => {
    const p = still.matches || m.kind !== 'ring' ? 1 : Math.min(1, (now - m.born) / RING_MS);
    if (p < 1) moving = true;
    return { ...m, p };
  });
  overlays.forEach((canvas, i) => {
    const ctx = sharpCanvas(canvas, size.w, size.h);
    ctx.clearRect(0, 0, size.w, size.h);
    drawMarks(ctx, size.w, size.h, shown.filter((m) => m.only === undefined || m.only === i), colours, cursor);
  });
  cancelAnimationFrame(animating);
  if (moving) animating = requestAnimationFrame(paintMarks);
}

/** Add a mark and draw it; a cross goes after CROSS_MS. */
function mark(m, lasts = 0) {
  const made = { ...m, born: performance.now() };
  marks.push(made);
  if (lasts) later(() => { marks = marks.filter((o) => o !== made); paintMarks(); }, lasts);
  paintMarks();
}

/** Size the pictures to the room the frame has: side by side or stacked, whichever gives bigger ones. */
function fit() {
  const fw = ui.frame.clientWidth;
  const fh = ui.frame.clientHeight;
  const side = Math.min((fw - GAP) / 2, (fh - CAPTION) * 1.5);
  const stack = Math.min(fw, ((fh - 2 * CAPTION - GAP) / 2) * 1.5);
  const cols = side > stack ? 2 : 1;
  const pw = Math.max(80, Math.floor(Math.max(side, stack)));
  const ph = Math.floor((pw * H) / W);
  ui.spot.style.setProperty('--cols', cols);
  ui.spot.style.setProperty('--pw', `${pw}px`);
  ui.spot.style.setProperty('--ph', `${ph}px`);
  size = { w: pw - 4, h: ph - 4 }; // inside the plate's border
  paintScenes();
}

// --- the zoom -------------------------------------------------------------------------------------

let zooming = null; // the latest transition: an earlier, skipped one must not end its naming

/** On a phone a run fills the screen (spot.css); the pictures grow into it and shrink back out. */
function zoom(on) {
  const root = document.documentElement;
  if (root.classList.contains('zoomed') === on) return;
  const change = () => { root.classList.toggle('zoomed', on); fit(); };
  if (!document.startViewTransition || still.matches || !phone.matches) { change(); return; }
  root.classList.add('zooming'); // names the pictures for this transition only, not for the way to the hall
  const t = document.startViewTransition(change);
  zooming = t;
  t.finished.finally(() => { if (zooming === t) root.classList.remove('zooming'); });
}

// --- the run --------------------------------------------------------------------------------------

function paintCounters() {
  ui.score.textContent = String(run.cleared);
  ui.found.textContent = `${run.found}/${run.spots.length}`;
  ui.found.setAttribute('aria-label', `${run.found} of ${run.spots.length} found`);
  fame.passing(run.cleared);
}

function paintClock() {
  const text = seconds(run.left);
  if (text === shownTime) return;
  shownTime = text;
  ui.time.textContent = text;
  ui.time.classList.toggle('low', run.status === 'playing' && run.left < LOW_MS);
}

const loop = createLoop({
  step(dt) {
    if (step(run, dt)) timeUp();
  },
  draw: paintClock,
});

function cover(title, text, { start = true, grace = false } = {}) {
  ui.coverTitle.textContent = title;
  ui.coverText.textContent = text;
  ui.go.hidden = !start;
  ui.cover.hidden = false;
  for (const p of ui.plates) p.inert = true;
  if (start && grace) holdButton(ui.go);
}

/** A fresh run at the chosen level, covered until Start. */
function build() {
  timers.forEach(clearTimeout);
  timers = [];
  loop.stop();
  marks = [];
  cursor = null;
  const now = Date.now();
  run = newRun(level, level === 'daily' ? dailySeed(now) : Math.floor(Math.random() * 2 ** 32));
  run.day = dayOf(now);
  zoom(false);
  ui.levelBox.disabled = false;
  ui.timeLabel.textContent = 'Time';
  ui.timeLabel.classList.remove('pen');
  ui.result.hidden = true;
  ui.peek.hidden = true;
  badge.reset();
  fame.render();
  paintScenes();
  paintCounters();
  shownTime = '';
  paintClock();
  const done = level === 'daily' ? memory.daily(GAME, run.day) : null;
  if (done !== null) {
    cover('Daily', `Today's run is done: ${cities(done)} cleared. A new run starts tomorrow.`, { start: false });
    say(`Today's run is done: ${cities(done)} cleared.`);
  } else {
    coverCity();
  }
}

/** The cover before the current city: its number, how many changes, how long. */
function coverCity(grace = false) {
  const n = run.spots.length;
  cover(`City ${run.city}`, `Find the ${n} changes in ${limitMs(level, run.city) / 1000} s.`, { grace });
  say(`City ${run.city}. Find the ${n} changes in ${limitMs(level, run.city) / 1000} seconds. Press Start.`);
}

function start() {
  if (level === 'daily' && run.city === 1 && run.day !== dayOf(Date.now())) { build(); return; } // midnight passed
  sfx.start();
  if (level === 'daily' && run.city === 1) memory.setDaily(GAME, run.day, 0); // played from here on
  if (run.city === 1) fame.startRun();
  begin(run);
  marks = [];
  ui.cover.hidden = true;
  for (const p of ui.plates) p.inert = false;
  ui.levelBox.disabled = true;
  zoom(true);
  badge.reset();
  paintMarks();
  paintCounters();
  say(`Go. Find the ${run.spots.length} changes.`);
  ui.plates[1].querySelector('.aim').focus();
  loop.start();
}

function cleared() {
  loop.stop();
  sfx.fanfare();
  badge.notchUp();
  if (level === 'daily') memory.setDaily(GAME, run.day, run.cleared);
  say(`City ${run.city} cleared with ${seconds(run.spare)} seconds to spare.`);
  paintClock();
  later(() => {
    nextCity(run);
    marks = [];
    shownTime = '';
    paintScenes();
    paintCounters();
    paintClock();
    coverCity(true);
    ui.go.focus(); // the plates are inert now, so focus would be lost
  }, BEAT_MS);
}

function timeUp() {
  loop.stop();
  paintClock();
  sfx.lampOut();
  if (level === 'daily') memory.setDaily(GAME, run.day, run.cleared);
  ui.levelBox.disabled = false;
  say(`Out of time. ${cities(run.cleared)} cleared.`);
  const missed = run.spots.filter((s) => !s.found);
  missed.forEach((s, i) => later(() => mark({ kind: 'ring', colour: 'red', x: s.x, y: s.y, r: s.r }), 600 + i * MISSED_MS));
  later(showResult, 600 + missed.length * MISSED_MS + 500);
}

async function showResult() {
  const score = run.cleared;
  const shown = cities(score);
  ui.resultText.textContent = `${shown} cleared.`;
  ui.again.textContent = level === 'daily' ? 'Done' : 'Play again';
  ui.result.hidden = false;
  ui.peek.hidden = true;
  holdButton(ui.again);
  const now = run;
  if (await fame.offer({ value: score, shown, grace: GRACE_MS }) && now === run) paintCounters();
}

// --- taps -----------------------------------------------------------------------------------------

/** A tap at (x, y) in picture units, on the picture `i`. */
function tapAt(x, y, i) {
  if (run.status !== 'playing' || dialogOpen()) return;
  const r = tap(run, x, y);
  if (r.type === 'ignored' || r.type === 'again') return;
  if (r.type === 'miss' || r.type === 'over') {
    sfx.buzz();
    mark({ kind: 'cross', colour: 'red', x, y, only: i }, CROSS_MS);
    ui.timeLabel.textContent = '−5 s';
    ui.timeLabel.classList.add('pen');
    later(() => { ui.timeLabel.textContent = 'Time'; ui.timeLabel.classList.remove('pen'); }, PEN_MS);
    paintClock();
    if (r.type === 'over') { timeUp(); return; }
    say(`Not there. Minus ${PENALTY_MS / 1000} seconds.`);
    return;
  }
  sfx.sparkle();
  mark({ kind: 'ring', colour: 'gold', x: r.spot.x, y: r.spot.y, r: r.spot.r });
  paintCounters();
  if (r.type === 'cleared') { cleared(); return; }
  say(`Found one. ${run.found} of ${run.spots.length}.`);
}

ui.plates.forEach((plate, i) => {
  const canvas = scenes[i];
  plate.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    e.preventDefault(); // no double-tap zoom, no focus ring from a tap
    if (cursor) { cursor = null; paintMarks(); }
    const box = canvas.getBoundingClientRect();
    const { x, y } = unitsAt(e.clientX - box.left, e.clientY - box.top, box.width, box.height);
    tapAt(x, y, i);
  });
  // The keyboard: arrows move the crosshair, Enter and Space (a click with no pointer) tap under it.
  const aim = plate.querySelector('.aim');
  aim.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.repeat) e.preventDefault(); // a held key is one tap
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault();
    cursor ??= { x: W / 2, y: H / 2 };
    cursor = { x: Math.min(W, Math.max(0, cursor.x + d[0] * KEY_STEP)), y: Math.min(H, Math.max(0, cursor.y + d[1] * KEY_STEP)) };
    paintMarks();
  });
  aim.addEventListener('click', (e) => {
    if (e.detail !== 0 || e.repeat) return;
    cursor ??= { x: W / 2, y: H / 2 };
    paintMarks();
    tapAt(cursor.x, cursor.y, i);
  });
});

ui.go.addEventListener('click', start);
ui.again.addEventListener('click', () => { sfx.start(); build(); if (!ui.go.hidden) ui.go.focus(); });
ui.hide.addEventListener('click', () => { ui.result.hidden = true; ui.peek.hidden = false; ui.peek.focus(); });
ui.peek.addEventListener('click', () => { ui.result.hidden = false; ui.peek.hidden = true; ui.again.focus(); });

new ResizeObserver(fit).observe(ui.frame);
wireDialogs({ help: ui.help, fame, pause: () => loop.stop(), resume: () => { if (run.status === 'playing') loop.start(); } });

initSettings(() => runOn());
build();
fit();
