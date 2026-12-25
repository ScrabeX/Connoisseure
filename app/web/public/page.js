import { config } from './config.js';

// Deutsch auf deutschen Handys, sonst Englisch. Feste Seiten haben beide Fassungen im HTML (style.css zeigt die richtige).
const english = !/^de\b/i.test(navigator.language);
export const locale = english ? 'en-GB' : 'de-DE';
document.documentElement.lang = english ? 'en' : 'de';
/** Ein Text in beiden Sprachen: t('Hallo', 'Hello') */
export const t = (de, en) => (english ? en : de);

/** h('p', { class: 'muted' }, 'Text', …) baut ein Element. Texte kommen immer als Text hinein, nie als HTML. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (name.startsWith('on')) el.addEventListener(name.slice(2), value);
    else if (value !== false && value != null) el.setAttribute(name, value === true ? '' : value);
  }
  el.append(...children.flat().filter((child) => child != null && child !== false));
  return el;
}

export function svg(markup, props = {}) {
  const el = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${markup}</svg>`, 'image/svg+xml').documentElement;
  for (const [name, value] of Object.entries({ 'aria-hidden': 'true', ...props })) el.setAttribute(name, value);
  return document.importNode(el, true);
}

const paths = {
  meal: 'M3 19h18M5 19a7 7 0 0 1 14 0M12 12V9.5M10 9.5h4',
  restaurant: 'M7 3v7M5 3v4.5a2 2 0 0 0 4 0V3M7 10v11M17 21V3c-2.5 1.5-3.5 4-3.5 7.5 0 1.5.7 2.5 2 2.5H17',
};
export const icon = (name) => svg(`<path d="${paths[name]}"/>`, { viewBox: '0 0 24 24', class: 'icon' });

/** Setzt Inhalt und Knöpfe der Seite. */
export function show(content, footer = []) {
  document.querySelector('main').replaceChildren(...content.filter(Boolean));
  document.querySelector('footer').replaceChildren(...footer.filter(Boolean));
  document.querySelector('main').removeAttribute('aria-busy');
}

export const logo = () => h('div', { class: 'logo' }, h('span', { class: 'tile full' }, icon('meal')), config.name);

/** Knöpfe zu den Stores, solange es die App noch nicht gibt, ein ruhiger Satz. */
export function storeButtons(look = 'primary') {
  const { ios, android } = config.stores;
  const iPhone = /iPhone|iPad|Macintosh/.test(navigator.userAgent);
  const link = (href, label) => h('a', { class: `button ${look}`, href }, label);
  const href = ios && android ? (iPhone ? ios : android) : ios ?? android;
  return href ? [link(href, t('Hol dir die App', 'Get the app'))] : [];
}

/** Der Code aus der Adresse: /g/ABCD2345 */
export const codeFromPath = () => decodeURIComponent(location.pathname.split('/')[2] ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const spaced = (code) => code.replace(/^(.{4})(?=.)/, '$1 ');

// Name und Hilfe-Adresse auf den festen Seiten
document.title = [t(document.title, document.querySelector('title').dataset.en ?? document.title), config.name].filter(Boolean).join(' · ');
for (const el of document.querySelectorAll('[data-name]')) el.textContent = config.name;
for (const el of document.querySelectorAll('[data-mail]')) {
  if (config.mail) el.replaceChildren(h('a', { href: `mailto:${config.mail}` }, config.mail));
}
