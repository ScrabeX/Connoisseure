import assert from 'node:assert/strict';
import { test } from 'node:test';

import { designsFor, firstStyle, nameSize, possibleStyle, sentences, shortText } from './story.ts';

test('a style survives only where its design and color exist', () => {
  for (const withPhoto of [true, false]) {
    for (const { id, colors } of designsFor(withPhoto)) {
      for (const color of colors) assert.deepEqual(possibleStyle({ design: id, color }, withPhoto), { design: id, color });
      assert.deepEqual(possibleStyle({ design: id }, withPhoto), { design: id, color: colors[0] });
    }
    assert.deepEqual(possibleStyle(firstStyle(withPhoto), withPhoto), firstStyle(withPhoto));
  }
  // Den Kassenbon gibt es mit und ohne Foto, aber in anderen Farben. Siegel und Worte nur auf einer Seite.
  assert.deepEqual(possibleStyle({ design: 'receipt', color: 'mint' }, false), { design: 'receipt', color: 'copper' });
  assert.deepEqual(possibleStyle({ design: 'seal', color: 'green' }, false), firstStyle(false));
  assert.deepEqual(possibleStyle({ design: 'words', color: 'green' }, true), firstStyle(true));
});

test('a long text ends after a whole word, without a lonely comma', () => {
  const restaurant = { name: 'Titus' } as Parameters<typeof shortText>[0]['restaurant'];
  const text = 'Knusprig, saftig, '.repeat(40);
  for (const withPhoto of [true, false]) {
    for (const { id, room } of designsFor(withPhoto)) {
      for (const story of [true, false]) {
        const short = shortText({ text, design: id, restaurant }, withPhoto, story);
        assert.match(short, /(Knusprig|saftig)\u00A0…$/);
        assert.ok(short.length <= room[story ? 0 : 1] + 2);
      }
    }
  }
  assert.equal(shortText({ text: ' Gut. ', design: 'huge', restaurant }, false, false), 'Gut.');
  assert.equal(shortText({ text: 'x'.repeat(100), design: 'huge', restaurant }, false, false), `${'x'.repeat(95)}\u00A0…`);
});

test('sentences keep their marks, abbreviations and numbers stay together', () => {
  assert.deepEqual(sentences('Die Ente war knusprig, z. B. die Haut. Wirklich! Für 4.5 Sterne reicht es…'), ['Die Ente war knusprig, z. B. die Haut.', 'Wirklich!', 'Für 4.5 Sterne reicht es…']);
});

test('the longest word of a name always fits', () => {
  assert.equal(nameSize('Titus', 26, 234), 26);
  assert.ok(nameSize('Kartoffelpufferhaus', 26, 164) * 'Kartoffelpufferhaus'.length * 0.52 <= 164.01);
});
