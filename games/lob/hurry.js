// How Lob's rival hurries a slow player in a solo run. Kept apart from rules.js because the hall's
// demo loads that file and has a size budget of its own, and the demo never hurries anyone.

import { rollWind } from './rules.js';

const FIRST_PATIENCE = 9000;           // ms the first rival waits for your throw before it throws again
const PATIENCE_LOST_PER_LEVEL = 700;   // and how much sooner each next rival loses patience
export const MIN_PATIENCE = 4000;      // never less than this, so a thoughtful throw is still possible

/** How long the rival at `level` (0 for the first) waits for your throw, in ms. */
export const patienceFor = (level) => Math.max(MIN_PATIENCE, FIRST_PATIENCE - PATIENCE_LOST_PER_LEVEL * level);

/** The rival does not wait for a slow player: the turn goes to the other side with a new wind, as a throw would. */
export function skipTurn(match) {
  if (match.winner) throw new Error('the match is over');
  match.turn = match.turn === 'left' ? 'right' : 'left';
  match.wind = rollWind(match.rand, match.windMax);
}
