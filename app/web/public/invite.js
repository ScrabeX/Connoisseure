import { codeFromPath, h, logo, show, spaced, storeButtons } from './page.js';
import { pott } from './pott.js';

// Mit installierter App öffnet das Handy den Link gleich dort. Wer hier landet, hat sie noch nicht.
const code = codeFromPath();
const stores = storeButtons();
const copy = h('button', {
  class: `button ${stores.length ? 'soft' : 'primary'}`,
  onclick: async () => {
    try { await navigator.clipboard.writeText(code); copy.textContent = 'Kopiert'; } catch { getSelection().selectAllChildren(document.querySelector('.code')); }
  },
}, 'Code kopieren');

if (/^[A-Z2-9]{8}$/.test(code)) {
  show([
    logo(),
    h('section', { class: 'news' }, pott('hungry', 128), h('h1', {}, 'Du bist eingeladen'),
      h('p', { class: 'large muted' }, 'Ihr sammelt Restaurants in einem Topf, Pott lost aus, ihr esst und bewertet zusammen.')),
    h('div', { class: 'card center' }, h('p', { class: 'over muted' }, 'Dein Einladungscode'), h('p', { class: 'code' }, spaced(code)),
      h('p', { class: 'small muted' }, stores.length ? 'Hol dir die App und gib dort den Code ein.' : 'Die App gibt es noch nicht im Store. Heb dir den Code auf.')),
  ], [...stores, copy]);
} else {
  show([logo(), h('section', { class: 'news' }, pott('skeptical', 128), h('h1', {}, 'Den Link gibt es nicht'), h('p', { class: 'large muted' }, 'Vielleicht fehlt ein Zeichen. Frag in der Gruppe nach einem neuen.'))]);
}
