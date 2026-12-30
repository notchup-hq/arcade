// Night Spot's rules, with no DOM. A city is a plain model; "tonight" is the same city with a few
// changes, and the player taps them. A run is a countdown through cities: clear every change and the
// next city comes with a little less time; when the clock hits 0 the run is over. The score is the
// number of cities cleared. Everything is seeded, so tests, the hall's demo and the daily run replay.

import { seeded } from '../../js/random.js';
import { dayOf } from '../../js/scores.js';

export { seeded };

export const W = 360;       // the picture's units (a viewBox of 360 by 240)
export const H = 240;
export const GROUND = H - 26;
export const TAP_R = 20;    // a tap this close to a change finds it (more for a big one: its ring's radius)
export const RING_R = 12;   // a change's gold ring, in units; a big change has a bigger ring (`r`)
export const MIN_GAP = 30;  // changes sit at least this far apart
export const PENALTY_MS = 5000;
export const STEP_MS = 3000;

// n changes a city, the clock of the first city and its floor (seconds), and whether the small
// changes (a star, a person) may come up.
export const LEVELS = {
  easy: { n: 4, from: 40, floor: 20, subtle: false },
  medium: { n: 5, from: 40, floor: 20, subtle: true },
  hard: { n: 7, from: 45, floor: 25, subtle: true },
  daily: { n: 5, from: 40, floor: 20, subtle: true },
};

/** The clock of city number `city` (1, 2, ...) in ms: 3 s less each city, down to the level's floor. */
export const limitMs = (level, city) => {
  const { from, floor } = LEVELS[level];
  return Math.max(floor, from - (city - 1) * (STEP_MS / 1000)) * 1000;
};

const pick = (list, rand) => list[Math.floor(rand() * list.length)];
const between = (rand, lo, hi) => lo + rand() * (hi - lo);

/** A night skyline as plain data. People stand on roofs and on the street, dim grey. */
export function city(rand) {
  const s = {
    stars: [],
    moon: { x: between(rand, 40, 320), y: between(rand, 28, 48), crater: true },
    blds: [],
    car: { x: between(rand, 30, 290), c: rand() < 0.5 ? 'magenta' : 'cyan' },
    lamps: [],
    folk: [],
  };
  for (let i = 0; i < 16; i++) s.stars.push({ x: rand() * W, y: between(rand, 6, 76), on: true });
  for (let x = -4; x < W;) {
    const w = 34 + Math.floor(rand() * 4) * 8;
    const h = 70 + Math.floor(rand() * 9) * 12;
    const cols = Math.floor((w - 8) / 10);
    const rows = Math.floor((h - 14) / 14);
    const lit = Array.from({ length: rows * cols }, () => rand() < 0.32);
    s.blds.push({ x, w, h, shade: Math.floor(rand() * 4), cols, rows, lit, ant: rand() < 0.45, tank: rand() < 0.2, sign: null });
    x += w + 2 + Math.floor(rand() * 3) * 2;
  }
  const sign = s.blds[1 + Math.floor(rand() * (s.blds.length - 2))];
  sign.sign = 'magenta';
  sign.ant = false;
  sign.tank = false;
  for (let i = 0; i < 3; i++) s.lamps.push({ x: 50 + i * 120 + rand() * 30, on: true });
  const roofs = s.blds.filter((b) => !b.sign && b.x > 4 && b.x + b.w < W - 4);
  for (let i = 0, n = 3 + Math.floor(rand() * 2); i < n; i++) {
    const pose = Math.floor(rand() * 3);
    if (i < 2 && roofs.length) {
      const b = roofs.splice(Math.floor(rand() * roofs.length), 1)[0];
      s.folk.push({ x: b.x + 8 + rand() * (b.w - 16), y: GROUND - b.h, pose, show: true });
    } else {
      s.folk.push({ x: ((s.car.x + 60 + rand() * 240) % 340) + 10, y: GROUND + 12, pose, show: true });
    }
  }
  return s;
}

/** Where a window sits, for the change and for the picture. */
export const windowAt = (b, j) => ({
  x: b.x + (b.w - b.cols * 10 + 4) / 2 + (j % b.cols) * 10,
  y: GROUND - b.h + 8 + Math.floor(j / b.cols) * 14,
});

// What can hide what, by the order scene.js paints in: a higher layer covers a lower one.
const LAYER = { star: 0, moon: 1, window: 2, antenna: 3, tank: 4, sign: 5, lamp: 6, person: 7, car: 8 };
const BUILDING = LAYER.window; // a building's body is painted with its windows

