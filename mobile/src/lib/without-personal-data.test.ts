import assert from 'node:assert/strict';
import { test } from 'node:test';

import { withoutPersonalData } from './without-personal-data.ts';

test('Absturz-Reports enthalten weder Konsole noch Suchwörter', () => {
  assert.equal(withoutPersonalData({ category: 'console', data: { arguments: ['Notiz von Lucas'] } }), null);
  assert.deepEqual(withoutPersonalData({ category: 'xhr', data: { method: 'GET', url: 'https://x.supabase.co/rest/v1/meals?name=eq.Lucas', status_code: 500 } }), {
    category: 'xhr',
    data: { method: 'GET', url: 'https://x.supabase.co/rest/v1/meals', status_code: 500 },
  });
  assert.deepEqual(withoutPersonalData({ category: 'navigation' }), { category: 'navigation' });
});
