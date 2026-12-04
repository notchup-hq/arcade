// Lob on its own page. Solo opens straight into a match with no turns: you throw when you like (one bulb
// in the air at a time), the rival throws when it is back from its bulb box, and the wind never stops
// drifting. Two players on one device takes turns. Aim by dragging back from your roof, with − and + and
// Throw, or with the arrow keys and Space. The page fits the screen; help and the hall of fame are dialogs.

import { dialogOpen, wireDialogs } from '../../js/dialogs.js';
import { createFame } from '../../js/fame.js';
import { neonColours } from '../../js/attract.js';
import { sharpCanvas } from '../../js/canvas.js';
import { GRACE_MS, holdButton } from '../../js/grace.js';
import { createLoop } from '../../js/loop.js';
import { consoleLogo } from '../../js/logo.js';
import { initSettings } from '../../js/settings.js';
import { sfx } from '../../js/sound.js';
import {
  DEFAULT_ANGLE, DEFAULT_POWER, MAX_ANGLE, MAX_POWER, MIN_ANGLE, MIN_POWER, WINS,
  aimComputer, clamp, createMatch, fly, learn, newMemory, other, rivalFor, stageFor,
} from './rules.js';
import {
  CHEER_MS, angry, bonks, figures, guide, loseRun, matchPoints, newRun, newWave, pickCheer, pickQuip, tripMs, walker, windAt, winMatch,
} from './solo.js';
import { drawScene } from './scene.js';

const BOARD = 'lob:solo';
const ORDER = 'high'; // more points are better
const FLIGHT_SPEED = 1.5;  // path points (1/60 s each) per tick
const RING_MS = 350;       // the soft pop where a bulb hits
const PAUSE_MS = 450;      // a beat after a miss
const TICK = 1000 / 60;    // the loop's step, ms
const AIMING_MS = 2500;    // you are still aiming this long after you last touched the aim
const MIN_DRAG = 14;       // CSS px: a shorter drag is a tap, not a throw
const REPEAT_DELAY = 350;
const REPEAT_MS = 70;

const $ = (id) => document.getElementById(id);
const ui = {
  arena: $('arena'),
  canvas: $('scene'),
  angle: $('angle'),
  power: $('power'),
  windArrow: $('wind-arrow'),
  windNumber: $('wind-number'),
  windWords: $('wind-words'),
  sideLabel: $('side-label'),
  sideValue: $('side-value'),
  status: $('status'),
  badge: $('badge'),
  go: $('go'),
  again: $('again'),
  players: $('players'),
  controls: [...document.querySelectorAll('.aim button')],
  help: $('help'),
  fame: $('fame'),
  scores: $('scores'),
  dialog: $('initials'),
};
const badge = consoleLogo(ui.badge);
const colours = neonColours();
const still = window.matchMedia('(prefers-reduced-motion: reduce)');

let twoPlayers = false;
let run;
let rival;
let stage;
let match;
let computer;
let aim;
let phase = 'play';      // 'play' or 'over'
let flights = [];        // bulbs thrown and not yet told: { flight, thrown, quip, at, stage: 'flight' | 'ring', timer }
let trails = [];
let drag = null;
let cheers = [];         // throwers celebrating a hit, the rival cursing one: { side, kind, swear?, ms }
let trip = null;         // the rival fetching a lamp from its box: { ms, total } (solo)
let clock = 0;           // ms since the match began; the wind follows it
let lastAim = 0;         // when you last touched the aim
let lastQuip = '';
let shownWind = null;    // the wind number on the page

const names = () => (twoPlayers ? { left: 'Player 1', right: 'Player 2' } : { left: 'You', right: rival.sign });
const say = (text) => { ui.status.textContent = text; };
const windNow = (ms = clock) => windAt(match.wave, match.windMax, ms / 1000);
const aimSide = () => (twoPlayers ? match.turn : 'left');
const airborne = (side) => flights.some((f) => f.flight.side === side);
const canAim = () => phase === 'play' && !match.winner && (!twoPlayers || flights.length === 0);
const canThrow = () => canAim() && !airborne(aimSide());

