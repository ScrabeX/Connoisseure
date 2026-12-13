'use strict';

// Öffnet die App in einem sichtbaren Browser mit Testdaten zum Durchklicken.
// Jede Anfrage nach außen wird abgefangen: Supabase ersetzt die Test-Fixture, OSM-Dienste liefern Platzhalter,
// alles andere wird blockiert. Es landet nichts in der echten Datenbank und niemand bekommt Push-Nachrichten.
// Jeder Tab öffnet mit „Untersuchen“ und der Geräte-Symbolleiste im iPhone-16-Modus, mit --desktop ohne Geräteansicht.
// Aufruf: npm --prefix tests run preview            (alle Fälle als Tabs)
//         npm --prefix tests run preview -- gezogen [ziehen …] [--desktop]

const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const {chromium} = require('playwright');

const root = path.resolve(__dirname, '..');
const blankTile = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');
const servedFiles = ['index.html', 'app.js', 'styles.css', 'chevron.svg', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/badge-96.png', 'fonts/bricolage-grotesque.woff2', 'fonts/fraunces-italic.woff2', 'fonts/inter.woff2'];
const contentTypes = {'.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json'};

const names = ['Tom', 'Bea', 'Lucas', 'Cerell', 'Peer', 'Sophie', 'Daniel'];
const idOf = name => `m${names.indexOf(name) + 1}`;
const daysFromNow = days => new Date(Date.now() + days * 86400000).toISOString();
const osmLink = (lat, lon) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=18/${lat}/${lon}`;

const proposals = {
  Tom: {restaurant_name: 'Izakaya Taka', place: 'Berlin-Kreuzberg', maps_url: osmLink(52.4986, 13.4189), note: 'Holzkohle-Yakitori und Sake bis Mitternacht.'},
  Lucas: {restaurant_name: 'Brasserie Colette', place: 'Berlin-Mitte', maps_url: osmLink(52.5316, 13.3847), note: 'Steak Frites, salzige Butter und ein Sommelier mit Humor.'},
  Sophie: {restaurant_name: 'Zum Goldenen Kalb', place: 'Berlin-Prenzlauer Berg', maps_url: osmLink(52.5389, 13.4246), note: 'Perfekt für die letzte Fressung vor Weihnachten.'},
  Daniel: {restaurant_name: 'Trattoria Da Vito', place: 'Berlin-Neukölln', maps_url: osmLink(52.4811, 13.4352), note: 'Pasta wie bei Nonna.'}
};
const finishedMeals = [
  {host: 'Bea', restaurant_name: 'Mamas Küche', place: 'Berlin-Wedding', maps_url: osmLink(52.5502, 13.3591), days: -70, note: 'Die beste Lasagne der Stadt.', raters: {Tom: [5, 4, 4, 5], Lucas: [4.5, 4, 3.5, 4], Peer: [4, 5, 4, 4.5]}},
  {host: 'Cerell', restaurant_name: 'Ramen Jun', place: 'Berlin-Friedrichshain', maps_url: osmLink(52.5121, 13.4542), days: -42, note: 'Tonkotsu, bis der Löffel steht.', raters: {Tom: [4.5, 3, 3, 4], Sophie: [5, 3.5, 3, 4.5]}},
  {host: 'Peer', restaurant_name: 'Shabba', place: 'Berlin-Schöneberg', maps_url: osmLink(52.4897, 13.3527), days: -14, note: 'Levante-Küche zum Teilen.', raters: {Bea: [3.5, 4, 4.5, 3], Daniel: [4, 4, 4, 3.5], Lucas: [3, 3.5, 4, 3]}}
];

function baseData() {
  const meals = [];
  const participants = [];
  const ratings = [];
  const doneEntries = finishedMeals.map(({host, raters, days, ...meal}) => {
    const mealId = `meal-${idOf(host)}`;
    meals.push({id: mealId, ...meal, creator_member_id: idOf(host), is_neutral: false, status: 'completed',
      created_at: daysFromNow(days - 7), started_at: daysFromNow(days), completed_at: daysFromNow(days + 1)});
    [host, ...Object.keys(raters)].forEach(name => participants.push({meal_id: mealId, member_id: idOf(name)}));
    Object.entries(raters).forEach(([name, [food, service, ambience, value]]) => ratings.push({meal_id: mealId, member_id: idOf(name),
      food, service, ambience, value_for_money: value, comment: 'Gerne wieder.', rated_at: daysFromNow(days + 1)}));
    return {id: `entry-${idOf(host)}`, rotation_id: 'rot-1', member_id: idOf(host), restaurant_name: meal.restaurant_name, place: meal.place,
      maps_url: meal.maps_url, note: meal.note, state: 'done', away: false, meal_id: mealId, drawn_at: daysFromNow(days - 7), submitted_at: daysFromNow(-90)};
  });
  const potEntries = Object.entries(proposals).map(([name, proposal]) => ({id: `entry-${idOf(name)}`, rotation_id: 'rot-1', member_id: idOf(name),
    ...proposal, state: 'pot', away: name === 'Daniel', meal_id: null, drawn_at: null, submitted_at: daysFromNow(-90)}));
  return {
    members: names.map((display_name, index) => ({id: `m${index + 1}`, display_name, is_active: true, can_draw: display_name === 'Cerell', created_at: daysFromNow(-400)})),
    meals,
    meal_participants: participants,
    ratings,
    saved_restaurants: [
      {id: 'saved-1', member_id: idOf('Tom'), restaurant_name: 'Kin Dee', place: 'Berlin-Tiergarten', maps_url: null, note: 'Thai, unbedingt reservieren.', created_at: daysFromNow(-20), shared_at: null},
      {id: 'saved-2', member_id: idOf('Tom'), restaurant_name: 'Lode & Stijn', place: 'Berlin-Kreuzberg', maps_url: null, note: null, created_at: daysFromNow(-5), shared_at: null}
    ],
    rotations: [{id: 'rot-1', number: 1, status: 'running', paused: false, next_draw_on: null, submit_until: null}],
    rotation_entries: [...doneEntries, ...potEntries],
    restaurant_contacts: [{place_key: 'brasserie colette|berlin-mitte', phone: '+49 30 1234567', website: 'https://example.org',
      opening_hours: 'Tu-Sa 18:00-23:00', osm_ref: 'node/1', updated_at: daysFromNow(-1)}]
  };
}

function drawLucas(db) {
  const entry = db.rotation_entries.find(item => item.member_id === idOf('Lucas'));
  Object.assign(entry, {state: 'drawn', meal_id: 'meal-drawn', drawn_at: daysFromNow(-2)});
  db.meals.unshift({id: 'meal-drawn', restaurant_name: entry.restaurant_name, place: entry.place, maps_url: entry.maps_url, note: entry.note,
    creator_member_id: entry.member_id, is_neutral: false, status: 'waiting', created_at: daysFromNow(-2), started_at: null, completed_at: null});
  return db.meals[0];
}

const scenarios = {
  gezogen: {hint: 'Lucas ist gezogen, die Fressung wartet auf den Start. „Fressung beginnen“ als Tom zeigt nur einen Hinweis; über „Vorname wechseln“ zu Lucas wechseln, dann startet sie wirklich.', build() {
    const db = baseData();
    drawLucas(db);
    return db;
  }},
  bewerten: {hint: 'Die Fressung bei Lucas läuft, du (Tom) hast noch nicht bewertet.', build() {
    const db = baseData();
    const meal = drawLucas(db);
    Object.assign(meal, {status: 'running', started_at: daysFromNow(0)});
    ['Lucas', 'Tom', 'Bea', 'Sophie'].forEach(name => db.meal_participants.push({meal_id: meal.id, member_id: idOf(name)}));
    db.ratings.push({meal_id: meal.id, member_id: idOf('Bea'), food: 4.5, service: 4, ambience: 5, value_for_money: 3.5, comment: 'Die Butter!', rated_at: daysFromNow(0)});
    return db;
  }},
  ziehen: {hint: 'Niemand ist dran, es kann gezogen werden. Ziehen darf nur Cerell: über „Vorname wechseln“ zu Cerell wechseln.', build: baseData},
  sammeln: {hint: 'Neue Rotation: Bea, Lucas und Peer haben schon abgegeben, du (Tom) noch nicht.', build() {
    const db = baseData();
    const deadline = new Date(daysFromNow(5));
    deadline.setHours(20, 0, 0, 0);
    db.rotations = [{...db.rotations[0], status: 'finished'}, {id: 'rot-2', number: 2, status: 'collecting', paused: false, next_draw_on: null, submit_until: deadline.toISOString()}];
    db.rotation_entries = db.rotation_entries.filter(entry => entry.state === 'done').concat(['Bea', 'Lucas', 'Peer'].map(name => ({
      id: `entry-2-${idOf(name)}`, rotation_id: 'rot-2', member_id: idOf(name), restaurant_name: `Tipp von ${name}`, place: 'Berlin', maps_url: null,
      note: 'Verdeckt bis alle abgegeben haben.', state: 'pot', away: false, meal_id: null, drawn_at: null, submitted_at: daysFromNow(-1)})));
    return db;
  }},
  abgegeben: {hint: 'Wie „sammeln“, aber du (Tom) hast schon abgegeben: Die Karte zeigt deinen Vorschlag mit Plädoyer und goldenem Ticket.', build() {
    const db = scenarios.sammeln.build();
    db.rotation_entries.push({id: `entry-2-${idOf('Tom')}`, rotation_id: 'rot-2', member_id: idOf('Tom'), ...proposals.Tom,
      state: 'pot', away: false, ticket_used: false, meal_id: null, drawn_at: null, submitted_at: daysFromNow(0)});
    return db;
  }},
  statistik: {hint: 'Rotation 1 ist vorbei, Rotation 2 läuft mit einer abgeschlossenen Fressung: In der Statistik lässt sich rechts die Rotation wählen.', build() {
    const db = baseData();
    db.rotations = [{...db.rotations[0], status: 'finished'}, {id: 'rot-2', number: 2, status: 'running', paused: false, next_draw_on: null, submit_until: null}];
    db.rotation_entries.find(entry => entry.member_id === idOf('Peer')).rotation_id = 'rot-2';
    db.rotation_entries.filter(entry => entry.state === 'pot').forEach(entry => { entry.rotation_id = 'rot-2'; });
    return db;
  }},
  neu: {hint: 'Alle waren dran, die Rotation ist vorbei. Jetzt kann eine neue Rotation gestartet werden.', build() {
    const db = baseData();
    db.rotation_entries.forEach(entry => { entry.state = 'done'; });
    return db;
  }}
};

function serve() {
  const server = http.createServer(async (request, response) => {
    const file = new URL(request.url, 'http://localhost').pathname.replace(/^\/Connoisseure\//, '') || 'index.html';
    if (!servedFiles.includes(file)) {
      response.writeHead(404);
      response.end();
      return;
    }
    response.setHeader('Content-Type', contentTypes[path.extname(file)]);
    response.end(await fs.readFile(path.join(root, file)));
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

async function fulfillExternal(route) {
  const url = new URL(route.request().url());
  const json = body => route.fulfill({contentType: 'application/json', headers: {'Access-Control-Allow-Origin': '*'}, body: JSON.stringify(body)});
  if (url.hostname === '127.0.0.1') return route.continue();
  if (url.hostname === 'cdn.jsdelivr.net' && url.pathname.startsWith('/npm/@supabase/')) {
    return route.fulfill({contentType: 'application/javascript', body: await fs.readFile(path.join(__dirname, 'supabase-fixture.js'), 'utf8')});
  }
  if (url.hostname === 'cdn.jsdelivr.net' && url.pathname.startsWith('/npm/leaflet@1.9.4/dist/')) {
    const file = path.join(__dirname, 'node_modules', 'leaflet', 'dist', path.basename(url.pathname));
    return route.fulfill({contentType: file.endsWith('.css') ? 'text/css' : 'application/javascript', headers: {'Access-Control-Allow-Origin': '*'}, body: await fs.readFile(file)});
  }
  if (url.hostname === 'tile.openstreetmap.org') return route.fulfill({contentType: 'image/png', body: blankTile});
  if (url.hostname === 'www.openstreetmap.org' && url.pathname === '/export/embed.html') {
    return route.fulfill({contentType: 'text/html', body: '<!doctype html><title>Kartenvorschau (Testmodus)</title><p style="font:14px sans-serif;color:#626b63">Karte im Testmodus</p>'});
  }
  // Suche im „Fressung vorschlagen“-Dialog: Der eingegebene Name kommt als Treffer zurück.
  if (url.hostname === 'photon.komoot.io') {
    const name = url.searchParams.get('q') || 'Testrestaurant';
    return json({type: 'FeatureCollection', features: [{type: 'Feature', geometry: {type: 'Point', coordinates: [13.405, 52.52]},
      properties: {name, street: 'Teststraße', housenumber: '1', postcode: '10115', city: 'Berlin', country: 'Deutschland'}}]});
  }
  if (url.hostname === 'nominatim.openstreetmap.org') return json([]);
  if (url.hostname === 'overpass-api.de') return json({elements: []});
  return route.abort();
}

// Gerätedaten wie in der eingebauten Liste von Chrome 158 (DevTools, Geräteansicht).
const IPHONE_16 = {
  title: 'iPhone 16', type: 'phone',
  'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  capabilities: ['touch', 'mobile'],
  screen: {'device-pixel-ratio': 3, vertical: {width: 393, height: 852}, horizontal: {width: 852, height: 393}},
  modes: [
    {title: 'default', orientation: 'vertical', 'safe-area-insets': {left: 0, top: 59, right: 0, bottom: 34}, cutout: {shape: 'pill', x: 134, y: 11, width: 125, height: 37, 'border-radius': 19}},
    {title: 'default', orientation: 'horizontal', 'safe-area-insets': {left: 59, top: 0, right: 59, bottom: 21}}
  ],
  'show-by-default': true, 'dual-screen': false, 'foldable-screen': false, show: 'Default',
  'user-agent-metadata': {platform: 'iOS', platformVersion: '18.5', architecture: '', model: 'iPhone', mobile: true}
};

// Frisches Chrome-Profil, in dem DevTools die Geräteansicht mit dem iPhone 16 schon eingeschaltet hat.
// Das Gerät muss in der Geräteliste stehen, sonst setzt DevTools die Auswahl beim ersten Start zurück.
async function devtoolsProfile(desktop) {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'connoisseure-preview-'));
  await fs.mkdir(path.join(profile, 'Default'));
  await fs.writeFile(path.join(profile, 'Default', 'Preferences'), JSON.stringify({devtools: {preferences: {
    'emulation.show-device-mode': String(!desktop),
    'emulation.device-mode-value': JSON.stringify({device: IPHONE_16.title, orientation: 'vertical', mode: 'default'}),
    'standard-emulated-device-list': JSON.stringify([IPHONE_16]),
    currentDockState: '"right"'
  }}}));
  return profile;
}

(async () => {
  const args = process.argv.slice(2);
  const requested = args.filter(arg => !arg.startsWith('--'));
  const unknown = requested.filter(name => !scenarios[name]);
  if (unknown.length) {
    console.error(`Unbekannter Fall „${unknown.join(', ')}“. Möglich: ${Object.keys(scenarios).join(', ')}`);
    process.exit(1);
  }
  const scenarioNames = requested.length ? requested : Object.keys(scenarios);
  const desktop = args.includes('--desktop');
  const server = await serve();
  const profile = await devtoolsProfile(desktop);
  // Ohne Service Worker gibt es keine echten Push-Abos.
  const context = await chromium.launchPersistentContext(profile, {
    headless: false,
    channel: process.env.BROWSER_CHANNEL || (process.platform === 'darwin' ? 'chrome' : 'msedge'),
    viewport: null,
    serviceWorkers: 'block',
    args: ['--auto-open-devtools-for-tabs', `--window-size=${desktop ? '1600,1000' : '1280,1000'}`]
  });
  await context.route('**/*', fulfillExternal);
  process.on('SIGINT', () => void context.close());
  context.on('close', () => {
    server.close();
    // Chrome schreibt beim Beenden noch ins Profil; ein Rest im Temp-Ordner wäre harmlos.
    fs.rm(profile, {recursive: true, force: true, maxRetries: 10, retryDelay: 200}).catch(() => {});
  });
  const startPage = context.pages()[0];
  const drawOrder = names.map(idOf).sort(() => Math.random() - 0.5);
  for (const scenarioName of scenarioNames) {
    const page = await context.newPage();
    // Jeder Tab hat eigene Testdaten; der Fall steht im Tab-Titel.
    await page.addInitScript(({db, options, member, label}) => {
      window.__fixtureData = db;
      window.__fixtureOptions = options;
      if (!localStorage.getItem('connoisseure.member-id')) localStorage.setItem('connoisseure.member-id', member);
      document.addEventListener('DOMContentLoaded', () => { document.title = `${label} · Testmodus`; });
    }, {db: scenarios[scenarioName].build(), options: {drawOrder}, member: idOf('Tom'), label: scenarioName});
    page.on('close', () => { if (!context.pages().length) void context.close(); });
    await page.goto(`http://127.0.0.1:${server.address().port}/Connoisseure/`);
    console.log(`Tab „${scenarioName}“: ${scenarios[scenarioName].hint}`);
  }
  await startPage?.close();
  await context.pages()[0].bringToFront();
  console.log('Neu laden setzt die Testdaten des Tabs zurück. Zum Beenden das Browserfenster schließen.');
})().catch(error => {
  console.error(error);
  process.exit(1);
});
