// A thrower's small cheer when a bulb hits: a hop, a wave or both arms up, picked at random. Drawn by
// the page only, so the hall's demo (which has a size budget) does not load it. Every pose starts and
// ends at rest, so the figure never jumps back into place. World units, y up, like scene.js.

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
