// Night Spot's pictures, shared by the page and the hall's demo: a city model drawn on a canvas, and the
// marks the player makes on it (rings, crosses, a crosshair). The city is drawn once per size and the
// marks on their own canvas, so a ring does not redraw the skyline. Units are the model's (360 by 240).

import { GROUND, H, W, windowAt } from './rules.js';

const SHADES = ['#0f1a30', '#122039', '#0d1729', '#152444'];
const FIGURE = '#5a7394';
const ARMS = [[-4, 6, 4, 6], [-4, 6, 4, -4], [-4, -4, 4, -4]]; // arms down, one up, both up

/** Fit the 360 by 240 picture into `w` by `h`, centred; the scale it was drawn at. */
function place(ctx, w, h) {
  const k = Math.min(w / W, h / H);
  ctx.translate((w - W * k) / 2, (h - H * k) / 2);
  ctx.scale(k, k);
  return k;
}

function person(ctx, { x, y, pose }) {
  const [ax, ay, bx, by] = ARMS[pose];
  ctx.strokeStyle = FIGURE;
  ctx.fillStyle = FIGURE;
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y - 15, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  for (const [x1, y1, x2, y2] of [[0, -12, 0, -5], [0, -5, -3, 0], [0, -5, 3, 0], [0, -10, ax, -10 + ay], [0, -10, bx, -10 + by]]) {
    ctx.moveTo(x + x1, y + y1);
    ctx.lineTo(x + x2, y + y2);
  }
  ctx.stroke();
}

/** Draw `model` on a `w` by `h` canvas in the neon colours `c`, clearing it first. */
export function drawCity(ctx, w, h, model, c) {
  ctx.save();
  ctx.fillStyle = '#060b16';
  ctx.fillRect(0, 0, w, h);
  place(ctx, w, h);
  ctx.fillStyle = '#081228';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = c.ink;
  ctx.globalAlpha = 0.8;
  for (const t of model.stars) if (t.on) ctx.fillRect(t.x - 1, t.y - 1, 2, 2);
  ctx.globalAlpha = 1;
  const { moon } = model;
  ctx.fillStyle = '#f4e8c4';
  ctx.beginPath();
  ctx.arc(moon.x, moon.y, 12, 0, Math.PI * 2);
  ctx.fill();
  if (moon.crater) {
    ctx.fillStyle = '#d8c999';
    ctx.beginPath();
    ctx.arc(moon.x + 4, moon.y - 3, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const b of model.blds) {
    const top = GROUND - b.h;
    ctx.fillStyle = SHADES[b.shade];
    ctx.fillRect(b.x, top, b.w, b.h);
    ctx.strokeStyle = '#1f3558';
    ctx.lineWidth = 1;
    ctx.strokeRect(b.x + 0.5, top + 0.5, b.w - 1, b.h - 1);
    b.lit.forEach((on, j) => {
      const p = windowAt(b, j);
      ctx.fillStyle = on ? c.gold : '#13213a';
      ctx.globalAlpha = on ? 0.9 : 1;
      ctx.fillRect(p.x, p.y, 6, 8);
    });
    ctx.globalAlpha = 1;
    const mid = b.x + b.w / 2;
    if (b.ant) {
      ctx.strokeStyle = '#7d93b2';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(mid, top);
      ctx.lineTo(mid, top - 18);
      ctx.stroke();
      ctx.fillStyle = c.red;
      ctx.beginPath();
      ctx.arc(mid, top - 19, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    if (b.tank) {
      ctx.fillStyle = '#2a3f60';
      ctx.fillRect(b.x + 6, top - 14, 12, 9);
      ctx.fillRect(b.x + 7, top - 5, 1.5, 5);
      ctx.fillRect(b.x + 15, top - 5, 1.5, 5);
    }
    if (b.sign) {
      ctx.fillStyle = '#060b16';
      ctx.fillRect(b.x + 2, top - 22, b.w - 4, 16);
      ctx.strokeStyle = c[b.sign];
      ctx.lineWidth = 1.5;
      ctx.strokeRect(b.x + 2.5, top - 21.5, b.w - 5, 15);
      ctx.fillStyle = c[b.sign];
      ctx.font = '700 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('NOTCH', mid, top - 10);
    }
  }
  ctx.fillStyle = '#0a0f1c';
  ctx.fillRect(0, GROUND, W, H - GROUND);
  ctx.strokeStyle = c.dim;
  ctx.lineWidth = 1;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(0, GROUND + 14);
  ctx.lineTo(W, GROUND + 14);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const l of model.lamps) {
    ctx.strokeStyle = c.dim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(l.x, GROUND);
    ctx.lineTo(l.x, GROUND - 24);
    ctx.stroke();
    ctx.fillStyle = l.on ? c.gold : '#2a3f60';
    ctx.beginPath();
    ctx.arc(l.x, GROUND - 25, 3, 0, Math.PI * 2);
    ctx.fill();
    if (l.on) {
      ctx.globalAlpha = 0.18;
      ctx.beginPath();
      ctx.arc(l.x, GROUND - 25, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  for (const f of model.folk) if (f.show) person(ctx, f);
  const { car } = model;
  ctx.fillStyle = c[car.c];
  ctx.beginPath();
  ctx.roundRect(car.x, GROUND + 5, 30, 9, 3);
  ctx.fill();
  ctx.globalAlpha = 0.8;
  ctx.beginPath();
  ctx.roundRect(car.x + 6, GROUND, 16, 7, 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#000';
  for (const dx of [7, 23]) {
    ctx.beginPath();
    ctx.arc(car.x + dx, GROUND + 15, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draw the marks over a picture. A mark is { kind: 'ring' | 'cross', x, y, r, colour, p } where p (0 to 1)
 * is how far a ring has scaled in (1 when there is no motion); `cursor` is the keyboard's gold
 * crosshair, or null. Does not clear.
 */
export function drawMarks(ctx, w, h, marks, c, cursor = null) {
  ctx.save();
  place(ctx, w, h);
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  // Rings are smaller on a wide picture than on a narrow one (a phone), where they would otherwise shrink too much.
  const grow = 0.87 + 0.13 * Math.min(1, Math.max(0, (520 - w) / 260));
  for (const m of marks) {
    ctx.beginPath();
    if (m.kind === 'ring') {
      ctx.globalAlpha = m.p;
      ctx.arc(m.x, m.y, m.r * grow * (2.2 - 1.2 * m.p), 0, Math.PI * 2);
    } else {
      ctx.moveTo(m.x - 6, m.y - 6);
      ctx.lineTo(m.x + 6, m.y + 6);
      ctx.moveTo(m.x + 6, m.y - 6);
      ctx.lineTo(m.x - 6, m.y + 6);
    }
    // A dark edge under the colour, so a ring shows on the pale moon and on lit windows too.
    ctx.strokeStyle = '#060b16';
    ctx.lineWidth = 5.5;
    ctx.stroke();
    ctx.strokeStyle = c[m.colour];
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (cursor) {
    ctx.strokeStyle = c.gold;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cursor.x, cursor.y, 8, 0, Math.PI * 2);
    for (const [dx, dy] of [[-14, 0], [14, 0], [0, -14], [0, 14]]) {
      ctx.moveTo(cursor.x + dx * 0.55, cursor.y + dy * 0.55);
      ctx.lineTo(cursor.x + dx, cursor.y + dy);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Where a pointer at (px, py) inside the `w` by `h` picture is, in the model's units. */
export function unitsAt(px, py, w, h) {
  const k = Math.min(w / W, h / H);
  return { x: (px - (w - W * k) / 2) / k, y: (py - (h - H * k) / 2) / k };
}
