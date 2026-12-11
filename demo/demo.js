// Testmodus der dev-Version (scrabex.github.io/Connoisseure/dev/).
// Wird nur in die dev-Version eingebaut (siehe .github/workflows/deploy-pages.yml) und ersetzt dort Supabase
// durch die Test-Fixture mit den Testdaten aus tests/scenarios.js. Nichts landet in der echten Datenbank,
// niemand bekommt Push-Nachrichten. Änderungen bleiben auf diesem Gerät, bis „Zurücksetzen“ gedrückt wird.
(() => {
  'use strict';
  const {scenarios, defaultScenario} = window.ConnoisseureScenarios;
  const realStorage = window.localStorage;
  const PREFIX = 'connoisseure-dev:';
  const STATE_KEY = 'demo.state';
  const SCENARIO_KEY = 'demo.scenario';

  // Eigener Bereich im localStorage, damit sich dev und die echte App auf derselben Domain nicht in die Quere kommen.
  const storage = {
    getItem: key => realStorage.getItem(PREFIX + key),
    setItem: (key, value) => realStorage.setItem(PREFIX + key, String(value)),
    removeItem: key => realStorage.removeItem(PREFIX + key),
    clear: () => Object.keys(realStorage).filter(key => key.startsWith(PREFIX)).forEach(key => realStorage.removeItem(key)),
    key: index => Object.keys(realStorage).filter(key => key.startsWith(PREFIX))[index]?.slice(PREFIX.length) ?? null,
    get length() { return Object.keys(realStorage).filter(key => key.startsWith(PREFIX)).length; }
  };
  Object.defineProperty(window, 'localStorage', {value: storage, configurable: true});

  const params = new URLSearchParams(location.search);
  const requested = params.get('fall');
  let key = scenarios[requested] ? requested : storage.getItem(SCENARIO_KEY);
  if (!scenarios[key]) key = defaultScenario;
  const scenario = scenarios[key];
  let leaving = false;
  const choose = (next, {reload = true} = {}) => {
    leaving = reload;
    storage.removeItem(STATE_KEY);
    storage.setItem(SCENARIO_KEY, next);
    storage.setItem('connoisseure.member-id', scenarios[next].member);
    if (reload) location.reload();
  };
  if (key !== storage.getItem(SCENARIO_KEY) || requested) choose(key, {reload: false});
  if (requested) history.replaceState(null, '', location.pathname + location.hash);

  const fresh = scenario.build();
  let db = fresh.db;
  try {
    const saved = JSON.parse(storage.getItem(STATE_KEY) || 'null');
    if (saved?.scenario === key) db = saved.db;
  } catch { /* kaputter Stand: frisch anfangen */ }
  const photos = db.ratings.filter(rating => rating.photo_path).flatMap(rating => [rating.photo_path, `${rating.photo_path}-thumb.jpg`]);
  window.__fixtureData = db;
  window.__fixtureOptions = {...fresh.options, storagePaths: [...new Set([...fresh.options.storagePaths, ...photos])]};

  const save = () => {
    if (!window.__fixture || leaving) return;
    try { storage.setItem(STATE_KEY, JSON.stringify({scenario: key, db: window.__fixture.db})); } catch { /* voll: egal */ }
  };
  addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
  setInterval(save, 3000);

  document.title = `DEV · ${scenario.title}`;
  const meta = document.createElement('meta');
  meta.name = 'robots';
  meta.content = 'noindex';
  document.head.append(meta);

  const style = document.createElement('style');
  style.textContent = `
    .demo-bar{position:relative;z-index:5;display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;padding:6px max(12px,env(safe-area-inset-right)) 8px max(12px,env(safe-area-inset-left));padding-top:max(6px,env(safe-area-inset-top));
      background:#3b2a00;color:#ffe9a8;font:600 13px/1.3 system-ui,-apple-system,sans-serif}
    .demo-bar strong{letter-spacing:.06em}
    .demo-bar select,.demo-bar button{font:inherit;min-height:44px;border-radius:8px;border:1px solid #ffe9a8;background:#ffe9a8;color:#3b2a00;padding:0 10px}
    .demo-bar select{flex:1 1 160px;min-width:0}
    .demo-bar button{display:inline-flex;align-items:center;justify-content:center}
    .demo-bar p{flex:1 1 100%;margin:0;font-weight:400;font-size:12px;opacity:.9}
    .demo-bar + .app .mobile-header{padding-top:6px}`;
  document.head.append(style);
  document.addEventListener('DOMContentLoaded', () => {
    const bar = document.createElement('div');
    bar.className = 'demo-bar';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Testversion');
    bar.innerHTML = '<strong>TESTVERSION</strong><select id="demoScenario" aria-label="Testfall"></select><button type="button" id="demoReset" title="Testfall zurücksetzen">Neu</button><p></p>';
    const select = bar.querySelector('select');
    Object.values(scenarios).forEach(entry => select.add(new Option(entry.title, entry.key, false, entry.key === key)));
    bar.querySelector('p').textContent = `${scenario.hint} Echte Daten und Push sind hier nicht angeschlossen.`;
    select.addEventListener('change', () => choose(select.value));
    bar.querySelector('#demoReset').addEventListener('click', () => choose(key));
    document.body.prepend(bar);
  });
})();
