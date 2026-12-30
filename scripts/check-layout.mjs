// Layout check: loads every page in a real browser at 320, 360, 768 and 1280 px wide and fails on what
// a visitor would notice. Run it with ./dev layout, which serves the site and installs Playwright on
// demand. Usage: node scripts/check-layout.mjs <base URL> [--shots DIR]
//
// Each page, at each width, must have:
// - no sideways scroll of the page itself (a game panel may scroll inside its own frame)
// - on a game page, no scrolling up and down either: the whole game fits the screen, and the page
//   neither pulls to refresh nor rubber-bands (overscroll-behavior), and every [data-play] area ignores
//   touch drags (touch-action: none) so a swipe moves the game, never the page
// - no visible text under 16 px
// - tap targets of at least 44 x 44 px; inside [data-small-target] (a game board) at least 24 x 24 px
// - exactly one h1, alt text on every image, a label on every form field
// - no request to another origin, and no errors in the console

import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { GAMES } from '../js/games.js';

// Playwright comes from ./dev's own install (PW_HOME, under .local/) or from one already on the machine.
const require = createRequire(process.env.PW_HOME ? `${process.env.PW_HOME}/` : import.meta.url);
const { chromium } = require('playwright');

// Small phones with the browser's bars showing, a tall phone, a tablet upright, a laptop on its side.
const SCREENS = [[320, 568], [360, 640], [375, 667], [390, 844], [768, 1024], [1280, 800]];
// The hall, then every game in js/games.js; a game with levels also at its last, usually the biggest.
const PAGES = ['/', ...GAMES.flatMap(({ id, boards }) => {
  const page = `/games/${id}/`;
  return boards.length > 1 ? [page, `${page}?level=${boards.at(-1).id.split(':')[1]}`] : [page];
})];

const [base, ...rest] = process.argv.slice(2);
if (!base) {
  console.error('Usage: node scripts/check-layout.mjs <base URL> [--shots DIR]');
  process.exit(2);
}
const shots = rest[0] === '--shots' ? rest[1] : null;
if (shots) mkdirSync(shots, { recursive: true });

/** Runs in the page: every problem a visitor would see, as text. */
function inspect() {
  const problems = [];
  const doc = document.documentElement;
  if (doc.scrollWidth > doc.clientWidth + 1) problems.push(`scrolls sideways: ${doc.scrollWidth} px wide in ${doc.clientWidth} px`);
  if (document.body.classList.contains('game')) {
    if (doc.scrollHeight > doc.clientHeight + 1) problems.push(`game scrolls: ${doc.scrollHeight} px tall in ${doc.clientHeight} px`);
    for (const el of [doc, document.body]) {
      if (getComputedStyle(el).overscrollBehaviorY !== 'none') problems.push(`${el.tagName.toLowerCase()} allows pull to refresh: overscroll-behavior is ${getComputedStyle(el).overscrollBehaviorY}`);
    }
    const areas = document.querySelectorAll('[data-play]');
    if (!areas.length) problems.push('no [data-play] area: a touch drag on the game could scroll the page');
    for (const el of areas) {
      const frame = el.closest('.panel-frame');
      const overflows = frame && (frame.scrollWidth > frame.clientWidth || frame.scrollHeight > frame.clientHeight);
      if (frame && overflows !== frame.classList.contains('scrolls')) problems.push(`frame ${overflows ? 'scrolls without' : 'has'} the "scrolls" class`);
      const action = getComputedStyle(el).touchAction;
      const want = overflows ? 'pan-x pan-y' : 'none';
      if (action !== want) problems.push(`play area touch-action is ${action}, want ${want}: ${el.tagName.toLowerCase()}#${el.id}`);
    }
  }

  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !el.closest('[hidden], .visually-hidden');
  };
  const name = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.className && typeof el.className === 'string' ? `.${el.className.trim().split(/\s+/)[0]}` : ''} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30)}"`;

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const small = new Set();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!n.nodeValue.trim() || !el || !visible(el)) continue;
    const size = parseFloat(getComputedStyle(el).fontSize);
    if (size < 16 - 0.01) small.add(`text under 16 px (${size.toFixed(1)}): ${name(el)}`);
  }
  problems.push(...small);

  for (const el of document.querySelectorAll('a[href], button, input, select, textarea, summary')) {
    if (!visible(el)) continue;
    // A radio or checkbox counts by its label, which is what gets tapped.
    const target = el.matches('input[type="radio"], input[type="checkbox"]') ? el.closest('label') ?? el : el;
    const r = target.getBoundingClientRect();
    const min = el.closest('[data-small-target]') ? 24 : 44;
    if (r.width < min - 0.5 || r.height < min - 0.5) problems.push(`tap target ${Math.round(r.width)}x${Math.round(r.height)} under ${min} px: ${name(el)}`);
  }

  const h1 = document.querySelectorAll('h1').length;
  if (h1 !== 1) problems.push(`${h1} h1 elements, want 1`);
  for (const img of document.querySelectorAll('img:not([alt])')) problems.push(`image without alt: ${img.src}`);
  for (const f of document.querySelectorAll('input:not([type="hidden"]), select, textarea')) {
    if (!f.labels?.length && !f.getAttribute('aria-label')) problems.push(`field without a label: ${name(f)}`);
  }
  return [...new Set(problems)];
}

