import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dark, light, raised, type Color } from './theme.ts';

const channel = (value: number) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const luminance = (hex: string) => [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16) / 255)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a: string, b: string) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

const pairs: [text: Color, on: Color[]][] = [
  ['text', ['bg', 'surface', 'raised', 'paper', 'sunken', 'fill', 'segment', 'accentSoft', 'primarySoft']],
  ['muted', ['bg', 'surface', 'raised', 'paper']],
  ['primary', ['bg', 'surface', 'raised']],
  ['danger', ['surface', 'raised', 'dangerSoft']],
  ['onPrimary', ['primary', 'primaryPressed']],
  ['onPrimarySoft', ['primarySoft']],
  ['onAccent', ['accent', 'accentPressed']],
  ['onAccentSoft', ['accentSoft']],
  ['onDanger', ['danger', 'dangerPressed']],
  ['onTicket', ['ticket']],
  ['success', ['successSoft']],
  ['warning', ['warningSoft']],
  ['info', ['infoSoft']],
  ['onDark', ['dark', 'live', 'stage', 'heroGreen', 'heroCopper', 'heroCopperDeep']],
];

test('text stays readable in light and dark, also in sheets', () => {
  for (const { scheme, colors } of [light, dark, raised(dark)]) {
    for (const [text, grounds] of pairs) {
      for (const on of grounds) {
        const ratio = contrast(colors[text], colors[on]);
        assert.ok(ratio >= 4.5, `${scheme}: ${text} on ${on} is only ${ratio.toFixed(2)}`);
      }
    }
  }
});