// The rectangle each thing fills, as [left, top, right, bottom].
const box = {
  star: (t) => [t.x - 1, t.y - 1, t.x + 1, t.y + 1],
  moon: (m) => [m.x - 12, m.y - 12, m.x + 12, m.y + 12],
  body: (b) => [b.x, GROUND - b.h, b.x + b.w, GROUND],
  window: (p) => [p.x, p.y, p.x + 6, p.y + 8],
  antenna: (b) => [b.x + b.w / 2 - 2, GROUND - b.h - 21, b.x + b.w / 2 + 2, GROUND - b.h],
  tank: (b) => [b.x + 6, GROUND - b.h - 14, b.x + 18, GROUND - b.h],
  sign: (b) => [b.x + 2, GROUND - b.h - 22, b.x + b.w - 2, GROUND - b.h - 6],
  lamp: (l) => [l.x - 3, GROUND - 28, l.x + 3, GROUND],
  person: (f) => [f.x - 5, f.y - 18, f.x + 5, f.y],
  car: (c) => [c.x, GROUND, c.x + 30, GROUND + 18],
};

/** Everything in the city that can cover something, with its layer. Of two people, the later is on top. */
function covers(s) {
  const all = [];
  const add = (layer, at) => all.push({ layer, at });
  for (const b of s.blds) {
    add(BUILDING, box.body(b));
    if (b.ant) add(LAYER.antenna, box.antenna(b));
    if (b.tank) add(LAYER.tank, box.tank(b));
    if (b.sign) add(LAYER.sign, box.sign(b));
  }
  add(LAYER.moon, box.moon(s.moon));
  for (const l of s.lamps) add(LAYER.lamp, box.lamp(l));
  s.folk.forEach((f, i) => { if (f.show) add(LAYER.person + i / 10, box.person(f)); });
  add(LAYER.car, box.car(s.car));
  return all;
}

const overlap = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/** True when nothing painted over a change's `seen` rectangles hides any of them, in any of `cities`. */
const inSight = ({ layer, seen }, cities) => cities.every((s) => covers(s).every((c) => c.layer <= layer || seen.every((r) => !overlap(r, c.at))));

// Stars are all one white and people one grey: two on top of each other read as one, so taking one away
// (or moving it) would hardly show, whichever is painted on top.
const twinStar = (stars, t) => stars.some((o) => o !== t && o.on && Math.abs(o.x - t.x) < 4 && Math.abs(o.y - t.y) < 4);
const crowded = (folk, f) => folk.some((o) => o !== f && o.show && Math.abs(o.x - f.x) < 10 && Math.abs(o.y - f.y) < 18);

// Each kind of change edits tonight's city and answers where it is, or null when it cannot. `seen` is
// what must stay uncovered for the change to show, and `layer` where it is painted if not its kind's.
const DO = {
  window(s, rand) {
    const b = pick(s.blds, rand);
    const j = Math.floor(rand() * b.lit.length);
    b.lit[j] = !b.lit[j];
    const p = windowAt(b, j);
    return { x: p.x + 3, y: p.y + 4, seen: [box.window(p)] };
  },
  antenna(s, rand) {
    const b = pick(s.blds.filter((o) => o.ant), rand);
    if (!b) return null;
    b.ant = false;
    return { x: b.x + b.w / 2, y: GROUND - b.h - 10, seen: [box.antenna(b)] };
  },
  tank(s, rand) {
    const b = pick(s.blds.filter((o) => o.tank), rand);
    if (!b) return null;
    b.tank = false;
    return { x: b.x + 12, y: GROUND - b.h - 8, seen: [box.tank(b)] };
  },
  star(s, rand) {
    const t = pick(s.stars.filter((o) => o.on), rand);
    if (!t || twinStar(s.stars, t)) return null;
    t.on = false;
    return { x: t.x, y: t.y, seen: [box.star(t)] };
  },
  moon(s) {
    s.moon.crater = false;
    // The ring must clear the moon's edge, or gold on cream hides. The whole moon stays in sight.
    return { x: s.moon.x, y: s.moon.y, r: 17, seen: [box.moon(s.moon)] };
  },
  car(s) {
    s.car.c = s.car.c === 'magenta' ? 'green' : 'magenta';
    return { x: s.car.x + 15, y: GROUND + 8, r: 19, seen: [box.car(s.car)] };
  },
  sign(s) {
    const b = s.blds.find((o) => o.sign);
    b.sign = 'cyan';
    return { x: b.x + b.w / 2, y: GROUND - b.h - 14, r: Math.max(RING_R + 1, b.w / 2), seen: [box.sign(b)] };
  },
  lamp(s, rand) {
    const l = pick(s.lamps.filter((o) => o.on), rand);
    if (!l) return null;
    l.on = false;
    return { x: l.x, y: GROUND - 25, seen: [box.lamp(l)] };
  },
  // A person gets a new pose, steps 7 units aside, or is gone.
  person(s, rand) {
    const i = s.folk.indexOf(pick(s.folk.filter((o) => o.show), rand));
    const f = s.folk[i];
    if (!f || crowded(s.folk, f)) return null;
    const seen = [box.person(f)];
    const k = rand();
    if (k < 0.4) f.pose = (f.pose + 1 + Math.floor(rand() * 2)) % 3;
    else if (k < 0.8) f.x += rand() < 0.5 ? -7 : 7;
    else f.show = false;
    if (f.show) {
      if (crowded(s.folk, f)) return null; // stepped onto someone
      seen.push(box.person(f));
    }
    return { x: f.x, y: f.y - 8, seen, layer: LAYER.person + i / 10 };
  },
};

