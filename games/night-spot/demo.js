// Night Spot in attract mode: the hall's cabinet screen plays two cities by the real rules, finding the
// changes one by one with a clock bar running down on top. Then the logo notches up, this browser's top 5
// shows, and it starts over.

import { createTail, drawNotchUp } from '../../js/screens.js';
import { begin, limitMs, newRun, nextCity, step, tap } from './rules.js';
import { drawCity, drawMarks } from './scene.js';

const FIND_MS = 1300;   // the demo finds a change this often
const FIRST_MS = 900;
const CLEAR_MS = 1000;  // a cleared city rests this long
const END_MS = 2500;
const CITIES = 2;
const RING_MS = 350;

/** @param {{ scores: () => Array<{ label: string, table: Array<{ initials: string, value: number }> }> }} source the top runs to show */
export function createDemo({ scores, seed = 11 }) {
  const tail = createTail(scores, String);
  let seeds = seed;
  let run;
  let phase;
  let t;
  let marks;
  let bar;

  function reset() {
    run = newRun('medium', seeds++);
    begin(run);
    phase = 'play';
    t = -FIRST_MS;
    marks = [];
    bar = -1;
  }

  reset();

  return {
    step(dt) {
      if (phase === 'scores') {
        if (tail.done) { reset(); return true; }
        return tail.step(dt);
      }
      t += dt;
      if (phase === 'end') {
        if (t >= END_MS) { phase = 'scores'; tail.open(); }
        return false;
      }
      if (phase === 'clear') {
        if (t < CLEAR_MS) return false;
        if (run.cleared >= CITIES) { phase = 'end'; t = 0; return true; }
        nextCity(run);
        begin(run);
        phase = 'play';
        t = -FIRST_MS;
        marks = [];
        return true;
      }
      step(run, dt);
      const before = marks.length;
      const next = run.spots[run.found];
      if (t >= FIND_MS && next) {
        t = 0;
        const hit = tap(run, next.x, next.y);
        marks.push({ kind: 'ring', colour: 'gold', x: next.x, y: next.y, r: next.r, born: 0 });
        if (hit.type === 'cleared') { phase = 'clear'; t = 0; }
      }
      for (const m of marks) m.born += dt;
      const moving = marks.some((m) => m.born < RING_MS);
      const level = Math.floor(run.left / 500);
      const changed = marks.length !== before || moving || level !== bar;
      bar = level;
      return changed;
    },

    draw(ctx, w, h, c) {
      if (phase === 'scores') return tail.draw(ctx, w, h, c);
      drawCity(ctx, w, h, run.tonight, c);
      drawMarks(ctx, w, h, marks.map((m) => ({ ...m, p: Math.min(1, m.born / RING_MS) })), c);
      if (phase !== 'end') {
        ctx.fillStyle = run.left < 10000 ? c.red : c.gold;
        ctx.fillRect(0, 0, w * (run.left / limitMs('medium', run.city)), 3);
      }
      if (phase === 'end') drawNotchUp(ctx, w, h, c, 4, `${run.cleared} CITIES`);
      return undefined;
    },
  };
}
