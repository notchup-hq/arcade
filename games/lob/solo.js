// What the page adds to Lob: a solo run, the drifting wind, the rival's trips to its bulb box, cheers and
// the figures on the street. Page-only, so the hall's demo (which has a size budget) does not load it.

import { clamp, fly } from './rules.js';
import { drawBulb, drawPop, text, thrower } from './scene.js';

const TAU = Math.PI * 2;

// ---------- A solo run ----------

export const newRun = () => ({ level: 0, beaten: 0, score: 0, over: false });

/** What a won match is worth: 100, and 10 more for every throw under ten. */
export const matchPoints = (throws) => 100 + Math.max(0, 10 - throws) * 10;

/** Record a won match and move on to the next rival. */
export function winMatch(run, throws) {
  run.beaten += 1;
  run.score += matchPoints(throws);
  run.level += 1;
}

/** A lost match ends the run. */
export function loseRun(run) {
  run.over = true;
}

/** The start of the arc, for the dotted guide. */
export const guide = (stage, side, angle, power, wind) => fly(stage, side, angle, power, wind, 0.5).path;

// ---------- The wind holds, then glides ----------

const GLIDE = 10; // seconds a glide to the next strength takes

/** A wind: it holds a strength for `hold` seconds, then glides to the next. `seed` picks the strengths. From second `at` it first glides from `from` (a throw sets a new wind going). */
export const newWave = (rand, at = 0, from = null) => ({ seed: rand() * 1000, hold: 8 + rand() * 8, at, from });

const ease = (g) => g * g * (3 - 2 * g);
const strengthOf = (wave, max, i) => {
  const x = Math.sin(i * 12.9898 + wave.seed) * 43758.5453;
  return max * (2 * (x - Math.floor(x)) - 1);
};

/** The wind `t` seconds into the match, from -max to max: steady, then a smooth glide (at most 0.3 max a second). */
export function windAt(wave, max, t) {
  t -= wave.at;
  const strength = (i) => strengthOf(wave, max, i);
  if (wave.from !== null) {
    if (t < GLIDE) return wave.from + (strength(0) - wave.from) * ease(clamp(t / GLIDE, 0, 1));
    t -= GLIDE;
  }
  const length = wave.hold + GLIDE;
  const k = Math.floor(t / length);
  const g = clamp((t - k * length - wave.hold) / GLIDE, 0, 1);
  return strength(k) + (strength(k + 1) - strength(k)) * ease(g);
}

// ---------- The rival's trip for a lamp ----------

/** How long the rival at `level` takes for a trip to its box, in ms: 9 s for the first, 0.7 s less for each next (at least 4 s), at a random 0.6 to 1.1 of that. */
export const tripMs = (level, rand) => Math.round(Math.max(4000, 9000 - 700 * level) * (0.6 + 0.5 * rand()));

const QUIPS = ['Too slow!', 'Think fast!', 'Gotcha!', 'Tick tock.', 'Eyes up!'];

/** A dry line for when the rival throws while you aim, never the same twice in a row. */
export function pickQuip(rand, last = '') {
  const pool = QUIPS.filter((q) => q !== last);
  return pool[Math.floor(rand() * pool.length)];
}

// ---------- A thrower's cheer ----------

export const CHEER_MS = 900;
export const CHEERS = ['hop', 'wave', 'arms'];
const SWEARS = ['#@%&!', '$#@*!', '%&*#!', '@#$%!!'];

export const pickCheer = (rand) => CHEERS[Math.floor(rand() * CHEERS.length)];

/** What the rival sputters, and how it stands, when you hit it: a fist and comic swearing, never real words. */
export const angry = (rand) => ({ kind: 'fist', swear: SWEARS[Math.floor(rand() * SWEARS.length)] });

