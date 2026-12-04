// Turns in a steady wind: the hall's demo plays this way. The page has no turns in solo (solo.js).

import { MAX_ANGLE, MAX_POWER, MIN_ANGLE, MIN_POWER, WINS, clamp, fly, other, rollWind } from './rules.js';

/** Take the current side's throw; returns the flight with `side` and `wind`, and moves the match on. */
export function takeTurn(match, angle, power) {
  if (match.winner) throw new Error('the match is over');
  const side = match.turn;
  const usedWind = match.wind;
  const flight = fly(match.stage, side, clamp(angle, MIN_ANGLE, MAX_ANGLE), clamp(power, MIN_POWER, MAX_POWER), usedWind);
  match.throws[side] += 1;
  if (flight.hit) match.hits[other(side)] += 1;
  if (match.hits[other(side)] >= WINS) {
    match.winner = side;
  } else {
    match.turn = other(side);
    match.wind = rollWind(match.rand, match.windMax);
  }
  return { ...flight, side, wind: usedWind };
}

/** What the board shows while `flight` is on screen: its hit counts once landed, in the wind it was thrown in. */
export function shown(match, flight, landed) {
  if (!flight) return { hits: match.hits, wind: match.wind };
  const hits = { ...match.hits };
  if (flight.hit && !landed) hits[flight.side === 'left' ? 'right' : 'left'] -= 1;
  return { hits, wind: flight.wind };
}
