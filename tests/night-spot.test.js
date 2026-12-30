import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, MIN_GAP, PENALTY_MS, TAP_R, begin, changes, city, dailySeed, limitMs, newRun, nextCity, seeded, step, tap } from '../games/night-spot/rules.js';

const SEEDS = Array.from({ length: 150 }, (_, i) => i + 1);
const started = (level = 'medium', seed = 3) => { const r = newRun(level, seed); begin(r); return r; };
const findAll = (r) => { let out; for (const s of r.spots) out = tap(r, s.x, s.y); return out; };

test('every level gives its number of changes, far enough apart, and never more than the rules allow', () => {
  for (const level of Object.keys(LEVELS)) {
    for (const seed of SEEDS) {
      const rand = seeded(seed);
      const { spots } = changes(city(rand), rand, level);
      assert.equal(spots.length, LEVELS[level].n, `${level} ${seed}`);
      for (const [i, a] of spots.entries()) for (const b of spots.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= MIN_GAP);
      assert.ok(spots.filter((s) => s.kind === 'person').length <= 2);
      for (const kind of new Set(spots.map((s) => s.kind))) if (kind !== 'person') assert.equal(spots.filter((s) => s.kind === kind).length, 1);
    }
  }
});

test('Easy has no star and no person', () => {
  for (const seed of SEEDS) {
    const rand = seeded(seed);
    for (const s of changes(city(rand), rand, 'easy').spots) assert.ok(!['star', 'person'].includes(s.kind), s.kind);
  }
});

test('Medium and Hard do bring people and stars', () => {
  const kinds = new Set();
  for (const seed of SEEDS) {
    const rand = seeded(seed);
    for (const s of changes(city(rand), rand, 'hard').spots) kinds.add(s.kind);
  }
  assert.ok(kinds.has('person') && kinds.has('star'));
});

test('a city has 3 or 4 people, and the same seed gives the same city and changes', () => {
  const make = () => { const r = seeded(9); const a = city(r); return { a, ...changes(a, r, 'hard') }; };
  assert.deepEqual(make(), make());
  for (const seed of SEEDS) assert.ok([3, 4].includes(city(seeded(seed)).folk.length));
});

test('changes leave the model they are given alone and move something in tonight', () => {
  const rand = seeded(4);
  const a = city(rand);
  const before = structuredClone(a);
  const { tonight } = changes(a, rand, 'medium');
  assert.deepEqual(a, before);
  assert.notDeepEqual(tonight, a);
});

test('the clock: 40 s, 3 s less each city, down to 20 s; Hard 45 s down to 25 s', () => {
  assert.equal(limitMs('easy', 1), 40000);
  assert.equal(limitMs('medium', 2), 37000);
  assert.equal(limitMs('medium', 7), 22000);
  assert.equal(limitMs('medium', 8), 20000);
  assert.equal(limitMs('medium', 50), 20000);
  assert.equal(limitMs('hard', 1), 45000);
  assert.equal(limitMs('hard', 50), 25000);
  assert.equal(limitMs('daily', 3), 34000);
});

test('a run waits for begin, then the clock runs and a time-out ends it', () => {
  const r = newRun('medium', 1);
  assert.equal(step(r, 1000), false);
  assert.equal(r.left, 40000);
  assert.deepEqual(tap(r, r.spots[0].x, r.spots[0].y), { type: 'ignored' });
  begin(r);
  assert.equal(step(r, 1000), false);
  assert.equal(r.left, 39000);
  assert.equal(step(r, 39000), true);
  assert.equal(r.status, 'over');
  assert.equal(r.cleared, 0);
  assert.deepEqual(tap(r, 0, 0), { type: 'ignored' });
});

test('a hit marks the change, and the nearest open change wins', () => {
  const r = started();
  const [s] = r.spots;
  const res = tap(r, s.x + TAP_R - 1, s.y);
  assert.equal(res.type, 'hit');
  assert.equal(s.found, true);
  assert.equal(r.found, 1);
  assert.equal(r.left, 40000);
});

test('a miss costs 5 s, and a tap on a found change is no miss', () => {
  const r = started();
  const far = { x: 5, y: 5 };
  for (const s of r.spots) assert.ok(Math.hypot(s.x - far.x, s.y - far.y) > TAP_R);
  assert.deepEqual(tap(r, far.x, far.y), { type: 'miss' });
  assert.equal(r.left, 40000 - PENALTY_MS);
  const [s] = r.spots;
  tap(r, s.x, s.y);
  assert.deepEqual(tap(r, s.x, s.y), { type: 'again' });
  assert.equal(r.left, 40000 - PENALTY_MS);
});

test('a miss with under 5 s left ends the run', () => {
  const r = started();
  step(r, 37000);
  assert.deepEqual(tap(r, 5, 5), { type: 'over' });
  assert.equal(r.status, 'over');
  assert.equal(r.left, 0);
});

test('finding every change clears the city; the next one has a shorter clock and its own changes', () => {
  const r = started();
  assert.equal(findAll(r).type, 'cleared');
  assert.equal(r.status, 'cleared');
  assert.equal(r.cleared, 1);
  const was = r.tonight;
  nextCity(r);
  assert.equal(r.city, 2);
  assert.equal(r.status, 'ready');
  assert.equal(r.left, 37000);
  assert.equal(r.found, 0);
  assert.notDeepEqual(r.tonight, was);
});

