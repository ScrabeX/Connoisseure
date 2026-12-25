import { config } from './config.js';
import { codeFromPath, h, icon, logo, show, storeButtons, svg } from './page.js';
import { pott } from './pott.js';

const code = codeFromPath();
const CATEGORIES = ['Essen', 'Service', 'Ambiente', 'Preis-Leistung'];
const STAR = 'M12 2.8l2.8 5.7 6.3.9-4.55 4.45 1.07 6.25L12 17.1l-5.62 2.95 1.07-6.25L2.9 9.4l6.3-.9z';
const HALF = 'M12 17.1l-5.62 2.95 1.07-6.25L2.9 9.4l6.3-.9L12 2.8';
const german = (score) => score.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// Was schon ausgefüllt ist, überlebt ein Neuladen und einen Anruf zwischendurch.
const draftKey = `rating-${code}`;
let draft = { scores: [0, 0, 0, 0], comment: '' };
try { draft = JSON.parse(sessionStorage.getItem(draftKey)) ?? draft; } catch { /* dann eben ohne */ }
const keep = () => { try { sessionStorage.setItem(draftKey, JSON.stringify(draft)); } catch { /* dann eben ohne */ } };

async function call(name, args) {
  const answer = await fetch(`${config.api}/rest/v1/rpc/${name}`, {
    method: 'POST', headers: { apikey: config.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_code: code, ...args }),
    signal: AbortSignal.timeout(15000),
  });
  if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
  return answer.json();
}

/** Gewichtete Note. Was noch keine Sterne hat, zählt nicht mit. */
function total(scores, weights) {
  const counted = scores.map((score, i) => (score ? weights[i] : 0));
  const sum = counted.reduce((a, b) => a + b, 0);
  return sum ? scores.reduce((all, score, i) => all + score * counted[i], 0) / sum : 0;
}
const moodFor = (score) => (score >= 4.4 ? 'thrilled' : score >= 3.8 ? 'content' : score >= 2.8 ? 'skeptical' : 'shocked');

const news = (mood, title, text, size = 128) => h('section', { class: 'news' }, pott(mood, size), h('h1', { tabindex: -1 }, title), h('p', { class: 'large muted' }, text));

function whenAndWhere({ time, timezone, city }) {
  const day = (date) => date.toLocaleDateString('sv-SE', { timeZone: timezone });
  const date = new Date(time);
  const name = day(date) === day(new Date()) ? 'Heute'
    : day(date) === day(new Date(Date.now() - 86400000)) ? 'Gestern'
      : date.toLocaleDateString('de-DE', { timeZone: timezone, weekday: 'short', day: 'numeric', month: 'long' });
  return [`${name}, ${date.toLocaleTimeString('de-DE', { timeZone: timezone, hour: '2-digit', minute: '2-digit' })}`, city].filter(Boolean).join(' · ');
}

function hello(meal) {
  const by = meal.invited_by ? `${meal.invited_by} hat dich zum Festmahl der Gruppe „${meal.group}“ mitgenommen.` : `Du bist beim Festmahl der Gruppe „${meal.group}“ zu Gast.`;
  show([
    logo(),
    h('div', { class: 'center' }, pott('hungry', 128)),
    h('div', { class: 'stack' }, h('h1', { class: 'display' }, `Hallo ${meal.guest}!`), h('p', { class: 'large muted' }, `${by} Wie war es im ${meal.place}?`)),
    h('div', { class: 'card row' }, h('span', { class: 'tile' }, icon('restaurant')), h('div', {}, h('strong', {}, meal.place), h('p', { class: 'small muted' }, whenAndWhere(meal)))),
    h('p', { class: 'small muted' }, 'Ohne Konto, ohne App. Deine Note zählt fürs Restaurant.'),
  ], [h('button', { class: 'button accent', onclick: () => { history.pushState({ rate: true }, ''); rate(meal); } }, 'Jetzt bewerten')]);
}

/** Fünf Sterne in halben Schritten, zum Tippen, Wischen und mit den Pfeiltasten. */
function starInput(label, value, onChange) {
  const row = h('div', { class: 'stars', role: 'slider', tabindex: 0, 'aria-label': label, 'aria-valuemin': 0.5, 'aria-valuemax': 5 });
  const draw = () => {
    row.setAttribute('aria-valuenow', value);
    row.setAttribute('aria-valuetext', value ? `${value.toLocaleString('de-DE')} Sterne` : 'noch nicht bewertet');
    row.replaceChildren(...[1, 2, 3, 4, 5].map((n) => svg(`<path class="empty" d="${STAR}"/>${value >= n - 0.5 ? `<path class="full" d="${value >= n ? STAR : HALF}"/>` : ''}`, { viewBox: '0 0 24 24' })));
  };
  const set = (next) => {
    const stars = Math.min(5, Math.max(0.5, next));
    if (stars === value) return;
    value = stars; draw(); onChange(value);
  };
  const pick = (event) => {
    const box = row.getBoundingClientRect();
    set(Math.ceil(((event.clientX - box.left) / box.width) * 10) / 2);
  };
  row.addEventListener('pointerdown', (event) => { row.setPointerCapture(event.pointerId); pick(event); });
  row.addEventListener('pointermove', (event) => { if (row.hasPointerCapture(event.pointerId)) pick(event); });
  row.addEventListener('keydown', (event) => {
    const step = { ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5 }[event.key];
    if (step) { event.preventDefault(); set(value + step); }
  });
  draw();
  return row;
}

