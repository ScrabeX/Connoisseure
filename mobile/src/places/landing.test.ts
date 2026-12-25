import assert from 'node:assert/strict';
import { test } from 'node:test';

import { landing } from './landing.ts';

const rest = 468;

test('the sheet over the restaurant map lands on the full map, at rest or in the content, never in between', () => {
  assert.equal(landing({ start: rest, y: rest - 20, rest }), rest, 'a small pull falls back');
  assert.equal(landing({ start: rest, y: rest - 40, rest }), 0, 'a real pull opens the map');
  assert.equal(landing({ start: rest, y: rest - 20, aim: 100, rest }), 0, 'so does a flick');
  assert.equal(landing({ start: 0, y: 20, rest }), 0, 'a small push leaves the map open');
  assert.equal(landing({ start: 0, y: 40, rest }), rest, 'a real push closes it');
  assert.equal(landing({ start: 0, y: 700, rest }), 700, 'pushing on goes straight to the content');
  assert.equal(landing({ start: 900, y: 100, rest }), rest, 'coming from the content stops at rest first');
});
