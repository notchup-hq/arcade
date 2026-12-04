import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHEERS, angry, bonks, guide, loseRun, matchPoints, newRun, newWave, paintCheer, pickCheer, pickQuip, tripMs, walker, windAt, winMatch } from '../games/lob/solo.js';
import {
  MAX_ANGLE, MAX_POWER, MAX_WIND, MIN_ANGLE, MIN_POWER, STREETS, WINS, aimComputer, carry, createMatch, fly, learn, newMemory,
  rivalFor, rollWind, seeded, solvePower, stageFor,
} from '../games/lob/rules.js';
import { shown, takeTurn } from '../games/lob/turns.js';

const street = STREETS[0];
const wide = stageFor(street, false);
const tall = stageFor(street, true);
const low = (portrait) => stageFor(street, portrait, 0);   // a chimney no higher than the roofs, out of the way

test('the same throw always flies the same way', () => {
  assert.deepEqual(fly(wide, 'left', 45, 70, 3), fly(wide, 'left', 45, 70, 3));
});

test('a throw from the right goes left, and mirrors a throw from the left', () => {
  const left = fly(wide, 'left', 45, 70, 0).path;
  const right = fly(wide, 'right', 45, 70, 0).path;
  assert.ok(left[5][0] > left[0][0]);
  assert.ok(right[5][0] < right[0][0]);
});

test('more power goes further, and wind pushes the bulb along its own direction', () => {
  assert.ok(carry(wide, 'left', 45, 80, 0) > carry(wide, 'left', 45, 60, 0));
  assert.ok(carry(wide, 'left', 45, 70, 5) > carry(wide, 'left', 45, 70, 0), 'a tail wind carries further');
  assert.ok(carry(wide, 'left', 45, 70, -5) < carry(wide, 'left', 45, 70, 0), 'a head wind carries less');
  assert.ok(carry(wide, 'right', 45, 70, -5) > carry(wide, 'right', 45, 70, 0), 'the wind blows the other way for the right side');
});

test('a bulb that lands short falls on a roof or the street, one that is far too strong flies away', () => {
  assert.ok(['roof', 'street'].includes(fly(wide, 'left', 45, 30, 0).where));
  assert.ok(['away', 'street'].includes(fly(wide, 'left', 60, 100, 0).where));
  assert.equal(fly(wide, 'left', 45, 30, 0).hit, false);
});

test('the solved power hits the middle of the other billboard on every street, both ways, upright or not', () => {
  for (const s of STREETS) {
    for (const portrait of [false, true]) {
      const stage = stageFor(s, portrait, 0);
      for (const side of ['left', 'right']) {
        const angle = portrait ? 64 : 45;
        const power = solvePower(stage, side, angle, 0);
        assert.ok(fly(stage, side, angle, power, 0).hit, `${s.name} ${portrait ? 'upright' : 'wide'} ${side}`);
      }
    }
  }
});

/** Every street and shape, with the chimney each rival of a run would face. */
const stages = () => STREETS.flatMap((st) => [false, true].flatMap((portrait) =>
  [0, 4, 8, 12].map((level) => ({ level, stage: stageFor(st, portrait, rivalFor(level).stack), portrait }))));

test('a flat throw at full power hits the chimney, so it no longer wins', () => {
  for (const { stage, level } of stages()) {
    for (const side of ['left', 'right']) {
      assert.equal(fly(stage, side, stage.portrait ? 25 : 12, 100, 0).where, 'chimney', `${stage.street.name} level ${level} ${side}`);
    }
  }
});

test('no flat throw at full power (up to 25 degrees) hits the billboard, wind or not', () => {
  for (const { stage } of stages()) {
    for (const side of ['left', 'right']) {
      for (let angle = 5; angle <= 25; angle++) {
        for (const wind of [-MAX_WIND, 0, MAX_WIND]) assert.equal(fly(stage, side, angle, 100, wind).hit, false);
      }
    }
  }
});

test('a lob always gets over the chimney and onto the billboard, from every roof of every rival', () => {
  for (const { stage, level } of stages()) {
    for (const side of ['left', 'right']) {
      const found = [...Array(MAX_ANGLE - MIN_ANGLE + 1)].some((_, i) => {
        const angle = MIN_ANGLE + i;
        return fly(stage, side, angle, solvePower(stage, side, angle, 0), 0).hit;
      });
      assert.ok(found, `${stage.street.name} ${stage.portrait ? 'upright' : 'wide'} level ${level} ${side}`);
    }
  }
});