/** The thrower on `side` cheering, `t` from 0 to 1, instead of the resting figure. */
export function paintCheer(ctx, c, colour, side, { kind, swear }, t) {
  const swell = Math.sin(Math.PI * t); // 0 at the ends, 1 in the middle
  const lift = kind === 'hop' ? 2.6 * Math.abs(Math.sin(2 * Math.PI * t)) : kind === 'arms' ? 1.2 * swell : 0;
  const { x } = side.stand;
  thrower(ctx, c, { ...side, roof: side.roof + lift, stand: { x, y: side.stand.y + lift } }, colour, false);
  const shoulder = side.roof + lift + 2.8;
  const arm = (lean) => {
    ctx.strokeStyle = c[colour];
    ctx.lineWidth = 0.7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, shoulder);
    ctx.lineTo(x + Math.sin(lean) * 3, shoulder + Math.cos(lean) * 3);
    ctx.stroke();
  };
  if (swell < 0.05) return; // no arms at rest
  if (kind === 'wave') arm(side.dir * (0.5 + 0.5 * Math.sin(t * Math.PI * 6)) * swell * 1.2);
  else if (kind === 'arms') { arm(-0.5 * swell); arm(0.5 * swell); }
  else if (kind === 'fist') {
    arm(side.dir * (1.2 + 0.4 * Math.sin(t * 40)));
    text(ctx, swear, x, shoulder + 6, 3.2, c[colour]);
  } else { arm(-0.9); arm(0.9); }
}

// ---------- The bulb box ----------

const REACH = 0.4;   // share of the trip spent walking to the box
const PICK = 0.55;   // and by which the lamp is in hand
const CHEER_SIDES = [['left', 'cyan'], ['right', 'magenta']];

const boxX = (stage) => {
  const s = stage.sides.right;
  return s.stand.x - s.dir * (stage.portrait ? 4.5 : 8);
};

/** The box on the rival's roof, with a heap of lamps in it. */
function paintBox(ctx, c, stage) {
  const x = boxX(stage);
  const y = stage.sides.right.roof;
  ctx.fillStyle = c.gold;
  for (const [dx, dy] of [[-1.6, 3], [0, 3], [1.6, 3], [-0.8, 4.4], [0.8, 4.4]]) {
    ctx.beginPath();
    ctx.arc(x + dx, y + dy, 0.75, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = c.gold;
  ctx.lineWidth = 0.5;
  ctx.strokeRect(x - 2.5, y, 5, 2.4);
}

/** Where the rival stands `p` of the way through its trip, and whether it holds a lamp. */
export function walker(stage, p) {
  const s = stage.sides.right;
  const away = p < REACH ? p / REACH : p < PICK ? 1 : 1 - (p - PICK) / (1 - PICK);
  const bob = p > 0 && p < 1 && (p < REACH || p > PICK) ? 0.35 * Math.abs(Math.sin(p * 90)) : 0;
  return { lamp: p >= PICK, side: { ...s, roof: s.roof + bob, stand: { x: s.stand.x + (boxX(stage) - s.stand.x) * away, y: s.stand.y + bob } } };
}

/** Whether a bulb at [x, y] has hit the thrower standing on `side` (the figure is about 2.4 wide and 6 tall, the bulb about 1.3 across). */
export const bonks = ([x, y], side) => Math.abs(x - side.stand.x) < 2.4 && y > side.roof - 1.3 && y < side.roof + 7.3;

/** The box, both throwers (the rival on its trip, a cheering one), bulbs and rings. `s` is { trip, cheers, still, holding(side), bulbs, pops }. */
export function figures(ctx, c, stage, s) {
  paintBox(ctx, c, stage);
  const trip = s.trip && clamp(s.trip.ms / s.trip.total, 0, 1);
  for (const [side, colour] of CHEER_SIDES) {
    const walking = side === 'right' && s.trip;
    const w = walking && walker(stage, s.still ? 0 : trip);
    const at = w ? w.side : stage.sides[side];
    const ch = s.cheers.find((x) => x.side === side);
    if (ch) paintCheer(ctx, c, colour, at, ch, ch.ms / CHEER_MS);
    else thrower(ctx, c, at, colour, walking ? trip >= PICK : s.holding(side));
  }
  s.bulbs.forEach((b) => drawBulb(ctx, b));
  s.pops.forEach((p) => drawPop(ctx, p));
}
