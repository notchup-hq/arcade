import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seasonAt } from '../js/holiday.js';

const on = (month, day) => seasonAt(new Date(2026, month - 1, day, 12));

test('the hall is dressed from 1 December to 6 January', () => {
  assert.deepEqual([on(11, 30), on(12, 1), on(1, 6), on(1, 7), on(7, 1)], [null, 'xmas', 'xmas', null, null]);
});

test('New Year\'s Eve and Day add fireworks', () => {
  assert.deepEqual([on(12, 30), on(12, 31), on(1, 1), on(1, 2)], ['xmas', 'newyear', 'newyear', 'xmas']);
});

test('?season= previews or switches off the look on any day', () => {
  const july = new Date(2026, 6, 1);
  assert.equal(seasonAt(july, '?season=newyear'), 'newyear');
  assert.equal(seasonAt(july, '?season=xmas'), 'xmas');
  assert.equal(seasonAt(new Date(2026, 11, 24), '?season=off'), null);
  assert.equal(seasonAt(july, '?season=easter'), null);
});