test('a hit exists in the strongest wind, both ways, on every street and shape', () => {
  for (const { stage, level } of stages()) {
    for (const side of ['left', 'right']) {
      for (const wind of [-MAX_WIND, MAX_WIND]) {
        const found = [...Array(MAX_ANGLE - MIN_ANGLE + 1)].some((_, i) => {
          const angle = MIN_ANGLE + i;
          return fly(stage, side, angle, solvePower(stage, side, angle, wind), wind).hit;
        });
        assert.ok(found, `${stage.street.name} ${stage.portrait ? 'upright' : 'wide'} level ${level} ${side} wind ${wind}`);
        const whole = [...Array(MAX_ANGLE - MIN_ANGLE + 1)].flatMap((_, i) => [...Array(MAX_POWER - MIN_POWER + 1)]
          .filter((__, j) => fly(stage, side, MIN_ANGLE + i, MIN_POWER + j, wind).hit)).length;
        assert.ok(whole >= 2, `only ${whole} whole-number throws hit: ${stage.street.name} level ${level} ${side} wind ${wind}`);
      }
    }
  }
});

test('the chimney stands between the roofs and grows with the rivals up to a limit', () => {
  for (const { stage } of stages()) {
    assert.ok(stage.chimney.x0 > stage.sides.left.x1 && stage.chimney.x1 < stage.sides.right.x0);
    assert.ok(stage.chimney.top > Math.max(stage.sides.left.roof, stage.sides.right.roof));
  }
  const stacks = Array.from({ length: 14 }, (_, i) => rivalFor(i).stack);
  assert.ok(stacks.every((v, i) => i === 0 || v >= stacks[i - 1]));
  assert.ok(stacks[0] < stacks[13] && stacks[13] <= 26);
});

test('an upright stage has its rooftops closer than a wide one', () => {
  const gap = (st) => st.sides.right.x0 - st.sides.left.x1;
  assert.ok(gap(tall) < gap(wide));
  assert.ok(tall.h > tall.w && wide.w > wide.h);
});

test('the guide is only the start of the arc', () => {
  const full = fly(low(false), 'left', 45, 70, 0).path;
  const start = guide(low(false), 'left', 45, 70, 0);
  assert.ok(start.length > 10 && start.length < full.length / 2);
  assert.deepEqual(start, full.slice(0, start.length));
});

test('the wind is a whole number within the rival\'s limit', () => {
  const rand = seeded(5);
  for (let i = 0; i < 200; i++) {
    const w = rollWind(rand, 4);
    assert.ok(Number.isInteger(w) && Math.abs(w) <= 4);
  }
});

test('three hits put a billboard out and end the match at once', () => {
  const stage = wide;
  const match = createMatch({ stage, windMax: 0, rand: seeded(1) });
  const power = solvePower(stage, 'left', 45, 0);
  const miss = () => takeTurn(match, 45, 10);
  for (let k = 1; k <= WINS; k++) {
    assert.equal(match.turn, 'left');
    const f = takeTurn(match, 45, power);
    assert.ok(f.hit);
    assert.equal(match.hits.right, k);
    if (k < WINS) { assert.equal(match.turn, 'right'); miss(); }
  }
  assert.equal(match.winner, 'left');
  assert.equal(match.throws.left, WINS);
  assert.throws(() => takeTurn(match, 45, power));
});

test('the wind changes after every throw', () => {
  const match = createMatch({ stage: wide, windMax: 9, rand: seeded(8) });
  const seen = new Set([match.wind]);
  for (let i = 0; i < 20; i++) { takeTurn(match, 45, 10); seen.add(match.wind); }
  assert.ok(seen.size > 3);
});

test('rivals get better one after another, with more wind, up to a limit', () => {
  const rivals = Array.from({ length: 14 }, (_, i) => rivalFor(i));
  for (let i = 1; i < rivals.length; i++) {
    assert.ok(rivals[i].skill >= rivals[i - 1].skill);
    assert.ok(rivals[i].windMax >= rivals[i - 1].windMax);
  }
  assert.ok(rivals[0].skill < rivals[5].skill);
  assert.ok(rivals[13].skill <= 0.9 && rivals[13].windMax <= MAX_WIND);
  assert.ok(rivals[0].windMax >= 4 && rivals[13].windMax === MAX_WIND);
  assert.notEqual(rivals[0].sign, rivals[1].sign);
  assert.notEqual(rivals[0].street, rivals[1].street);
});