// ---------- The picture ----------

function render() {
  const w = ui.canvas.clientWidth;
  const h = ui.canvas.clientHeight;
  if (!w || !stage) return;
  const ctx = sharpCanvas(ui.canvas, w, h);
  const a = aim[aimSide()];
  const flying = flights.filter((f) => f.stage === 'flight' && !still.matches);
  const pops = flights.filter((f) => f.stage === 'ring' && f.flight.pop);
  drawScene(ctx, w, h, colours, {
    stage,
    hits: match.hits,
    wind: windNow(),
    rival,
    target: other(aimSide()),
    smoke: still.matches ? 0 : clock,
    trails,
    guide: canAim() ? guide(stage, aimSide(), a.angle, a.power, Math.round(windNow())) : null,
    figures: (cx, c, st) => figures(cx, c, st, {
      trip,
      cheers,
      still: still.matches,
      holding: (side) => canThrow() && aimSide() === side,
      bulbs: flying.map((f) => f.flight.path[Math.min(Math.floor(f.at), f.flight.path.length - 1)]),
      pops: pops.map((f) => ({ x: f.flight.landing.x, y: f.flight.landing.y, t: Math.min(f.timer / RING_MS, 1) })),
    }),
  });
}

render(); // so the first frame is sharp for the view transition
new ResizeObserver(render).observe(ui.canvas);

// ---------- The readouts and the controls ----------

function showAim() {
  const a = aim[aimSide()];
  ui.angle.textContent = `${a.angle}°`;
  ui.power.textContent = String(a.power);
}

function showWind() {
  const w = Math.round(windNow());
  shownWind = w;
  ui.windArrow.textContent = w > 0 ? '→' : w < 0 ? '←' : '';
  ui.windNumber.textContent = String(Math.abs(w));
  ui.windWords.textContent = w > 0 ? ' blowing right' : w < 0 ? ' blowing left' : ' no wind';
}

function showSide() {
  if (twoPlayers) {
    ui.sideLabel.textContent = 'Turn';
    ui.sideValue.textContent = match.turn === 'left' ? 'P1' : 'P2';
  } else {
    ui.sideLabel.textContent = 'Score';
    ui.sideValue.textContent = String(run.score);
    fame.passing(run.score);
  }
}

function showAll() {
  showAim();
  showWind();
  showSide();
  for (const b of ui.controls) b.disabled = !canAim();
  ui.go.disabled = !canThrow();
  ui.players.setAttribute('aria-pressed', String(twoPlayers));
  render();
}

function setAim(side, angle, power) {
  const a = aim[side];
  a.angle = Math.round(clamp(angle, MIN_ANGLE, MAX_ANGLE));
  a.power = Math.round(clamp(power, MIN_POWER, MAX_POWER));
  lastAim = performance.now();
  showAim();
  render();
}

/** A step on the aim of the side that is aiming; for power, toward the other roof is more. */
function nudge(what, by) {
  if (!canAim()) return;
  const a = aim[aimSide()];
  if (what === 'angle') setAim(aimSide(), a.angle + by, a.power);
  else setAim(aimSide(), a.angle, a.power + by);
}

// ---------- A match ----------

function startMatch() {
  const portrait = ui.arena.clientWidth / ui.arena.clientHeight < 1.1;
  rival = twoPlayers ? { ...rivalFor(0), sign: 'PLAYER 2', windMax: 5 } : rivalFor(run.level);
  stage = stageFor(rival.street, portrait, rival.stack);
  match = createMatch({ stage, windMax: rival.windMax });
  match.wave = newWave(Math.random);
  computer = newMemory();
  aim = { left: { angle: DEFAULT_ANGLE, power: DEFAULT_POWER }, right: { angle: DEFAULT_ANGLE, power: DEFAULT_POWER } };
  trails = [];
  flights = [];
  cheers = [];
  clock = 0;
  trip = twoPlayers ? null : { ms: 0, total: tripMs(run.level, Math.random) };
  phase = 'play';
  badge.reset();
  ui.again.hidden = true;
  showAll();
  say(twoPlayers ? 'Player 1: hit the sign. Drag back and let go.' : `Rival ${run.level + 1}: ${rival.sign}. Hit its sign, and be quick!`);
  loop.start();
}