function rate(meal) {
  const weights = meal.weights;
  const mood = h('div'), number = h('strong', { class: 'number' });
  const missing = h('p', { class: 'small muted center', 'aria-live': 'polite' });
  const problem = h('p', { class: 'small danger center', role: 'alert' });
  const button = h('button', { class: 'button accent', onclick: send }, 'Bewertung abgeben');
  const count = h('span', { class: 'small muted' });
  const comment = h('textarea', { id: 'comment', maxlength: 500, rows: 4, placeholder: 'Was bleibt dir von heute Abend?', 'aria-describedby': 'comment-hint' });
  comment.value = draft.comment;
  comment.addEventListener('input', () => { draft.comment = comment.value; update(); });

  function update() {
    keep();
    const score = total(draft.scores, weights);
    mood.replaceChildren(pott(!draft.scores.some(Boolean) ? 'expecting' : draft.scores.includes(0) ? 'simmering' : moodFor(score), 72));
    number.textContent = score ? german(score) : '–';
    count.textContent = draft.comment ? `${draft.comment.length} / 500` : 'Pflicht. Ein Satz reicht.';
    const open = [...CATEGORIES.filter((_, i) => !draft.scores[i]), ...(draft.comment.trim() ? [] : ['Kommentar'])];
    missing.textContent = open.length ? `Es fehlen noch: ${open.join(', ')}` : 'Danach kannst du sie nicht mehr ändern.';
    button.disabled = open.length > 0;
  }

  async function send() {
    button.disabled = true; button.textContent = 'Wird gesendet …'; problem.textContent = '';
    const [p_food, p_service, p_ambience, p_value] = draft.scores;
    try {
      const state = await call('submit_guest_rating', { p_food, p_service, p_ambience, p_value, p_comment: draft.comment });
      if (state === 'ok') thanks(meal, total(draft.scores, weights));
      else over({ ...meal, state });
    } catch {
      problem.textContent = 'Das hat nicht geklappt. Prüf dein Internet und versuch es nochmal, deine Sterne sind noch da.';
      button.disabled = false; button.textContent = 'Bewertung abgeben';
    }
  }

  show([
    h('div', { class: 'stack' }, h('h1', {}, `${meal.place} bewerten`), h('p', { class: 'small muted' }, meal.invited_by ? `Als Gast von ${meal.invited_by}` : `Als Gast bei „${meal.group}“`)),
    h('div', { class: 'score row' }, mood, h('div', {}, h('p', { class: 'over muted' }, 'Deine Note'), number)),
    ...CATEGORIES.map((name, i) => {
      const own = h('strong', { class: 'own' });
      const say = () => { own.textContent = draft.scores[i] ? draft.scores[i].toLocaleString('de-DE') : '–'; };
      say();
      return h('div', { class: 'category' },
        h('div', { class: 'row' }, h('strong', {}, name), weights[i] !== 1 && h('span', { class: 'badge' }, weights[i] ? `zählt ×${weights[i]}` : 'zählt nicht')),
        h('div', { class: 'row apart' }, starInput(name, draft.scores[i], (stars) => { draft.scores[i] = stars; say(); update(); }), own));
    }),
    h('div', { class: 'field' }, h('label', { for: 'comment' }, 'Dein Kommentar'), comment, h('div', { id: 'comment-hint' }, count)),
  ], [problem, missing, button]);
  update();
  scrollTo(0, 0);
}

function thanks(meal, score) {
  try { sessionStorage.removeItem(draftKey); } catch { /* egal */ }
  history.replaceState(null, '');
  show([
    logo(),
    news('thrilled', `Danke, ${meal.guest}!`, `Deine ${german(score)} ist drin. Die Gruppe sieht sie, sobald sie selbst bewertet hat.`, 140),
    h('div', { class: 'card' }, h('h2', {}, 'Selbst eine Runde starten?'), h('p', { class: 'small muted' }, 'Mit der App sammelt ihr Vorschläge in einem Topf, Pott lost aus, ihr esst und bewertet zusammen.')),
  ], storeButtons());
  scrollTo(0, 0);
}

function over(meal) {
  const ask = meal.invited_by ? `Frag ${meal.invited_by}` : 'Frag in der Gruppe';
  const [mood, title, text] = {
    used: ['skeptical', 'Schon bewertet', 'Mit diesem Link wurde schon eine Bewertung abgegeben. Jeder Gast-Link geht nur einmal.'],
    expired: ['sleeping', 'Der Link ist abgelaufen', `Gast-Links gelten bis zum Tag nach dem Festmahl, 12:00. ${ask} nach einem neuen.`],
    closed: ['content', 'Das Festmahl ist vorbei', `Bewerten geht nur, solange es läuft. Danke, dass du dabei warst${meal.guest ? `, ${meal.guest}` : ''}!`],
    unknown: ['skeptical', 'Den Link gibt es nicht', 'Vielleicht fehlt ein Zeichen, oder du hast inzwischen einen neuen bekommen. Frag in der Gruppe nach.'],
  }[meal.state];
  show([logo(), news(mood, title, text)], storeButtons('soft'));
}

async function start() {
  show([logo(), h('section', { class: 'news' }, pott('simmering', 96), h('p', { class: 'muted' }, 'Einen Moment …'))]);
  document.querySelector('main').setAttribute('aria-busy', 'true');
  let meal;
  try {
    meal = await call('guest_meal', {});
  } catch {
    return show([logo(), news('skeptical', 'Keine Verbindung', 'Prüf dein Internet und versuch es nochmal.')], [h('button', { class: 'button primary', onclick: start }, 'Nochmal versuchen')]);
  }
  if (meal.state !== 'ok') return over(meal);
  // Zurück im Browser führt von den Sternen wieder zur Begrüßung
  addEventListener('popstate', (event) => (event.state?.rate ? rate(meal) : hello(meal)));
  return history.state?.rate ? rate(meal) : hello(meal);
}
start();
