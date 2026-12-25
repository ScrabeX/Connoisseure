import assert from 'node:assert/strict';
import { test } from 'node:test';

import { goesAway } from './pull.ts';

test('a sheet goes away after a long pull or a flick and springs back otherwise', () => {
  assert.equal(goesAway({ y: 100, speed: 0, height: 400 }), false, 'a short pull springs back');
  assert.equal(goesAway({ y: 210, speed: 0, height: 400 }), true, 'more than half of a low sheet is enough');
  assert.equal(goesAway({ y: 210, speed: 0, height: 780 }), false, 'a tall sheet needs more');
  assert.equal(goesAway({ y: 250, speed: 0, height: 780 }), true, 'but not half the screen');
  assert.equal(goesAway({ y: 40, speed: 1200, height: 400 }), true, 'a flick closes it early');
  assert.equal(goesAway({ y: 210, speed: -600, height: 400 }), false, 'pushing it back up keeps it open');
});
