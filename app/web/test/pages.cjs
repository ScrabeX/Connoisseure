// Die Webseite im echten Browser, jeder Zustand einmal. Das Backend ist hier nachgebaut, seine Antworten prüft guest_code_test.sql.
// node app/web/test/pages.cjs   (Playwright kommt aus tests/, vorher einmal: npm ci --prefix tests)
const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { chromium, devices } = require(require.resolve('playwright', { paths: [`${__dirname}/../../../tests`, __dirname] }));
const { serve } = require('./server.cjs');

const shots = process.env.SCREENSHOT_DIR;
if (shots) mkdirSync(shots, { recursive: true });
const today = new Date(new Date().setHours(19, 30, 0, 0)).toISOString();
const meal = { state: 'ok', guest: 'Jana', invited_by: 'Lucas', place: 'Broyhan Haus', group: 'Hannover isst', city: 'Hannover', time: today,
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, valid_until: today, weights: [3, 1, 1, 1] };
const known = { guest: 'Jana', invited_by: 'Lucas', place: 'Broyhan Haus' };

const tests = {
  async 'Gast bewertet'({ page, api, open, shot, fits }) {
    const sent = [];
    api.guest_meal = () => meal;
    api.submit_guest_rating = (body) => { sent.push(body); return 'ok'; };
    await open('/g/abcd-2345');
    await page.getByRole('heading', { name: 'Hallo Jana!' }).waitFor();
    await page.getByText('Lucas hat dich zum Festmahl der Gruppe „Hannover isst“ mitgenommen. Wie war es im Broyhan Haus?').waitFor();
    await page.getByText('Heute, 19:30 · Hannover').waitFor();
    await shot('g-hallo');
    await page.getByRole('button', { name: 'Jetzt bewerten' }).click();
    await page.getByText('Es fehlen noch: Essen, Service, Ambiente, Preis-Leistung, Kommentar').waitFor();
    assert.equal(await page.getByRole('button', { name: 'Bewertung abgeben' }).isDisabled(), true);
    const stars = (name) => page.getByRole('slider', { name });
    const tap = async (name, value) => { const box = await stars(name).boundingBox(); await page.mouse.click(box.x + (box.width * value) / 5 - 8, box.y + 20); };
    await tap('Essen', 4.5); await tap('Service', 3); await tap('Ambiente', 4);
    await stars('Preis-Leistung').focus();
    for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowRight');
    assert.deepEqual(await page.getByRole('slider').evaluateAll((all) => all.map((el) => el.getAttribute('aria-valuetext'))), ['4,5 Sterne', '3 Sterne', '4 Sterne', '3,5 Sterne']);
    await page.getByText('zählt ×3').waitFor();
    await page.getByLabel('Dein Kommentar').fill('Die Haxe war großartig.');
    await page.getByText('4,0', { exact: true }).waitFor(); // (4,5 × 3 + 3 + 4 + 3,5) / 6
    // Neu laden verliert nichts, Zurück führt zur Begrüßung
    await page.reload();
    assert.equal(await page.getByLabel('Dein Kommentar').inputValue(), 'Die Haxe war großartig.');
    await page.goBack(); await page.getByRole('heading', { name: 'Hallo Jana!' }).waitFor();
    await page.goForward(); await page.getByText('Danach kannst du sie nicht mehr ändern.').waitFor();
    await fits(); await shot('g-bewerten');
    // Ohne Netz bleibt alles stehen
    api.submit_guest_rating = null;
    await page.getByRole('button', { name: 'Bewertung abgeben' }).click();
    await page.getByRole('alert').filter({ hasText: 'Das hat nicht geklappt' }).waitFor();
    api.submit_guest_rating = (body) => { sent.push(body); return 'ok'; };
    await page.getByRole('button', { name: 'Bewertung abgeben' }).click();
    await page.getByRole('heading', { name: 'Danke, Jana!' }).waitFor();
    await page.getByText('Deine 4,0 ist drin.').waitFor();
    assert.deepEqual(sent, [{ p_code: 'ABCD2345', p_food: 4.5, p_service: 3, p_ambience: 4, p_value: 3.5, p_comment: 'Die Haxe war großartig.' }]);
    await shot('g-danke');
  },
  async 'Während des Bewertens abgelaufen'({ page, api, open }) {
    api.guest_meal = () => meal;
    api.submit_guest_rating = () => 'expired';
    await open('/g/ABCD2345');
    await page.evaluate(() => sessionStorage.setItem('rating-ABCD2345', JSON.stringify({ scores: [5, 5, 5, 5], comment: 'x' })));
    await page.reload();
    await page.getByRole('button', { name: 'Jetzt bewerten' }).click();
    await page.getByRole('button', { name: 'Bewertung abgeben' }).click();
    await page.getByText('Frag Lucas nach einem neuen.').waitFor();
  },
  async 'Alle anderen Zustände'({ page, api, open, shot, fits }) {
    for (const [state, title, text] of [['used', 'Schon bewertet', 'Jeder Gast-Link geht nur einmal.'], ['expired', 'Der Link ist abgelaufen', 'Frag Lucas nach einem neuen.'],
      ['closed', 'Das Festmahl ist vorbei', 'Danke, dass du dabei warst, Jana!'], ['unknown', 'Den Link gibt es nicht', 'Vielleicht fehlt ein Zeichen']]) {
      api.guest_meal = () => ({ state, ...(state === 'unknown' ? {} : known) });
      await open('/g/ABCD2345');
      await page.getByRole('heading', { name: title }).waitFor();
      await page.getByText(text).waitFor();
      await fits(); await shot(`g-${state}`);
    }
    api.guest_meal = () => ({ state: 'expired', ...known, invited_by: null });
    await open('/g/ABCD2345');
    await page.getByText('Frag in der Gruppe nach einem neuen.').waitFor();
  },
  async 'Keine Verbindung'({ page, api, open }) {
    api.guest_meal = null;
    await open('/g/ABCD2345');
    await page.getByRole('heading', { name: 'Keine Verbindung' }).waitFor();
    api.guest_meal = () => meal;
    await page.getByRole('button', { name: 'Nochmal versuchen' }).click();
    await page.getByRole('heading', { name: 'Hallo Jana!' }).waitFor();
  },
  async 'Fremde Namen bleiben Text und sprengen nichts'({ page, api, open, fits }) {
    api.guest_meal = () => ({ ...meal, guest: '<img src=x onerror=1>', group: 'W'.repeat(60), place: 'Donaudampfschifffahrtsgesellschaftskapitänskajüte', city: null });
    await open('/g/ABCD2345');
    await page.getByRole('heading', { name: 'Hallo <img src=x onerror=1>!' }).waitFor();
    await fits();
    await page.getByRole('button', { name: 'Jetzt bewerten' }).click();
    await fits();
  },
  async 'Einladung'({ page, open, shot, fits }) {
    await open('/i/ABCD2345');
    await page.getByRole('heading', { name: 'Du bist eingeladen' }).waitFor();
    await page.getByText('ABCD 2345').waitFor();
    await page.getByRole('button', { name: 'Code kopieren' }).click();
    await page.getByRole('button', { name: 'Kopiert' }).waitFor();
    await fits(); await shot('i-einladung');
    await open('/i/ABC');
    await page.getByRole('heading', { name: 'Den Link gibt es nicht' }).waitFor();
  },
  async 'Englisch: jede Seite, ohne ein deutsches Wort'({ page, api, open, shot, fits }) {
    const german = /[äöüß„]|\b(der|die|das|und|ist|nicht|dein|du|noch|mit|bewerten|Uhr|Sterne|Gast)\b/i;
    const english = async (heading) => {
      await page.getByRole('heading', { name: heading, exact: true }).waitFor();
      const texts = await page.evaluate(() => [document.title, document.body.innerText, ...[...document.querySelectorAll('[aria-label], [placeholder], [aria-valuetext]')].flatMap((el) => ['aria-label', 'placeholder', 'aria-valuetext'].map((name) => el.getAttribute(name) ?? ''))].join('\n'));
      assert.doesNotMatch(texts, german);
      assert.equal(await page.evaluate(() => document.documentElement.lang), 'en');
      await fits();
    };
    api.guest_meal = () => ({ ...meal, place: 'Cala', group: 'Foodies' });
    api.submit_guest_rating = () => 'ok';
    await open('/g/ABCD2345'); await english('Hi Jana!');
    await page.getByText('Today, 19:30 · Hannover').waitFor();
    await page.getByRole('button', { name: 'Rate now' }).click(); await english('Rate Cala');
    await page.getByText('Still missing: Food, Service, Ambience, Value, Comment').waitFor();
    for (const name of ['Food', 'Service', 'Ambience', 'Value']) { await page.getByRole('slider', { name }).focus(); for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowRight'); }
    await page.getByLabel('Your comment').fill('Great.'); await english('Rate Cala'); await shot('en-bewerten');
    await page.getByRole('button', { name: 'Submit rating' }).click(); await english('Thanks, Jana!');
    await page.getByText('Your 4.5 is in.').waitFor();
    for (const [state, title] of [['used', 'Already rated'], ['expired', 'This link has expired'], ['closed', 'The feast is over'], ['unknown', 'This link doesn’t exist']]) {
      api.guest_meal = () => ({ state, ...(state === 'unknown' ? {} : known) });
      await open('/g/ABCD2345'); await english(title);
    }
    api.guest_meal = null; await open('/g/ABCD2345'); await english('No connection');
    await open('/i/ABCD2345'); await english('You’re invited');
    await open('/i/ABC'); await english('This link doesn’t exist');
    await open('/'); await english('Connoisseure');
    await open('/konto-loeschen/'); await english('Delete account'); await shot('en-konto-loeschen');
    await open('/gibt-es-nicht'); await english('Nothing here');
  },
  async 'Feste Seiten'({ page, open, fits, shot }) {
    for (const [path, title] of [['/', 'Connoisseure'], ['/impressum/', 'Impressum'], ['/datenschutz/', 'Datenschutzerklärung'], ['/agb/', 'Nutzungsbedingungen'], ['/konto-loeschen/', 'Konto löschen']]) {
      assert.equal((await open(path)).status(), 200, path);
      await page.getByRole('heading', { name: title, exact: true }).waitFor();
      await fits();
    }
    await shot('konto-loeschen');
    assert.equal((await open('/gibt-es-nicht', { missing: true })).status(), 404);
  },
};

(async () => {
  const server = await serve();
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL });
  let failed = 0;
  for (const [name, test] of Object.entries(tests)) {
    const context = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 375, height: 667 }, locale: name.startsWith('Englisch') ? 'en-US' : 'de-DE', permissions: ['clipboard-write'] });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const problems = [], api = {};
    let quiet = false;
    page.on('console', (message) => { if (message.type() === 'error' && !quiet && !/Failed to load resource/.test(message.text())) problems.push(message.text()); });
    page.on('pageerror', (error) => problems.push(String(error)));
    await context.route('**/rest/v1/rpc/*', async (route) => {
      const answer = api[route.request().url().split('/').pop()];
      if (!answer) return route.abort();
      return route.fulfill({ json: answer(route.request().postDataJSON()), headers: { 'Access-Control-Allow-Origin': '*' } });
    });
    const tools = {
      page, api,
      open: (path) => page.goto(server.url + path),
      shot: async (file) => { if (shots) { await page.waitForTimeout(400); await page.screenshot({ path: `${shots}/web-${file}.png` }); } },
      fits: async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'zu breit fürs Handy'),
    };
    try {
      await test(tools);
      assert.deepEqual(problems, []);
      console.log(`ok      ${name}`);
    } catch (error) {
      failed++;
      console.log(`FEHLER  ${name}\n${error.message}\n${problems.join('\n')}`);
    }
    quiet = true;
    await context.close();
  }
  await browser.close();
  server.close();
  process.exitCode = failed ? 1 : 0;
})();