/** The computer's throws alone on a stage, until `done(match, flight)` says to stop; returns every flight. */
function computerThrows(level, seed, { portrait = false } = {}, done) {
  const rival = rivalFor(level);
  const rand = seeded(seed);
  const stage = stageFor(rival.street, portrait, rival.stack);
  const match = createMatch({ stage, windMax: rival.windMax, rand });
  match.turn = 'right';
  const memory = newMemory();
  const flights = [];
  while (flights.length < 40) {
    const shot = aimComputer({ stage, side: 'right', wind: match.wind, skill: rival.skill, memory, rand });
    const flight = takeTurn(match, shot.angle, shot.power);
    flights.push(flight);
    if (done(match, flight)) break;
    learn(memory, stage, 'right', { ...shot, wind: flight.wind }, flight);
    match.turn = 'right'; // only the computer throws here
  }
  return flights;
}

/** Throws the computer needs to hit once (13 when it does not within 12), and to put out the billboard. */
const throwsToHit = (level, seed, opts) => Math.min(13, computerThrows(level, seed, opts, (m, f) => f.hit || m.winner).length);
const throwsToWin = (level, seed, opts) => computerThrows(level, seed, opts, (m) => m.winner).length;

const average = (level, opts) => {
  let sum = 0;
  for (let seed = 1; seed <= 60; seed++) sum += throwsToHit(level, seed, opts);
  return sum / 60;
};

test('the computer usually misses with its first throw, then closes in', () => {
  let firstHits = 0;
  for (let seed = 1; seed <= 60; seed++) if (throwsToHit(0, seed) === 1) firstHits++;
  assert.ok(firstHits < 30, `${firstHits} of 60 first throws hit`);
  assert.ok(average(0) < 6, `average ${average(0)}`);
});

test('the computer wins a match in 3 to 7 throws on average, and a late rival in fewer', () => {
  const matchThrows = (level, opts) => {
    let sum = 0;
    for (let seed = 1; seed <= 60; seed++) sum += throwsToWin(level, seed, opts);
    return sum / 60;
  };
  for (const opts of [{}, { portrait: true }]) {
    assert.ok(matchThrows(0, opts) < 7.5, `first rival ${matchThrows(0, opts)} ${JSON.stringify(opts)}`);
    assert.ok(matchThrows(12, opts) <= matchThrows(0, opts), JSON.stringify(opts));
    assert.ok(matchThrows(12, opts) >= 3, `last rival wins too fast: ${matchThrows(12, opts)} ${JSON.stringify(opts)}`);
  }
});

test('the computer steadies its hand and reads the wind better with each throw', () => {
  const rand = seeded(5);
  const spread = (throws) => {
    const powers = [];
    for (let i = 0; i < 80; i++) {
      const memory = { last: null, throws };
      powers.push(aimComputer({ stage: wide, side: 'right', wind: 0, skill: 0.3, memory, rand }).power);
    }
    const mean = powers.reduce((a, b) => a + b, 0) / powers.length;
    return Math.sqrt(powers.reduce((a, b) => a + (b - mean) ** 2, 0) / powers.length);
  };
  assert.ok(spread(4) < spread(0) / 2, `${spread(4)} against ${spread(0)}`);
});

test('a later rival hits sooner than the first, on a wide and on an upright stage', () => {
  for (const opts of [{}, { portrait: true }]) {
    assert.ok(average(8, opts) < average(0, opts), JSON.stringify(opts));
  }
});

test('the computer lifts its angle after a bulb hits the chimney', () => {
  const memory = newMemory();
  learn(memory, wide, 'right', { angle: 20, power: 90, wind: 0 }, { where: 'chimney' });
  const shot = aimComputer({ stage: wide, side: 'right', wind: 0, skill: 0.9, memory, rand: seeded(3) });
  assert.ok(shot.angle > 20);
});

test('after hitting the chimney, the computer aims a throw that clears it, on every street and shape', () => {
  for (const { stage, level } of stages()) {
    const rand = seeded(level + 1);
    const memory = newMemory();
    learn(memory, stage, 'right', { angle: 8, power: 90, wind: 0 }, { where: 'chimney' });
    const shot = aimComputer({ stage, side: 'right', wind: 0, skill: 0.9, memory, rand });
    const worked = fly(stage, 'right', shot.angle, solvePower(stage, 'right', shot.angle, 0), 0);
    assert.notEqual(worked.where, 'chimney', `${stage.street.name} ${stage.portrait ? 'upright' : 'wide'} level ${level}`);
  }
});