function startFresh() {
  run = newRun();
  fame.startRun();
  startMatch();
}

function whereText(where) {
  return { roof: 'landed on a roof', street: 'fell in the street', away: 'flew off', own: 'hit its own sign', chimney: 'hit the chimney' }[where] ?? 'missed';
}

function resultText(flight) {
  const n = names();
  const victim = other(flight.side);
  const more = WINS - match.hits[victim];
  if (flight.hit) {
    if (twoPlayers) return `${n[flight.side]} hits ${n[victim]}, ${more} more to go.`;
    return flight.side === 'left' ? `Hit! ${rival.sign} can take ${more} more.` : `Your billboard took a hit, ${more} more and it is out.`;
  }
  const subject = twoPlayers ? `${n[flight.side]}'s bulb` : flight.side === 'left' ? 'Your bulb' : "The rival's bulb";
  const who = twoPlayers ? n[victim] : flight.side === 'left' ? 'the rival' : 'you';
  return `${subject} ${flight.where === 'bonk' ? `bonked ${who}` : whereText(flight.where)}.`;
}

/** Where the thrower on `side` stands now (the rival may be walking). */
const figure = (side) => (side === 'right' && trip && !still.matches ? walker(stage, clamp(trip.ms / trip.total, 0, 1)).side : stage.sides[side]);

/** A bulb leaves `side`'s roof, in the wind of each moment of its flight. */
function launch(side, angle, power, read) {
  const start = clock;
  const flight = { ...fly(stage, side, angle, power, (s) => windNow(start + (s * 1000) / FLIGHT_SPEED)), side };
  // A bulb through the other thrower (as they stand now) stops there, unless it would have hit the sign.
  const at = flight.hit ? -1 : flight.path.findIndex((p) => bonks(p, figure(other(side))));
  if (at > 0) {
    flight.path.length = at + 1;
    Object.assign(flight, { where: 'bonk', landing: { x: flight.path[at][0], y: flight.path[at][1] } });
  }
  flight.pop = flight.hit || at > 0; // a hit on a sign or a thrower rings and gets a cheer
  match.throws[side] += 1;
  const f = { flight, thrown: { angle, power, wind: read }, quip: '', at: still.matches ? flight.path.length : 0, stage: 'flight', timer: 0 };
  flights.push(f);
  sfx.lob();
  return f;
}

function doThrow() {
  if (!canThrow()) return;
  const a = aim[aimSide()];
  drag = null;
  const read = Math.round(windNow());
  launch(aimSide(), a.angle, a.power, read);
  match.wave = newWave(Math.random, clock / 1000, windNow()); // every throw sets the wind going to a new strength
  showAll();
}

/** The rival is back with a lamp and throws. */
function rivalThrow() {
  const read = Math.round(windNow(clock + 1000)); // it reads a second ahead
  const shot = aimComputer({ stage, side: 'right', wind: read, skill: rival.skill, memory: computer, rand: Math.random });
  const f = launch('right', shot.angle, shot.power, read);
  trip = { ms: 0, total: tripMs(run.level, Math.random) };
  if (drag?.aimed || performance.now() - lastAim < AIMING_MS) {
    lastQuip = pickQuip(Math.random, lastQuip);
    f.quip = lastQuip;
    say(lastQuip);
  }
  showAll();
}

