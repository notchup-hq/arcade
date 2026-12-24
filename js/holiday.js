// The hall's holiday look: Christmas lights and falling snow from 1 December to 6 January, and
// fireworks as well on New Year's Eve and New Year's Day, all by the visitor's own calendar.
// ?season=xmas, newyear or off in the address previews it (or switches it off) on any day. The hall
// fetches this after its first load, so no game page pays for it.

import { neonColours } from './attract.js';
import { sharpCanvas } from './canvas.js';
import { createLoop } from './loop.js';
import { loadSheet } from './sheet.js';
import { drawSparks } from './sparks.js';

const FORCED = ['xmas', 'newyear', 'off'];
const LIGHT_STRINGS = 3;
const SNOW_LAYERS = 3;
const FIRST_BURST_MS = 800;
const BURST_GAP_MS = [3500, 6000];
const BURST_MS = 1800;
const SKY_HEIGHT = 300; // the strip behind the title that the bursts stay in

/** 'xmas', 'newyear' (the Christmas look plus fireworks) or null for an ordinary day. */
export function seasonAt(date, search = '') {
  const forced = new URLSearchParams(search).get('season');
  if (FORCED.includes(forced)) return forced === 'off' ? null : forced;
  const month = date.getMonth() + 1;
  const day = date.getDate();
  if ((month === 12 && day === 31) || (month === 1 && day === 1)) return 'newyear';
  return month === 12 || (month === 1 && day <= 6) ? 'xmas' : null;
}

const between = (min, max) => min + Math.random() * (max - min);

// A layer of the look: decoration only, so hidden from screen readers.
function layer(className, parts) {
  const el = document.createElement('div');
  el.className = className;
  el.setAttribute('aria-hidden', 'true');
  el.append(...Array.from({ length: parts }, () => document.createElement('i')));
  return el;
}

// The New Year's sky behind the hall's title: one canvas that stays on the page, since adding and
// removing elements per burst made phones rebuild their layers and flicker. Returns a function that
// sets off one burst; frames run only while it is fading.
function createSky() {
  const canvas = document.createElement('canvas');
  canvas.className = 'sky';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  const colours = neonColours();
  sharpCanvas(canvas, canvas.clientWidth, SKY_HEIGHT); // its layer exists before the first burst
  let shot = null;
  const loop = createLoop({
    step: (dt) => { if (shot) shot.age += dt; },
    draw() {
      const w = canvas.clientWidth;
      const ctx = sharpCanvas(canvas, w, SKY_HEIGHT);
      ctx.clearRect(0, 0, w, SKY_HEIGHT);
      // After the tick: a stop from inside draw() would be undone by the loop asking for its next frame.
      if (shot.age >= BURST_MS) queueMicrotask(() => loop.stop());
      else drawSparks(ctx, colours, shot.x * w, shot.y, shot.size, shot.age / BURST_MS);
    },
  });
  return () => {
    shot = { x: between(0.1, 0.9), y: between(60, 170), size: between(28, 42), age: 0 };
    loop.start();
  };
}

/** Dress the hall for the season, if there is one. With reduced motion only the lights show, still. */
export async function initHoliday(now = new Date()) {
  const season = seasonAt(now, location.search);
  if (!season) return;
  await loadSheet(new URL('holiday.css', import.meta.url).href);
  document.body.append(layer('lights', LIGHT_STRINGS), layer('snow', SNOW_LAYERS));

  if (season !== 'newyear') return;
  const burst = createSky();
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const launch = () => {
    if (!document.hidden && !still.matches) burst();
    setTimeout(launch, between(...BURST_GAP_MS));
  };
  setTimeout(launch, FIRST_BURST_MS);
}