test('the computer scales its power by how far off it landed', () => {
  const stage = wide;
  const memory = newMemory();
  learn(memory, stage, 'right', { angle: 45, power: 40, wind: 0 }, null);
  const rand = seeded(3);
  const shot = aimComputer({ stage, side: 'right', wind: 0, skill: 0.9, memory, rand });
  assert.ok(shot.power > 40, 'it was short, so it throws harder');
  learn(memory, stage, 'right', { angle: 45, power: 100, wind: 0 }, null);
  assert.ok(aimComputer({ stage, side: 'right', wind: 0, skill: 0.9, memory, rand }).power < 100, 'it was long, so it throws softer');
});

test('a won match is worth 100 and ten more for every throw under ten', () => {
  assert.equal(matchPoints(3), 170);
  assert.equal(matchPoints(10), 100);
  assert.equal(matchPoints(25), 100);
});

test('a run ends on a loss and keeps its score', () => {
  const run = newRun();
  winMatch(run, 5);
  winMatch(run, 12);
  assert.deepEqual({ level: run.level, beaten: run.beaten, score: run.score }, { level: 2, beaten: 2, score: 250 });
  loseRun(run);
  assert.equal(run.over, true);
  assert.equal(run.score, 250);
});

test('while a throw is in the air, its hit and its new wind are not shown yet', () => {
  const match = createMatch({ stage: wide, windMax: 9, rand: seeded(12) });
  const thrownIn = match.wind;
  const flight = takeTurn(match, 45, solvePower(wide, 'left', 45, thrownIn));
  assert.ok(flight.hit);
  assert.deepEqual(shown(match, flight, false), { hits: { left: 0, right: 0 }, wind: thrownIn });
  assert.deepEqual(shown(match, flight, true).hits, { left: 0, right: 1 });
  assert.deepEqual(shown(match, null, false), { hits: match.hits, wind: match.wind });
});

test('a rival makes its trip for a lamp faster with each level, at a random pace, never under 2.4 seconds', () => {
  const slowest = Array.from({ length: 12 }, (_, level) => tripMs(level, () => 1));
  const quickest = Array.from({ length: 12 }, (_, level) => tripMs(level, () => 0));
  for (let i = 1; i < 12; i++) assert.ok(slowest[i] <= slowest[i - 1]);
  assert.ok(slowest[0] > slowest[6]);
  assert.ok(quickest.every((ms, i) => ms < slowest[i]));
  assert.equal(quickest[11], 2400);
  assert.equal(slowest[0], 9900);
});

test('every cheer starts and ends at rest, and the pick covers them all', () => {
  assert.deepEqual(new Set(Array.from({ length: 30 }, (_, i) => pickCheer(() => i / 30))), new Set(CHEERS));
  const calls = [];
  let strokes = 0;
  const ctx = new Proxy({}, { get: (_, name) => (...args) => { if (name === 'fillRect') calls.push(args); if (name === 'stroke') strokes++; }, set: () => true });
  for (const kind of CHEERS) {
    for (const t of [0, 1]) {
      calls.length = 0;
      strokes = 0;
      paintCheer(ctx, { cyan: '#fff' }, 'cyan', wide.sides.left, { kind }, t);
      assert.ok(Math.abs(calls[0][1] - wide.sides.left.roof) < 1e-9, `${kind} at ${t}`);
      assert.equal(strokes, 0, `${kind} has no arms at rest (t ${t})`);
    }
  }
});

test('a quip is picked at random and never repeats the last one', () => {
  const all = new Set(Array.from({ length: 40 }, (_, i) => pickQuip(() => i / 40)));
  assert.equal(all.size, 5);
  for (const last of all) for (const r of [0, 0.5, 0.99]) assert.notEqual(pickQuip(() => r, last), last);
});

test('the wind holds a strength, then glides: never beyond its limit, never faster than 0.3 of it a second', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const wave = newWave(seeded(seed));
    assert.ok(wave.hold >= 8 && wave.hold <= 16);
    let previous = windAt(wave, 12, 0);
    for (let t = 0.05; t < 300; t += 0.05) {
      const now = windAt(wave, 12, t);
      assert.ok(Math.abs(now) <= 12);
      assert.ok(Math.abs(now - previous) <= 3.61 * 0.05, `a jump of ${Math.abs(now - previous)} in 0.05 s`);
      previous = now;
    }
    assert.equal(windAt(wave, 12, 0), windAt(wave, 12, wave.hold), 'steady while it holds');
  }
  assert.equal(windAt(newWave(seeded(3)), 8, 17.3), windAt(newWave(seeded(3)), 8, 17.3));
});