/** A bulb lands: a hit counts at once and rings. */
function land(f) {
  const { flight } = f;
  const victim = other(flight.side);
  (flight.pop ? sfx.pop : sfx.thud)();
  if (flight.hit) {
    match.hits[victim] += 1;
    if (match.hits[victim] >= WINS && !match.winner) {
      match.winner = flight.side;
      f.wins = true;
    }
  }
  if (flight.pop && !still.matches) {
    cheers = [{ side: flight.side, kind: pickCheer(Math.random), ms: 0 }];
    if (!twoPlayers && flight.side === 'left') cheers.push({ side: 'right', ...angry(Math.random), ms: 0 }); // you only cheer
  }
  if (flight.side === 'right' && !twoPlayers) learn(computer, stage, 'right', f.thrown, flight);
}

/** A bulb is told: its result goes on the status line. */
function settle(f) {
  const { flight } = f;
  flights = flights.filter((x) => x !== f);
  trails = [{ path: flight.path, alpha: 0.35 }, ...trails.slice(0, 1).map((t) => ({ ...t, alpha: 0.15 }))];
  if (match.winner) {
    if (f.wins) endMatch();
    return;
  }
  if (twoPlayers) match.turn = other(match.turn);
  say(`${f.quip} ${resultText(flight)} ${twoPlayers ? `${names()[match.turn]}: your throw.` : ''}`.trim());
  showAll();
}

function advance(f) {
  if (phase !== 'play') return;
  if (f.stage === 'flight') {
    if (match.winner) {
      flights = flights.filter((x) => x !== f);
      return;
    }
    f.at += FLIGHT_SPEED;
    const { flight } = f;
    if (f.at >= flight.path.length - 1) {
      f.stage = 'ring';
      land(f);
    }
  } else {
    f.timer += TICK;
    if (f.timer >= (f.flight.hit ? RING_MS : PAUSE_MS)) settle(f);
  }
}

// One loop for the match: the wind's clock, the bulbs, the rival's trip and the cheer. It draws every frame
// while something moves, else a few times a second for the smoke.
const loop = createLoop({
  step() {
    clock += TICK;
    flights.slice().forEach(advance);
    cheers.forEach((c) => { c.ms += TICK; });
    cheers = cheers.filter((c) => c.ms < CHEER_MS);
    if (trip && !match.winner && (trip.ms += TICK) >= trip.total && !airborne('right')) rivalThrow();
  },
  draw() {
    const moving = flights.length > 0 || cheers.length > 0 || (trip && !still.matches);
    if (Math.round(windNow()) !== shownWind) showWind();
    if (moving || (!still.matches && Math.round(clock / TICK) % 4 === 0)) render();
  },
});

async function endMatch() {
  phase = 'over';
  flights = [];
  trip = null;
  const winner = match.winner;
  const offer = (label) => {
    ui.again.textContent = label;
    ui.again.hidden = false;
    holdButton(ui.again); // you are often still tapping when a match ends
  };
  if (twoPlayers) {
    badge.notchUp();
    sfx.win();
    showAll();
    say(`${names()[winner]} wins with ${match.throws[winner]} throws!`);
    offer('Play again');
    return;
  }
  if (winner === 'left') {
    const points = matchPoints(match.throws.left);
    winMatch(run, match.throws.left);
    badge.notchUp();
    sfx.fanfare();
    showAll();
    say(`${rival.sign} is out! +${points}. Score ${run.score}. Notch up!`);
    offer('Next rival');
    return;
  }
  loseRun(run);
  badge.spark();
  sfx.spark();
  showAll();
  say(`Your billboard is out. Run over: ${run.beaten} ${run.beaten === 1 ? 'rival' : 'rivals'} beaten, ${run.score} points.`);
  offer('New run');
  await fame.offer({ value: run.score, shown: `${run.score} points`, extra: { rivals: run.beaten }, grace: GRACE_MS });
}

