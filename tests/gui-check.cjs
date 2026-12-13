'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const os = require('node:os');
const {chromium, webkit, firefox} = require('playwright');
const root = path.resolve(__dirname, '..');
const screenshots = process.env.SCREENSHOT_DIR || path.join(os.tmpdir(), 'connoisseure-ui-checks');
const widths = [320, 375, 390, 768, 1024, 1440];
// 1x1-PNG als Kartenkachel, damit Tests ohne Netz laufen.
const blankTile = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');
const categories = ['food', 'service', 'ambience', 'value_for_money'];
const longName = 'Alexandertheodor Maximilian von der langen Tafel';
const longRestaurant = 'Restaurant Zum außerordentlich köstlichen Abendessen & Freunde';
const longComment = 'Sehr gutes Essen, freundlicher Service und ein gemütlicher Abend. '.repeat(16) + 'WortOhneTrennzeichen'.repeat(18);
const makeReview = (meal_id, member_id, values, comment = '') => ({
  meal_id, member_id, ...Object.fromEntries(categories.map((key, index) => [key, values[index]])),
  comment, rated_at: '2026-10-04T18:00:00Z'
});
const makeMeal = (id, status, creator = 'm1', name = longRestaurant) => ({
  id, status, creator_member_id: creator, is_neutral: false, restaurant_name: name, place: 'Berlin · Lange Straße 123, Hinterhof links',
  note: 'Gemeinsam genießen. '.repeat(8), created_at: '2026-10-01T12:00:00Z',
  completed_at: status === 'completed' ? '2026-10-04T18:00:00Z' : null
});
function data() {
  return {
    members: Array.from({length: 12}, (_, index) => ({
      id: `m${index + 1}`, display_name: index === 0 ? longName : index === 1 ? 'Bea'
        : index === 11 ? 'MitgliedOhneTrennzeichen'.repeat(4).slice(0, 80) : `Mitglied ${index + 1} mit langem Vornamen`,
      is_active: true, created_at: '2026-10-01T12:00:00Z'
    })),
    meals: [makeMeal('waiting', 'waiting'), makeMeal('other-waiting', 'waiting', 'm2'),
      makeMeal('running', 'running', 'm2'), makeMeal('not-selected', 'running', 'm2'),
      makeMeal('completed', 'completed'), makeMeal('tied', 'completed', 'm2', 'Andere Empfehlung'),
      makeMeal('solo', 'completed', 'm3', 'Nur der Ersteller')],
    meal_participants: [
      ...Array.from({length: 12}, (_, index) => ({meal_id: 'running', member_id: `m${index + 1}`})),
      {meal_id: 'not-selected', member_id: 'm2'},
      {meal_id: 'completed', member_id: 'm1'}, {meal_id: 'completed', member_id: 'm2'},
      {meal_id: 'tied', member_id: 'm1'}, {meal_id: 'solo', member_id: 'm3'}
    ],
    ratings: [makeReview('completed', 'm1', [5, 5, 5, 5], longComment),
      makeReview('completed', 'm2', [0, 0.5, 5, 2.5], longComment),
      makeReview('tied', 'm1', [0, 0.5, 5, 2.5]),
      makeReview('solo', 'm3', [5, 5, 5, 5])],
    saved_restaurants: [
      {id: 'saved-m1', member_id: 'm1', restaurant_name: 'Nur für m1 sichtbar', place: 'Berlin', maps_url: null, note: 'Private Notiz', created_at: '2026-10-01T12:00:00Z', shared_at: null},
      {id: 'saved-m2', member_id: 'm2', restaurant_name: 'Nur für m2 sichtbar', place: 'Potsdam', maps_url: null, note: null, created_at: '2026-10-01T12:00:00Z', shared_at: null}
    ]
  };
}

