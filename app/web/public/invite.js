import { codeFromPath, h, logo, show, spaced, storeButtons, t } from './page.js';
import { pott } from './pott.js';

// Mit installierter App öffnet das Handy den Link gleich dort. Wer hier landet, hat sie noch nicht.
const code = codeFromPath();
const stores = storeButtons();
const copy = h('button', {
  class: `button ${stores.length ? 'soft' : 'primary'}`,
  onclick: async () => {
    try { await navigator.clipboard.writeText(code); copy.textContent = t('Kopiert', 'Copied'); } catch { getSelection().selectAllChildren(document.querySelector('.code')); }
  },
}, t('Code kopieren', 'Copy code'));

if (/^[A-Z2-9]{8}$/.test(code)) {
  show([
    logo(),
    h('section', { class: 'news' }, pott('hungry', 128), h('h1', {}, t('Du bist eingeladen', 'You’re invited')),
      h('p', { class: 'large muted' }, t('Ihr sammelt Restaurants in einem Topf, Pott lost aus, ihr esst und bewertet zusammen.',
        'You collect restaurants in a pot, Pott draws one, then you eat and rate it together.'))),
    h('div', { class: 'card center' }, h('p', { class: 'over muted' }, t('Dein Einladungscode', 'Your invite code')), h('p', { class: 'code' }, spaced(code)),
      h('p', { class: 'small muted' }, stores.length
        ? t('Hol dir die App und gib dort den Code ein.', 'Get the app and enter the code there.')
        : t('Die App gibt es noch nicht im Store. Heb dir den Code auf.', 'The app isn’t in the store yet. Keep the code.'))),
  ], [...stores, copy]);
} else {
  show([logo(), h('section', { class: 'news' }, pott('skeptical', 128), h('h1', {}, t('Den Link gibt es nicht', 'This link doesn’t exist')),
    h('p', { class: 'large muted' }, t('Vielleicht fehlt ein Zeichen. Frag in der Gruppe nach einem neuen.', 'Maybe a character is missing. Ask the group for a new one.')))]);
}
