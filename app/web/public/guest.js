import { config } from './config.js';
import { codeFromPath, h, icon, locale, logo, show, storeButtons, svg, t } from './page.js';
import { pott } from './pott.js';

const code = codeFromPath();
const CATEGORIES = t(['Essen', 'Service', 'Ambiente', 'Preis-Leistung'], ['Food', 'Service', 'Ambience', 'Value']);
const STAR = 'M12 2.8l2.8 5.7 6.3.9-4.55 4.45 1.07 6.25L12 17.1l-5.62 2.95 1.07-6.25L2.9 9.4l6.3-.9z';
const HALF = 'M12 17.1l-5.62 2.95 1.07-6.25L2.9 9.4l6.3-.9L12 2.8';
const inWords = (score) => score.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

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
  const name = day(date) === day(new Date()) ? t('Heute', 'Today')
    : day(date) === day(new Date(Date.now() - 86400000)) ? t('Gestern', 'Yesterday')
      : date.toLocaleDateString(locale, { timeZone: timezone, weekday: 'short', day: 'numeric', month: 'long' });
  return [`${name}, ${date.toLocaleTimeString(locale, { timeZone: timezone, hour: '2-digit', minute: '2-digit' })}`, city].filter(Boolean).join(' · ');
}

function hello(meal) {
  const by = meal.invited_by
    ? t(`${meal.invited_by} hat dich zum Festmahl der Gruppe „${meal.group}“ mitgenommen.`, `${meal.invited_by} brought you along to the feast of “${meal.group}”.`)
    : t(`Du bist beim Festmahl der Gruppe „${meal.group}“ zu Gast.`, `You’re a guest at the feast of “${meal.group}”.`);
  show([
    logo(),
    h('div', { class: 'center' }, pott('hungry', 128)),
    h('div', { class: 'stack' }, h('h1', { class: 'display' }, t(`Hallo ${meal.guest}!`, `Hi ${meal.guest}!`)),
      h('p', { class: 'large muted' }, `${by} ${t(`Wie war es im ${meal.place}?`, `How was ${meal.place}?`)}`)),
    h('div', { class: 'card row' }, h('span', { class: 'tile' }, icon('restaurant')), h('div', {}, h('strong', {}, meal.place), h('p', { class: 'small muted' }, whenAndWhere(meal)))),
    h('p', { class: 'small muted' }, t('Ohne Konto, ohne App. Deine Note zählt fürs Restaurant.', 'No account, no app. Your rating counts for the restaurant.')),
  ], [h('button', { class: 'button accent', onclick: () => { history.pushState({ rate: true }, ''); rate(meal); } }, t('Jetzt bewerten', 'Rate now'))]);
}