/** Night Spot on a phone: Start zooms the pictures wider, and the zoomed page passes the same checks. */
async function zoomed(page) {
  const width = () => page.evaluate(() => document.querySelector('.plate').getBoundingClientRect().width);
  const before = await width();
  await page.click('#go');
  await page.waitForFunction(() => !document.documentElement.classList.contains('zooming'));
  const after = await width();
  const problems = (await page.evaluate(inspect)).map((p) => `playing: ${p}`);
  if (after <= before) problems.push(`playing: pictures ${after} px wide, were ${before} px before Start`);
  await page.click('#lens');
  const seen = () => page.evaluate(() => document.querySelector('.scene').getBoundingClientRect().width);
  await page.waitForFunction((w) => document.querySelector('.scene').getBoundingClientRect().width > 1.9 * (w - 4), after)
    .catch(async () => problems.push(`magnified: picture drawn ${await seen()} px wide in a ${after} px plate`));
  problems.push(...(await page.evaluate(inspect)).map((p) => `magnified: ${p}`));
  problems.push(...(await looking(page)));
  return problems;
}

/** Magnified, a drag and a two-finger pinch move or keep the view and are never a guess (a miss costs time). */
async function looking(page) {
  const problems = [];
  const touch = await page.context().newCDPSession(page);
  const send = (type, ...points) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  const box = await page.locator('.plate').first().boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const state = () => page.evaluate(() => `${document.querySelector('#spot').style.getPropertyValue('--x')} ${document.querySelector('#status').textContent}`);
  const before = await state();
  await send('touchStart', [x, y]);
  await send('touchMove', [x - 60, y]);
  await send('touchEnd');
  const dragged = await state();
  if (dragged === before) problems.push('magnified: a drag did not move the view');
  if (dragged.includes('Not there')) problems.push('magnified: a drag counted as a miss');
  await send('touchStart', [x, y]);
  await send('touchStart', [x, y], [x + 30, y]);
  await send('touchEnd');
  if ((await state()).includes('Not there')) problems.push('magnified: two fingers counted as a miss');
  return problems;
}

const browser = await chromium.launch();
const origin = new URL(base).origin;
let failed = 0;
try {
  for (const [width, height] of SCREENS) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 768 });
    for (const path of PAGES) {
      const page = await context.newPage();
      const problems = [];
      page.on('request', (r) => { if (new URL(r.url()).origin !== origin && !r.url().startsWith('data:')) problems.push(`request to another origin: ${r.url()}`); });
      page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
      page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
      await page.goto(base + path, { waitUntil: 'networkidle' });
      problems.push(...(await page.evaluate(inspect)));
      const shot = `${shots}/${path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'hall'}-${width}`;
      if (shots) await page.screenshot({ path: `${shot}.png`, fullPage: true });
      if (path === '/games/night-spot/' && width < 480) {
        problems.push(...(await zoomed(page)));
        if (shots) await page.screenshot({ path: `${shot}-playing.png` });
      }
      const label = `${path} at ${width} px`;
      if (problems.length) {
        failed++;
        console.log(`❌ ${label}`);
        for (const p of problems) console.log(`   ${p}`);
      } else {
        console.log(`✅ ${label}`);
      }
      await page.close();
    }
    await context.close();
  }
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