let browser;
let server;
let checks = 0;
let fixtureSessions = 0;
let screenshotCount = 0;
const failures = [];
const pageErrors = [];
async function check(name, run) {
  if (process.env.FOCUS_ONLY && !name.startsWith('focus marking')) return;
  if (process.env.CHECK_FILTER && !name.includes(process.env.CHECK_FILTER)) return;
  try { await run(); checks += 1; console.log(`PASS ${name}`); }
  catch (error) { failures.push({name, error: error.stack}); console.error(`FAIL ${name}\n${error.stack}`); }
}
async function open({width = 390, db = data(), options = {}, member = 'm1', storage = {}, standalone = false, overpass = []} = {}) {
  fixtureSessions += 1;
  const context = await browser.newContext({
    viewport: {width, height: 900}, reducedMotion: 'reduce',
    isMobile: width < 768 && process.env.BROWSER_ENGINE !== 'firefox', hasTouch: width < 1024
  });
  const page = await context.newPage();
  const searches = [];
  const photonRequests = [];
  const leafletRequests = [];
  const tileRequests = [];
  const overpassRequests = [];
  page.on('pageerror', error => { pageErrors.push(error.message); if (process.env.DEBUG_ERRORS) console.error(error.stack); });
  await page.addInitScript(({db, options, member, storage, standalone}) => {
    if (standalone) Object.defineProperty(navigator, 'standalone', {value: true, configurable: true});
    window.__fixtureData = db;
    window.__fixtureOptions = options;
    if (member) localStorage.setItem('connoisseure.member-id', member);
    Object.entries(storage).forEach(([key, value]) => localStorage.setItem(key, value));
  }, {db, options, member, storage, standalone});
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'www.openstreetmap.org' && url.pathname === '/export/embed.html') {
      return route.fulfill({contentType: 'text/html', body: '<!doctype html><title>Fixture map</title>'});
    }
    if (url.hostname === 'photon.komoot.io' && url.pathname === '/api/') {
      photonRequests.push({url: url.href, at: Date.now()});
      const features = Array.from({length: 2}, (_, index) => ({
        type: 'Feature',
        properties: {
          name: `Photon Restaurant ${index + 1}`,
          street: `Photon Straße`,
          housenumber: `${index + 1}`,
          postcode: '10115',
          city: 'Berlin',
          country: 'Deutschland'
        },
        geometry: {type: 'Point', coordinates: [13.4 + index * 0.01, 52.5 + index * 0.01]}
      }));
      return route.fulfill({contentType: 'application/geo+json', body: JSON.stringify({type: 'FeatureCollection', features})});
    }
    if (url.hostname === 'overpass-api.de' || url.hostname === 'overpass.private.coffee') {
      overpassRequests.push(decodeURIComponent((route.request().postData() || '').replace(/^data=/, '')));
      if (overpass === 'main-busy' && url.hostname === 'overpass-api.de') return route.fulfill({status: 429, headers: {'Access-Control-Allow-Origin': '*'}, body: 'Too Many Requests'});
      if (overpass === 'main-busy') return route.fulfill({contentType: 'application/json', headers: {'Access-Control-Allow-Origin': '*'}, body: JSON.stringify({elements: [{type: 'node', id: 42, lat: 52.5001, lon: 13.4001, tags: {name: 'Ramen Jun', amenity: 'restaurant', phone: '+49 30 1234567'}}]})});
      if (overpass === 'error') return route.fulfill({status: 504, headers: {'Access-Control-Allow-Origin': '*'}, body: 'Gateway Timeout'});
      return route.fulfill({contentType: 'application/json', headers: {'Access-Control-Allow-Origin': '*'}, body: JSON.stringify({elements: overpass})});
    }
    if (url.hostname === '127.0.0.1') return route.continue();
    if (url.hostname === 'cdn.jsdelivr.net' && url.pathname.startsWith('/npm/leaflet@1.9.4/dist/')) {
      leafletRequests.push(url.pathname);
      const file = path.join(__dirname, 'node_modules', 'leaflet', 'dist', path.basename(url.pathname));
      return route.fulfill({contentType: file.endsWith('.css') ? 'text/css' : 'application/javascript',
        headers: {'Access-Control-Allow-Origin': '*'}, body: await fs.readFile(file)});
    }
    if (url.hostname === 'tile.openstreetmap.org') {
      tileRequests.push(url.pathname);
      return route.fulfill({contentType: 'image/png', body: blankTile});
    }
    if (url.hostname === 'cdn.jsdelivr.net') {
      return route.fulfill({contentType: 'application/javascript', body: await fs.readFile(path.join(__dirname, 'supabase-fixture.js'), 'utf8')});
    }
    if (url.hostname.endsWith('.supabase.co') && url.pathname === '/functions/v1/push') {
      return route.fulfill({contentType: 'application/json', headers: {'Access-Control-Allow-Origin': '*'}, body: JSON.stringify({publicKey: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U'})});
    }
    if (url.hostname === 'nominatim.openstreetmap.org') {
      searches.push({url: url.href, at: Date.now()});
      const status = url.searchParams.get('q').includes('429') ? 429 : url.searchParams.get('q').includes('503') ? 503 : 200;
      const body = Array.from({length: 5}, (_, index) => ({name: `Lokales Restaurant ${index + 1}`,
        display_name: `Lokales Restaurant ${index + 1}, Berlin, Deutschland`, lat: '52.5', lon: '13.4'}));
      return route.fulfill({status, contentType: 'application/json', body: JSON.stringify(body)});
    }
    throw new Error(`Unexpected external request blocked: ${url.href}`);
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/Connoisseure/`);
  if (!options.signedOut) await page.locator(member ? 'body.is-authenticated' : '#memberScreen:not([hidden])').waitFor();
  return {context, page, searches, photonRequests, leafletRequests, tileRequests, overpassRequests};
}
async function navigate(page, view) {
  const button = page.locator(`[data-view="${view}"]:visible`);
  await button.click();
  await page.locator(`#${view}.active`).waitFor();
}
async function screenshot(page, name) {
  await page.screenshot({path: path.join(screenshots, `${name}.png`), fullPage: !(await page.locator('dialog[open]').count())});
  screenshotCount += 1;
}
// Ausschnitt rund um die Rotation (ohne Toast), für Review-Screenshots.
async function rotationShot(page, name) {
  await page.evaluate(() => {
    document.querySelector('#toast')?.setAttribute('hidden', '');
    if (!document.querySelector('dialog[open]')) {
      const target = document.querySelector('#nextMeal .next-meal') || (document.querySelector('#pendingList .pending') ? document.querySelector('#dashboard .pending-wrap') : document.querySelector('#rotationWrap'));
      window.scrollTo({top: target.getBoundingClientRect().top + window.scrollY - 70, behavior: 'instant'});
    }
  });
  await page.screenshot({path: path.join(screenshots, `${name}.png`)});
  screenshotCount += 1;
}
async function geometry(page, label, {dialog = false} = {}) {
  const result = await page.evaluate(dialog => {
    const scope = dialog ? document.querySelector('dialog[open]') : document.body;
    const visible = element => Boolean(element.getClientRects().length);
    const viewport = document.documentElement.clientWidth;
    const overflowing = [...scope.querySelectorAll('*')].filter(element => {
      // Die Foto-Leiste im Vollbild scrollt absichtlich seitlich (Wischen).
      if (!visible(element) || element.matches('svg, svg *, .star-fill, .photo-track, .photo-track *, .leaflet-container, .leaflet-container *')) return false;
      const box = element.getBoundingClientRect();
      const textControl = element.matches('input, textarea, select');
      const inline = getComputedStyle(element).display === 'inline';
      return box.left < -1 || box.right > viewport + 1 || (!textControl && !inline && element.scrollWidth > element.clientWidth + 2);
    }).map(element => `${element.tagName}.${element.className?.baseVal ?? element.className}`);
    const controls = [...document.querySelectorAll(dialog ? 'dialog[open] button, dialog[open] input:not([type="checkbox"]), dialog[open] textarea' : 'button, summary')]
      .filter(visible);
    const smallControls = controls.filter(element => {
      const box = element.getBoundingClientRect();
      return box.width < 43.5 || box.height < 43.5;
    }).map(element => element.outerHTML.slice(0, 160));
    const uncentered = controls.filter(element => element.tagName === 'BUTTON').filter(element => {
      const css = getComputedStyle(element);
      return css.justifyContent !== 'center' || css.alignItems !== 'center';
    }).map(element => element.outerHTML.slice(0, 120));
    const clippedActions = dialog ? [...scope.querySelectorAll('.modal-footer button')].filter(element => {
      const box = element.getBoundingClientRect();
      return box.bottom > innerHeight + 1 || box.top < 0;
    }).length : 0;
    return {pageWidth: document.documentElement.scrollWidth, viewport, overflowing, smallControls, uncentered, clippedActions};
  }, dialog);
  if (result.pageWidth !== result.viewport || result.overflowing.length) await screenshot(page, `${label.replaceAll(' ', '-')}-overflow`);
  assert.equal(result.pageWidth, result.viewport, `${label}: page overflow (${JSON.stringify(result)})`);
  assert.deepEqual(result.overflowing, [], `${label}: component overflow`);
  assert.deepEqual(result.smallControls, [], `${label}: touch targets`);
  assert.deepEqual(result.uncentered, [], `${label}: button centering`);
  assert.equal(result.clippedActions, 0, `${label}: concealed modal actions`);
}
async function closeDialog(page) {
  await page.keyboard.press('Escape');
  await page.locator('dialog[open]').waitFor({state: 'hidden'});
  await page.waitForFunction(() => !document.body.classList.contains('modal-open'));
}
async function changeMember(page, member) {
  const account = page.locator('.mobile-header:visible');
  if (await account.count()) await page.locator('.account-menu summary').click();
  await page.locator('[data-account-action="change"]:visible').click();
  await page.selectOption('#memberSelect', member);
  await page.click('#chooseMember');
  await page.locator('body.is-authenticated').waitFor();
}
// Ziehen über die Live-Ziehung: öffnen, „Jetzt ziehen“, Ergebnis abwarten, weiter zur Fressung.
async function drawNow(page) {
  await page.locator('#dashboard [data-action="draw-now"]').click();
  await page.locator('#drawModal[open]').waitFor();
  await page.click('#drawConfirm');
  await page.locator('#drawDone').click();
  await page.locator('#drawModal').waitFor({state: 'hidden'});
}
async function rateAll(page, value) {
  for (const category of categories) {
    const row = page.locator(`[data-rating="${category}"]`);
    await row.locator('[tabindex="0"]').focus();
    await page.keyboard.press('Home');
    for (let i = 0; i < value * 2; i += 1) await page.keyboard.press('ArrowRight');
  }
  if (!(await page.locator('#ratingComment').inputValue())) await page.fill('#ratingComment', 'Fixture-Kommentar');
}

(async () => {
  await fs.mkdir(screenshots, {recursive: true});
  server = http.createServer(async (request, response) => {
    const files = {'/Connoisseure/': 'index.html', '/Connoisseure/app.js': 'app.js', '/Connoisseure/styles.css': 'styles.css', '/Connoisseure/chevron.svg': 'chevron.svg',
      '/Connoisseure/sw.js': 'sw.js', '/Connoisseure/manifest.webmanifest': 'manifest.webmanifest',
      '/Connoisseure/icons/icon-192.png': 'icons/icon-192.png', '/Connoisseure/icons/icon-512.png': 'icons/icon-512.png',
      '/Connoisseure/icons/apple-touch-icon.png': 'icons/apple-touch-icon.png', '/Connoisseure/icons/badge-96.png': 'icons/badge-96.png',
      '/Connoisseure/fonts/bricolage-grotesque.woff2': 'fonts/bricolage-grotesque.woff2', '/Connoisseure/fonts/fraunces-italic.woff2': 'fonts/fraunces-italic.woff2',
      '/Connoisseure/fonts/inter.woff2': 'fonts/inter.woff2'};
    const file = files[new URL(request.url, 'http://localhost').pathname];
    if (!file) { response.writeHead(404); response.end(); return; }
    response.setHeader('Content-Type', file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : file.endsWith('.png') ? 'image/png' : file.endsWith('.woff2') ? 'font/woff2' : file.endsWith('.webmanifest') ? 'application/manifest+json' : 'text/html');
    response.end(await fs.readFile(path.join(root, file)));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  browser = process.env.BROWSER_ENGINE === 'webkit'
    ? await webkit.launch()
    : process.env.BROWSER_ENGINE === 'firefox'
    ? await firefox.launch()
    : await chromium.launch({channel: process.env.BROWSER_CHANNEL || 'msedge'});

  for (const width of [390, 1440]) {
    await check(`focus marking is absent on automatic/pointer focus; keyboard feedback at ${width}px`, async () => {
      const {page, context} = await open({width});
      const appearance = locator => locator.evaluate(element => {
        const css = getComputedStyle(element);
        return {
          outline: css.outlineStyle, shadow: css.boxShadow, background: css.backgroundColor,
          underline: css.textDecorationLine, border: css.borderColor
        };
      });
      const noFrame = state => {
        assert.equal(state.outline, 'none', 'focused element must have no marking outline');
        assert.equal(state.shadow, 'none', 'focused element must have no focus halo');
      };
      try {
        await page.bringToFront();
        await page.locator('#dashboardTitle').focus();
        assert.equal(await page.evaluate(() => document.activeElement.id), 'dashboardTitle');
        const heading = await appearance(page.locator('#dashboardTitle'));
        await screenshot(page, `${width}-focus-initial`);
        await page.locator('[data-action="start"][data-id="waiting"]').click();
        const first = page.locator('#memberPicker input').first();
        assert.ok(await first.evaluate(element => element === document.activeElement));
        const automatic = await appearance(first);
        await screenshot(page, `${width}-focus-start-untouched`);
        noFrame(heading);
        noFrame(automatic);
        assert.equal(await first.locator('..').locator('span').last().evaluate(element => getComputedStyle(element).textDecorationLine), 'none');
        assert.deepEqual(await page.locator('#memberPicker input:checked').evaluateAll(elements => elements.map(element => element.value)), ['m1']);
        await page.keyboard.press('Space');
        assert.ok(!await first.isChecked());
        await page.keyboard.press('Space');
        assert.ok(await first.isChecked());
        noFrame(await appearance(first));
        assert.match(await first.locator('..').locator('span').last().evaluate(element => getComputedStyle(element).textDecorationLine), /underline/);
        await page.keyboard.press('Tab');
        noFrame(await appearance(page.locator('#memberPicker input').nth(1)));
        await closeDialog(page);
        noFrame(await appearance(page.locator('[data-action="start"][data-id="waiting"]')));
        await page.click('#nextMeal [data-action="rotation-submit"]');
        const query = page.locator('#restaurantSearchQuery');
        const defaultField = await appearance(query);
        assert.ok(!await page.locator('body').evaluate(body => body.classList.contains('keyboard-navigation')));
        noFrame(defaultField);
        await query.click();
        assert.deepEqual(await appearance(query), defaultField, 'pointer focus must not decorate fields');
        await page.keyboard.press('Tab');
        noFrame(await appearance(page.locator('#restaurantSearchButton')));
        assert.match((await appearance(page.locator('#restaurantSearchButton'))).underline, /underline/);
        await page.keyboard.press('Shift+Tab');
        const keyboardField = await appearance(query);
        assert.notEqual(keyboardField.background, defaultField.background);
        assert.equal(keyboardField.border, defaultField.border, 'normal input border must remain unchanged');
        noFrame(keyboardField);
        await closeDialog(page);
        await page.locator('[data-action="rate"][data-id="running"]').click();
        const row = page.locator('[data-rating="food"]');
        const star = row.locator('[data-score="1"]');
        assert.ok(await star.evaluate(element => element === document.activeElement), 'the first star is focused automatically');
        noFrame(await appearance(star));
        await page.keyboard.press('ArrowRight');
        assert.equal(await page.locator('#value-food').textContent(), '0,5');
        noFrame(await appearance(star));
        const keyboardStar = await appearance(star);
        // Enter wirkt wie ein Tipp: Auf dem halben ersten Stern geht es auf 0.
        await page.keyboard.press('Enter');
        assert.equal(await page.locator('#value-food').textContent(), '0,0');
        await star.click();
        assert.equal(await page.locator('#value-food').textContent(), '1,0');
        const pointerStar = await appearance(star);
        assert.notEqual(pointerStar.background, keyboardStar.background, 'star background feedback is keyboard-only');
        noFrame(pointerStar);
        if (width < 1024) {
          const bounds = await star.boundingBox();
          await page.touchscreen.tap(bounds.x + 22, bounds.y + 22);
          assert.equal(await page.locator('#value-food').textContent(), '0,5', 'tapping the same star again gives the half star');
          noFrame(await appearance(star));
        }
        await closeDialog(page);
        await navigate(page, 'history');
        noFrame(await appearance(page.locator('#historyTitle')));
      } finally { await context.close(); }
    });
  }

  for (const width of widths) {
    await check(`responsive views and all dialogs at ${width}px`, async () => {
      const {page, context} = await open({width});
      try {
        assert.equal(await page.locator('nav:visible').count(), 1);
        const order = await page.evaluate(() => document.querySelector('#pendingWrap').offsetTop < document.querySelector('#rotationWrap').offsetTop);
        assert.ok(order, 'open meals come before the rotation');
        await geometry(page, `dashboard ${width}`);
        await screenshot(page, `${width}-dashboard`);
        await navigate(page, 'history');
        await page.locator('#history [data-action="details"][data-id="completed"]').click();
        await geometry(page, `details ${width}`);
        if (width >= 1024) {
          const review = await page.locator('.detail-reviews').boundingBox();
          const metadata = await page.locator('.detail-secondary').boundingBox();
          assert.ok(review.width > metadata.width, 'reviews must have the wide area');
        }
        assert.equal(await page.locator('.history-result-category').count(), 8);
        assert.equal(await page.locator('.creator-badge').count(), 1);
        await screenshot(page, `${width}-details`);
        await navigate(page, 'dashboard');
        await page.locator('[data-action="details"][data-id="running"]').click();
        await geometry(page, `running details ${width}`);
        assert.equal(await page.locator('.member-list .member').count(), 12);
        await screenshot(page, `${width}-running-details`);
        await navigate(page, 'dashboard');
        await page.locator('[data-action="details"][data-id="waiting"]').click();
        await geometry(page, `waiting details ${width}`);
        await screenshot(page, `${width}-waiting-details`);
        await navigate(page, 'history');
        await geometry(page, `history ${width}`);
        await screenshot(page, `${width}-history`);
        await navigate(page, 'saved');
        await geometry(page, `saved ${width}`);
        await screenshot(page, `${width}-saved`);
        await navigate(page, 'stats');
        await geometry(page, `stats ${width}`);
        await screenshot(page, `${width}-stats`);
        await navigate(page, 'dashboard');
        await page.click('#nextMeal [data-action="rotation-submit"]');
        await geometry(page, `create ${width}`, {dialog: true});
        await screenshot(page, `${width}-create`);
        await closeDialog(page);
        await page.locator('[data-action="start"][data-id="waiting"]').click();
        await geometry(page, `start ${width}`, {dialog: true});
        await screenshot(page, `${width}-start`);
        await closeDialog(page);
        await page.locator('[data-action="rate"][data-id="running"]').click();
        await rateAll(page, 2.5);
        await geometry(page, `rating ${width}`, {dialog: true});
        await screenshot(page, `${width}-rating`);
        await closeDialog(page);
        await changeMember(page, 'm2');
        if (width < 1024) await page.locator('.account-menu summary').click();
        assert.ok(await page.locator('.profile-info:visible').textContent());
        await page.locator('[data-account-action="logout"]:visible').click();
        await page.locator('#authScreen:not([hidden])').waitFor();
        assert.ok(await page.locator('#bootScreen').isHidden(), 'the boot screen is gone once the app knows what to show');
        await geometry(page, `login ${width}`);
        await screenshot(page, `${width}-login`);
      } finally { await context.close(); }
      const gate = await open({width, member: null});
      try {
        await geometry(gate.page, `member ${width}`);
        await screenshot(gate.page, `${width}-member`);
      } finally { await gate.context.close(); }
    });
  }

  await check('dialog title, initial focus, Tab trap, Escape, focus return, short viewport', async () => {
    const {page, context} = await open();
    try {
      await page.click('#nextMeal [data-action="rotation-submit"]');
      assert.equal(await page.locator('#createModal').getAttribute('aria-labelledby'), 'createTitle');
      assert.notEqual(await page.evaluate(() => document.activeElement.id), 'restaurantSearchQuery', 'on touch no text field gets focus, so the keyboard stays closed');
      assert.ok(await page.locator('body').evaluate(body => getComputedStyle(body).overflow === 'hidden'));
      await page.locator('#saveCreate').focus();
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement.dataset.close), 'createModal');
      await page.keyboard.press('Shift+Tab');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'saveCreate');
      await page.setViewportSize({width: 390, height: 420});
      await geometry(page, 'short viewport create', {dialog: true});
      await screenshot(page, '390-keyboard-height-create');
      await closeDialog(page);
      assert.equal(await page.evaluate(() => document.activeElement.dataset.action), 'rotation-submit');
      assert.ok(await page.locator('body').evaluate(body => getComputedStyle(body).overflow !== 'hidden'));
      await page.locator('[data-action="rate"][data-id="running"]').click();
      await page.locator('#ratingComment').focus();
      await geometry(page, 'short viewport rating', {dialog: true});
      const comment = await page.locator('#ratingComment').boundingBox();
      const actions = await page.locator('#ratingModal .modal-footer').boundingBox();
      assert.ok(comment.y >= 0 && comment.y + comment.height <= actions.y + 1);
      await screenshot(page, '390-keyboard-height-rating');
      await closeDialog(page);
      assert.equal(await page.evaluate(() => document.activeElement.dataset.action), 'rate');
    } finally { await context.close(); }
  });

  await check('all eleven half-star values in every category, tap twice for a half star and Enter/Space', async () => {
    const {page, context} = await open({width: 320});
    try {
      await page.locator('[data-action="rate"][data-id="running"]').click();
      const value = category => page.locator(`#value-${category}`).textContent();
      assert.equal(await value('food'), '–', 'no value before the first tap');
      for (const category of categories) {
        const row = page.locator(`[data-rating="${category}"]`);
        await row.locator('[tabindex="0"]').focus();
        await page.keyboard.press('Home');
        for (let step = 0; step <= 10; step += 1) {
          if (step) await page.keyboard.press('ArrowRight');
          assert.equal(await value(category), (step / 2).toFixed(1).replace('.', ','));
        }
        await page.keyboard.press('Home');
        await page.keyboard.press('End');
        assert.equal(await value(category), '5,0');
        // Tippen setzt den ganzen Stern, nochmal tippen den halben.
        const star = row.locator('[data-score="3"]');
        await star.click();
        assert.equal(await value(category), '3,0');
        await star.click();
        assert.equal(await value(category), '2,5');
        const painted = await star.locator('.star-shape').boundingBox();
        assert.ok(painted.width >= 29, 'entire half-star silhouette remains visible');
        await star.click();
        assert.equal(await value(category), '3,0');
        await star.focus();
        await page.keyboard.press('Enter');
        assert.equal(await value(category), '2,5', 'Enter works like a tap');
        await page.keyboard.press('Space');
        assert.equal(await value(category), '3,0', 'Space works like a tap');
        // Über den ersten Stern geht es bis auf 0: 1 → 0,5 → 0.
        const touchStar = await row.locator('[data-score="1"]').boundingBox();
        for (const expected of ['1,0', '0,5', '0,0']) {
          await page.touchscreen.tap(touchStar.x + 22, touchStar.y + 22);
          assert.equal(await value(category), expected);
        }
      }
      assert.equal(await page.locator('#saveRating').textContent(), 'Bewertung abgeben');
      assert.equal(await page.locator('#ratingNote').textContent(), '0,0');
    } finally { await context.close(); }
  });

  await check('create/start/rate/complete, immutable participant selection, permissions and creator exclusion', async () => {
    const {page, context} = await open();
    try {
      assert.equal(await page.locator('[data-action="start"][data-id="other-waiting"]').count(), 0);
      assert.equal(await page.locator('[data-action="rate"][data-id="not-selected"]').count(), 0);
      assert.equal(await page.locator('[data-action="start"][data-id="running"]').count(), 0);
      await page.click('#nextMeal [data-action="rotation-submit"]');
      await page.click('#saveCreate');
      assert.match(await page.locator('#createModal .modal-message').textContent(), /Restaurant und Ort/);
      await page.fill('#restaurant', 'Neue lokale Empfehlung');
      await page.fill('#mealPlace', 'Berlin');
      await page.click('#saveCreate');
      assert.match(await page.locator('#createModal .modal-message').textContent(), /Notiz für die Gruppe/, 'a proposal needs a note');
      assert.equal(await page.locator('#noteLabel').textContent(), 'Notiz für die Gruppe');
      await page.fill('#note', 'Beste Ramen der Stadt');
      await page.click('#saveCreate');
      await page.locator('dialog[open]').waitFor({state: 'hidden'});
      assert.equal(await page.evaluate(() => window.__fixture.db.meals.some(meal => meal.restaurant_name === 'Neue lokale Empfehlung')), false, 'a proposal is not a meal yet');
      const entry = await page.evaluate(() => window.__fixture.db.rotation_entries.find(item => item.restaurant_name === 'Neue lokale Empfehlung'));
      assert.equal(entry.member_id, 'm1', 'the proposal goes into the rotation pot');
      // Sonder-Fressung außerhalb der Rotation: sofort ausstehend, die anlegende Person startet sie.
      await page.click('#openSpecialMeal');
      await page.fill('#restaurant', 'Geburtstagsessen');
      await page.fill('#mealPlace', 'Berlin');
      await page.fill('#note', 'Weil Bea Geburtstag hat');
      await page.click('#saveCreate');
      await page.locator('dialog[open]').waitFor({state: 'hidden'});
      const created = await page.evaluate(() => window.__fixture.db.meals.find(meal => meal.restaurant_name === 'Geburtstagsessen'));
      assert.equal(created.status, 'waiting');
      assert.equal(created.creator_member_id, 'm1');
      await page.locator(`[data-action="start"][data-id="${created.id}"]`).click();
      await page.locator('#memberPicker input[value="m2"]').check();
      await page.click('#confirmStart');
      await page.locator(`[data-action="rate"][data-id="${created.id}"]`).waitFor();
      await page.locator(`[data-action="rate"][data-id="${created.id}"]`).click();
      await rateAll(page, 5);
      await page.click('#saveRating');
      await page.locator('dialog[open]').waitFor({state: 'hidden'});
      assert.equal(await page.evaluate(id => window.__fixture.db.meals.find(meal => meal.id === id).status, created.id), 'running');
      assert.equal(await page.locator(`[data-action="rate"][data-id="${created.id}"]`).count(), 0);
      await changeMember(page, 'm3');
      assert.equal(await page.locator(`[data-action="rate"][data-id="${created.id}"]`).count(), 0);
      await changeMember(page, 'm2');
      await page.locator(`[data-action="rate"][data-id="${created.id}"]`).click();
      for (const [index, category] of categories.entries()) {
        const row = page.locator(`[data-rating="${category}"]`);
        await row.locator('[tabindex="0"]').focus();
        await page.keyboard.press('Home');
        for (let i = 0; i < [0, 1, 10, 5][index]; i += 1) await page.keyboard.press('ArrowRight');
      }
      await page.fill('#ratingComment', 'Lokaler Fixture-Kommentar');
      await page.click('#saveRating');
      await page.locator('dialog[open]').waitFor({state: 'hidden'});
      assert.equal(await page.evaluate(id => window.__fixture.db.meals.find(meal => meal.id === id).status, created.id), 'completed');
      await navigate(page, 'history');
      await page.locator(`#history [data-action="details"][data-id="${created.id}"]`).click();
      assert.match(await page.locator('.detail-reviews').textContent(), /Restaurant-Ø \(Essen x3 gewichtet\): 1,3/);
      assert.equal(await page.locator('.creator-badge').count(), 1);
      const submissions = await page.evaluate(() => window.__fixture.calls.filter(call => call.rpc === 'submit_meal_rating'));
      assert.deepEqual(categories.map(key => submissions[1].args[`p_${key}`]), [0, 0.5, 5, 2.5]);
      const selected = await page.evaluate(id => window.__fixture.db.meal_participants.filter(entry => entry.meal_id === id).map(entry => entry.member_id), created.id);
      assert.deepEqual(selected, ['m1', 'm2']);
    } finally { await context.close(); }
  });

  await check('existing neutral meals have no proposer, may be started by others, and never affect personal recommendations', async () => {
    const db = data();
    const neutral = {...makeMeal('neutral', 'waiting', null, 'Neutrale Fixture-Fressung'), is_neutral: true};
    db.meals.push(neutral);
    const {page, context} = await open({db});
    try {
      const card = page.locator(`[data-action="start"][data-id="${neutral.id}"]`).locator('xpath=ancestor::article');
      assert.match(await card.textContent(), /neutrale Fressung/);
      await changeMember(page, 'm2');
      await page.locator(`[data-action="start"][data-id="${neutral.id}"]`).click();
      await page.locator(`#memberPicker input[value="m2"]`).waitFor();
      await page.locator('#memberPicker input[value="m1"]').check();
      await page.locator('#memberPicker input[value="m3"]').check();
      await page.locator('#memberPicker input[value="m2"]').uncheck();
      await page.click('#confirmStart');
      const startCall = await page.evaluate(id => window.__fixture.calls.find(call => call.rpc === 'start_neutral_meal' && call.args.p_meal_id === id), neutral.id);
      assert.equal(startCall.args.p_actor_member_id, 'm2');
      assert.deepEqual(startCall.args.p_participant_ids.sort(), ['m1', 'm3']);
      assert.equal(await page.locator(`[data-action="rate"][data-id="${neutral.id}"]`).count(), 0, 'the active starter may be left out of the participants');
      await changeMember(page, 'm1');
      await page.locator(`[data-action="rate"][data-id="${neutral.id}"]`).click();
      await rateAll(page, 5);
      await page.click('#saveRating');
      await changeMember(page, 'm3');
      await page.locator(`[data-action="rate"][data-id="${neutral.id}"]`).click();
      await rateAll(page, 1);
      await page.click('#saveRating');
      await navigate(page, 'history');
      await page.locator(`#history [data-action="details"][data-id="${neutral.id}"]`).click();
      assert.match(await page.locator('.detail-reviews').textContent(), /Restaurant-Ø \(Essen x3 gewichtet\): 3,0/);
      assert.equal(await page.locator('.creator-badge').count(), 0);
      await navigate(page, 'stats');
      const personalRecommendations = page.locator('#leaderboardList .rank').filter({hasText: longName});
      assert.match(await personalRecommendations.getAttribute('aria-label'), /aus 1 Vorschlag$/, 'the neutral meal is no personal recommendation');
    } finally { await context.close(); }
  });

  await check('special meal outside the rotation is created for the creator, started or cancelled by them only', async () => {
    const {page, context} = await open();
    try {
      await page.click('#openSpecialMeal');
      assert.equal(await page.locator('#createTitle').textContent(), 'Sonder-Fressung anlegen', 'the button opens its own screen');
      assert.equal(await page.locator('#saveCreate').textContent(), 'Sonder-Fressung anlegen');
      await page.fill('#restaurant', 'Direkt geeinigt');
      await page.fill('#mealPlace', 'Berlin');
      await page.fill('#note', 'Fixture-Notiz');
      await page.click('#saveCreate');
      await page.locator('dialog[open]').waitFor({state: 'hidden'});
      const direct = await page.evaluate(() => window.__fixture.db.meals.find(meal => meal.restaurant_name === 'Direkt geeinigt'));
      assert.equal(direct.creator_member_id, 'm1');
      assert.equal(direct.is_neutral, false);
      assert.equal(direct.status, 'waiting');
      assert.equal(await page.evaluate(() => window.__fixture.db.saved_restaurants.some(entry => entry.restaurant_name === 'Direkt geeinigt')), false);
      await page.locator(`[data-action="start"][data-id="${direct.id}"]`).waitFor();
      await changeMember(page, 'm2');
      assert.equal(await page.locator(`[data-action="start"][data-id="${direct.id}"]`).count(), 0);
      assert.equal(await page.locator(`[data-action="cancel-meal"][data-id="${direct.id}"]`).count(), 0, 'only the creator may cancel');
      await changeMember(page, 'm1');
      page.once('dialog', dialog => dialog.dismiss());
      await page.locator(`[data-action="cancel-meal"][data-id="${direct.id}"]`).click();
      assert.equal(await page.evaluate(id => window.__fixture.db.meals.some(meal => meal.id === id), direct.id), true, 'dismissing the confirmation keeps the meal');
      page.once('dialog', dialog => dialog.accept());
      await page.locator(`[data-action="cancel-meal"][data-id="${direct.id}"]`).click();
      await page.locator(`[data-action="start"][data-id="${direct.id}"]`).waitFor({state: 'detached'});
      assert.equal(await page.evaluate(() => window.__fixture.db.meals.some(meal => meal.restaurant_name === 'Direkt geeinigt')), false);
      assert.equal(await page.evaluate(() => window.__fixture.db.saved_restaurants.some(entry => entry.restaurant_name === 'Direkt geeinigt' && !entry.shared_at)), true, 'restaurant returns to the Merkliste');
    } finally { await context.close(); }
  });

  await check('saved restaurants stay profile-specific; one rotation proposal per person can be set from them, replaced and deleted', async () => {
    const {page, context} = await open();
    try {
      await navigate(page, 'saved');
      assert.match(await page.locator('#savedRestaurantsList').textContent(), /Nur für m1 sichtbar/);
      assert.doesNotMatch(await page.locator('#savedRestaurantsList').textContent(), /Nur für m2 sichtbar/);
      await page.click('#openSaveRestaurant');
      assert.equal(await page.locator('#createTitle').textContent(), 'Restaurant merken');
      await page.fill('#restaurant', 'Neuer Merklisteintrag');
      await page.fill('#mealPlace', 'Berlin');
      assert.equal(await page.locator('#noteLabel').textContent(), 'Notiz (optional)', 'private Merkliste needs no note');
      await page.click('#saveCreate');
      await page.locator('dialog[open]').waitFor({state: 'hidden'});
      await page.locator('#savedRestaurantsList').getByText('Neuer Merklisteintrag').waitFor();
      assert.equal(await page.evaluate(() => window.__fixture.db.meals.some(meal => meal.restaurant_name === 'Neuer Merklisteintrag')), false);
      await changeMember(page, 'm2');
      assert.match(await page.locator('#savedRestaurantsList').textContent(), /Nur für m2 sichtbar/);
      assert.doesNotMatch(await page.locator('#savedRestaurantsList').textContent(), /Nur für m1 sichtbar|Neuer Merklisteintrag/);
      await changeMember(page, 'm1');
      await navigate(page, 'saved');
      assert.equal(await page.locator('[data-action="share-saved"]').count(), 0, 'no direct sharing any more');
      await page.locator('#savedRestaurantsList [data-action="propose-saved"][data-id="saved-m1"]').click();
      await page.locator('#pleaModal[open]').waitFor();
      assert.equal(await page.inputValue('#pleaNote'), 'Private Notiz', 'the Merkliste note is offered as the plea');
      await geometry(page, 'saved plea', {dialog: true});
      await page.click('#savePlea');
      await page.locator('#savedRestaurantsList .status', {hasText: 'In der Rotation'}).waitFor();
      assert.equal(await page.evaluate(() => window.__fixture.db.rotation_entries.find(entry => entry.member_id === 'm1').restaurant_name), 'Nur für m1 sichtbar');
      await navigate(page, 'dashboard');
      assert.match(await page.locator('#nextMeal').textContent(), /Nur für m1 sichtbar/, 'own proposal is shown to oneself');
      const newId = await page.evaluate(() => window.__fixture.db.saved_restaurants.find(entry => entry.restaurant_name === 'Neuer Merklisteintrag').id);
      await navigate(page, 'saved');
      await page.locator(`#savedRestaurantsList [data-action="propose-saved"][data-id="${newId}"]`).click();
      await page.locator('#pleaModal[open]').waitFor();
      assert.equal(await page.inputValue('#pleaNote'), '', 'no Merkliste note, no plea yet');
      assert.match(await page.locator('#pleaDescription').textContent(), /Ersetzt deinen Vorschlag „Nur für m1 sichtbar“\./);
      assert.equal(await page.locator('#savePlea').textContent(), 'Tauschen');
      await page.click('#savePlea');
      await page.locator('#pleaModal .modal-message', {hasText: 'braucht ein Plädoyer'}).waitFor();
      await page.fill('#pleaNote', 'Nachgereichte Notiz');
      await page.click('#savePlea');
      await page.locator('#toastMessage', {hasText: 'Vorschlag geändert'}).waitFor();
      await page.locator('#pleaModal').waitFor({state: 'hidden'});
      const own = await page.evaluate(() => window.__fixture.db.rotation_entries.filter(entry => entry.member_id === 'm1'));
      assert.equal(own.length, 1, 'only one proposal per person and rotation');
      assert.equal(own[0].restaurant_name, 'Neuer Merklisteintrag');
      assert.equal(own[0].note, 'Nachgereichte Notiz');
      await page.locator('#savedRestaurantsList [data-action="delete-saved"][data-id="saved-m1"]').waitFor();
      assert.ok(await page.locator('#savedRestaurantsList [data-action="propose-saved"]').count() > 0, 'changing while collecting costs no ticket, proposing stays possible');
      await page.locator(`#savedRestaurantsList [data-action="delete-saved"][data-id="${newId}"]`).click();
      await page.locator('#savedRestaurantsList').getByText('Neuer Merklisteintrag').waitFor({state: 'detached'});
    } finally { await context.close(); }
  });

  for (const width of [390, 1440]) {
    await check(`rating photos are resized, uploaded and shown after own rating at ${width}px`, async () => {
      const db = data();
      db.meal_participants = db.meal_participants.filter(entry => entry.meal_id !== 'running');
      db.meal_participants.push(...['m1', 'm2', 'm3'].map(member_id => ({meal_id: 'running', member_id})));
      db.ratings.push({...makeReview('running', 'm2', [4, 4, 4, 4], 'Mit Foto'), photo_path: 'running/m2-1.jpg'});
      const {page, context} = await open({width, db, options: {storagePaths: ['running/m2-1.jpg']}});
      const details = page.locator('#detailContent');
      try {
        await page.locator('[data-action="details"][data-id="running"]:visible').first().click();
        assert.equal(await details.locator('.review-photo').count(), 0, 'photos stay hidden before own rating');
        await navigate(page, 'dashboard');
        await page.locator('[data-action="rate"][data-id="running"]:visible').first().click();
        await page.locator('#ratingModal[open]').waitFor();
        assert.ok(await page.locator('#pickRatingPhoto').isVisible());
        const base64 = await page.evaluate(async () => {
          const canvas = document.createElement('canvas');
          canvas.width = 4032;
          canvas.height = 3024;
          const context = canvas.getContext('2d');
          const gradient = context.createLinearGradient(0, 0, 4032, 3024);
          gradient.addColorStop(0, '#b23a48');
          gradient.addColorStop(1, '#f2c14e');
          context.fillStyle = gradient;
          context.fillRect(0, 0, 4032, 3024);
          context.fillStyle = '#1f3b2d';
          for (let i = 0; i < 40; i += 1) context.fillRect(i * 100, (i * 73) % 3000, 60, 60);
          const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
          const bytes = new Uint8Array(await blob.arrayBuffer());
          let binary = '';
          for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
          return btoa(binary);
        });
        await page.setInputFiles('#ratingPhoto', {name: 'IMG_0001.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64')});
        await page.locator('#ratingPhotoPreview:not([hidden])').waitFor();
        assert.match(await page.locator('#ratingPhotoInfo').textContent(), /^1600 × 1200 px · \d+ KB$/);
        assert.ok(await page.locator('#pickRatingPhoto').isHidden(), 'only one photo per rating');
        await geometry(page, `rating photo preview ${width}`, {dialog: true});
        await screenshot(page, `${width}-rating-photo-preview`);
        await rateAll(page, 4);
        await page.click('#saveRating');
        await page.locator('#ratingModal').waitFor({state: 'hidden'});
        const uploads = await page.evaluate(() => window.__fixture.calls.filter(call => call.storage === 'upload'));
        const [upload, thumbUpload] = uploads;
        assert.equal(uploads.length, 2, 'photo and thumbnail are uploaded');
        assert.equal(thumbUpload.path, upload.path.replace(/\.jpg$/, '-thumb.jpg'));
        assert.ok(thumbUpload.size < upload.size / 3 && thumbUpload.size < 120 * 1024, `thumbnail size ${thumbUpload.size}`);
        assert.equal(upload.bucket, 'rating-photos');
        assert.equal(upload.type, 'image/jpeg');
        assert.match(upload.path, /^running\/m1-\d+\.jpg$/);
        assert.ok(upload.size > 20 * 1024 && upload.size < 700 * 1024, `upload size ${upload.size}`);
        const own = await page.evaluate(() => window.__fixture.db.ratings.find(entry => entry.meal_id === 'running' && entry.member_id === 'm1'));
        assert.equal(own.photo_path, upload.path);
        await page.locator('[data-action="details"][data-id="running"]:visible').first().click();
        // Fotos laden erst in der Nähe des sichtbaren Bereichs.
        await details.locator('.review-photo').nth(1).scrollIntoViewIfNeeded();
        await details.locator('.review-photo img[src]').nth(1).waitFor();
        assert.equal(await details.locator('.review-photo').count(), 2);
        assert.equal(await details.locator('[data-action="add-photo"]').count(), 0);
        await geometry(page, `review photos ${width}`);
        await screenshot(page, `${width}-review-photos`);
        await details.locator('.review-photo').first().click();
        await page.locator('#photoModal[open]').waitFor();
        await page.locator('#photoTrack img[src]').first().waitFor();
        assert.equal(await page.locator('#photoTrack .photo-slide').count(), 2, 'viewer holds all photos of this Fressung');
        assert.ok(await page.locator('#photoOpenMeal').isHidden(), 'no jump to the Fressung that is already open');
        await page.keyboard.press('Escape');
        await page.locator('#photoModal').waitFor({state: 'hidden'});
        assert.deepEqual(pageErrors, []);
      } finally { await context.close(); }
    });
  }

  await check('own review without photo can add one later; app works before the photo migration', async () => {
    const db = data();
    db.meal_participants = db.meal_participants.filter(entry => entry.meal_id !== 'running');
    db.meal_participants.push(...['m1', 'm2'].map(member_id => ({meal_id: 'running', member_id})));
    db.ratings.push(makeReview('running', 'm1', [4, 4, 4, 4], 'Ohne Foto'));
    let {page, context} = await open({db});
    const details = page.locator('#detailContent');
    try {
      await page.locator('[data-action="details"][data-id="running"]:visible').first().click();
      await details.locator('[data-action="add-photo"]').waitFor();
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64');
      await page.setInputFiles('#reviewPhotoInput', {name: 'later.png', mimeType: 'image/png', buffer: png});
      await page.locator('#toastMessage', {hasText: 'Foto hinzugefügt.'}).waitFor();
      await details.locator('.review-photo img[src]').waitFor();
      assert.equal(await details.locator('[data-action="add-photo"]').count(), 0);
      await context.close();
      ({page, context} = await open({db: data(), options: {noPhotoColumn: true}}));
      await page.locator('[data-action="rate"][data-id="running"]:visible').first().click();
      await page.locator('#ratingModal[open]').waitFor();
      assert.ok(await page.locator('#ratingPhotoField').isHidden(), 'photo field hidden until migration is applied');
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  for (const width of [390, 1440]) {
    await check(`photo gallery lists visible photos, loads thumbnails and opens a swipeable viewer at ${width}px`, async () => {
      const db = data();
      const withPhoto = (meal, member, photo_path, rated_at) => {
        const review = db.ratings.find(entry => entry.meal_id === meal && entry.member_id === member);
        Object.assign(review, {photo_path}, rated_at ? {rated_at} : {});
      };
      withPhoto('completed', 'm1', 'completed/m1-1.jpg', '2026-10-04T17:00:00Z');
      withPhoto('completed', 'm2', 'completed/m2-portrait.jpg', '2026-10-04T17:30:00Z');
      withPhoto('tied', 'm1', 'tied/m1-3.jpg');
      db.meals.find(meal => meal.id === 'tied').completed_at = '2026-09-20T18:00:00Z';
      db.ratings.push({...makeReview('running', 'm2', [4, 4, 4, 4], 'Noch geheim'), photo_path: 'running/m2-1.jpg'});
      const storagePaths = ['completed/m1-1.jpg', 'completed/m1-1-thumb.jpg', 'completed/m2-portrait.jpg', 'tied/m1-3.jpg', 'tied/m1-3-thumb.jpg', 'running/m2-1.jpg'];
      const {page, context} = await open({width, db, options: {storagePaths}});
      try {
        await navigate(page, 'history');
        const photosTab = page.locator('#historyTabs [data-view-link="photos"]');
        assert.equal((await photosTab.textContent()).trim(), 'Fotos');
        await photosTab.click();
        await page.locator('#photos.active').waitFor();
        assert.equal(await page.locator('[data-view="history"].active:visible').count(), 1, 'Historie stays highlighted in the nav');
        const gallery = page.locator('#photoGallery');
        await gallery.locator('.photo-tile img[src]').nth(2).waitFor();
        assert.equal(await gallery.locator('.photo-tile').count(), 3, 'photo of the unrated running Fressung stays hidden');
        assert.deepEqual(await gallery.locator('.photo-group-title').allTextContents(), [longRestaurant, 'Andere Empfehlung']);
        assert.match(await gallery.locator('.photo-hidden-note').textContent(), /1 weiteres Foto/);
        const signed = (await page.evaluate(() => window.__fixture.calls.filter(call => call.storage === 'sign'))).flatMap(call => call.paths);
        assert.ok(signed.includes('completed/m1-1-thumb.jpg'), 'grid asks for thumbnails');
        assert.ok(!signed.includes('completed/m1-1.jpg'), 'grid does not load the full photo when a thumbnail exists');
        assert.ok(signed.includes('completed/m2-portrait.jpg'), 'falls back to the full photo without thumbnail');
        assert.ok(!signed.some(entry => entry.startsWith('running/')), 'hidden photos are never requested');
        await geometry(page, `photo gallery ${width}`);
        await screenshot(page, `${width}-photo-gallery`);

        await gallery.locator('.photo-tile').first().click();
        await page.locator('#photoModal[open]').waitFor();
        await page.locator('#photoTrack .photo-slide').first().locator('img[src]').waitFor();
        assert.equal(await page.locator('#photoCounter').textContent(), '1 / 3');
        assert.equal(await page.locator('#photoTitle').textContent(), longName);
        assert.match(await page.locator('#photoMeta').textContent(), /4\. Oktober 2026/);
        await geometry(page, `photo viewer ${width}`, {dialog: true});
        await screenshot(page, `${width}-photo-viewer`);
        // Pfeile nur bei Geräten mit Maus. Ob der Testbrowser „hover: none“ emuliert, hängt von Version/Headless-Modus ab
        // (GitHub Actions emuliert es nicht), deshalb wird gegen die tatsächliche Media-Query geprüft.
        const touchOnly = await page.evaluate(() => matchMedia('(hover: none)').matches);
        assert.equal(await page.locator('#photoNext').isHidden(), touchOnly, 'touch devices swipe instead of arrow buttons');
        if (width < 1024) {
          await page.locator('#photoTrack').evaluate(track => { track.scrollLeft = track.clientWidth; });
        } else {
          await page.locator('#photoNext').click();
        }
        await page.waitForFunction(() => document.querySelector('#photoCounter').textContent === '2 / 3');
        assert.equal(await page.locator('#photoTitle').textContent(), 'Bea');
        await page.keyboard.press('ArrowRight');
        await page.waitForFunction(() => document.querySelector('#photoCounter').textContent === '3 / 3');
        assert.match(await page.locator('#photoMeta').textContent(), /^Andere Empfehlung · /);
        await page.locator('#photoOpenMeal').click();
        await page.locator('#photoModal').waitFor({state: 'hidden'});
        await page.locator('#details.active').waitFor();
        assert.equal(await page.locator('#detailsTitle').textContent(), 'Andere Empfehlung');

        await page.goBack();
        await page.locator('#photos.active').waitFor();
        await gallery.locator('.photo-group-title').first().click();
        await page.locator('#details.active').waitFor();
        const detailPhotos = page.locator('#detailContent .detail-photos .photo-tile');
        assert.equal(await detailPhotos.count(), 2, 'Fressung with two photos shows its own gallery');
        await detailPhotos.nth(1).click();
        await page.locator('#photoModal[open]').waitFor();
        assert.equal(await page.locator('#photoCounter').textContent(), '2 / 2');
        assert.ok(await page.locator('#photoOpenMeal').isHidden());
        await closeDialog(page);
        assert.deepEqual(pageErrors, []);
      } finally { await context.close(); }
    });
  }

  await check('photo gallery empty state and running Fressung photos after own rating', async () => {
    const db = data();
    db.meal_participants.push({meal_id: 'running', member_id: 'm1'});
    db.ratings.push({...makeReview('running', 'm2', [4, 4, 4, 4], 'Geheim'), photo_path: 'running/m2-1.jpg'});
    let {page, context} = await open({db: data()});
    try {
      await navigate(page, 'history');
      await page.locator('#historyTabs [data-view-link="photos"]').click();
      await page.locator('#photoGallery .empty-state').waitFor();
      await context.close();
      db.ratings.push(makeReview('running', 'm1', [3, 3, 3, 3], 'Gut'));
      ({page, context} = await open({db, options: {storagePaths: ['running/m2-1.jpg']}}));
      await navigate(page, 'history');
      await page.locator('#historyTabs [data-view-link="photos"]').click();
      await page.locator('#photoGallery .photo-tile img[src]').waitFor();
      assert.equal(await page.locator('#photoGallery .photo-hidden-note').count(), 0);
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  for (const width of [390, 1440]) {
    await check(`submitted reviews become visible after own rating at ${width}px`, async () => {
      const db = data();
      db.meals.find(meal => meal.id === 'running').creator_member_id = 'm1';
      db.meal_participants = db.meal_participants.filter(entry => entry.meal_id !== 'running');
      db.meal_participants.push(...['m1', 'm2', 'm3'].map(member_id => ({meal_id: 'running', member_id})));
      const creatorComment = 'Verborgener Kommentar des Erstellers';
      const participantComment = 'Verborgener Kommentar der Teilnehmerin';
      const finalComment = 'Kommentar der letzten Bewertung';
      db.ratings.push(makeReview('running', 'm1', [5, 5, 5, 5], creatorComment),
        makeReview('running', 'm2', [3, 3, 3, 3], participantComment));
      const {page, context} = await open({width, db, member: 'm3'});
      const details = page.locator('#detailContent');
      const openDetails = () => page.locator('[data-action="details"][data-id="running"]:visible').first().click();
      const reviewsHidden = async () => {
        assert.equal(await details.locator('.history-result-person').count(), 0);
        assert.equal(await details.locator('.history-result-category').count(), 0);
        assert.equal(await details.locator('.rating-summary').count(), 0, 'no interim average');
        const text = await details.textContent();
        for (const other of [creatorComment, participantComment]) {
          assert.equal(text.includes(other), false, 'submitted review comments must remain hidden before own submission');
        }
      };
      const submittedReviewsVisible = async () => {
        assert.equal(await details.locator('.history-result-person').count(), 2);
        assert.equal(await details.locator('.history-result-category').count(), 8);
        assert.equal(await details.locator('.creator-badge').count(), 1);
        assert.equal(await details.locator('.rating-summary').count(), 1, 'interim category averages are visible');
        const text = await details.textContent();
        for (const comment of [creatorComment, participantComment]) assert.ok(text.includes(comment));
        assert.match(text, /Zwischenstand aus 1 Bewertung \(Essen x3 gewichtet\): 3,0/, 'creator rating stays out of the interim score');
      };
      try {
        assert.match(await page.locator('#pendingList').textContent(), /2 von 3 Bewertungen/);
        assert.equal(await page.locator('#statsGroupAverage').textContent(), '1,3');
        await openDetails();
        await reviewsHidden();
        assert.match(await details.textContent(), /Bewertungen werden sichtbar, sobald du selbst bewertet hast/);
        await geometry(page, `unfinished reviews ${width}`);
        await screenshot(page, `${width}-reviews-before-own-submission`);
        await changeMember(page, 'm4');
        await reviewsHidden();
        await openDetails();
        assert.match(await details.textContent(), /Du nimmst an dieser Fressung nicht teil/);
        assert.equal(await page.locator('[data-action="rate"][data-id="running"]').count(), 0);
        await changeMember(page, 'm1');
        await openDetails();
        await submittedReviewsVisible();
        assert.equal(await page.evaluate(() => window.__fixture.db.meals.find(meal => meal.id === 'running').status), 'running');
        await screenshot(page, `${width}-reviews-after-own-submission`);
        await navigate(page, 'history');
        assert.equal(await page.locator('#history [data-id="running"]').count(), 0);
        await changeMember(page, 'm2');
        await submittedReviewsVisible();
        await page.goBack();
        await page.locator('#details.active').waitFor();
        await submittedReviewsVisible();
        await changeMember(page, 'm3');
        await reviewsHidden();
        await page.locator('[data-action="rate"][data-id="running"]').click();
        for (const [index, category] of categories.entries()) {
          const row = page.locator(`[data-rating="${category}"]`);
          await row.locator('[tabindex="0"]').focus();
          await page.keyboard.press('Home');
          for (let step = 0; step < [0, 1, 10, 5][index]; step += 1) await page.keyboard.press('ArrowRight');
        }
        await page.fill('#ratingComment', finalComment);
        await page.click('#saveRating');
        await page.locator('#history [data-action="details"][data-id="running"]').waitFor({state: 'attached'});
        assert.equal(await page.evaluate(() => window.__fixture.db.meals.find(meal => meal.id === 'running').status), 'completed');
        await navigate(page, 'history');
        await openDetails();
        assert.equal(await details.locator('.history-result-person').count(), 3);
        assert.equal(await details.locator('.history-result-category').count(), 12);
        assert.equal(await details.locator('.creator-badge').count(), 1);
        for (const comment of [creatorComment, participantComment, finalComment]) {
          assert.ok((await details.textContent()).includes(comment));
        }
        assert.match(await details.textContent(), /Restaurant-Ø \(Essen x3 gewichtet\): 2,2/);
        assert.equal(await details.locator('.rating-summary').count(), 1);
        await geometry(page, `completed reviews ${width}`);
        await screenshot(page, `${width}-reviews-after-completion`);
        await changeMember(page, 'm4');
        await navigate(page, 'history');
        await openDetails();
        assert.equal(await details.locator('.history-result-person').count(), 3, 'completed reviews visible to the group');
      } finally { await context.close(); }
    });
  }

  await check('completed-only statistics, tied ranks, no external score and history/navigation', async () => {
    const {page, context} = await open();
    try {
      assert.equal(await page.locator('#statsGroupAverage').textContent(), '1,3');
      assert.equal(await page.locator('#statsPersonalRank').textContent(), '1.');
      assert.deepEqual(await page.locator('.rank-num').allTextContents(), ['1', '1']);
      assert.deepEqual((await page.locator('#topMeals [data-action="details"]').evaluateAll(buttons => buttons.map(button => button.dataset.id))).sort(), ['completed', 'tied'], 'meals without a score are not ranked');
      assert.match(await page.locator('.unranked').textContent(), /Noch ohne bewertete Empfehlung/);
      await navigate(page, 'stats');
      assert.equal(await page.locator('#statsMeals').textContent(), '3');
      assert.deepEqual(await page.locator('.stats-category-value').allTextContents(), ['0,0', '0,5', '5,0', '2,5']);
      await navigate(page, 'history');
      assert.equal(await page.locator('.history-card').count(), 3);
      await page.locator('#history [data-action="details"][data-id="solo"]').click();
      assert.match(await page.locator('.detail-reviews').textContent(), /keine Bewertung von einem anderen/);
      await page.goBack();
      await page.locator('#history.active').waitFor();
      await page.goBack();
      await page.locator('#stats.active').waitFor();
    } finally { await context.close(); }
  });

  await check('shared-PIN duplicate auth-event/member load race and gate controls', async () => {
    const {page, context} = await open({member: null, options: {signedOut: true, membersDelay: 200}});
    try {
      await page.fill('#groupPin', 'fixture-only-not-a-real-pin');
      await page.locator('#groupPin').press('Enter');
      await page.locator('#memberScreen:not([hidden])').waitFor();
      assert.equal(await page.locator('#memberSelect option').count(), 12);
      assert.equal(await page.evaluate(() => window.__fixture.calls.filter(call => call.table === 'members').length), 1);
      await page.selectOption('#memberSelect', 'm1');
      await page.click('#chooseMember');
      await page.locator('body.is-authenticated').waitFor();
      await page.locator('.account-menu summary').click();
      await page.locator('[data-account-action="change"]:visible').click();
      await page.click('#cancelMemberChange');
      await page.locator('body.is-authenticated').waitFor();
      assert.equal(await page.evaluate(() => document.activeElement.tagName), 'SUMMARY');
    } finally { await context.close(); }
  });

  await check('meal-weighted means rather than participant-weighted means', async () => {
    const db = data();
    db.meals = [makeMeal('a', 'completed'), makeMeal('b', 'completed'), makeMeal('c', 'completed', 'm2')];
    db.ratings = [makeReview('a', 'm2', [5, 5, 5, 5]),
      ...['m2', 'm3', 'm4'].map(id => makeReview('b', id, [1, 1, 1, 1])),
      makeReview('c', 'm1', [4, 4, 4, 4]), makeReview('b', 'm1', [5, 5, 5, 5])];
    const {page, context} = await open({db});
    try {
      assert.equal(await page.locator('#statsGroupAverage').textContent(), '3,3');
      assert.match(await page.locator('#statsPersonalAverage').textContent(), /im Schnitt 3,0/);
      assert.deepEqual(await page.locator('.rank-num').allTextContents(), ['1', '2']);
      await navigate(page, 'stats');
      assert.deepEqual(await page.locator('.stats-category-value').allTextContents(), Array(4).fill('2,4'));
    } finally { await context.close(); }
  });

  await check('food has triple weight in combined scores and is labeled ×3', async () => {
    const db = data();
    db.meals = [makeMeal('food-favorite', 'completed'), makeMeal('balanced', 'completed', 'm2', 'Balanced'),
      makeMeal('running', 'running', 'm2')];
    db.ratings = [makeReview('food-favorite', 'm2', [5, 1, 1, 1]),
      makeReview('balanced', 'm3', [2, 2, 2, 2])];
    const {page, context} = await open({db});
    try {
      assert.equal(await page.locator('#statsGroupAverage').textContent(), '2,5');
      assert.deepEqual((await page.locator('.rank-score').allTextContents()).slice(0, 2), ['3,0', '2,0']);
      await navigate(page, 'stats');
      assert.deepEqual(await page.locator('#topMeals [data-action="details"]').evaluateAll(buttons => buttons.map(button => button.dataset.id)), ['food-favorite', 'balanced'], 'best meals come first');
      await page.locator('#topMeals [data-action="details"][data-id="food-favorite"]').click();
      assert.match(await page.locator('.detail-reviews').textContent(), /Restaurant-Ø \(Essen x3 gewichtet\): 3,0 ★/);
      assert.equal(await page.locator('.history-result-category').first().locator('small').textContent(), 'Essen ×3');
      await navigate(page, 'stats');
      assert.equal(await page.locator('.stats-category-label').first().textContent(), 'Essen zählt ×3');
      await navigate(page, 'dashboard');
      await page.locator('[data-action="rate"][data-id="running"]').click();
      assert.equal(await page.locator('#label-food').textContent(), 'Essen zählt ×3');
    } finally { await context.close(); }
  });

  await check('member creation, duplicate name rejection and auth loading indication', async () => {
    const {page, context} = await open({member: null, options: {signedOut: true, membersDelay: 300}});
    try {
      await page.fill('#groupPin', 'fixture-only');
      await page.click('#loginButton');
      await page.locator('#authMessage.status-message').waitFor();
      assert.equal(await page.locator('#authMessage').getAttribute('role'), 'status');
      await page.locator('#memberScreen:not([hidden])').waitFor();
      await page.fill('#newMemberName', ' BEA ');
      await page.click('#createMember');
      assert.match(await page.locator('#memberMessage').textContent(), /bereits verwendet/);
      await page.fill('#newMemberName', 'Neue Fixture-Person');
      await page.locator('#newMemberName').press('Enter');
      await page.locator('body.is-authenticated').waitFor();
      assert.match(await page.locator('.profile-info').first().textContent(), /Neue Fixture-Person/, 'the new member is selected');
      const insert = await page.evaluate(() => window.__fixture.calls.find(call => call.table === 'members' && call.operation === 'insert'));
      assert.deepEqual(insert.value, {display_name: 'Neue Fixture-Person', is_active: true});
    } finally { await context.close(); }
    const empty = data();
    empty.members = []; empty.meals = []; empty.meal_participants = []; empty.ratings = [];
    const first = await open({member: null, db: empty});
    try {
      assert.ok(await first.page.locator('#memberChoiceWrap').isHidden());
      await first.page.fill('#newMemberName', 'Erste Fixture-Person');
      await first.page.click('#createMember');
      await first.page.locator('body.is-authenticated').waitFor();
      assert.equal(await first.page.locator('#statsMeals').textContent(), '0');
    } finally { await first.context.close(); }
  });

  await check('desktop account cancellation returns focus and icon boxes are centered', async () => {
    const {page, context} = await open({width: 1440});
    try {
      await page.locator('.sidebar [data-account-action="change"]').click();
      await page.click('#cancelMemberChange');
      assert.equal(await page.evaluate(() => document.activeElement.dataset.accountAction), 'change');
      await page.click('#nextMeal [data-action="rotation-submit"]');
      const iconErrors = await page.evaluate(() => [...document.querySelectorAll('dialog[open] button .icon')].filter(icon => {
        const button = icon.closest('button');
        const a = button.getBoundingClientRect();
        const b = icon.getBoundingClientRect();
        if (button.classList.contains('close')) return Math.abs(a.x + a.width / 2 - b.x - b.width / 2) > 1;
        return Math.abs(a.y + a.height / 2 - b.y - b.height / 2) > 1;
      }).length);
      assert.equal(iconErrors, 0);
    } finally { await context.close(); }
  });

  await check('empty start selection and persistent start/rating failure without false success', async () => {
    const {page, context} = await open();
    try {
      await page.locator('[data-action="start"][data-id="waiting"]').click();
      await page.locator('#memberPicker input[value="m1"]').uncheck();
      await page.click('#confirmStart');
      assert.match(await page.locator('#startModal .modal-message').textContent(), /mindestens eine/);
      await page.locator('#memberPicker input[value="m1"]').check();
      await page.evaluate(() => { window.__fixture.errors.start_meal = 'Start fixture offline'; });
      await page.click('#confirmStart');
      await page.locator('#confirmStart:not([disabled])').waitFor();
      assert.match(await page.locator('#startModal .modal-message').textContent(), /Start fixture offline/);
      await closeDialog(page);
      await page.locator('[data-action="rate"][data-id="running"]').click();
      assert.ok(await page.locator('#saveRating').isDisabled(), 'no rating without all four categories');
      assert.equal(await page.locator('#saveRating').textContent(), 'Noch 4 Kategorien bewerten');
      await rateAll(page, 0.5);
      await page.fill('#ratingComment', '   ');
      await page.click('#saveRating');
      assert.match(await page.locator('#ratingModal .modal-message').textContent(), /Kommentar/, 'a rating needs a comment');
      await page.fill('#ratingComment', 'Fixture-Kommentar');
      await page.evaluate(() => { window.__fixture.errors.submit_meal_rating = 'Rating fixture offline'; });
      await page.click('#saveRating');
      await page.locator('#saveRating:not([disabled])').waitFor();
      assert.match(await page.locator('#ratingModal .modal-message').textContent(), /Rating fixture offline/);
      assert.equal(await page.evaluate(() => window.__fixture.db.ratings.filter(review => review.meal_id === 'running').length), 0);
    } finally { await context.close(); }
  });

  await check('persistent login, data and save errors; empty/loading states', async () => {
    const login = await open({options: {signedOut: true, loginError: true}});
    try {
      await login.page.fill('#groupPin', 'fixture-only');
      await login.page.click('#loginButton');
      await login.page.locator('#authMessage:not([hidden])').waitFor();
      assert.match(await login.page.locator('#authMessage').textContent(), /nicht korrekt/);
    } finally { await login.context.close(); }
    const empty = data();
    empty.meals = []; empty.ratings = []; empty.meal_participants = [];
    const {page, context} = await open({db: empty});
    try {
      assert.ok(await page.locator('#pendingWrap').isHidden(), 'without open meals the Fressung tab shows only the rotation');
      assert.ok(await page.locator('#rotationWrap').isVisible());
      await page.click('#nextMeal [data-action="rotation-submit"]');
      await page.fill('#restaurant', 'Fehler-Fixture');
      await page.fill('#mealPlace', 'Berlin');
      await page.fill('#note', 'Fixture-Notiz');
      await page.evaluate(() => { window.__fixture.errors.saved_restaurants = 'Fixture offline'; });
      await page.click('#saveCreate');
      await page.locator('.modal-message:not([hidden])').waitFor();
      assert.match(await page.locator('#createModal .modal-message').textContent(), /Fixture offline/);
      await page.waitForTimeout(4000);
      assert.ok(await page.locator('#createModal .modal-message').isVisible());
      assert.ok(await page.locator('#saveCreate').isEnabled());
      await screenshot(page, '390-create-persistent-error');
      await closeDialog(page);
      await page.locator('.account-menu summary').click();
      await page.locator('[data-account-action="change"]:visible').click();
      await page.click('#chooseMember');
      await page.locator('#memberMessage:not([hidden])').waitFor();
      assert.match(await page.locator('#memberMessage').textContent(), /Fixture offline/);
    } finally { await context.close(); }
  });

  await check('Restaurant finder uses OSM with live Photon suggestions and manual Nominatim search', async () => {
    const {page, context, searches, photonRequests} = await open();
    try {
      await page.click('#nextMeal [data-action="rotation-submit"]');
      assert.equal(await page.locator('#osmMapFrame').isVisible(), true);
      assert.equal(await page.locator('[data-map-provider]').count(), 0);
      await page.fill('#restaurantSearchQuery', 'Lokale Suche');
      await page.waitForTimeout(100);
      assert.equal(searches.length, 0);
      assert.equal(photonRequests.length, 0);
      await page.locator('.photon-result').first().waitFor();
      assert.equal(searches.length, 0);
      assert.equal(photonRequests.length, 1);
      assert.equal(new URL(photonRequests[0].url).searchParams.get('q'), 'Lokale Suche');
      assert.equal(new URL(photonRequests[0].url).searchParams.getAll('osm_tag').length, 6);
      assert.equal(await page.locator('.photon-result').count(), 2);
      await page.locator('.photon-result').first().click();
      assert.equal(await page.locator('#restaurant').inputValue(), 'Photon Restaurant 1');
      assert.equal(await page.locator('#mealPlace').inputValue(), 'Photon Straße 1, 10115 Berlin, Deutschland');
      assert.match(await page.locator('#mapsUrl').inputValue(), /openstreetmap\.org/);
      assert.equal(new URL(await page.locator('#osmMapFrame').getAttribute('src')).searchParams.get('marker'), '52.500000,13.400000');
      await page.fill('#restaurant', 'Manuell bearbeitet');
      assert.equal(await page.locator('#restaurant').inputValue(), 'Manuell bearbeitet');
      await page.fill('#restaurantSearchQuery', '  LOKALE   SUCHE  ');
      await page.click('#restaurantSearchButton');
      await page.locator('.osm-result').first().waitFor();
      assert.equal(searches.length, 1);
      assert.equal(await page.locator('.photon-result').count(), 0);
      assert.equal(new URL(searches[0].url).searchParams.get('limit'), '5');
      await page.fill('#restaurantSearchQuery', 'Zweite lokale Suche');
      await page.click('#restaurantSearchButton');
      await page.locator('.osm-result').first().waitFor();
      assert.equal(searches.length, 2);
      assert.ok(searches[1].at - searches[0].at >= 950);
      const cache = await page.evaluate(() => JSON.parse(localStorage.getItem('connoisseure.nominatim-search-cache')));
      assert.equal(cache.length, 2);
      assert.ok(cache[0][1].expiresAt - Date.now() > 23 * 60 * 60 * 1000);
      await screenshot(page, '390-create-osm-results');
    } finally { await context.close(); }
  });

  await check('OSM cache expiration/max20 and 60s cooldown for 429/503', async () => {
    const key = 'connoisseure.nominatim-search-cache';
    const cache = Array.from({length: 21}, (_, index) => [`query ${index}`, {results: [], expiresAt: Date.now() + 86400000}]);
    cache.push(['expired query', {results: [{display_name: 'Expired'}], expiresAt: Date.now() - 1}]);
    const first = await open({storage: {[key]: JSON.stringify(cache)}});
    try {
      await first.page.click('#nextMeal [data-action="rotation-submit"]');
      await first.page.fill('#restaurantSearchQuery', 'Expired query');
      await first.page.click('#restaurantSearchButton');
      await first.page.locator('.osm-result').first().waitFor();
      assert.equal(first.searches.length, 1);
      assert.equal(await first.page.evaluate(key => JSON.parse(localStorage.getItem(key)).length, key), 20);
    } finally { await first.context.close(); }
    for (const status of [429, 503]) {
      const {page, context, searches} = await open();
      try {
        await page.click('#nextMeal [data-action="rotation-submit"]');
        await page.fill('#restaurantSearchQuery', `Fixture ${status}`);
        await page.click('#restaurantSearchButton');
        await page.locator('#restaurantSearchButton:not([disabled])').waitFor();
        assert.match(await page.locator('#restaurantSearchStatus').textContent(), /mindestens eine Minute/);
        const until = await page.evaluate(() => Number(localStorage.getItem('connoisseure.nominatim-cooldown-until')));
        assert.ok(until - Date.now() > 59000);
        await page.fill('#restaurantSearchQuery', 'Weitere Anfrage');
        await page.click('#restaurantSearchButton');
        assert.equal(searches.length, 1);
        assert.match(await page.locator('#restaurantSearchStatus').textContent(), /warte eine Minute/);
      } finally { await context.close(); }
    }
  });

  await check('meal INSERT policy preserves group/status/timestamp checks for neutral and personal meals', async () => {
    const migration = await fs.readFile(path.join(root, 'supabase', 'migrations', '20261022091222_neutral_meals_and_saved_restaurants.sql'), 'utf8');
    const policy = migration.split('CREATE POLICY meals_create_waiting_group_account')[1]
      .split('CREATE POLICY saved_restaurants_group_access')[0];
    assert.match(policy, /private\.is_group_account\(\)/);
    assert.match(policy, /status\s*=\s*'waiting'/i);
    assert.match(policy, /started_at\s+IS\s+NULL/i);
    assert.match(policy, /completed_at\s+IS\s+NULL/i);
    assert.match(policy, /\(is_neutral\s+AND\s+creator_member_id\s+IS\s+NULL\)/i);
    assert.match(policy, /NOT\s+is_neutral\s+AND\s+creator_member_id\s+IS\s+NOT\s+NULL[\s\S]*?WHERE\s+id\s*=\s*creator_member_id\s+AND\s+is_active/i);
  });

  await check('pull-to-refresh only in home-screen mode, needs a full pull and reloads data', async () => {
    const pull = (page, distance) => page.evaluate(distance => {
      const target = document.querySelector('#dashboardTitle');
      const touch = y => new Touch({identifier: 1, target, clientX: 150, clientY: y});
      const fire = (type, y) => target.dispatchEvent(new TouchEvent(type, {bubbles: true, cancelable: true,
        touches: type === 'touchend' ? [] : [touch(y)], changedTouches: [touch(y)]}));
      fire('touchstart', 100);
      for (let step = 1; step <= 10; step += 1) fire('touchmove', 100 + distance * step / 10);
      const armed = document.querySelector('.pull-refresh')?.classList.contains('armed') ?? null;
      fire('touchend', 100 + distance);
      return armed;
    }, distance);
    const browserMode = await open();
    try {
      assert.equal(await browserMode.page.locator('.pull-refresh').count(), 0, 'normal browser keeps native behaviour');
    } finally { await browserMode.context.close(); }
    const {page, context} = await open({standalone: true});
    try {
      await page.locator('.pull-refresh').waitFor({state: 'attached'});
      const requests = [];
      page.on('request', request => requests.push(request.url()));
      await page.evaluate(() => window.scrollTo(0, 0));
      assert.equal(await pull(page, 60), false, 'short pull must not arm');
      await page.waitForTimeout(300);
      assert.ok(!requests.some(url => url.endsWith('/Connoisseure/')), 'short pull must not refresh');
      assert.ok(await page.locator('#toast').isHidden());
      assert.equal(await pull(page, 220), true);
      await page.locator('#toastMessage', {hasText: 'Aktualisiert.'}).waitFor();
      assert.ok(requests.some(url => url.endsWith('/Connoisseure/')), 'version check fetches index.html');
      assert.ok(await page.locator('body.is-authenticated').count());
      await page.evaluate(() => window.scrollTo(0, 400));
      await page.evaluate(() => { document.getElementById('toast').hidden = true; });
      assert.equal(await pull(page, 220), false, 'no pull when page is scrolled');
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('activity items open the meal, details back button and deep links, subtle short toast', async () => {
    const {page, context} = await open();
    try {
      await navigate(page, 'history');
      const item = page.locator('#activityList [data-action="open-meal"][data-id="completed"]').first();
      await item.click();
      await page.locator('#details.active').waitFor();
      assert.match(await page.locator('#detailsTitle').textContent(), new RegExp(longRestaurant.slice(0, 20)));
      assert.equal(await page.locator('.bottom-nav [data-view="history"]').getAttribute('aria-current'), 'page', 'completed meals belong to the history');
      assert.ok(page.url().endsWith('#details/completed'));
      assert.equal(await page.locator('#detailBackLabel').textContent(), 'Historie');
      await page.click('#detailBack');
      await page.locator('#history.active').waitFor();
      assert.ok(await page.locator('.bottom-nav [data-view="dashboard"] .nav-badge').count(), 'dashboard shows open to-dos');
      await page.goto(page.url().replace(/#.*$/, '#details/running'));
      await page.locator('#details.active').waitFor();
      assert.match(await page.locator('#detailsTitle').textContent(), new RegExp(longRestaurant.slice(0, 20)));
      assert.equal(await page.locator('.bottom-nav [data-view="dashboard"]').getAttribute('aria-current'), 'page');
      await page.click('#detailBack');
      await page.locator('#dashboard.active').waitFor();
    } finally { await context.close(); }
    const standalone = await open({standalone: true});
    try {
      const {page} = standalone;
      await page.locator('.pull-refresh').waitFor({state: 'attached'});
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.evaluate(() => {
        const target = document.querySelector('#dashboardTitle');
        const touch = y => new Touch({identifier: 1, target, clientX: 150, clientY: y});
        const fire = (type, y) => target.dispatchEvent(new TouchEvent(type, {bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [touch(y)], changedTouches: [touch(y)]}));
        fire('touchstart', 100);
        for (let step = 1; step <= 10; step += 1) fire('touchmove', 100 + 22 * step);
        fire('touchend', 320);
      });
      await page.locator('#toastMessage', {hasText: 'Aktualisiert.'}).waitFor();
      assert.ok(await page.locator('#dismissToast').isHidden(), 'success toast has no close button');
      await page.locator('#toast').waitFor({state: 'hidden', timeout: 2500});
    } finally { await standalone.context.close(); }
  });

  await check('whole cards open the meal when tapped outside the title', async () => {
    const {page, context} = await open();
    try {
      const expectDetails = async (id, view) => {
        await page.locator('#details.active').waitFor();
        assert.ok(page.url().endsWith(`#details/${id}`), `${page.url()} should show ${id}`);
        await page.click('#detailBack');
        await page.locator(`#${view}.active`).waitFor();
      };
      await page.locator('#pendingList [data-card-action][data-id="running"] .pending-note').tap();
      await expectDetails('running', 'dashboard');
      await navigate(page, 'stats');
      await page.locator('#topMeals [data-card-action][data-id="completed"] .meta').click();
      await expectDetails('completed', 'stats');
      await navigate(page, 'history');
      const card = page.locator('#history [data-card-action][data-id="tied"]');
      await card.scrollIntoViewIfNeeded();
      const box = await card.boundingBox();
      await page.touchscreen.tap(box.x + box.width - 12, box.y + box.height - 10);
      await expectDetails('tied', 'history');
      await navigate(page, 'dashboard');
      await page.locator('#pendingList [data-card-action][data-id="running"] [data-action="rate"]').click();
      await page.locator('#ratingModal[open]').waitFor();
      assert.ok(await page.locator('#dashboard.active').count(), 'buttons inside a card keep their own action');
      await closeDialog(page);
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('push notifications: opt in per event, test, switch off, open from notification', async () => {
    const {page, context} = await open();
    try {
      // Push-Dienst des Browsers simulieren (Headless-Chromium hat keinen).
      await page.evaluate(async () => {
        const registration = await navigator.serviceWorker.ready;
        let subscription = null;
        const fake = {
          endpoint: 'https://push.example/device-1',
          toJSON: () => ({endpoint: fake.endpoint, keys: {p256dh: 'p256', auth: 'auth'}}),
          unsubscribe: async () => { subscription = null; return true; }
        };
        Object.defineProperty(registration, 'pushManager', {configurable: true, value: {
          getSubscription: async () => subscription,
          subscribe: async options => { window.__subscribeKeyLength = options.applicationServerKey.length; subscription = fake; return fake; }
        }});
        Object.defineProperty(Notification, 'permission', {configurable: true, get: () => window.__permission || 'default'});
        Notification.requestPermission = async () => { window.__permission = 'granted'; return 'granted'; };
      });
      const sw = await fs.readFile(path.join(root, 'sw.js'), 'utf8');
      assert.ok(!/addEventListener\(['"]fetch/.test(sw), 'service worker must not intercept fetches (update check relies on the network)');
      const manifest = JSON.parse(await fs.readFile(path.join(root, 'manifest.webmanifest'), 'utf8'));
      assert.equal(manifest.display, 'standalone');
      for (const iconEntry of manifest.icons) await fs.access(path.join(root, iconEntry.src));

      const openNotify = async () => {
        await page.click('.account-menu summary');
        await page.click('.mobile-header [data-account-action="notifications"]');
        await page.locator('#notifyModal[open]').waitFor();
      };
      await openNotify();
      assert.match(await page.textContent('#notifyStatus'), /Aus/);
      assert.equal(await page.locator('#notifyEvents input:checked').count(), 4);
      await screenshot(page, 'push-settings-off');
      await page.locator('#notifyEvents input[value="meal_completed"]').uncheck();
      await page.click('#notifySave');
      await page.locator('#notifyModal').waitFor({state: 'hidden'});
      assert.equal(await page.textContent('#toastMessage'), 'Benachrichtigungen sind an.');
      assert.equal(await page.evaluate(() => window.__subscribeKeyLength), 65);
      const save = await page.evaluate(() => window.__fixture.calls.find(call => call.rpc === 'save_push_subscription'));
      assert.deepEqual(save.args.p_events, ['meal_created', 'rotation', 'rating_needed']);
      assert.equal(save.args.p_member_id, 'm1');
      assert.equal(save.args.p_endpoint, 'https://push.example/device-1');

      await openNotify();
      assert.match(await page.textContent('#notifyStatus'), /An auf diesem Gerät/);
      assert.equal(await page.locator('#notifyEvents input[value="meal_completed"]:checked').count(), 0);
      assert.equal(await page.textContent('#notifySave'), 'Speichern');
      await screenshot(page, 'push-settings-on');
      await page.click('#notifyTest');
      await page.locator('#notifyModal').waitFor({state: 'hidden'});
      assert.ok(await page.evaluate(() => window.__fixture.calls.some(call => call.rpc === 'send_push_test' && call.args.p_endpoint === 'https://push.example/device-1')));

      await openNotify();
      await page.click('#notifyDisable');
      await page.locator('#notifyModal').waitFor({state: 'hidden'});
      assert.ok(await page.evaluate(() => window.__fixture.calls.some(call => call.rpc === 'delete_push_subscription')));
      await openNotify();
      assert.match(await page.textContent('#notifyStatus'), /Aus/);
      await closeDialog(page);

      // Tipp auf eine Benachrichtigung, während die App offen ist.
      await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', {data: {type: 'open-url', url: `${location.origin}${location.pathname}#details/completed`}})));
      await page.locator('#details.active').waitFor();
      assert.ok(page.url().endsWith('#details/completed'));
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  for (const width of [390, 1440]) {
    await check(`map shows visited restaurants as score-colored pins and opens the meal at ${width}px`, async () => {
      const db = data();
      const byId = id => db.meals.find(meal => meal.id === id);
      byId('completed').maps_url = 'https://www.openstreetmap.org/?mlat=52.52&mlon=13.405#map=18/52.52/13.405';
      byId('tied').maps_url = 'https://www.google.com/maps/place/Andere/@52.531,13.39,17z';
      byId('solo').place = 'Kastanienallee 1, Berlin';
      db.meals.push({...makeMeal('revisit', 'completed', 'm2', longRestaurant), maps_url: byId('completed').maps_url, completed_at: '2026-11-20T18:00:00Z'});
      db.ratings.push(makeReview('revisit', 'm1', [5, 5, 4.5, 5]));
      const {page, context, searches, leafletRequests, tileRequests} = await open({width, db});
      try {
        await navigate(page, 'history');
        await page.locator('#history .view-tabs [data-view-link="map"]').click();
        await page.locator('#map.active').waitFor();
        assert.equal(await page.evaluate(() => location.hash), '#map');
        assert.equal(await page.locator('[data-view="history"][aria-current="page"]:visible').count(), 1, 'map belongs to the history tab');
        assert.equal(await page.locator('#map .view-tabs [data-view-link="map"]').getAttribute('aria-current'), 'page');
        await page.locator('.map-pin').nth(2).waitFor();
        await page.waitForFunction(() => !document.querySelector('#mapStatus').textContent.includes('Suche'));
        assert.equal(await page.locator('.map-pin').count(), 3, 'two visits at one place share a pin, the rest get one each');
        assert.ok(leafletRequests.some(entry => entry.endsWith('leaflet.js')) && tileRequests.length > 0);
        assert.equal(searches.length, 1, 'only the meal without map link is geocoded');
        assert.ok(new URL(searches[0].url).searchParams.get('q').startsWith('Nur der Ersteller, Kastanienallee 1'));
        assert.equal(await page.locator('.map-pin-count').textContent(), '2×');
        assert.equal(await page.locator('.map-pin.is-none').count(), 1, 'meal without external rating is grey');
        assert.equal(await page.locator('.map-pin.is-ok').count(), 1, 'shared pin averages both visits (1,3 and 4,9)');
        assert.equal(await page.locator('#mapMissing').isHidden(), true);
        assert.match(await page.locator('#mapStatus').textContent(), /4 Fressungen auf der Karte/);
        const stored = await page.evaluate(() => window.__fixture.db.meals.filter(meal => meal.latitude != null).map(meal => meal.id).sort());
        assert.deepEqual(stored, ['completed', 'revisit', 'solo', 'tied'], 'found locations are written back');
        await geometry(page, `map ${width}`);
        await screenshot(page, `${width}-map`);
        await page.locator('.map-pin-wrap:has(.map-pin-count)').click();
        await page.locator('.map-popup-visit').nth(1).waitFor();
        await page.waitForTimeout(400);
        const popupBox = await page.locator('.leaflet-popup-content-wrapper').boundingBox();
        const mapBox = await page.locator('#restaurantMap').boundingBox();
        assert.ok(popupBox.x >= mapBox.x && popupBox.x + popupBox.width <= mapBox.x + mapBox.width + 1 && popupBox.y >= mapBox.y, 'popup stays inside the map');
        assert.equal(await page.locator('.map-popup-visit').count(), 2);
        await screenshot(page, `${width}-map-popup`);
        await page.locator('.map-popup-visit[data-meal-id="revisit"]').click();
        await page.locator('#details.active').waitFor();
        assert.equal(await page.locator('#detailBackLabel').textContent(), 'Karte');
        await page.click('#detailBack');
        await page.locator('#map.active').waitFor();
        await page.locator('#map .view-tabs [data-view-link="history"]').click();
        await page.locator('#history.active').waitFor();
      } finally { await context.close(); }
    });
  }

  await check('map works before the location migration, caches geocoding locally and lists meals without location', async () => {
    const db = data();
    db.meals.find(meal => meal.id === 'completed').maps_url = 'https://www.openstreetmap.org/?mlat=52.52&mlon=13.405';
    db.meals.find(meal => meal.id === 'tied').place = 'Nirgendwo 429';
    const {page, context, searches} = await open({db, options: {noLocationColumns: true}});
    try {
      await page.evaluate(() => history.replaceState(null, '', '#map'));
      await page.reload();
      await page.locator('body.is-authenticated').waitFor();
      await page.locator('#map.active').waitFor();
      await page.locator('#mapMissing:not([hidden])').waitFor();
      assert.equal(await page.locator('.map-pin').count(), 1);
      assert.equal(searches.length, 1, 'rate limit stops further geocoding');
      assert.equal(await page.locator('#mapMissingList .meal').count(), 2);
      assert.equal(await page.evaluate(() => window.__fixture.calls.filter(call => call.rpc === 'set_meal_location').length), 0);
      await page.locator('#mapMissingList [data-action="details"][data-id="solo"]').click();
      await page.locator('#details.active').waitFor();
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('push notifications explain the home-screen requirement in iPhone Safari', async () => {
    const {page, context} = await open();
    try {
      // Safari-Tab auf dem iPhone: kein PushManager, nicht im Home-Bildschirm-Modus.
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'userAgent', {configurable: true, value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'});
        delete window.PushManager;
      });
      await page.click('.account-menu summary');
      await page.click('.mobile-header [data-account-action="notifications"]');
      await page.locator('#notifyModal[open]').waitFor();
      assert.match(await page.textContent('#notifyStatus'), /Home-Bildschirm/);
      assert.ok(await page.locator('#notifySave').isHidden());
      assert.ok(await page.locator('#notifyEvents').isHidden());
      await closeDialog(page);
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('map geocoding result is cached per meal and not requested again', async () => {
    const {page, context, searches} = await open({storage: {'connoisseure.meal-locations': JSON.stringify({solo: {lat: 52.5, lon: 13.4}, tied: {missedAt: Date.now()}})}});
    try {
      await navigate(page, 'history');
      await page.locator('#history [data-view-link="map"]').click();
      await page.locator('.map-pin').first().waitFor();
      await page.waitForTimeout(300);
      assert.equal(await page.locator('.map-pin').count(), 1, 'cached location becomes a pin');
      assert.equal(searches.length, 1, 'only the meal never searched before is geocoded');
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('connoisseure.meal-locations')).completed.lat), 52.5);
    } finally { await context.close(); }
  });

  // ---- Rotation: verdeckte Vorschläge, Live-Ziehung, Ausnahmen ----
  const rotationData = ({status = 'collecting', submitted = ['m2', 'm3', 'm4', 'm5', 'm6'], drawn = null} = {}) => {
    const db = data();
    const names = ['Cerell', 'Tom', 'Lucas', 'Peer', 'Rune', 'Sophie', 'Daniel'];
    db.members = names.map((display_name, index) => ({id: `m${index + 1}`, display_name, is_active: true, can_draw: display_name === 'Cerell', created_at: '2026-10-01T12:00:00Z'}));
    db.meals = [makeMeal('completed', 'completed', 'm1', 'Mamas Küche')];
    db.meal_participants = [{meal_id: 'completed', member_id: 'm1'}, {meal_id: 'completed', member_id: 'm2'}];
    db.ratings = [makeReview('completed', 'm2', [4, 4, 4, 4], 'Gut')];
    db.rotations = [{id: 'rot-1', number: 1, status, paused: false, next_draw_on: null}];
    db.rotation_entries = submitted.map(id => ({
      id: `entry-${id}`, rotation_id: 'rot-1', member_id: id, restaurant_name: `Geheimtipp von ${names[Number(id.slice(1)) - 1]}`,
      place: 'Berlin', maps_url: null, note: 'Unbedingt hin', state: 'pot', away: false, meal_id: null, drawn_at: null, submitted_at: '2026-12-10T12:00:00Z'
    }));
    if (drawn) {
      const entry = db.rotation_entries.find(item => item.member_id === drawn);
      Object.assign(entry, {state: 'drawn', meal_id: `meal-${drawn}`, drawn_at: '2026-12-10T12:00:00Z'});
      db.meals.unshift({...makeMeal(`meal-${drawn}`, 'waiting', drawn, entry.restaurant_name), note: entry.note});
    }
    return db;
  };

  for (const width of [390, 1440]) {
    await check(`rotation: proposals stay hidden until everyone submitted, then the rotation starts at ${width}px`, async () => {
      const {page, context} = await open({width, db: rotationData()});
      try {
        const content = page.locator('#dashboard');
        await content.locator('[data-action="rotation-submit"]').first().waitFor();
        const people = page.locator('#nextMeal .hero-people-text');
        assert.match(await people.innerText(), /5 von 7 sind drin/);
        assert.doesNotMatch(await content.innerText(), /Geheimtipp/, 'other proposals stay hidden (4b)');
        assert.equal(await page.locator('.bottom-nav [data-view="dashboard"] .nav-badge, .sidebar [data-view="dashboard"] .nav-badge').first().innerText(), '1');
        await geometry(page, `rotation collecting ${width}`);
        await rotationShot(page, `rotation-collecting-${width}`);
        await content.locator('[data-action="rotation-submit"]').first().click();
        await page.locator('#createModal[open]').waitFor();
        assert.equal(await page.locator('#createTitle').innerText(), 'Vorschlag für die Rotation');
        assert.equal(await page.locator('#saveCreate').innerText(), 'Vorschlag abgeben');
        await page.fill('#restaurant', 'mamas  küche');
        await page.fill('#mealPlace', 'Berlin');
        await page.fill('#note', 'Nochmal hin');
        await page.click('#saveCreate');
        await page.locator('#createModal .modal-message', {hasText: 'Dort wart ihr schon'}).waitFor();
        await page.fill('#restaurant', 'Geheimtipp von Tom');
        await page.click('#saveCreate');
        await page.locator('#createModal .modal-message', {hasText: 'schon jemand vorgeschlagen'}).waitFor();
        await page.fill('#restaurant', 'Ramen Jun');
        await page.emulateMedia({reducedMotion: 'no-preference'});
        await page.click('#saveCreate');
        await page.locator('#createModal[data-toss="kauen"] .pot-toss-mampf').waitFor();
        assert.equal(await page.locator('#potTossPott svg.pott').getAttribute('aria-label'), 'Pott, das Topf-Maskottchen, kaut');
        await page.locator('#createModal[data-toss="satt"] .pot-toss-bubble').waitFor();
        await page.locator('#createModal').waitFor({state: 'hidden'});
        await page.emulateMedia({reducedMotion: 'reduce'});
        assert.equal(await page.locator('#createModal').getAttribute('data-toss'), null, 'the toss cleans up after itself');
        await content.locator('.rotation-own', {hasText: 'Ramen Jun'}).waitFor();
        assert.match(await people.innerText(), /6 von 7 sind drin/);
        assert.equal(await page.locator('.nav-badge').count(), 0, 'nothing left to do');
        await rotationShot(page, `rotation-own-proposal-${width}`);

        await changeMember(page, 'm7');
        await content.locator('[data-action="rotation-submit"]').first().click();
        await page.fill('#restaurant', 'Letzter Vorschlag');
        await page.fill('#mealPlace', 'Potsdam');
        await page.fill('#note', 'Dann geht’s los');
        await page.click('#saveCreate');
        await page.locator('#toastMessage', {hasText: 'Die Rotation startet'}).waitFor();
        await content.locator('.rotation-draw', {hasText: 'Gezogen wird von Cerell'}).waitFor();
        assert.equal(await content.locator('[data-action="draw-now"]').count(), 0, 'only Cerell can draw');
        assert.doesNotMatch(await content.innerText(), /Geheimtipp von Tom|Ramen Jun/, 'other proposals stay sealed in the pot until drawn');
        assert.match(await content.locator('.rotation-ticket-row').innerText(), /Letzter Vorschlag/, 'the own proposal stays visible to oneself');
        assert.match(await page.locator('#nextMeal').innerText(), /Fressung 1 von 7/i);
        await geometry(page, `rotation running ${width}`);
        await rotationShot(page, `rotation-running-${width}`);
        assert.deepEqual(pageErrors, []);
      } finally { await context.close(); }
    });

    await check(`rotation: only Cerell draws, without anyone else present, skips who is away and shows everyone the result at ${width}px`, async () => {
      const db = rotationData({status: 'running', submitted: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7']});
      db.rotation_entries.find(entry => entry.member_id === 'm5').away = true;
      db.rotation_entries.find(entry => entry.member_id === 'm3').maps_url = 'https://www.openstreetmap.org/?mlat=52.52&mlon=13.405';
      const {page, context} = await open({width, db, options: {drawOrder: ['m5', 'm3']}, member: 'm2'});
      try {
        const content = page.locator('#dashboard');
        const hero = page.locator('#nextMeal');
        assert.match(await content.locator('.pot-cards').innerText(), /Rune[\s\S]*länger weg/);
        await content.locator('.rotation-draw', {hasText: 'Gezogen wird von Cerell'}).waitFor();
        assert.equal(await hero.locator('.next-meal-flip').count(), 0, 'before the draw the card has no back');
        assert.equal(await content.locator('[data-action="draw-now"]').count(), 0, 'others cannot draw');
        await changeMember(page, 'm1');
        await content.locator('.rotation-draw', {hasText: 'Du ziehst'}).waitFor();
        await geometry(page, `rotation draw ${width}`);
        await rotationShot(page, `rotation-draw-cerell-${width}`);
        await content.locator('[data-action="draw-now"]').click();
        await page.locator('#drawModal[open]').waitFor();
        assert.match(await page.locator('#drawModal').innerText(), /7 Lose im Topf/, 'the live draw shows who is in the pot');
        await geometry(page, `rotation live draw ${width}`, {dialog: true});
        await rotationShot(page, `rotation-live-draw-${width}`);
        await closeDialog(page);
        assert.equal(await page.evaluate(() => window.__fixture.db.rotation_draws.length), 0, 'closing the live draw draws nothing');
        await content.locator('[data-action="draw-now"]').click();
        await page.click('#drawConfirm');
        await page.locator('#drawModal', {hasText: 'Lucas'}).locator('#drawDone').waitFor();
        assert.match(await page.locator('#drawModal').innerText(), /Lucas[\s\S]*ist dran![\s\S]*Geheimtipp von Lucas/, 'the drawer sees the result in the live draw');
        await rotationShot(page, `rotation-live-draw-result-${width}`);
        await page.click('#drawDone');
        await page.locator('#drawModal').waitFor({state: 'hidden'});
        await hero.locator('.next-meal.is-fresh', {hasText: '1× neu gezogen'}).waitFor();
        assert.match(await hero.locator('.next-meal').innerText(), /Lucas ist dran[\s\S]*Geheimtipp von Lucas[\s\S]*1× neu gezogen/i);
        assert.match(await hero.locator('.next-meal .plea').innerText(), /Lucas’ Plädoyer/i);
        assert.equal(await hero.locator('.next-meal .mini-map').count(), 1, 'everyone sees where the drawn restaurant is');
        assert.equal(await hero.locator('.next-meal .hero-call').count(), 0, 'calling stays with the organiser');
        await hero.locator('[data-action="start-not-organizer"]').click();
        assert.match(await page.locator('#toastMessage').innerText(), /Digga, bist du Lucas\?\?\?/, 'only the organiser may begin the meal');
        const cardHeight = () => hero.locator('.next-meal-flip').evaluate(element => element.offsetHeight);
        const frontHeight = await cardHeight();
        await hero.locator('.next-meal-title .card-title').click();
        await hero.locator('.next-meal-flip.is-flipped').waitFor();
        assert.equal(await page.evaluate(() => localStorage.getItem('connoisseure.hero-flip-learned')), '1', 'the corner hint stops once the card was flipped');
        assert.equal(await page.locator('#details').isVisible(), false, 'the hero flips instead of leaving the tab');
        await hero.locator('.next-meal-flip > .next-meal').waitFor({state: 'hidden'});
        assert.equal(await cardHeight(), frontHeight, 'turning the card keeps its size');
        assert.match(await hero.locator('.next-meal-back').innerText(), /Rotation 1 · Zug 1 von 7[\s\S]*Geheimtipp von Lucas[\s\S]*Kontakt/i);
        assert.doesNotMatch(await hero.locator('.next-meal-back').innerText(), /Nachlese/i, 'the back shows only the contact, no recap of the last meal');
        assert.equal(await hero.locator('.next-meal-back').getByText('Bewertungen').count(), 0, 'the back shows no ratings');
        await hero.locator('.next-meal-turn').click();
        await hero.locator('.next-meal-flip:not(.is-flipped)').waitFor();
        assert.equal(await page.locator('#pendingList').getByText('Geheimtipp von Lucas').count(), 0, 'the drawn meal is shown once, as the hero');
        await content.locator('[data-action="pot-view"][data-pot-view="drawn"]').click();
        await content.locator('.drawn-item', {hasText: 'Geheimtipp von Lucas'}).getByText('Dran').waitFor();
        await content.locator('[data-action="pot-view"][data-pot-view="pot"]').click();
        assert.match(await content.locator('.pot-cards').innerText(), /länger weg/, 'who is away has no chance in the pot');
        await geometry(page, `rotation reveal ${width}`);
        await rotationShot(page, `rotation-drawn-${width}`);
        const meal = await page.evaluate(() => window.__fixture.db.meals.find(item => item.restaurant_name === 'Geheimtipp von Lucas'));
        assert.equal(meal.creator_member_id, 'm3', 'the drawn person organises the meal (7c)');
        assert.equal(await page.evaluate(() => window.__fixture.db.rotation_entries.find(entry => entry.member_id === 'm5').state), 'pot', 'who is away stays in the pot (2b)');

        // Andere sehen die Auflösung einmal, die gezogene Person sieht ihre Fressung und darf starten.
        await changeMember(page, 'm3');
        await hero.locator('.next-meal.is-fresh', {hasText: /Du bist dran/i}).waitFor();
        await hero.locator('.next-meal-title .card-title').click();
        assert.doesNotMatch(await hero.locator('.next-meal-flip.is-flipped .next-meal-back').innerText(), /Nachlese/i, 'the organiser’s back shows only the contact');
        await hero.locator('.next-meal-turn').click();
        assert.equal(await page.locator(`[data-action="cancel-meal"][data-id="${meal.id}"]`).count(), 0, 'rotation meals are not cancelled, only reported');
        assert.equal(await hero.locator(`[data-action="start"][data-id="${meal.id}"]`).count(), 0, 'beginning waits for the confirmation');
        await hero.locator(`.next-meal [data-action="confirm-meal"][data-id="${meal.id}"]`).click();
        await hero.locator(`[data-action="start"][data-id="${meal.id}"]`).click();
        await page.locator('#startModal[open]').waitFor();
        assert.equal(await page.locator('#memberPicker input[value="m3"]').isDisabled(), true, 'the drawn person must take part (2c)');
        await page.locator('#memberPicker input[value="m1"]').check();
        await page.click('#confirmStart');
        await page.locator('#startModal .modal-message', {hasText: 'Mindestens 4'}).waitFor();
        await page.locator('#memberPicker input[value="m2"]').check();
        await page.locator('#memberPicker input[value="m4"]').check();
        await page.click('#confirmStart');
        await page.locator('#startModal').waitFor({state: 'hidden'});
        assert.equal(await page.evaluate(id => window.__fixture.db.meals.find(item => item.id === id).status, meal.id), 'running');

        assert.equal(await hero.locator('.next-meal-flip').count(), 0, 'a running meal has no back');
        await hero.locator(`[data-action="rate"][data-id="${meal.id}"]`).click();
        await rateAll(page, 5);
        await page.click('#saveRating');
        await page.locator('#ratingModal').waitFor({state: 'hidden'});
        await hero.locator('.next-meal .own-note').waitFor();
        assert.equal(await hero.locator('.next-meal-flip, .turn-btn').count(), 0, 'a rated running meal has no back either');
        await hero.locator('[data-action="open-meal"]', {hasText: 'Alle Bewertungen ansehen'}).click();
        await page.locator('#details.active .history-result-person', {hasText: 'Fixture-Kommentar'}).waitFor();
        assert.deepEqual(pageErrors, []);
      } finally { await context.close(); }
    });
  }

  await check('rotation: reports need a majority; no table sends back to the pot, veto asks for a replacement', async () => {
    const {page, context} = await open({width: 390, db: rotationData({status: 'running', submitted: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'], drawn: 'm1'}), member: 'm2'});
    try {
      const content = page.locator('#dashboard');
      const hero = page.locator('#nextMeal');
      await hero.locator('.next-meal', {hasText: 'Cerell ist dran'}).waitFor();
      const menu = page.locator('.account-menu');
      assert.equal(await menu.locator('[data-action="rotation-away"]').count(), 1, 'everyone in the pot can say they are away');
      assert.equal(await menu.locator('[data-action="rotation-pause"]').count(), 1, 'everyone can pause the rotation');
      assert.ok(await hero.locator('[data-action="rotation-report"]').isHidden(), '„Geht nicht“ is folded away');
      await hero.locator('.next-meal-title .card-title').click();
      await hero.locator('[data-action="rotation-report"]').click();
      await page.locator('#reportModal[open]').waitFor();
      assert.match(await page.locator('#reportHint').innerText(), /4 von 7/);
      await geometry(page, 'rotation report modal', {dialog: true});
      await rotationShot(page, 'rotation-report-modal');
      await page.locator('[data-action="report-kind"][data-kind="veto"]').click();
      await hero.locator('.rotation-report').waitFor();
      assert.match(await hero.locator('.rotation-report').innerText(), /Tom meldet: Passt nicht \(Veto\)[\s\S]*1 von 4/);
      await geometry(page, 'rotation report');
      await rotationShot(page, 'rotation-report');
      for (const member of ['m3', 'm4']) {
        await changeMember(page, member);
        await hero.locator('[data-action="report-vote"][data-agree="true"]').click();
        await hero.locator('[data-action="report-vote"][data-agree="true"][aria-pressed="true"]').waitFor();
      }
      await changeMember(page, 'm5');
      await hero.locator('[data-action="report-vote"][data-agree="true"]').click();
      await content.locator('.rotation-turn', {hasText: 'Ersatz gesucht'}).waitFor();
      assert.equal(await page.evaluate(() => window.__fixture.db.meals.some(meal => meal.id === 'meal-m1')), false, 'the vetoed meal is gone');

      await changeMember(page, 'm1');
      await content.locator('.rotation-turn.needs-me [data-action="rotation-submit"]').click();
      assert.equal(await page.locator('#saveCreate').innerText(), 'Ersatz eintragen');
      await page.fill('#restaurant', 'Ersatzlokal');
      await page.fill('#mealPlace', 'Berlin');
      await page.fill('#note', 'Dann eben hier');
      await page.click('#saveCreate');
      await hero.locator('.next-meal', {hasText: 'Ersatzlokal'}).waitFor();
      const replacement = await page.evaluate(() => window.__fixture.db.meals.find(meal => meal.restaurant_name === 'Ersatzlokal'));
      assert.equal(replacement.creator_member_id, 'm1', 'the person stays up with the replacement (1c)');

      // Kein Tisch meldet nur, wer dran ist (oder wer zieht); das gilt sofort, ohne Abstimmung.
      const openReport = async () => {
        // Wer dran ist, findet „Geht nicht?“ unter „So geht’s weiter“, alle anderen auf der Rückseite der Karte.
        const report = hero.locator('[data-action="rotation-report"]:visible');
        if (!(await report.count())) await hero.locator('.next-meal-title .card-title').click();
        await report.click();
        await page.locator('#reportModal[open]').waitFor();
      };
      await changeMember(page, 'm2');
      await openReport();
      assert.equal(await page.locator('[data-action="report-kind"][data-kind="no_table"]').count(), 0, 'others can only veto');
      assert.equal(await page.locator('[data-action="report-kind"][data-kind="veto"]').count(), 1);
      await closeDialog(page);
      await changeMember(page, 'm1');
      await openReport();
      await page.locator('[data-action="report-kind"][data-kind="no_table"]').click();
      await content.locator('.rotation-draw').waitFor();
      assert.equal(await page.evaluate(() => window.__fixture.db.rotation_reports.filter(report => report.status === 'open').length), 0, 'no vote for no table');
      const entry = await page.evaluate(() => window.__fixture.db.rotation_entries.find(item => item.member_id === 'm1'));
      assert.equal(entry.state, 'pot');
      assert.equal(entry.restaurant_name, 'Ersatzlokal');
      assert.equal(entry.late, true, 'no table: not in the very next draw');
      await content.locator('.pot-card', {hasText: 'erst ab der nächsten Ziehung'}).waitFor();
      await changeMember(page, 'm1');
      await drawNow(page);
      await page.waitForFunction(() => window.__fixture.db.rotation_draws.some(draw => draw.status === 'done'));
      const redrawn = await page.evaluate(() => { const db = window.__fixture.db; const draw = db.rotation_draws.find(item => item.status === 'done'); return db.rotation_entries.find(item => item.id === draw.drawn_entry_id).member_id; });
      assert.notEqual(redrawn, 'm1', 'the reported person is not drawn again right away');
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('rotation: drawn person can step back, away and pause toggles, draw date blocks early draws', async () => {
    const {page, context} = await open({width: 390, db: rotationData({status: 'running', submitted: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'], drawn: 'm1'})});
    try {
      const content = page.locator('#dashboard');
      assert.match(await page.locator('#nextMeal .steps-card').innerText(), /So geht’s weiter[\s\S]*Anrufen und Tisch reservieren[\s\S]*Fressung bestätigen/);
      await geometry(page, 'rotation organiser steps');
      await rotationShot(page, 'rotation-organiser');
      await page.locator('#nextMeal .steps-card [data-action="rotation-report"]').click();
      await page.locator('#reportModal[open]').waitFor();
      page.once('dialog', dialog => dialog.accept());
      await page.locator('#reportModal [data-action="rotation-skip"]').click();
      await content.locator('[data-action="draw-now"]').waitFor();
      assert.equal(await page.evaluate(() => window.__fixture.db.rotation_entries.find(item => item.member_id === 'm1').state), 'pot', 'short-notice absence goes back into the pot (2a)');
      const menu = page.locator('.account-menu');
      await menu.locator('summary').click();
      await geometry(page, 'rotation account menu');
      await menu.locator('[data-action="rotation-away"][data-away="true"]').click();
      await menu.locator('[data-action="rotation-away"][data-away="false"]').waitFor({state: 'attached'});
      assert.equal(await menu.evaluate(element => element.open), false, 'menu closes after the away toggle');
      await content.locator('[data-action="draw-date"]').click();
      await page.locator('#drawDateModal[open]').waitFor();
      await geometry(page, 'rotation draw date', {dialog: true});
      await page.fill('#drawDate', '2099-01-15');
      await page.click('#saveDrawDate');
      await content.getByText('Nächste Ziehung').waitFor();
      assert.equal(await content.locator('[data-action="draw-now"]').count(), 0, 'no draw before the fixed date (7a)');
      page.once('dialog', dialog => dialog.accept());
      await menu.locator('summary').click();
      await menu.locator('[data-action="rotation-pause"][data-paused="true"]').click();
      await content.locator('.rotation-draw.is-paused').waitFor();
      await geometry(page, 'rotation paused');
      await rotationShot(page, 'rotation-paused');
      await content.locator('[data-action="rotation-pause"][data-paused="false"]').click();
      await content.getByText('Nächste Ziehung').waitFor();
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('rotation: the collecting card turns over to your own Merkliste and proposes from there', async () => {
    const db = rotationData();
    db.saved_restaurants.push({id: 'saved-known', member_id: 'm1', restaurant_name: 'Mamas  Küche', place: 'Berlin', maps_url: null, note: 'Kennen wir schon', created_at: '2026-10-02T12:00:00Z', shared_at: null});
    const {page, context} = await open({width: 390, db});
    try {
      const hero = page.locator('#nextMeal');
      await hero.locator('.next-meal.needs-me').waitFor();
      await hero.locator('.next-meal-title .card-title').click();
      const ideas = hero.locator('.next-meal-flip.is-flipped .next-meal-back');
      assert.match(await ideas.innerText(), /Rotation 1 · Vorschläge[\s\S]*Aus deiner Merkliste[\s\S]*Nur für m1 sichtbar/i);
      assert.doesNotMatch(await ideas.innerText(), /Nur für m2 sichtbar|Mamas/, 'only your own ideas the group does not know yet');
      await geometry(page, 'rotation collecting ideas');
      await rotationShot(page, 'rotation-collecting-ideas');
      await ideas.locator('[data-action="propose-saved"]').click();
      await page.locator('#pleaModal[open]').waitFor();
      await rotationShot(page, 'rotation-collecting-plea');
      await page.click('#savePlea');
      await hero.locator('.next-meal-flip:not(.is-flipped) .rotation-own', {hasText: 'Nur für m1 sichtbar'}).waitFor();
      assert.equal(await page.evaluate(() => window.__fixture.db.rotation_entries.find(entry => entry.member_id === 'm1').note), 'Private Notiz', 'the Merkliste note becomes the plea');
      assert.doesNotMatch(await hero.locator('.next-meal-back').innerText(), /Nur für m1 sichtbar/, 'the own proposal is no longer offered');
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('rotation: swapping in a Merkliste entry while running redeems the golden ticket on the ticket screen', async () => {
    const {page, context} = await open({width: 390, db: rotationData({status: 'running', submitted: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7']})});
    try {
      await navigate(page, 'saved');
      await page.locator('#savedRestaurantsList [data-action="propose-saved"][data-id="saved-m1"]').click();
      await page.locator('#pleaModal[open]').waitFor();
      assert.equal(await page.locator('#savePlea').textContent(), 'Goldenes Ticket einlösen');
      await rotationShot(page, 'saved-ticket-plea');
      await page.click('#savePlea');
      await page.locator('#ticketModal[open][data-state="ask"]').waitFor();
      assert.equal(await page.locator('#pleaModal[open]').count(), 0);
      await rotationShot(page, 'saved-ticket-ask');
      await page.click('#redeemTicket');
      await page.locator('#ticketModal[data-state="torn"]').waitFor();
      assert.match(await page.locator('#ticketChoose').innerText(), /Nur für m1 sichtbar vorschlagen/);
      await rotationShot(page, 'saved-ticket-torn');
      await page.click('#ticketChoose');
      await page.locator('#toastMessage', {hasText: 'goldenes Ticket ist eingelöst'}).waitFor();
      assert.equal(await page.locator('#ticketModal[open]').count(), 0);
      const entry = await page.evaluate(() => window.__fixture.db.rotation_entries.find(item => item.member_id === 'm1'));
      assert.equal(entry.restaurant_name, 'Nur für m1 sichtbar');
      assert.ok(entry.ticket_used);
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('rotation: while collecting the proposal changes freely from the card back; once running the golden ticket allows one change', async () => {
    const {page, context} = await open({width: 390, db: rotationData({submitted: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6']}), member: 'm2'});
    try {
      const content = page.locator('#dashboard');
      const hero = page.locator('#nextMeal');
      const own = content.locator('.rotation-own');
      const back = hero.locator('.next-meal-flip.is-flipped .next-meal-back');
      await own.waitFor();
      assert.equal(await own.locator('.ticket-btn').count(), 0, 'before the first draw the front shows no ticket');
      await hero.locator('.next-meal-title .card-title').click();
      assert.doesNotMatch(await back.innerText(), /Ticket/, 'changing before the first draw has nothing to do with the ticket');
      await geometry(page, 'rotation change free');
      await rotationShot(page, 'rotation-change-free');
      await back.locator('.hero-change-btn').click();
      await page.locator('#createModal[open]').waitFor();
      assert.equal(await page.locator('#ticketModal[open]').count(), 0, 'no ticket warning while collecting');
      assert.equal(await page.inputValue('#restaurant'), 'Geheimtipp von Tom', 'own proposal is prefilled');
      assert.doesNotMatch(await page.locator('#createDescription').innerText(), /Ticket/);
      await page.fill('#restaurant', 'Neuer Tipp von Tom');
      await page.click('#saveCreate');
      await page.locator('#toastMessage', {hasText: 'Vorschlag geändert'}).waitFor();
      assert.doesNotMatch(await page.locator('#toastMessage').innerText(), /Ticket/);
      await own.filter({hasText: 'Neuer Tipp von Tom'}).waitFor();
      assert.equal(await hero.locator('.next-meal-flip.is-flipped').count(), 0, 'the card turns back to the new proposal');
      assert.ok(!await page.evaluate(() => window.__fixture.db.rotation_entries.find(entry => entry.member_id === 'm2').ticket_used), 'changing while collecting keeps the ticket');
      await hero.locator('.next-meal-title .card-title').click();
      assert.equal(await back.locator('.hero-change-btn').count(), 1, 'and it can change again');
      await hero.locator('.next-meal-turn').click();

      // Laufende Rotation: Jetzt kostet Ändern das goldene Ticket, einmal pro Rotation.
      await changeMember(page, 'm7');
      await content.locator('[data-action="rotation-submit"]').first().click();
      await page.fill('#restaurant', 'Letzter Vorschlag');
      await page.fill('#mealPlace', 'Potsdam');
      await page.fill('#note', 'Los gehts');
      await page.click('#saveCreate');
      await page.locator('#toastMessage', {hasText: 'Die Rotation startet'}).waitFor();
      await changeMember(page, 'm3');
      const row = content.locator('.rotation-ticket-row');
      await row.filter({hasText: 'Geheimtipp von Lucas'}).waitFor();
      assert.equal(await row.getAttribute('data-action'), 'rotation-submit');
      assert.match(await row.innerText(), /Dein goldenes Ticket einlösen/);
      assert.doesNotMatch(await row.innerText(), /Einmal pro Rotation kannst/, 'the rule is explained in the warning, not on the card');
      await rotationShot(page, 'rotation-ticket-running');
      await row.click();
      await page.locator('#ticketModal[open]').waitFor();
      assert.match(await page.locator('#ticketModal').innerText(), /Nur eins pro Rotation[\s\S]*Geheimtipp von Lucas/);
      await geometry(page, 'rotation ticket warning', {dialog: true});
      await rotationShot(page, 'rotation-ticket-warning');
      await closeDialog(page);
      assert.equal(await page.locator('#createModal[open]').count(), 0, 'cancelling the warning keeps the proposal');
      // Am Riss entlang wischen zerreißt das Ticket.
      await row.click();
      await page.emulateMedia({reducedMotion: 'no-preference'});
      const ticket = await page.locator('#ticketDrag').boundingBox();
      await page.mouse.move(ticket.x + ticket.width * .71, ticket.y + 20);
      await page.mouse.down();
      await page.mouse.move(ticket.x + ticket.width * .71, ticket.y + 90, {steps: 4});
      assert.equal(await page.locator('#ticketModal').getAttribute('data-state'), 'ask', 'a short swipe does not tear yet');
      await page.mouse.move(ticket.x + ticket.width * .71, ticket.y + 180, {steps: 4});
      await page.mouse.up();
      await page.locator('#ticketModal[data-state="torn"]').waitFor();
      await rotationShot(page, 'rotation-ticket-torn');
      await page.click('#ticketChoose');
      await page.locator('#createModal[open]').waitFor();
      await page.emulateMedia({reducedMotion: 'reduce'});
      assert.equal(await page.locator('#ticketModal[open]').count(), 0, 'the ticket screen is closed');
      assert.match(await page.locator('#createDescription').innerText(), /goldenes Ticket/);
      await page.fill('#restaurant', 'Tausch von Lucas');
      await page.click('#saveCreate');
      await page.locator('#toastMessage', {hasText: 'goldenes Ticket ist eingelöst'}).waitFor();
      await row.filter({hasText: 'Tausch von Lucas'}).waitFor();
      assert.match(await row.innerText(), /eingelöst.*fix, bis du dran bist/s);
      assert.equal(await content.locator('.rotation-ticket-row[data-action="rotation-submit"]').count(), 0, 'no second change');
      assert.doesNotMatch(await content.locator('.pot-cards').innerText(), /Tausch von|Geheimtipp von/, 'the pot shows sealed lots only');
      await rotationShot(page, 'rotation-ticket-used');
      const rpc = await page.evaluate(() => window.supabase.createClient().rpc('submit_rotation_entry', {p_member_id: 'm3', p_restaurant_name: 'Dritter Versuch', p_place: 'Berlin', p_maps_url: null, p_note: 'x'}));
      assert.match(rpc.error?.message || '', /schon eingelöst/, 'server refuses a second change');
      await page.click('#openSpecialMeal');
      await page.locator('#createModal[open]').waitFor();
      assert.equal(await page.locator('#saveCreate').innerText(), 'Sonder-Fressung anlegen', 'after a proposal the special meal still opens its own screen');
      await page.keyboard.press('Escape');

      // Wer beim Sammeln schon geändert hat, hat sein Ticket noch.
      await changeMember(page, 'm2');
      await row.filter({hasText: 'Neuer Tipp von Tom'}).click();
      await page.click('#redeemTicket');
      assert.equal(await page.locator('#ticketModal').getAttribute('data-state'), 'torn', 'redeeming without swiping tears the ticket too');
      await page.click('#ticketChoose');
      await page.locator('#createModal[open]').waitFor();
      assert.equal(await page.locator('#ticketModal[open]').count(), 0, 'the ticket screen is closed');
      assert.ok(await page.locator('body').evaluate(body => body.classList.contains('modal-open')), 'the closed warning must not unlock scrolling behind the form');
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('rotation 1 counts who already hosted; deadline can be set; once it passes the rotation starts without who is missing', async () => {
    const db = rotationData({submitted: ['m2', 'm3']});
    db.rotation_entries.push(
      {id: 'entry-m1', rotation_id: 'rot-1', member_id: 'm1', restaurant_name: 'Mamas Küche', place: 'Berlin', maps_url: null, note: 'War super', state: 'done', away: false, meal_id: 'completed', drawn_at: '2026-10-01T12:00:00Z', submitted_at: '2026-10-01T12:00:00Z'},
      {id: 'entry-m7', rotation_id: 'rot-1', member_id: 'm7', restaurant_name: 'Shabba', place: 'Berlin', maps_url: null, note: 'Auch gut', state: 'done', away: false, meal_id: null, drawn_at: '2026-11-01T12:00:00Z', submitted_at: '2026-11-01T12:00:00Z'});
    const {page, context} = await open({width: 390, db});
    try {
      const content = page.locator('#dashboard');
      await content.getByText('schon dran').waitFor();
      assert.match(await content.innerText(), /Du warst in dieser Rotation schon dran: Mamas Küche/);
      assert.match(await page.locator('#nextMeal .hero-people-text').innerText(), /4 von 7 sind drin/);
      assert.equal(await content.locator('[data-action="rotation-submit"]').count(), 0, 'who already hosted does not submit again');
      assert.equal(await page.locator('.nav-badge').count(), 0);
      await content.locator('[data-action="rotation-deadline"]').click();
      await page.locator('#drawDateModal[open]').waitFor();
      assert.equal(await page.locator('#drawDateTitle').innerText(), 'Frist für Vorschläge');
      assert.match(await page.locator('#drawDateDescription').innerText(), /2 Tage, 1 Tag, 2 Stunden, 1 Stunde und 30 Minuten vorher erinnert/);
      assert.equal(await page.inputValue('#drawDate'), await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 7); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }), 'one week from today by default');
      assert.equal(await page.inputValue('#drawTime'), '20:00', '20:00 by default');
      await page.fill('#drawDate', '2099-12-20');
      await page.fill('#drawTime', '18:30');
      await page.click('#saveDrawDate');
      await content.getByText('Vorschläge bis').waitFor();
      assert.match(await content.innerText(), /Vorschläge bis .*20\. Dezember, 18:30 Uhr/);
      assert.equal(await page.evaluate(() => new Date(window.__fixture.db.rotations[0].submit_until).getHours()), 18, 'a full timestamp is stored');
      await content.locator('[data-action="rotation-deadline"]').click();
      assert.equal(await page.inputValue('#drawTime'), '18:30', 'existing deadline is prefilled');
      assert.equal(await page.inputValue('#drawDate'), '2099-12-20');
      await closeDialog(page);
      await rotationShot(page, 'rotation-1-deadline');
      // Frist vorbei: Die Rotation startet ohne die Fehlenden; wer nachreicht, löst sein goldenes Ticket ein
      // und kommt erst nach der nächsten Ziehung in den Topf.
      await page.evaluate(() => { window.__fixture.db.rotations[0].submit_until = '2020-01-01T10:00:00Z'; });
      await changeMember(page, 'm4');
      await content.locator('.rotation-cta.needs-me', {hasText: 'Die Frist ist vorbei'}).waitFor();
      assert.match(await page.locator('#nextMeal').innerText(), /Fressung \d von 4/i, 'the rotation started without who is missing');
      await geometry(page, 'rotation overdue');
      await content.locator('[data-action="rotation-submit"]').first().click();
      await page.fill('#restaurant', 'Nachzügler-Tipp');
      await page.fill('#mealPlace', 'Berlin');
      await page.fill('#note', 'Zu spät, aber gut');
      await page.click('#saveCreate');
      await content.locator('.pot-card', {hasText: 'erst ab der nächsten Ziehung'}).waitFor();
      const late = await page.evaluate(() => window.__fixture.db.rotation_entries.find(entry => entry.member_id === 'm4'));
      assert.equal(late.late, true);
      assert.equal(late.ticket_used, true, 'a late proposal uses the golden ticket');
      await changeMember(page, 'm1');
      await drawNow(page);
      await page.locator('#nextMeal .next-meal', {hasText: 'ist dran'}).waitFor();
      assert.notEqual(await page.evaluate(() => window.__fixture.db.meals.find(meal => meal.status === 'waiting')?.creator_member_id), 'm4', 'the late person is not in this draw');
      assert.equal(await page.evaluate(() => window.__fixture.db.rotation_entries.find(entry => entry.member_id === 'm4').late), false, 'but in the next one');
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('rotation: who missed the draw sees the old card turn over to the result, once per draw', async () => {
    const drawer = await open({db: rotationData({status: 'running', submitted: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7']}), options: {drawOrder: ['m3']}});
    let db;
    try {
      await drawNow(drawer.page);
      db = await drawer.page.evaluate(() => window.__fixture.db);
    } finally { await drawer.context.close(); }
    const {page, context} = await open({db, member: 'm4'});
    try {
      const hero = page.locator('#nextMeal');
      await hero.locator('.rotation-draw', {hasText: 'Wer ist dran?'}).waitFor();
      await hero.locator('.next-meal.is-fresh', {hasText: 'Lucas ist dran'}).waitFor();
      assert.equal(await hero.getAttribute('inert'), null, 'the new card can be used once it has turned');
      await page.reload();
      await hero.locator('.next-meal', {hasText: 'Lucas ist dran'}).waitFor();
      assert.equal(await hero.locator('.rotation-draw, .is-fresh').count(), 0, 'reopening the app does not turn the card again');
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('rotation: after the last meal a new rotation is started with a submission deadline', async () => {
    const db = rotationData({status: 'running', submitted: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7']});
    db.rotation_entries.forEach(entry => { entry.state = 'done'; });
    // Zwei Fressungen der Runde; Lucas’ Bewertung seiner eigenen Fressung zählt nicht.
    Object.assign(db.rotation_entries.find(entry => entry.member_id === 'm1'), {restaurant_name: 'Mamas Küche', meal_id: 'completed'});
    db.rotation_entries.find(entry => entry.member_id === 'm3').meal_id = 'lucas';
    db.meals.push(makeMeal('lucas', 'completed', 'm3', 'Geheimtipp von Lucas'));
    db.ratings.push(makeReview('lucas', 'm1', [3, 3, 3, 3]), makeReview('lucas', 'm3', [5, 5, 5, 5]));
    const {page, context} = await open({width: 390, db});
    try {
      const content = page.locator('#dashboard');
      const hero = page.locator('#nextMeal');
      await content.locator('[data-action="rotation-start"]').waitFor();
      assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('connoisseure.revealed-draws')).includes('finished:rot-1')), 'the last meal turns over to the awards once');
      assert.match(await hero.innerText(), /Rotation 1 · durch[\s\S]*Der Topf ist leer[\s\S]*Beste Fressung\s+Mamas Küche[\s\S]*Schlusslicht\s+Geheimtipp von Lucas[\s\S]*Rotation 2 starten/i);
      assert.match(await page.locator('#rotationContent').innerText(), /Geheimtipp von Tom/, 'the finished rotation shows how it went');
      assert.equal(await page.evaluate(() => window.__fixture.db.rotations[0].status), 'finished');
      assert.equal(await hero.locator('.next-meal-flip').count(), 0, 'the finished rotation has no back: turning over was the reveal');
      await rotationShot(page, 'rotation-finished');
      await content.locator('[data-action="rotation-start"]').click();
      await page.locator('#drawDateModal[open]').waitFor();
      assert.equal(await page.locator('#saveDrawDate').innerText(), 'Rotation starten');
      assert.ok(await page.inputValue('#drawDate'), 'a default deadline is suggested');
      assert.equal(await page.inputValue('#drawTime'), '20:00');
      await geometry(page, 'rotation start dialog', {dialog: true});
      await rotationShot(page, 'rotation-start-dialog');
      await page.fill('#drawDate', '2099-01-10');
      await page.click('#saveDrawDate');
      await content.locator('[data-action="rotation-submit"]').waitFor();
      assert.match(await page.locator('#rotationSummary').innerText(), /Rotation 2/);
      assert.match(await content.innerText(), /Vorschläge bis/);
      assert.match(await page.locator('#nextMeal .hero-people-text').innerText(), /0 von 7 sind drin/);
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('rotation shows a hint without its migration and the app keeps working', async () => {
    const {page, context} = await open({width: 390, options: {noRotation: true}});
    try {
      await page.locator('#pendingList .pending').first().waitFor();
      assert.match(await page.locator('#rotationContent').innerText(), /noch nicht eingerichtet/);
      await page.click('#openSpecialMeal');
      assert.equal(await page.locator('#saveCreate').innerText(), 'Sonder-Fressung anlegen', 'special meals stay possible without the rotation');
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  const osmPlace = (id, name, tags = {}, lat = 52.5001, lon = 13.4001) => ({type: 'node', id, lat, lon, tags: {name, ...tags}});
  const linkedDb = () => {
    const db = data();
    Object.assign(db.meals.find(meal => meal.id === 'waiting'), {restaurant_name: 'Ramen Jun', place: 'Berlin', maps_url: 'https://www.openstreetmap.org/?mlat=52.5&mlon=13.4#map=18/52.5/13.4'});
    return db;
  };

  await check('call button: phone, website and opening hours come from OpenStreetMap once', async () => {
    const overpass = [
      osmPlace(1, 'Späti am Eck', {shop: 'convenience', phone: '+49 30 999999'}),
      osmPlace(42, 'Ramen Jun', {amenity: 'restaurant', 'contact:phone': '+49 30 1234567; +49 30 7654321', website: 'ramen-jun.de', opening_hours: 'Mo-Fr 12:00-15:00,17:30-22:00; Su off'})
    ];
    const {page, context, overpassRequests} = await open({db: linkedDb(), overpass});
    try {
      await page.locator('#dashboard [data-action="details"][data-id="waiting"]').click();
      await page.locator('#details.active .call-btn').waitFor();
      assert.equal(overpassRequests.length, 1);
      assert.match(overpassRequests[0], /around:80,52\.500000,13\.400000/);
      assert.equal(await page.getAttribute('#details .call-btn', 'href'), 'tel:+49301234567');
      assert.match(await page.textContent('#details .call-btn'), /Jetzt anrufen\s*\+49 30 1234567/);
      assert.equal(await page.getAttribute('#details .contact-row a[target="_blank"]', 'href'), 'https://ramen-jun.de/');
      assert.equal(await page.textContent('#details .contact-hours span'), 'Mo–Fr 12:00–15:00, 17:30–22:00So geschlossen');
      const saved = await page.evaluate(() => window.__fixture.db.restaurant_contacts);
      assert.deepEqual(saved.map(entry => [entry.place_key, entry.phone, entry.osm_ref]), [['ramen jun|berlin', '+49 30 1234567', 'node/42']]);
      await geometry(page, 'details call button');
      await screenshot(page, 'details-call-button-390');
      await page.click('#detailBack');
      await page.locator('#dashboard.active').waitFor();
      const call = page.locator('#dashboard .pending .call-link');
      assert.equal(await call.count(), 1, 'waiting card offers a call link');
      assert.equal(await call.getAttribute('href'), 'tel:+49301234567');
      await geometry(page, 'dashboard call link');
      await screenshot(page, 'dashboard-call-link-390');
      await page.locator('#dashboard [data-action="details"][data-id="waiting"]').click();
      await page.locator('#details.active .call-btn').waitFor();
      await page.waitForTimeout(200);
      assert.equal(overpassRequests.length, 1, 'stored contact is not fetched again');
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('call button: no match in OpenStreetMap shows no foreign number', async () => {
    const overpass = [osmPlace(7, 'Döner Palast', {amenity: 'fast_food', phone: '+49 30 111'}, 52.5004, 13.4004)];
    const {page, context, overpassRequests} = await open({db: linkedDb(), overpass});
    try {
      await page.locator('#dashboard [data-action="details"][data-id="waiting"]').click();
      await page.locator('#details .contact-status', {hasText: 'Keine Telefonnummer in OpenStreetMap.'}).waitFor();
      assert.equal(overpassRequests.length, 1);
      assert.equal(await page.locator('#details .call-btn, #details .contact-row').count(), 0, 'a different restaurant nearby is not used');
      const saved = await page.evaluate(() => window.__fixture.db.restaurant_contacts);
      assert.deepEqual(saved.map(entry => [entry.place_key, entry.phone]), [['ramen jun|berlin', null]], '"nothing found" is stored too');
      await geometry(page, 'details without phone');
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('call button: works per device without migration, retries after OSM errors', async () => {
    const overpass = [osmPlace(42, 'Ramen Jun', {amenity: 'restaurant', phone: '+49 30 1234567'})];
    const first = await open({db: linkedDb(), overpass: 'error'});
    try {
      await first.page.locator('#dashboard [data-action="details"][data-id="waiting"]').click();
      // Overpass (beide Server) aus: Rückfall auf Nominatim, das hier nur fremde Namen liefert.
      await first.page.locator('#details .contact-status', {hasText: 'Keine Telefonnummer in OpenStreetMap.'}).waitFor();
      assert.equal(first.overpassRequests.length, 2, 'main server and mirror are both tried');
      assert.equal(first.searches.length, 1, 'Nominatim is the last fallback');
      assert.ok(new URL(first.searches[0].url).searchParams.get('extratags'));
    } finally { await first.context.close(); }
    const busy = await open({db: linkedDb(), overpass: 'main-busy'});
    try {
      await busy.page.locator('#dashboard [data-action="details"][data-id="waiting"]').click();
      await busy.page.locator('#details .call-btn').waitFor();
      assert.equal(busy.overpassRequests.length, 2, 'mirror answers when the main server is busy');
      assert.equal(busy.searches.length, 0);
    } finally { await busy.context.close(); }
    const offline = await open({db: linkedDb(), overpass: 'error', options: {}});
    try {
      await offline.page.route('**/nominatim.openstreetmap.org/**', route => route.abort());
      await offline.page.locator('#dashboard [data-action="details"][data-id="waiting"]').click();
      await offline.page.locator('#details .contact-status', {hasText: 'nicht erreichbar'}).waitFor();
      assert.equal(await offline.page.evaluate(() => window.__fixture.db.restaurant_contacts.length), 0, 'failed lookup is not stored');
      await offline.page.unroute('**/nominatim.openstreetmap.org/**');
      await offline.page.click('#details [data-action="retry-contact"]');
      await offline.page.locator('#details .contact-status', {hasText: 'Keine Telefonnummer in OpenStreetMap.'}).waitFor();
    } finally { await offline.context.close(); }
    const {page, context, overpassRequests} = await open({db: linkedDb(), overpass, options: {noContactsTable: true}});
    try {
      await page.locator('#dashboard [data-action="details"][data-id="waiting"]').click();
      await page.locator('#details .call-btn').waitFor();
      assert.equal(overpassRequests.length, 1);
      const local = await page.evaluate(() => JSON.parse(localStorage.getItem('connoisseure.restaurant-contacts.v1')));
      assert.equal(local['ramen jun|berlin'].phone, '+49 30 1234567');
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  // Realistische Testdaten (tests/scenarios.js, dieselben wie in der dev-Version): jeder Fall muss auf
  // iPhone-, Tablet- und Desktop-Breite ohne Fehler, Überlauf oder zu kleine Tippflächen durch alle Ansichten kommen.
  const {scenarios} = require('./scenarios.js');
  for (const scenario of Object.values(scenarios)) {
    for (const width of [320, 390, 1024]) {
      await check(`test data "${scenario.key}" renders every view without errors at ${width}px`, async () => {
        const {db, options} = scenario.build();
        const errorsBefore = pageErrors.length;
        const {page, context} = await open({width, db, options, member: scenario.member});
        try {
          await page.locator('#dashboard.active').waitFor();
          const views = [['dashboard'], ['history'], ['saved'], ['stats'], ['history', '#photos'], ['history', '#map']];
          for (const [view, hash] of views) {
            if (hash) await page.evaluate(target => { location.hash = target; }, hash);
            else await navigate(page, view);
            await page.locator(`#${hash ? hash.slice(1) : view}.active`).waitFor();
            await page.waitForTimeout(50);
            await geometry(page, `${scenario.key} ${hash || view} ${width}`);
            if (width === 390) await screenshot(page, `testdaten-${scenario.key}-${(hash || view).replace('#', '')}`);
          }
          const openMeal = db.meals.find(meal => meal.status !== 'completed') || db.meals[0];
          if (openMeal) {
            await page.evaluate(id => { location.hash = `#details/${id}`; }, openMeal.id);
            await page.locator('#details.active').waitFor();
            await page.waitForTimeout(50);
            await geometry(page, `${scenario.key} details ${width}`);
            if (width === 390) await screenshot(page, `testdaten-${scenario.key}-details`);
          }
          assert.deepEqual(pageErrors.slice(errorsBefore), [], 'page errors');
        } finally { await context.close(); }
      });
    }
  }

  await check('running card shows the interim score once you have rated', async () => {
    const {db, options} = scenarios.bewertet.build();
    const {page, context} = await open({width: 390, db, options, member: scenarios.bewertet.member});
    try {
      const interim = page.locator('#nextMeal .interim-score');
      await interim.waitFor();
      assert.match(await interim.innerText(), /Zwischenstand\s*4,1\s*aus 2 Bewertungen/i);
    } finally { await context.close(); }
  });

  // ---- Screens aus dem Design (Claude-Design-Canvas „Connoisseure – App-Design“), mit den realistischen Testdaten ----
  const openScenario = (key, member = scenarios[key].member, adjust = () => {}) => {
    const {db, options} = scenarios[key].build();
    adjust(db);
    return open({width: 390, db, options, member});
  };
  // textContent, weil die Pille per CSS in Großbuchstaben steht.
  const heroPill = page => page.locator('#nextMeal .phase-pill').first().textContent();

  // ---- Wie in der dev-Version: jeder Testfall aus Sicht jeder Person und einmal durchgespielt ----
  const {designStep} = require('./scenarios.js');
  const phaseOfStep = {1: /· Sammeln/, 2: /Rotation \d+ · Fressung/, 3: /Gezogen ·/, 4: /Läuft ·/, 5: /· durch/};
  const fixtureDb = page => page.evaluate(() => window.__fixture.db);
  const openEntryOf = async (page, member) => (await fixtureDb(page)).rotation_entries.find(entry => entry.member_id === member && entry.state !== 'done');
  const fillProposal = async (page, restaurant) => {
    await page.locator('#createModal[open]').waitFor();
    await page.fill('#restaurant', restaurant);
    await page.fill('#mealPlace', 'Berlin');
    await page.fill('#note', 'Aus dem Testfall');
    await page.click('#saveCreate');
    await page.locator('#createModal').waitFor({state: 'hidden'});
  };
  const rateRunningMeal = async page => {
    await page.locator('#nextMeal [data-action="rate"]').click();
    await rateAll(page, 4);
    await page.click('#saveRating');
    await page.locator('#ratingModal').waitFor({state: 'hidden'});
  };
  const submitFirstProposal = async page => {
    await page.locator('#dashboard [data-action="rotation-submit"]').first().click();
    await fillProposal(page, 'Kin Dee');
    assert.equal((await openEntryOf(page, 'm4')).restaurant_name, 'Kin Dee');
  };
  // Was der Hinweis des Testfalls verspricht, Screen-Nummer der Testleiste vorher und nachher (aus Sicht von `as`).
  const scenarioFlows = {
    sammeln: {from: '1a', to: '1b', run: submitFirstProposal},
    abgegeben: {from: '1b', to: '1b', async run(page) {
      await page.locator('#nextMeal .next-meal-title .card-title').click();
      await page.locator('#nextMeal .next-meal-back .hero-change-btn').click();
      await fillProposal(page, 'Kin Dee');
      const own = await openEntryOf(page, 'm4');
      assert.deepEqual([own.restaurant_name, own.ticket_used], ['Kin Dee', false], 'changing while collecting keeps the ticket');
    }},
    ziehen: {from: '2', to: '3b', async run(page) {
      await drawNow(page);
      await page.locator('#nextMeal .next-meal', {hasText: 'Lucas ist dran'}).waitFor();
    }},
    ticket: {from: '2', to: '2', async run(page) {
      await page.locator('#dashboard .rotation-ticket-row[data-action="rotation-submit"]').click();
      await page.click('#redeemTicket');
      await page.click('#ticketChoose');
      await fillProposal(page, 'Kin Dee');
      const own = await openEntryOf(page, 'm1');
      assert.deepEqual([own.restaurant_name, own.ticket_used], ['Kin Dee', true]);
      assert.equal(await page.locator('#dashboard .rotation-ticket-row[data-action="rotation-submit"]').count(), 0, 'no second change');
    }},
    gezogen: {from: '3b', to: '4a', as: 'm3', async run(page) {
      await changeMember(page, 'm3');
      await page.locator('#nextMeal .next-meal [data-action="confirm-meal"][data-id="meal-drawn"]').click();
      await page.locator('#nextMeal [data-action="start"][data-id="meal-drawn"]').click();
      await page.locator('#startModal[open]').waitFor();
      for (const member of ['m1', 'm2', 'm4']) await page.locator(`#memberPicker input[value="${member}"]`).check();
      await page.click('#confirmStart');
      await page.locator('#startModal').waitFor({state: 'hidden'});
    }},
    // Bea und Peer sind dafür; mit Cerell und Tom ist die Mehrheit (4 von 7) erreicht, Lucas trägt Ersatz ein.
    veto: {from: '3b', to: '3b', async run(page) {
      const vote = agree => page.locator(`#nextMeal [data-action="report-vote"][data-agree="${agree}"]`);
      await vote(true).waitFor();
      assert.equal(await vote(false).count(), 1, 'one can also reject');
      await vote(true).click();
      await page.locator('#nextMeal [data-action="report-vote"][data-agree="true"][aria-pressed="true"]').waitFor();
      await changeMember(page, 'm1');
      await vote(true).click();
      await page.locator('#dashboard .rotation-turn', {hasText: 'Ersatz gesucht'}).waitFor();
      await changeMember(page, 'm3');
      await page.locator('#dashboard .rotation-turn.needs-me [data-action="rotation-submit"]').click();
      await fillProposal(page, 'Ersatzlokal');
      await changeMember(page, 'm4');
      await page.locator('#nextMeal .next-meal', {hasText: 'Ersatzlokal'}).waitFor();
    }},
    bewerten: {from: '4a', to: '4b', run: rateRunningMeal},
    bewertet: {from: '4b', to: '2', async run(page) {
      for (const member of ['m3', 'm6', 'm1']) {
        await changeMember(page, member);
        await rateRunningMeal(page);
      }
      assert.equal((await fixtureDb(page)).meals.find(meal => meal.id === 'meal-drawn').status, 'completed', 'the last rating completes the meal');
      await changeMember(page, 'm4');
      await page.locator('#dashboard [data-action="draw-now"]').waitFor();
    }},
    // Toms Bewertung ist die letzte: Die Fressung ist durch, Cerell kann sofort live ziehen.
    letzte: {from: '4a', to: '2', async run(page) {
      await rateRunningMeal(page);
      assert.equal((await fixtureDb(page)).meals.find(meal => meal.id === 'meal-drawn').status, 'completed', 'the last rating completes the meal');
      await page.locator('#nextMeal .phase-pill', {hasText: phaseOfStep[2]}).first().waitFor();
      await changeMember(page, 'm4');
      await page.locator('#dashboard [data-action="draw-now"]').click();
      await page.locator('#drawModal[open] #drawConfirm').waitFor();
    }},
    vorbei: {from: '5', to: '1a', async run(page) {
      await page.locator('#dashboard [data-action="rotation-start"]').click();
      await page.locator('#drawDateModal[open]').waitFor();
      await page.click('#saveDrawDate');
      await page.locator('#rotationSummary', {hasText: 'Rotation 2'}).waitFor();
    }},
    statistik: {from: '2', to: '2', async run(page) {
      await navigate(page, 'stats');
      await page.locator('#statsScope .stats-scope-toggle').click();
      assert.deepEqual(await page.locator('#statsScope .stats-scope-menu button').allInnerTexts(), ['Rotation 2', 'Rotation 1']);
      await page.locator('#statsScope .stats-scope-menu [data-scope="1"]').click();
      await page.locator('#statsScope [data-scope="rotation"].active', {hasText: 'Rotation 1'}).waitFor();
      assert.equal(await page.locator('#statsMeals').innerText(), '2');
    }},
    leer: {from: '1a', to: '1b', run: submitFirstProposal}
  };

  for (const scenario of Object.values(scenarios)) {
    await check(`test data "${scenario.key}": every person sees the phase the test bar names`, async () => {
      const {db, options} = scenario.build();
      const errorsBefore = pageErrors.length;
      const {page, context} = await open({width: 390, db, options, member: scenario.member});
      try {
        const people = [...db.members].sort((a, b) => (b.id === scenario.member) - (a.id === scenario.member));
        for (const {id, display_name} of people) {
          if (id !== scenario.member) await changeMember(page, id);
          const step = designStep(db, id);
          await page.locator('#nextMeal .phase-pill', {hasText: phaseOfStep[step[0]]}).first().waitFor({timeout: 5000})
            .catch(() => assert.fail(`${display_name} should see screen ${step}`));
          await geometry(page, `${scenario.key} as ${display_name}`);
          await rotationShot(page, `testdaten-${scenario.key}-als-${display_name}`);
        }
        assert.deepEqual(pageErrors.slice(errorsBefore), [], 'page errors');
      } finally { await context.close(); }
    });

    const flow = scenarioFlows[scenario.key];
    await check(`test data "${scenario.key}": ${flow?.from} → ${flow?.to}, ${scenario.title} plays through`, async () => {
      assert.ok(flow, 'every test case of the dev version needs a flow in scenarioFlows');
      const {db, options} = scenario.build();
      assert.equal(designStep(db, scenario.member), flow.from, 'screen the test bar shows at the start');
      const errorsBefore = pageErrors.length;
      const {page, context} = await open({width: 390, db, options, member: scenario.member});
      try {
        await flow.run(page);
        assert.equal(designStep(await fixtureDb(page), flow.as || scenario.member), flow.to, 'screen the test bar shows afterwards');
        await geometry(page, `${scenario.key} after the flow`);
        await rotationShot(page, `testdaten-${scenario.key}-danach`);
        assert.deepEqual(pageErrors.slice(errorsBefore), [], 'page errors');
      } finally { await context.close(); }
    });
  }

  await check('design „Pott · alle Stimmungen“: the pot mascot and its line follow each phase', async () => {
    const cases = [
      {key: 'sammeln', mood: 'hungrig', quote: '„boch boch … Hunger!“', hint: 'Alles verdeckt, bis gezogen wird. Du siehst nur, wer schon drin ist.'},
      {key: 'abgegeben', mood: 'satt', quote: '„Mmh, vier Lose drin.“'},
      {key: 'abgegeben', adjust: db => { db.rotations.find(rotation => rotation.status === 'collecting').submit_until = new Date(Date.now() + 2 * 3600000).toISOString(); },
        mood: 'ist ungeduldig', quote: '„Na los, na los …“'},
      {key: 'ziehen', mood: 'gespannt', quote: '„Gleich wird gezogen …“', hint: 'Alles verdeckt, bis gezogen wird. Wer gezogen wird, organisiert die nächste Fressung.'},
      {key: 'ziehen', member: 'm7', mood: 'schläft', quote: '„Zzz … du bist länger weg.“'},
      {key: 'ziehen', adjust: db => { db.rotations[0].paused = true; }, mood: 'schläft', quote: '„Zzz … Pause.“', hint: 'Pause: Der Topf ist eingefroren.'},
      {key: 'gezogen', mood: 'gespannt', quote: '„Wer kommt als Nächstes?“', hint: 'Nach der Fressung wird wieder gezogen.'},
      {key: 'gezogen', member: 'm3', mood: 'telefoniert', quote: '„Ruf schnell an!“'},
      {key: 'bewerten', mood: 'kritisch', quote: '„Na? Wie war’s denn?“', hint: 'Sobald alle bewertet haben, wird wieder gezogen.'},
      // Eigene Note 3,8 (Essen ×3): „zufrieden“ ab 3,8.
      {key: 'bewertet', mood: 'zufrieden', quote: '„boch! Lässt sich essen.“'}
    ];
    for (const {key, member, adjust, mood, quote, hint} of cases) {
      const {page, context} = await openScenario(key, member, adjust);
      try {
        await page.locator('#rotationHint', {hasText: quote}).waitFor();
        assert.equal(await page.locator('#potMascot svg.pott').getAttribute('aria-label'), `Pott, das Topf-Maskottchen, ${mood}`, `${key}/${member || 'default'}`);
        if (hint) assert.equal(await page.locator('#rotationContent .pot-hint').innerText(), hint, `${key} hint`);
      } finally { await context.close(); }
    }
    const {page, context} = await openScenario('vorbei');
    try {
      await page.locator('#potMascot.is-icon svg.pot-icon').waitFor();
      assert.equal(await page.locator('#potMascot svg.pott').count(), 0, 'a finished rotation shows the plain pot, no mood');
      assert.equal(await page.locator('#rotationHint').innerText(), '');
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('design „Noten aufdecken“: after rating, Pott lifts the lid and the others’ scores fly out; a tap skips', async () => {
    const {page, context} = await openScenario('bewerten');
    try {
      await page.locator('#nextMeal [data-action="rate"]').click();
      await page.locator('#ratingModal[open]').waitFor();
      await rateAll(page, 4);
      await page.emulateMedia({reducedMotion: 'no-preference'});
      await page.click('#saveRating');
      const stage = page.locator('#scoreReveal');
      await stage.locator('.score-chip').first().waitFor();
      assert.deepEqual(await stage.locator('.score-chip').evaluateAll(chips => chips.map(chip => chip.innerText.replace(/\s+/g, ''))), ['B4,3Bea'], 'only the others’ scores fly out');
      await page.locator('#scoreReveal[data-step="chips"]').waitFor();
      assert.equal(await page.locator('#scoreRevealPott svg.pott').getAttribute('aria-label'), 'Pott, das Topf-Maskottchen, hebt den Deckel');
      await page.locator('#scoreReveal[data-step="zahl"]').waitFor();
      assert.match(await page.locator('#scoreRevealTotal').innerText(), /Zwischenstand\s*4,2\s*2 von 5 haben bewertet/i);
      await stage.click();
      await stage.waitFor({state: 'hidden', timeout: 2500});
      await page.emulateMedia({reducedMotion: 'reduce'});
      await page.locator('#toastMessage', {hasText: 'Bewertung gespeichert'}).waitFor();
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('design „Noten aufdecken“: the first rater still sees Pott lift the lid, with an empty pot and no chips', async () => {
    const {page, context} = await openScenario('bewerten', undefined, db => { db.ratings = []; });
    try {
      await page.locator('#nextMeal [data-action="rate"]').click();
      await page.locator('#ratingModal[open]').waitFor();
      await rateAll(page, 4);
      await page.emulateMedia({reducedMotion: 'no-preference'});
      await page.click('#saveRating');
      const stage = page.locator('#scoreReveal');
      await page.locator('#scoreReveal[data-step="chips"]').waitFor();
      assert.equal(await page.locator('#scoreRevealPott svg.pott').getAttribute('aria-label'), 'Pott, das Topf-Maskottchen, hebt den Deckel');
      assert.equal(await stage.locator('.score-chip').count(), 0, 'nothing flies out of an empty pot');
      assert.equal(await stage.locator('.score-reveal-bubble').innerText(), '„Du legst vor!“');
      await page.locator('#scoreReveal[data-step="zahl"]').waitFor();
      assert.match(await page.locator('#scoreRevealTotal').innerText(), /Zwischenstand\s*4,0\s*1 von 5 haben bewertet/i);
      const bubble = await stage.locator('.score-reveal-bubble').boundingBox();
      assert.ok(bubble.x + bubble.width <= 390, `bubble fits the phone screen (right edge ${bubble.x + bubble.width})`);
      await page.screenshot({path: path.join(screenshots, 'score-reveal-first-rater.png')});
      await stage.click();
      await stage.waitFor({state: 'hidden', timeout: 2500});
      await page.emulateMedia({reducedMotion: 'reduce'});
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('design 1a/1b: while collecting the pot shows sealed, open and your own lot', async () => {
    let {page, context} = await openScenario('sammeln');
    try {
      const lots = page.locator('#rotationContent .pot-card');
      await lots.first().waitFor();
      const states = await lots.evaluateAll(cards => cards.map(card => [card.className.match(/is-(\w+)/)[1], card.querySelector('.lot-name').textContent, card.querySelector('.lot-label').textContent]));
      assert.deepEqual(states.filter(([state]) => state === 'sealed').map(([, name]) => name).sort(), ['Bea', 'Lucas', 'Peer']);
      assert.deepEqual(states.filter(([state]) => state === 'open').map(([, name, label]) => `${name} ${label}`).sort(), ['Daniel noch offen', 'Sophie noch offen', 'Tom noch offen']);
      assert.deepEqual(states.at(-1), ['missing', 'Du', 'fehlst noch'], 'your own missing lot comes last');
      assert.doesNotMatch(await page.locator('#rotationContent').innerText(), /Geheimtipp/, 'proposals stay sealed');
      await geometry(page, 'design 1a collecting');
      await screenshot(page, 'design-1a-sammeln');
      // Reiterwechsel: Die Reiter bleiben stehen (die Pille gleitet zum zweiten), nur der Inhalt wechselt.
      const tabs = page.locator('#rotationContent .pot-tabs');
      const drawnTab = await tabs.locator('[data-pot-view="drawn"]').elementHandle();
      await drawnTab.click();
      assert.match(await page.locator('#rotationContent .pot-empty').innerText(), /Noch nichts gezogen\s*Gezogen wird, sobald der Topf zu ist\./);
      assert.equal(await drawnTab.evaluate(tab => tab.isConnected && tab.getAttribute('aria-selected')), 'true', 'the tab is kept, not redrawn');
      assert.equal(await tabs.evaluate(element => new DOMMatrix(getComputedStyle(element, '::before').transform).m41 > 0), true, 'the pill sits on the second tab');
    } finally { await context.close(); }
    ({page, context} = await openScenario('abgegeben'));
    try {
      const own = page.locator('#rotationContent .pot-card.is-mine');
      await own.waitFor();
      assert.match(await own.innerText(), /Du\s*versiegelt/);
      assert.equal(await page.locator('#rotationContent .pot-card.is-missing').count(), 0);
      await geometry(page, 'design 1b submitted');
      await screenshot(page, 'design-1b-abgegeben');
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('design 3a/3b: drawn Fressung – organiser gets call, steps and the drawn list, everyone else the sealed pot', async () => {
    let {page, context} = await openScenario('gezogen');
    try {
      const hero = page.locator('#nextMeal');
      const pot = page.locator('#rotationContent');
      await hero.locator('.next-meal', {hasText: 'Lucas ist dran.'}).waitFor();
      assert.equal(await heroPill(page), 'Gezogen · Fressung 4 von 7');
      assert.equal(await page.locator('#nextMeal .hero-call, .steps-card').count(), 0, 'only the organiser calls and starts');
      assert.deepEqual(await pot.locator('.pot-tabs [role="tab"]').allInnerTexts(), ['Im Topf · 3', 'Gezogen · 4']);
      assert.equal(await pot.locator('[data-pot-view="pot"]').getAttribute('aria-selected'), 'true', 'others see the pot first');
      assert.equal(await pot.locator('.pot-card').count(), 3);
      assert.doesNotMatch(await pot.innerText(), /Izakaya Taka|Zum Goldenen Kalb|Trattoria Da Vito/, 'lots in the pot stay sealed');
      await geometry(page, 'design 3b drawn others');
      await screenshot(page, 'design-3b-gezogen-alle');
    } finally { await context.close(); }
    ({page, context} = await openScenario('gezogen', 'm3'));
    try {
      const hero = page.locator('#nextMeal');
      const pot = page.locator('#rotationContent');
      await hero.locator('.next-meal', {hasText: 'Du bist dran, Lucas.'}).waitFor();
      const call = hero.locator('.hero-call a.moment-btn');
      assert.equal(await call.getAttribute('href'), 'tel:+49301234567');
      assert.equal(await hero.locator('.hero-call-number').innerText(), '+49 30 1234567');
      assert.match(await hero.locator('.steps-card').innerText(), /Anrufen und Tisch reservieren\s*Für 7 Personen, mindestens 4 müssen kommen/);
      assert.equal(await call.evaluate(element => getComputedStyle(element).borderRadius), '999px', 'the call button is a pill like the other buttons');
      assert.match(await hero.locator('.steps-card').innerText(), /Fressung bestätigen\s*Sobald der Tisch steht\s*Bestätigen/);
      assert.equal(await hero.locator('.next-meal [data-action="confirm-meal"]').innerText(), 'Fressung bestätigen');
      assert.equal(await hero.locator('.next-meal [data-action="rotation-report"]').count(), 1, 'no table? the report flow starts right on the card');
      assert.equal(await hero.locator('[data-action="start"]').count(), 0, 'beginning waits for the confirmation');
      await page.evaluate(() => { location.hash = '#details/meal-drawn'; });
      await page.locator('#details.active').waitFor();
      assert.equal(await page.locator('#details [data-action="detail-start"]').count(), 0, 'the details wait for the confirmation too');
      await page.evaluate(() => { location.hash = '#dashboard'; });
      await hero.locator('.next-meal [data-action="confirm-meal"]').waitFor();
      assert.equal(await pot.locator('[data-pot-view="drawn"]').getAttribute('aria-selected'), 'true', 'whoever is up sees the drawn list first');
      assert.deepEqual(await pot.locator('.drawn-item h3').allInnerTexts(), ['Mamas Küche', 'Ramen Jun', 'Shabba', 'Brasserie Colette'], 'in the order they were drawn');
      assert.match(await pot.locator('.drawn-item.is-current').innerText(), /von dir[\s\S]*Dran/i);
      assert.equal(await pot.locator('.drawn-item:not(.is-current) .score-badge[role="img"]').count(), 3, 'past Fressungen show their score');
      await geometry(page, 'design 3a drawn organiser');
      await screenshot(page, 'design-3a-gezogen-orga');
      await hero.locator('.next-meal [data-action="confirm-meal"]').click();
      await hero.locator('.next-meal [data-action="start"]', {hasText: 'Fressung beginnen'}).waitFor();
      assert.equal(await heroPill(page), 'Tisch steht · Fressung 4 von 7');
      assert.equal(await hero.locator('.hero-call, [data-action="confirm-meal"]').count(), 0, 'after confirming the card only begins');
      assert.equal(await hero.locator('.steps-card .step.is-done').count(), 3);
      assert.ok(await page.evaluate(() => window.__fixture.db.meals.find(meal => meal.id === 'meal-drawn').confirmed_at), 'the confirmation is stored');
      await geometry(page, 'design 3a confirmed organiser');
      await screenshot(page, 'design-3a-bestaetigt-orga');
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('design 3a without a phone number: the map keeps its height above the hint', async () => {
    const {page, context} = await openScenario('gezogen', 'm3', db => { db.restaurant_contacts[0].phone = null; });
    try {
      const hero = page.locator('#nextMeal');
      await hero.locator('.hero-hint', {hasText: 'Keine Telefonnummer in OpenStreetMap.'}).waitFor();
      assert.equal(await hero.locator('.next-meal .mini-map').evaluate(element => element.offsetHeight), 120, 'the map does not shrink into a strip');
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('design 4a + „Dialog · Bewerten“: scores stay locked until you rate; the sheet says what is missing and weighs food ×3', async () => {
    const {page, context} = await openScenario('bewerten');
    try {
      const hero = page.locator('#nextMeal');
      await hero.locator('.locked', {hasText: 'Erst bewerten, dann gucken.'}).waitFor();
      assert.equal(await heroPill(page), 'Läuft · Bewertung offen');
      assert.match(await hero.locator('.hero-panel').innerText(), /1 von 5\s*haben bewertet/);
      assert.equal(await hero.locator('.interim-score, .vote-pills, .hero-quote').count(), 0, 'no scores before the own rating');
      assert.doesNotMatch(await hero.innerText(), /Die Butter/, 'comments stay hidden too');
      await geometry(page, 'design 4a running unrated');
      await screenshot(page, 'design-4a-laeuft-offen');
      assert.equal(await hero.locator('.next-meal-flip, .turn-btn').count(), 0, 'the running card cannot be turned');

      await hero.locator('[data-action="rate"]').click();
      await page.locator('#ratingModal[open]').waitFor();
      const save = page.locator('#saveRating');
      const note = page.locator('#ratingNote');
      const status = page.locator('#ratingStatus');
      const tap = (category, score) => page.locator(`[data-rating="${category}"] [data-score="${score}"]`).click();
      assert.equal(await save.innerText(), 'Noch 4 Kategorien bewerten');
      assert.ok(await save.isDisabled(), 'nothing to submit yet');
      assert.equal(await note.innerText(), '–');
      assert.equal(await status.innerText(), 'Noch Essen, Service, Ambiente und Preis-Leistung offen.');
      await tap('food', 5);
      assert.equal(await save.innerText(), 'Noch 3 Kategorien bewerten');
      await tap('service', 4);
      await tap('ambience', 4);
      assert.equal(await save.innerText(), 'Noch Preis-Leistung bewerten', 'a single missing category is named');
      assert.equal(await status.innerText(), 'Noch Preis-Leistung offen.');
      assert.equal(await page.locator('#ratingMascot').getAttribute('data-mood'), 'kritisch');
      await tap('value_for_money', 4);
      assert.ok(await save.isEnabled());
      assert.equal(await save.innerText(), 'Bewertung abgeben');
      assert.equal(await note.innerText(), '4,5', 'food counts three times: (3 × 5 + 4 + 4 + 4) / 6');
      assert.equal(await status.innerText(), '„boch boch! Ein Fest.“');
      assert.equal(await page.locator('#ratingMascot').getAttribute('data-mood'), 'begeistert');
      await geometry(page, 'design rating sheet', {dialog: true});
      await screenshot(page, 'design-bewerten');
      await save.click();
      await page.locator('#ratingModal .modal-message', {hasText: 'Kommentar'}).waitFor();
      assert.ok(await page.locator('#ratingModal').evaluate(dialog => dialog.open), 'without a comment the sheet stays open');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'ratingComment');
      await page.fill('#ratingComment', 'Steak top.');
      await save.click();
      await page.locator('#ratingModal').waitFor({state: 'hidden'});
      await hero.locator('.own-note', {hasText: '4,5'}).waitFor();
      assert.equal(await heroPill(page), 'Läuft · 2 von 5 bewertet');
      await page.locator('#rotationHint', {hasText: '„boch boch! Ein Fest.“'}).waitFor();
      assert.equal(await hero.locator('.next-meal-flip, .turn-btn').count(), 0, 'after rating the card still has no back');
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('design 4b: after rating the card shows your note, the others’ totals, who is missing and the latest comment', async () => {
    let {page, context} = await openScenario('bewertet');
    try {
      const hero = page.locator('#nextMeal');
      await hero.locator('.own-note').waitFor();
      assert.equal(await heroPill(page), 'Läuft · 2 von 5 bewertet');
      assert.match(await hero.locator('.own-note').innerText(), /Deine Note\s*3,8\s*von 5/i);
      assert.deepEqual(await hero.locator('.note-bar > b').allInnerTexts(), ['4,0', '3,5', '4,5', '3,0']);
      assert.deepEqual(await hero.locator('.vote-pill').evaluateAll(pills => pills.map(pill => pill.getAttribute('aria-label'))), ['Du: 3,8', 'Bea: 4,3']);
      assert.equal(await hero.locator('.vote-missing').innerText(), 'Lucas, Sophie & Tom fehlen');
      assert.match(await hero.locator('.hero-quote').innerText(), /„Die Butter!“[\s\S]*Bea · Essen 4,5 Sterne/, 'the latest comment of someone else');
      await geometry(page, 'design 4b running rated');
      await screenshot(page, 'design-4b-laeuft-bewertet');
      await hero.locator('[data-action="open-meal"]:visible', {hasText: 'Alle Bewertungen ansehen'}).click();
      await page.locator('#details.active').waitFor();
      assert.equal(await page.locator('#detailsTitle').innerText(), 'Brasserie Colette');
    } finally { await context.close(); }
    ({page, context} = await openScenario('bewertet', 'm5'));
    try {
      const hero = page.locator('#nextMeal');
      await hero.locator('.locked', {hasText: 'Du warst nicht dabei.'}).waitFor();
      assert.equal(await heroPill(page), 'Läuft · 2 von 5 bewertet');
      assert.equal(await hero.locator('[data-action="rate"], .own-note, .vote-pills, .hero-quote').count(), 0, 'who was not there neither rates nor sees scores');
      await hero.locator('[data-action="open-meal"]:visible', {hasText: 'Zur Fressung'}).click();
      await page.locator('#details.active').waitFor();
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('design „Statistik“: scope switches between all rotations and the current one; critics run from strict to lenient', async () => {
    // Eine Sonder-Fressung außerhalb der Rotation, bei der Tom eine 1,0 vergibt.
    const {page, context} = await openScenario('ziehen', undefined, db => {
      db.meals.push({id: 'sonder', restaurant_name: 'Sonder-Fressung', place: 'Berlin', maps_url: null, note: 'Geburtstag', creator_member_id: 'm2', is_neutral: false,
        status: 'completed', created_at: '2026-09-01T12:00:00Z', started_at: '2026-09-02T18:00:00Z', completed_at: '2026-09-03T18:00:00Z'});
      db.meal_participants.push({meal_id: 'sonder', member_id: 'm2'}, {meal_id: 'sonder', member_id: 'm1'});
      db.ratings.push(makeReview('sonder', 'm1', [1, 1, 1, 1], 'Nie wieder'), makeReview('sonder', 'm2', [5, 5, 5, 5], 'Eigene Fressung'));
    });
    try {
      await navigate(page, 'stats');
      const scope = page.locator('#statsScope [data-action="stats-scope"]');
      const critics = () => page.locator('#criticStats .critic-name').allInnerTexts();
      assert.deepEqual(await scope.allInnerTexts(), ['Alle Rotationen', 'Rotation 1']);
      assert.equal(await scope.first().getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('#statsMeals').innerText(), '4');
      assert.equal(await page.locator('#statsGroupAverage').innerText(), '3,2');
      assert.deepEqual(await page.locator('#criticStats .critic-scale span').allInnerTexts(), ['← streng', 'gnädig →']);
      assert.deepEqual(await critics(), ['Tom', 'Bea', 'Lucas', 'Daniel', 'Du', 'Peer', 'Sophie'], 'Tom’s 1,0 makes him the strictest overall');
      assert.equal(await page.locator('#criticStats .critic.is-me .critic-value').innerText(), '3,9');
      await geometry(page, 'design statistik all');
      await screenshot(page, 'design-statistik');
      await scope.nth(1).click();
      await page.locator('#statsScope [data-scope="rotation"][aria-pressed="true"]').waitFor();
      assert.equal(await page.evaluate(() => document.activeElement.dataset.scope), 'rotation', 'focus stays on the scope switch');
      assert.equal(await page.locator('#statsMeals').innerText(), '3', 'the special meal is not part of rotation 1');
      assert.equal(await page.locator('#statsGroupAverage').innerText(), '4,0');
      assert.deepEqual(await critics(), ['Bea', 'Lucas', 'Daniel', 'Du', 'Peer', 'Tom', 'Sophie']);
      await geometry(page, 'design statistik rotation');
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('design „Statistik“: with two rotations the right half becomes a picker for earlier rotations', async () => {
    const {page, context} = await openScenario('ziehen', undefined, db => {
      db.rotations = [{...db.rotations[0], status: 'finished'}, {id: 'rot-2', number: 2, status: 'running', paused: false, next_draw_on: null, submit_until: null}];
      db.rotation_entries.filter(entry => entry.state === 'pot').forEach(entry => { entry.rotation_id = 'rot-2'; });
      const moved = db.rotation_entries.find(entry => entry.state === 'done');
      moved.rotation_id = 'rot-2';
    });
    try {
      await navigate(page, 'stats');
      const pick = async number => {
        await page.locator('#statsScope .stats-scope-toggle').click();
        await page.locator(`#statsScope .stats-scope-menu [data-scope="${number}"]`).click();
      };
      await page.locator('#statsScope .stats-scope-toggle').click();
      assert.deepEqual(await page.locator('#statsScope .stats-scope-menu button').allInnerTexts(), ['Rotation 2', 'Rotation 1']);
      await geometry(page, 'design statistik menu open');
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#statsScope .stats-scope-menu').isHidden(), true, 'Escape closes the menu');
      assert.equal(await page.locator('#statsMeals').innerText(), '3');
      await pick(1);
      await page.locator('#statsScope [data-scope="rotation"].active', {hasText: 'Rotation 1'}).waitFor();
      assert.equal(await page.locator('#statsMeals').innerText(), '2');
      await pick(2);
      await page.locator('#statsScope [data-scope="rotation"].active', {hasText: 'Rotation 2'}).waitFor();
      assert.equal(await page.locator('#statsMeals').innerText(), '1');
      assert.match(await page.locator('#topMeals').innerText(), /Rotation 2/);
      await page.locator('#statsScope [data-scope="all"]').click();
      assert.equal(await page.locator('#statsMeals').innerText(), '3');
      await geometry(page, 'design statistik picker');
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });

  await check('design „Grundlagen“: Bricolage Grotesque, Inter and Fraunces italic are served locally and load', async () => {
    const {page, context} = await open();
    try {
      const faces = await page.evaluate(async () => {
        await Promise.all([...document.fonts].map(face => face.load().catch(() => null)));
        return [...document.fonts].map(face => `${face.family.replaceAll('"', '')} ${face.style} ${face.status}`).sort();
      });
      assert.deepEqual(faces, ['Bricolage Grotesque normal loaded', 'Fraunces italic loaded', 'Inter normal loaded']);
    } finally { await context.close(); }
  });

  await check('dev build replaces Supabase with test data, keeps its own storage and switches test cases', async () => {
    const {execFileSync} = require('node:child_process');
    const site = await fs.mkdtemp(path.join(os.tmpdir(), 'connoisseure-dev-build-'));
    for (const entry of ['index.html', 'app.js', 'styles.css', 'chevron.svg', 'sw.js', 'manifest.webmanifest', 'icons', 'fonts', 'demo', 'tests/scenarios.js', 'tests/supabase-fixture.js']) {
      await fs.cp(path.join(root, entry), path.join(site, entry), {recursive: true}).catch(error => { if (error.code !== 'ENOENT') throw error; });
    }
    execFileSync('bash', [path.join(root, '.github/scripts/build-pages.sh'), site, 'testsha', 'dev']);
    const devServer = http.createServer(async (request, response) => {
      const file = path.join(site, decodeURIComponent(new URL(request.url, 'http://localhost').pathname.replace(/^\/Connoisseure\/dev\//, '')) || 'index.html');
      try {
        const body = await fs.readFile(file.endsWith(path.sep) ? path.join(file, 'index.html') : file);
        response.setHeader('Content-Type', file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html');
        response.end(body);
      } catch { response.writeHead(404); response.end(); }
    });
    await new Promise(resolve => devServer.listen(0, '127.0.0.1', resolve));
    const context = await browser.newContext({viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true, reducedMotion: 'reduce'});
    const external = [];
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.hostname === '127.0.0.1') return route.continue();
      external.push(url.href);
      return route.abort();
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      const base = `http://127.0.0.1:${devServer.address().port}/Connoisseure/dev/`;
      await page.addInitScript(() => { if (!localStorage.getItem('connoisseure.member-id')) localStorage.setItem('connoisseure.member-id', 'echte-id'); });
      await page.goto(`${base}?fall=gezogen`);
      await page.locator('body.is-authenticated').waitFor();
      await page.locator('.demo-bar').waitFor();
      assert.equal(await page.locator('#demoScenario').inputValue(), 'gezogen');
      // Ein Gerät, das die Ziehung noch nicht gesehen hat, zeigt kurz die Karte davor und dreht sie dann um.
      await page.locator('#nextMeal', {hasText: 'Brasserie Colette'}).waitFor();
      assert.equal(new URL(page.url()).search, '', 'Testfall-Parameter wird aus der Adresse entfernt');
      const stored = await page.evaluate(() => Object.getOwnPropertyDescriptor(window, 'localStorage').value.getItem.call(null, 'connoisseure.member-id'));
      assert.equal(stored, 'm4');
      const scenarioLabel = () => page.locator('#demoScenario option:checked').innerText();
      assert.equal(await scenarioLabel(), '3b · Lucas ist gezogen');
      // Personenwechsel behält den Stand des Testfalls und zeigt die Nummer aus Sicht der neuen Person.
      await page.evaluate(() => { window.__fixture.db.meals[0].note = 'Bleibt beim Wechsel.'; });
      await Promise.all([page.waitForEvent('load'), page.selectOption('#demoMember', 'm3')]);
      await page.locator('body.is-authenticated').waitFor();
      assert.equal(await page.locator('#demoMember').inputValue(), 'm3');
      assert.equal(await scenarioLabel(), '3a · Lucas ist gezogen');
      assert.match(await page.locator('.demo-bar p').innerText(), /^Aus Sicht von Cerell: /);
      assert.equal(await page.evaluate(() => window.__fixture.db.meals[0].note), 'Bleibt beim Wechsel.');
      await page.locator('#nextMeal', {hasText: 'Du bist dran'}).waitFor();
      await Promise.all([page.waitForEvent('load'), page.selectOption('#demoScenario', 'sammeln')]);
      await page.locator('body.is-authenticated').waitFor();
      assert.equal(await page.locator('#demoScenario').inputValue(), 'sammeln');
      assert.match(await page.locator('.demo-bar p').innerText(), /Frist in 5 Tagen/);
      assert.match(await page.locator('#dashboard').innerText(), /Vorschlag/);
      // Änderungen bleiben nach dem Neuladen erhalten, „Neu“ setzt den Testfall zurück.
      await page.evaluate(() => { window.__fixture.db.members[0].display_name = 'Tommy'; });
      await page.reload();
      await page.locator('body.is-authenticated').waitFor();
      assert.equal(await page.evaluate(() => window.__fixture.db.members[0].display_name), 'Tommy');
      await Promise.all([page.waitForEvent('load'), page.click('#demoReset')]);
      await page.locator('body.is-authenticated').waitFor();
      assert.equal(await page.evaluate(() => window.__fixture.db.members[0].display_name), 'Tom');
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({path: path.join(screenshots, 'dev-build-oben.png')});
      await geometry(page, 'dev build 390');
      await screenshot(page, 'dev-build-sammeln');
      assert.ok(!external.some(url => url.includes('supabase')), `Supabase darf in dev nicht geladen werden: ${external.join(', ')}`);
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
      await new Promise(resolve => devServer.close(resolve));
      await fs.rm(site, {recursive: true, force: true});
    }
  });

  await check('HTML selectors, unique IDs, labels and Pages relative assets', async () => {
    const {page, context} = await open();
    try {
      const errors = await page.evaluate(() => {
        const ids = [...document.querySelectorAll('[id]')].map(element => element.id);
        const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
        const badLabels = [...document.querySelectorAll('label[for]')].filter(label => !document.getElementById(label.htmlFor)).length;
        const badIcons = [...document.querySelectorAll('use')].filter(use => !document.querySelector(use.getAttribute('href'))).length;
        return {duplicates, badLabels, badIcons};
      });
      assert.deepEqual(errors, {duplicates: [], badLabels: 0, badIcons: 0});
      const html = await fs.readFile(path.join(root, 'index.html'), 'utf8');
      assert.ok(html.includes('href="./styles.css"') && html.includes('src="./app.js"'));
      assert.ok(!html.includes('<style>') && !html.includes('style='));
      const css = await fs.readFile(path.join(root, 'styles.css'), 'utf8');
      assert.ok(css.includes('url("./chevron.svg")'));
      assert.ok((await fs.readFile(path.join(root, 'chevron.svg'), 'utf8')).startsWith('<svg'));
      const contrast = await page.evaluate(() => {
        const css = getComputedStyle(document.documentElement);
        const luminance = token => {
          const rgb = css.getPropertyValue(token).trim().slice(1).match(/../g)
            .map(value => parseInt(value, 16) / 255)
            .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
          return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
        };
        return ['--ink', '--muted', '--gold', '--warning', '--error', '--sage-dark']
          .map(token => (luminance('--card') + 0.05) / (luminance(token) + 0.05));
      });
      assert.ok(contrast.every(ratio => ratio >= 4.5), 'text tokens must contrast with card surfaces');
      assert.deepEqual(pageErrors, []);
    } finally { await context.close(); }
  });
})().catch(error => {
  failures.push({name: 'Harness', error: error.stack});
  console.error(error.stack);
}).finally(async () => {
  const browserVersion = browser?.version();
  await browser?.close();
  if (server) await new Promise(resolve => server.close(resolve));
  await fs.writeFile(path.join(screenshots, 'report.json'), JSON.stringify({
    browser: process.env.BROWSER_ENGINE || process.env.BROWSER_CHANNEL || 'msedge',
    browserVersion, checks, fixtureSessions, screenshotCount, failures, pageErrors, widths
  }, null, 2));
  console.log(`${checks} checks passed; ${failures.length} failed. Screenshots: ${screenshots}`);
  process.exitCode = failures.length ? 1 : 0;
});
