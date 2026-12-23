// The hall's holiday look: Christmas lights and falling snow from 1 December to 6 January, and
// fireworks as well on New Year's Eve and New Year's Day, all by the visitor's own calendar.
// ?season=xmas, newyear or off in the address previews it (or switches it off) on any day. The hall
// fetches this module and holiday.css only, so no game page pays for them.

import { loadSheet } from './sheet.js';

const FORCED = ['xmas', 'newyear', 'off'];
const LIGHT_STRINGS = 3;
const SNOW_LAYERS = 3;
const SPARKS = 18;
const SPARK_COLOURS = ['gold', 'cyan', 'magenta', 'green'];
const FIRST_BURST_MS = 800;
const BURST_GAP_MS = [2500, 5000];
const BURST_MS = 1600; // the length of holiday.css's animation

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

// One burst in the sky behind the hall's title: a ring of sparks that drifts out and fades.
function burst() {
  const el = layer('burst', SPARKS);
  el.style.left = `${between(10, 90)}%`;
  el.style.top = `${between(50, 170)}px`;
  el.style.color = `var(--neon-${SPARK_COLOURS[Math.floor(Math.random() * SPARK_COLOURS.length)]})`;
  [...el.children].forEach((spark, i) => {
    spark.style.setProperty('--a', `${(360 * i) / SPARKS}deg`);
    spark.style.setProperty('--d', `${between(55, 100)}px`);
  });
  setTimeout(() => el.remove(), BURST_MS);
  return el;
}

/** Dress the hall for the season, if there is one. With reduced motion only the lights show, still. */
export async function initHoliday(now = new Date()) {
  const season = seasonAt(now, location.search);
  if (!season) return;
  await loadSheet(new URL('holiday.css', import.meta.url).href);
  document.body.classList.add('festive');
  document.body.append(layer('lights', LIGHT_STRINGS), layer('snow', SNOW_LAYERS));

  if (season !== 'newyear' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const launch = () => {
    if (!document.hidden) document.body.append(burst());
    setTimeout(launch, between(...BURST_GAP_MS));
  };
  setTimeout(launch, FIRST_BURST_MS);
}
