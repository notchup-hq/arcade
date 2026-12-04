// What the page adds to Lob beyond the rules: the rival's trip to its bulb box for the next lamp (how long
// it takes and how it is drawn), the turn it takes when you are slow, and a thrower's cheer when a bulb
// hits. All of it is page-only, kept out of rules.js and scene.js because the hall's demo loads those and
// has a size budget. World units, y up, like scene.js.

import { rollWind } from './rules.js';
import { thrower } from './scene.js';

// ---------- The rival's trip for a lamp ----------

const FIRST_PATIENCE = 9000;           // ms the first rival's trip takes, at its slowest pace
const PATIENCE_LOST_PER_LEVEL = 700;   // and how much quicker each next rival gets
export const MIN_PATIENCE = 4000;      // never less than this, so a thoughtful throw is still possible
const PACE = [0.6, 1.1];               // each trip takes this share of that, picked at random

const patienceFor = (level) => Math.max(MIN_PATIENCE, FIRST_PATIENCE - PATIENCE_LOST_PER_LEVEL * level);

/** How long the rival at `level` (0 for the first) takes for a trip to its box, in ms: a random pace each time. */
export const tripMs = (level, rand) => Math.round(patienceFor(level) * (PACE[0] + (PACE[1] - PACE[0]) * rand()));

/** The rival does not wait for a slow player: the turn goes to the other side with a new wind, as a throw would. */
export function skipTurn(match) {
  if (match.winner) throw new Error('the match is over');
  match.turn = match.turn === 'left' ? 'right' : 'left';
  match.wind = rollWind(match.rand, match.windMax);
}

const QUIPS = ['Too slow!', 'Think fast!', 'Gotcha!', 'Tick tock.', 'Eyes up!', 'Heads up!'];

/** A short dry line for when the rival throws while you were still aiming; never the same one twice in a row. */
export function pickQuip(rand, last = '') {
  const pool = QUIPS.filter((q) => q !== last);
  return pool[Math.floor(rand() * pool.length)];
}

// ---------- A thrower's cheer ----------

export const CHEER_MS = 900;
export const CHEERS = ['hop', 'wave', 'arms'];

export const pickCheer = (rand) => CHEERS[Math.floor(rand() * CHEERS.length)];

/** Paint the thrower on `side` cheering; `t` runs from 0 to 1. Takes the place of the resting figure. */
export function paintCheer(ctx, colour, side, kind, t) {
  const { x } = side.stand;
  const swell = Math.sin(Math.PI * t);                       // 0 at the ends, 1 in the middle
  const lift = kind === 'hop' ? 2.6 * Math.abs(Math.sin(2 * Math.PI * t)) : kind === 'arms' ? 1.2 * swell : 0;
  const base = side.roof + lift;
  ctx.fillStyle = colour;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 0.7;
  ctx.lineCap = 'round';
  ctx.fillRect(x - 1.2, base, 2.4, 3.2);
  ctx.beginPath();
  ctx.arc(x, base + 4.7, 1.3, 0, Math.PI * 2);
  ctx.fill();
  const shoulder = base + 2.8;
  const arm = (lean) => {
    ctx.beginPath();
    ctx.moveTo(x, shoulder);
    ctx.lineTo(x + Math.sin(lean) * 3, shoulder + Math.cos(lean) * 3);
    ctx.stroke();
  };
  if (swell < 0.05) return; // at rest the figure has no arms
  if (kind === 'wave') arm(side.dir * (0.5 + 0.5 * Math.sin(t * Math.PI * 6)) * swell * 1.2);
  else if (kind === 'arms') { arm(-0.5 * swell); arm(0.5 * swell); }
  else { arm(-0.9); arm(0.9); }
}

// ---------- The bulb box ----------

const REACH = 0.4;   // share of the trip spent walking to the box
const PICK = 0.55;   // and the share by which the lamp is in hand and the walk back begins

const boxX = (stage) => {
  const s = stage.sides.right;
  return s.stand.x - s.dir * (stage.portrait ? 3.5 : 8);
};

/** The box on the rival's roof, with a few lamps in it. */
export function paintBox(ctx, c, stage) {
  const x = boxX(stage);
  const y = stage.sides.right.roof;
  ctx.fillStyle = c.gold;
  for (const dx of [-0.9, 0.9]) {
    ctx.beginPath();
    ctx.arc(x + dx, y + 2.9, 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = c.gold;
  ctx.lineWidth = 0.5;
  ctx.strokeRect(x - 1.8, y, 3.6, 2.4);
}

/** The rival `p` of the way through its trip (0 to 1): walks to the box, picks up a lamp, walks back with it. */
export function paintWalker(ctx, c, stage, p) {
  const s = stage.sides.right;
  const there = boxX(stage) - s.stand.x;
  const away = p < REACH ? p / REACH : p < PICK ? 1 : 1 - (p - PICK) / (1 - PICK);
  const bob = p > 0 && p < 1 && (p < REACH || p > PICK) ? 0.35 * Math.abs(Math.sin(p * 90)) : 0;
  const at = { ...s, roof: s.roof + bob, stand: { x: s.stand.x + there * away, y: s.stand.y + bob } };
  thrower(ctx, c, at, 'magenta', p >= PICK);
}