test('a throw sets the wind going to a new strength, from where it was, within the same slope', () => {
  const old = newWave(seeded(5));
  for (const at of [0, 3.3, 9, 20, 41.7]) {
    const was = windAt(old, 12, at);
    const wave = newWave(seeded(6), at, was);
    assert.equal(windAt(wave, 12, at), was, 'no jump at the throw');
    assert.equal(windAt(wave, 12, at - 1), was, 'earlier bulbs keep their wind');
    let previous = was;
    for (let t = at; t < at + 60; t += 0.05) {
      const now = windAt(wave, 12, t);
      assert.ok(Math.abs(now - previous) < 3.61 * 0.05, 'smooth, including where the glide hands over');
      previous = now;
    }
  }
  assert.notEqual(windAt(newWave(seeded(6), 5, 0), 12, 15), 0, 'it moves at once');
});

test('every match blows differently, and over a few minutes the wind reaches both ways', () => {
  assert.notEqual(windAt(newWave(seeded(1)), 8, 9), windAt(newWave(seeded(2)), 8, 9));
  const winds = Array.from({ length: 3000 }, (_, i) => windAt(newWave(seeded(4)), 12, i / 10));
  assert.ok(Math.max(...winds) > 4 && Math.min(...winds) < -4);
});

test('a bulb flies the same in a wind that is a function of time as in the same steady wind', () => {
  assert.deepEqual(fly(wide, 'left', 45, 70, () => 3), fly(wide, 'left', 45, 70, 3));
});

test('a wind that picks up during the flight pushes a bulb further than one that stays calm', () => {
  const calm = fly(wide, 'left', 60, 70, 0).landing.x;
  const rising = fly(wide, 'left', 60, 70, (s) => 4 * s).landing.x;
  assert.ok(rising > calm);
});

test('the rival only swears in symbols, and only while it is cursing, not at rest', () => {
  for (let i = 0; i < 20; i++) assert.match(angry(() => i / 20).swear, /^[#@%&$*!]+$/);
  const texts = [];
  const ctx = new Proxy({}, { get: (_, name) => (...args) => { if (name === 'fillText') texts.push(args[0]); }, set: () => true });
  const colours = { magenta: '#f0f' };
  paintCheer(ctx, colours, 'magenta', wide.sides.right, { kind: 'fist', swear: '#@%&!' }, 0.25);
  assert.deepEqual(texts, ['#@%&!']);
  texts.length = 0;
  for (const t of [0, 1]) paintCheer(ctx, colours, 'magenta', wide.sides.right, { kind: 'fist', swear: '#@%&!' }, t);
  assert.deepEqual(texts, []); // at rest there is no fist and no bubble
});

test('the rival leaves its spot, reaches the box halfway, holds the lamp on the way back and ends at its spot', () => {
  const stand = wide.sides.right.stand.x;
  assert.equal(walker(wide, 0).side.stand.x, stand);
  assert.equal(walker(wide, 1).side.stand.x, stand);
  assert.ok(Math.abs(walker(wide, 0.45).side.stand.x - stand) > 5);
  assert.equal(walker(wide, 0.5).lamp, false);
  assert.equal(walker(wide, 0.6).lamp, true);
  assert.notEqual(walker(tall, 0.45).side.stand.x, tall.sides.right.stand.x);
});

test('from the ninth rival on, a trip takes the same time', () => {
  assert.ok(tripMs(7, () => 0.5) > tripMs(8, () => 0.5));
  assert.equal(tripMs(8, () => 0.5), tripMs(30, () => 0.5));
});

test('a bulb bonks a thrower only when it is on the figure, not on the roof beside it or the sky above', () => {
  const side = wide.sides.right;
  const { x } = side.stand;
  assert.equal(bonks([x, side.roof + 3], side), true);
  assert.equal(bonks([x + 2, side.roof + 6], side), true);
  assert.equal(bonks([x + 4, side.roof + 3], side), false);
  assert.equal(bonks([x, side.roof + 9], side), false);
  assert.equal(bonks([x, side.roof - 2], side), false);
});