test('the daily run is the same for everyone, and the seed turns over at Helsinki midnight', () => {
  const a = newRun('daily', dailySeed(Date.UTC(2026, 11, 15, 10)));
  const b = newRun('daily', dailySeed(Date.UTC(2026, 11, 15, 21, 59, 59)));
  assert.deepEqual(a.spots, b.spots);
  assert.deepEqual(nextCity(a).spots, nextCity(b).spots);
  assert.equal(dailySeed(Date.UTC(2026, 11, 15, 21, 59, 59)), 20261215);
  assert.equal(dailySeed(Date.UTC(2026, 11, 15, 22, 0, 0)), 20261216);
  assert.equal(dailySeed(Date.UTC(2026, 6, 1, 20, 59)), 20260701); // summer time: midnight is 21:00 UTC
  assert.equal(dailySeed(Date.UTC(2026, 6, 1, 21, 0)), 20260702);
  assert.notDeepEqual(a.spots, newRun('daily', 20261216).spots);
});

test('every change is on the picture, so it can be tapped', () => {
  for (const level of Object.keys(LEVELS)) {
    for (const seed of SEEDS) {
      const rand = seeded(seed);
      for (const s of changes(city(rand), rand, level).spots) assert.ok(s.x >= 10 && s.x <= 350 && s.y >= 10 && s.y <= 230, `${level} ${seed} ${s.kind} ${s.x},${s.y}`);
    }
  }
});

test('the moon, the car and the sign get rings that clear their edges, and a tap on their ends finds them', () => {
  const seen = new Set();
  for (const seed of SEEDS) {
    const rand = seeded(seed);
    const model = city(rand);
    for (const s of changes(model, rand, 'hard').spots) {
      if (s.kind === 'moon') assert.ok(s.r >= 16);
      if (s.kind === 'car') assert.ok(s.r >= 18);
      if (s.kind === 'sign') {
        const b = model.blds.find((o) => o.sign);
        assert.ok(s.r >= (b.w - 4) / 2, 'the ring reaches the sign ends');
        const run = started('hard', seed);
        const own = run.spots.find((o) => o.kind === 'sign');
        if (own) { assert.equal(tap(run, own.x + own.r - 1, own.y).type, 'hit'); seen.add('sign'); }
      }
    }
  }
  assert.ok(seen.has('sign'));
});

test('every city has its number of changes, none behind something else', () => {
  const meets = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const roof = (b) => 214 - b.h; // GROUND is 214 units down
  for (const level of Object.keys(LEVELS)) {
    for (let seed = 1; seed <= 1500; seed++) {
      const { last: model, tonight, spots } = newRun(level, seed);
      assert.equal(spots.length, LEVELS[level].n, `${level} ${seed}`);
      for (const s of spots) {
        for (const c of [model, tonight]) {
          // The moon and stars are painted first, so every building, sign, antenna and tank is in front.
          if (s.kind === 'moon' || s.kind === 'star') {
            const half = s.kind === 'moon' ? 12 : 1;
            const at = [s.x - half, s.y - half, s.x + half, s.y + half];
            for (const b of c.blds) {
              assert.ok(!meets(at, [b.x, roof(b), b.x + b.w, 214]), `${s.kind} behind a building, ${level} ${seed}`);
              if (b.sign) assert.ok(!meets(at, [b.x + 2, roof(b) - 22, b.x + b.w - 2, roof(b) - 6]), `${s.kind} behind the sign, ${level} ${seed}`);
              if (b.tank) assert.ok(!meets(at, [b.x + 6, roof(b) - 14, b.x + 18, roof(b)]), `${s.kind} behind a tank, ${level} ${seed}`);
              if (b.ant) assert.ok(!meets(at, [b.x + b.w / 2 - 1, roof(b) - 21, b.x + b.w / 2 + 1, roof(b)]), `${s.kind} behind an antenna, ${level} ${seed}`);
            }
          }
          // The car is painted last: nobody who changed stands behind it.
          if (s.kind === 'person' && s.y > 214) assert.ok(s.x + 5 <= c.car.x || s.x - 5 >= c.car.x + 30, `person behind the car, ${level} ${seed}`);
        }
      }
    }
  }
});

test('a changed star or person is never on top of another like it', () => {
  // These seeds once removed or moved one of two that sat on each other.
  const seen = [['daily', 98606], ['medium', 83952], ['medium', 14370], ['hard', 417], ['medium', 756], ['daily', 2654]];
  const sweep = ['medium', 'hard'].flatMap((level) => Array.from({ length: 3000 }, (_, i) => [level, i + 1]));
  for (const [level, seed] of [...seen, ...sweep]) {
    const { last, tonight, spots } = newRun(level, seed);
    for (const s of spots) {
      if (s.kind === 'star') {
        const near = last.stars.filter((t) => Math.abs(t.x - s.x) < 4 && Math.abs(t.y - s.y) < 4);
        assert.equal(near.length, 1, `stars on each other, ${level} ${seed}`);
      }
      if (s.kind === 'person') {
        const i = tonight.folk.findIndex((f, j) => Math.hypot(f.x - s.x, f.y - 8 - s.y) < 1 && JSON.stringify(f) !== JSON.stringify(last.folk[j]));
        for (const c of [last, tonight]) {
          const f = c.folk[i];
          if (!f.show) continue;
          const near = c.folk.filter((o) => o.show && Math.abs(o.x - f.x) < 10 && Math.abs(o.y - f.y) < 18);
          assert.equal(near.length, 1, `people on each other, ${level} ${seed}`);
        }
      }
    }
  }
});