ui.go.addEventListener('click', doThrow);
ui.again.addEventListener('click', () => {
  if (!twoPlayers && !run.over) startMatch();
  else startFresh();
  ui.go.focus();
});

ui.players.addEventListener('click', () => {
  twoPlayers = !twoPlayers;
  startFresh();
});

// ---------- Aiming: buttons, drag and keys ----------

for (const [id, what, by] of [['angle-down', 'angle', -1], ['angle-up', 'angle', 1], ['power-down', 'power', -1], ['power-up', 'power', 1]]) {
  const b = $(id);
  let delay = 0;
  let repeat = 0;
  const stop = () => { clearTimeout(delay); clearInterval(repeat); };
  // A press steps once, then keeps stepping while held; a keyboard press is a click with no pointer.
  b.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    nudge(what, by);
    stop();
    delay = setTimeout(() => { repeat = setInterval(() => nudge(what, by), REPEAT_MS); }, REPEAT_DELAY);
  });
  for (const type of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(type, stop);
  b.addEventListener('click', (e) => { if (e.detail === 0) nudge(what, by); });
}

/** The aim a drag from `from` to `to` (CSS px) stands for: pulled back and down throws up and forward. */
function dragAim(from, to) {
  const dir = aimSide() === 'left' ? 1 : -1;
  const up = to.y - from.y;
  const forward = (from.x - to.x) * dir;
  const angle = (Math.atan2(up, Math.max(forward, 0)) * 180) / Math.PI;
  const len = Math.hypot(up, forward);
  const full = clamp(Math.min(ui.canvas.clientWidth, ui.canvas.clientHeight) * 0.45, 90, 200);
  return { angle, power: MIN_POWER + (len / full) * (MAX_POWER - MIN_POWER), len };
}

ui.canvas.addEventListener('pointerdown', (e) => {
  if (!canAim() || (e.pointerType === 'mouse' && e.button)) return;
  drag = { id: e.pointerId, from: { x: e.clientX, y: e.clientY }, aimed: false };
  ui.canvas.setPointerCapture(e.pointerId);
});
ui.canvas.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id || !canAim()) return;
  const a = dragAim(drag.from, { x: e.clientX, y: e.clientY });
  if (a.len < MIN_DRAG) return;
  drag.aimed = true;
  setAim(aimSide(), a.angle, a.power);
});
ui.canvas.addEventListener('pointerup', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const aimed = drag.aimed;
  drag = null;
  if (aimed) doThrow();
});
ui.canvas.addEventListener('pointercancel', () => { drag = null; });

// Keys: up and down for the angle, left and right for the power (toward the other roof is more), Space throws.
document.addEventListener('keydown', (e) => {
  if (e.target.closest?.('dialog, input')) return;
  if (e.key === ' ' || e.key === 'Enter') {
    if (e.target.closest?.('button')) return;
    e.preventDefault();
    doThrow();
    return;
  }
  const by = e.shiftKey ? 5 : 1;
  const toward = aimSide() === 'left' ? 1 : -1;
  if (e.key === 'ArrowUp') nudge('angle', by);
  else if (e.key === 'ArrowDown') nudge('angle', -by);
  else if (e.key === 'ArrowRight') nudge('power', by * toward);
  else if (e.key === 'ArrowLeft') nudge('power', -by * toward);
  else return;
  e.preventDefault();
});

// ---------- Hall of fame ----------

const fame = createFame({
  dialog: ui.fame,
  table: ui.scores,
  initials: ui.dialog,
  board: () => BOARD,
  order: ORDER,
  score: { head: 'Score', cell: String },
  columns: [{ key: 'rivals', head: 'Rivals', cell: String }],
});

// A dialog pauses the match (a hidden tab pauses the loop by itself).
wireDialogs({ help: ui.help, fame, pause: () => loop.stop(), resume: () => { if (!dialogOpen()) loop.start(); } });

initSettings(() => phase !== 'over' && Boolean(run?.score));
fame.render();
startFresh();