// Every kind once, and people twice, so they come up twice as often. A city has at most two of them.
const POOL = ['window', 'antenna', 'tank', 'star', 'moon', 'car', 'sign', 'lamp', 'person', 'person'];
const SUBTLE = ['star', 'person'];
const MOST = { person: 2 };

/**
 * Tonight's city: a copy of `model` with the level's number of changes, and where each one is
 * ({ x, y, kind }). The model passed in is not touched.
 */
export function changes(model, rand, level) {
  const { n, subtle } = LEVELS[level];
  const pool = subtle ? POOL : POOL.filter((k) => !SUBTLE.includes(k));
  const tonight = structuredClone(model);
  const spots = [];
  const made = []; // each change's `seen` and layer, to keep the earlier ones in sight too
  for (let tries = 0; spots.length < n && tries < 400; tries++) {
    const kind = pick(pool, rand);
    if (spots.filter((p) => p.kind === kind).length >= (MOST[kind] ?? 1)) continue;
    const trial = structuredClone(tonight);
    const at = DO[kind](trial, rand);
    const inside = at && at.x >= 10 && at.x <= W - 10 && at.y >= 10 && at.y <= H - 10; // a change off the edge could not be tapped
    if (!inside || spots.some((p) => Math.hypot(p.x - at.x, p.y - at.y) < MIN_GAP)) continue;
    const { seen, layer = LAYER[kind], ...place } = at;
    const next = [...made, { seen, layer }];
    if (!next.every((c) => inSight(c, [model, trial]))) continue; // behind something: not fair to ask
    made.push(next.at(-1));
    Object.assign(tonight, trial);
    spots.push({ r: RING_R, ...place, kind });
  }
  return { tonight, spots };
}

/** A city and its night. Now and then a city has too few changes in plain sight: then another is drawn. */
function deal(rand, level) {
  for (;;) {
    const last = city(rand);
    const night = changes(last, rand, level);
    if (night.spots.length === LEVELS[level].n) return { last, ...night };
  }
}

/** The Helsinki date of `ms` as a number (20261215), so every player gets the same daily run. */
export function dailySeed(ms) {
  return Number(dayOf(ms).replaceAll('-', ''));
}

/** A run of cities at `level`. `seed` is a number: random, or the day's for the daily run. */
export function newRun(level, seed) {
  return nextCity({ level, seed, city: 0, cleared: 0, status: 'ready', left: 0, found: 0, spare: 0, spots: [], last: null, tonight: null });
}

/** The next city, covered until begin(). */
export function nextCity(run) {
  run.city += 1;
  const rand = seeded(run.level === 'daily' ? run.seed * 1000 + run.city : run.seed + run.city * 0x9e3779b1);
  Object.assign(run, deal(rand, run.level));
  run.left = limitMs(run.level, run.city);
  run.found = 0;
  run.status = 'ready';
  return run;
}

/** The player pressed Start: the clock runs. */
export function begin(run) {
  if (run.status === 'ready') run.status = 'playing';
}

/** Advance the clock by `dt` ms. True when this ended the run. */
export function step(run, dt) {
  if (run.status !== 'playing') return false;
  run.left -= dt;
  if (run.left > 0) return false;
  run.left = 0;
  run.status = 'over';
  return true;
}

/**
 * A tap at (x, y) in picture units. A hit finds the nearest change within TAP_R; the last one clears
 * the city. A miss costs PENALTY_MS and may end the run. A tap on a change already found is ignored.
 */
export function tap(run, x, y) {
  if (run.status !== 'playing') return { type: 'ignored' };
  const near = run.spots
    .map((spot) => ({ spot, d: Math.hypot(spot.x - x, spot.y - y) }))
    .filter(({ spot, d }) => d < Math.max(TAP_R, spot.r))
    .sort((a, b) => a.d - b.d);
  const open = near.find(({ spot }) => !spot.found);
  if (!open) {
    if (near.length) return { type: 'again' };
    run.left -= PENALTY_MS;
    if (run.left <= 0) {
      run.left = 0;
      run.status = 'over';
      return { type: 'over' };
    }
    return { type: 'miss' };
  }
  open.spot.found = true;
  run.found += 1;
  if (run.found < run.spots.length) return { type: 'hit', spot: open.spot };
  run.status = 'cleared';
  run.cleared += 1;
  run.spare = run.left;
  return { type: 'cleared', spot: open.spot };
}
