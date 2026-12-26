import assert from 'node:assert/strict';
import { test } from 'node:test';

import { en } from './en.ts';
import { plural } from './format.ts';
import { setLanguage, t } from './i18n.ts';

test('English texts only use placeholders the German one has', () => {
  for (const [german, english] of Object.entries(en))
    for (const [placeholder] of english.matchAll(/\{\w+\}/g)) assert.ok(german.includes(placeholder), `${placeholder} in „${english}“`);
});

test('one German word can have two English meanings', () => {
  assert.equal(t('Widerrufen|Zustand'), 'Widerrufen');
  setLanguage('en');
  assert.notEqual(t('Widerrufen|Zustand'), t('Widerrufen'));
  assert.equal(plural(2, t('Los'), t('Lose')), '2 picks');
  assert.equal(plural(1, t('Goldenes Ticket'), t('Goldene Tickets')), '1 Golden Ticket');
  setLanguage('de');
});