/** Fünf Sterne in halben Schritten, zum Tippen, Wischen und mit den Pfeiltasten. */
function starInput(label, value, onChange) {
  const row = h('div', { class: 'stars', role: 'slider', tabindex: 0, 'aria-label': label, 'aria-valuemin': 0.5, 'aria-valuemax': 5 });
  const draw = () => {
    row.setAttribute('aria-valuenow', value);
    row.setAttribute('aria-valuetext', value ? `${value.toLocaleString(locale)} ${t('Sterne', 'stars')}` : t('noch nicht bewertet', 'not rated yet'));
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
  const button = h('button', { class: 'button accent', onclick: send }, t('Bewertung abgeben', 'Submit rating'));
  const count = h('span', { class: 'small muted' });
  const comment = h('textarea', { id: 'comment', maxlength: 500, rows: 4, placeholder: t('Was bleibt dir von heute Abend?', 'What will you remember from tonight?'), 'aria-describedby': 'comment-hint' });
  comment.value = draft.comment;
  comment.addEventListener('input', () => { draft.comment = comment.value; update(); });

  function update() {
    keep();
    const score = total(draft.scores, weights);
    mood.replaceChildren(pott(!draft.scores.some(Boolean) ? 'expecting' : draft.scores.includes(0) ? 'simmering' : moodFor(score), 72));
    number.textContent = score ? inWords(score) : '–';
    count.textContent = draft.comment ? `${draft.comment.length} / 500` : t('Pflicht. Ein Satz reicht.', 'Required. One sentence is enough.');
    const open = [...CATEGORIES.filter((_, i) => !draft.scores[i]), ...(draft.comment.trim() ? [] : [t('Kommentar', 'Comment')])];
    missing.textContent = open.length ? `${t('Es fehlen noch', 'Still missing')}: ${open.join(', ')}` : t('Danach kannst du sie nicht mehr ändern.', 'You can’t change it afterwards.');
    button.disabled = open.length > 0;
  }

  async function send() {
    button.disabled = true; button.textContent = t('Wird gesendet …', 'Sending …'); problem.textContent = '';
    const [p_food, p_service, p_ambience, p_value] = draft.scores;
    try {
      const state = await call('submit_guest_rating', { p_food, p_service, p_ambience, p_value, p_comment: draft.comment });
      if (state === 'ok') thanks(meal, total(draft.scores, weights));
      else over({ ...meal, state });
    } catch {
      problem.textContent = t('Das hat nicht geklappt. Prüf dein Internet und versuch es nochmal, deine Sterne sind noch da.',
        'That didn’t work. Check your connection and try again, your stars are still here.');
      button.disabled = false; button.textContent = t('Bewertung abgeben', 'Submit rating');
    }
  }

  show([
    h('div', { class: 'stack' }, h('h1', {}, t(`${meal.place} bewerten`, `Rate ${meal.place}`)),
      h('p', { class: 'small muted' }, meal.invited_by ? t(`Als Gast von ${meal.invited_by}`, `As a guest of ${meal.invited_by}`) : t(`Als Gast bei „${meal.group}“`, `As a guest of “${meal.group}”`))),
    h('div', { class: 'score row' }, mood, h('div', {}, h('p', { class: 'over muted' }, t('Deine Note', 'Your score')), number)),
    ...CATEGORIES.map((name, i) => {
      const own = h('strong', { class: 'own' });
      const say = () => { own.textContent = draft.scores[i] ? draft.scores[i].toLocaleString(locale) : '–'; };
      say();
      return h('div', { class: 'category' },
        h('div', { class: 'row' }, h('strong', {}, name), weights[i] !== 1 && h('span', { class: 'badge' }, weights[i] ? `${t('zählt', 'counts')} ×${weights[i]}` : t('zählt nicht', 'doesn’t count'))),
        h('div', { class: 'row apart' }, starInput(name, draft.scores[i], (stars) => { draft.scores[i] = stars; say(); update(); }), own));
    }),
    h('div', { class: 'field' }, h('label', { for: 'comment' }, t('Dein Kommentar', 'Your comment')), comment, h('div', { id: 'comment-hint' }, count)),
  ], [problem, missing, button]);
  update();
  scrollTo(0, 0);
}

function thanks(meal, score) {
  try { sessionStorage.removeItem(draftKey); } catch { /* egal */ }
  history.replaceState(null, '');
  show([
    logo(),
    news('thrilled', t(`Danke, ${meal.guest}!`, `Thanks, ${meal.guest}!`),
      t(`Deine ${inWords(score)} ist drin. Die Gruppe sieht sie, sobald sie selbst bewertet hat.`, `Your ${inWords(score)} is in. The group will see it once they’ve rated too.`), 140),
    h('div', { class: 'card' }, h('h2', {}, t('Selbst eine Runde starten?', 'Start a round of your own?')),
      h('p', { class: 'small muted' }, t('Mit der App sammelt ihr Vorschläge in einem Topf, Pott lost aus, ihr esst und bewertet zusammen.',
        'With the app you collect picks in a pot, Pott draws one, then you eat and rate it together.'))),
  ], storeButtons());
  scrollTo(0, 0);
}

function over(meal) {
  const by = meal.invited_by;
  const [mood, title, text] = {
    used: ['skeptical', t('Schon bewertet', 'Already rated'), t('Mit diesem Link wurde schon eine Bewertung abgegeben. Jeder Gast-Link geht nur einmal.',
      'Someone has already rated with this link. Each guest link works only once.')],
    expired: ['sleeping', t('Der Link ist abgelaufen', 'This link has expired'), t(`Gast-Links gelten bis zum Tag nach dem Festmahl, 12:00. ${by ? `Frag ${by}` : 'Frag in der Gruppe'} nach einem neuen.`,
      `Guest links work until 12:00 on the day after the feast. Ask ${by ?? 'the group'} for a new one.`)],
    closed: ['content', t('Das Festmahl ist vorbei', 'The feast is over'), `${t('Bewerten geht nur, solange es läuft. Danke, dass du dabei warst', 'You can only rate while it’s on. Thanks for coming')}${meal.guest ? `, ${meal.guest}` : ''}!`],
    unknown: ['skeptical', t('Den Link gibt es nicht', 'This link doesn’t exist'), t('Vielleicht fehlt ein Zeichen, oder du hast inzwischen einen neuen bekommen. Frag in der Gruppe nach.',
      'Maybe a character is missing, or you’ve been sent a new one since. Ask the group.')],
  }[meal.state];
  show([logo(), news(mood, title, text)], storeButtons('soft'));
}

async function start() {
  show([logo(), h('section', { class: 'news' }, pott('simmering', 96), h('p', { class: 'muted' }, t('Einen Moment …', 'One moment …')))]);
  document.querySelector('main').setAttribute('aria-busy', 'true');
  let meal;
  try {
    meal = await call('guest_meal', {});
  } catch {
    return show([logo(), news('skeptical', t('Keine Verbindung', 'No connection'), t('Prüf dein Internet und versuch es nochmal.', 'Check your internet and try again.'))], [h('button', { class: 'button primary', onclick: start }, t('Nochmal versuchen', 'Try again'))]);
  }
  if (meal.state !== 'ok') return over(meal);
  // Zurück im Browser führt von den Sternen wieder zur Begrüßung
  addEventListener('popstate', (event) => (event.state?.rate ? rate(meal) : hello(meal)));
  return history.state?.rate ? rate(meal) : hello(meal);
}
start();
