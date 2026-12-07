import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ago, whenText } from '../js/when.js';

const noon = (y, m, d) => new Date(y, m, d, 12).getTime();
const now = noon(2026, 11, 7);

test('a score is "today" or "yesterday" by calendar day, not by 24 hours', () => {
  assert.equal(ago(new Date(2026, 11, 7, 0, 5).getTime(), new Date(2026, 11, 7, 23, 55).getTime()), 'today');
  assert.equal(ago(new Date(2026, 11, 6, 23, 55).getTime(), new Date(2026, 11, 7, 0, 5).getTime()), 'yesterday');
});

test('older scores count days, then weeks, then months', () => {
  assert.equal(ago(noon(2026, 11, 4), now), '3 days ago');
  assert.equal(ago(noon(2026, 10, 23), now), '2 weeks ago');
  assert.equal(ago(noon(2026, 8, 7), now), '3 months ago');
});

test('a date in the future (a wrong clock) reads as today', () => {
  assert.equal(ago(noon(2026, 11, 9), now), 'today');
});

test('the line names the place, the initials, how long ago and the date', () => {
  assert.match(whenText({ initials: 'PEK', date: noon(2020, 0, 5) }, 1), /^#2 PEK: \d+ months ago, 5Jan20\.$/);
});
