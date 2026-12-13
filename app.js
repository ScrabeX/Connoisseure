(() => {
  'use strict';

  const SUPABASE_URL = 'https://lgqglihtxpexuhndeimo.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_mHQon-OPIGD1PaF9NP-nTw_4dL7C5CR';
  const GROUP_EMAIL = 'connoisseur.pro@gmx.de';
  const MEMBER_STORAGE_KEY = 'connoisseure.member-id';
  // Ein Plädoyer passt so in die Hero-Karte; die Datenbank erlaubt mehr.
  const NOTE_MAX_LENGTH = 200;
  const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
  const NOMINATIM_REQUEST_INTERVAL = 1000;
  const NOMINATIM_CACHE_TTL = 24 * 60 * 60 * 1000;
  const NOMINATIM_CACHE_LIMIT = 20;
  const OSM_INITIAL_MAP_URL = 'https://www.openstreetmap.org/export/embed.html?bbox=13.34%2C52.49%2C13.44%2C52.55&layer=mapnik';
  const NOMINATIM_CACHE_STORAGE_KEY = 'connoisseure.nominatim-search-cache';
  const NOMINATIM_RATE_LIMIT_KEY = 'connoisseure.nominatim-next-request-at';
  const NOMINATIM_COOLDOWN_KEY = 'connoisseure.nominatim-cooldown-until';
  const APP_VERSION = new URL(document.currentScript?.src || window.location.href).searchParams.get('v');
  const PULL_REFRESH_THRESHOLD = 70;
  const PULL_REFRESH_MAX = 110;
  const VIEW_IDS = new Set(['dashboard', 'history', 'map', 'photos', 'saved', 'stats', 'details']);
  // Der Reiter „Fressung“ heißt intern weiter „dashboard“, weil Push-Benachrichtigungen auf #dashboard verlinken.
  const VIEW_LABELS = {dashboard: 'Fressung', history: 'Historie', map: 'Karte', photos: 'Fotos', saved: 'Merkliste', stats: 'Statistik'};
  // Karte: Leaflet wird erst geladen, wenn jemand die Karte öffnet (SRI-gesichert vom CDN).
  const LEAFLET_JS = {url: 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js', integrity: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo='};
  const LEAFLET_CSS = {url: 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css', integrity: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY='};
  // Standard-Kacheln der OpenStreetMap Foundation: ohne Key, Nutzung laut Tile Usage Policy mit Attribution.
  const MAP_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  const MAP_ATTRIBUTION = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>-Mitwirkende';
  const MEAL_LOCATION_STORAGE_KEY = 'connoisseure.meal-locations';
  const GEOCODE_RETRY_AFTER = 7 * 24 * 60 * 60 * 1000;
  const GEOCODE_SESSION_LIMIT = 20;
  // Kontaktdaten (Telefon, Website, Öffnungszeiten) kommen aus OpenStreetMap über die Overpass-API.
  // Der Hauptserver ist abends oft ausgelastet (429/504); dann übernimmt ein zweiter Overpass-Server.
  const OVERPASS_URLS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
  const OVERPASS_TIMEOUT = 12000;
  const OVERPASS_RADIUS_METERS = 80;
  const CONTACT_STORAGE_KEY = 'connoisseure.restaurant-contacts.v1';
  // „Nichts gefunden“ wird gemerkt; nach 30 Tagen schaut die App noch einmal nach.
  const CONTACT_RETRY_AFTER = 30 * 24 * 60 * 60 * 1000;
  const SCORE_TIERS = [
    {key: 'top', min: 4.5, label: 'ab 4,5'},
    {key: 'good', min: 3.5, label: 'ab 3,5'},
    {key: 'ok', min: 2.5, label: 'ab 2,5'},
    {key: 'low', min: -Infinity, label: 'darunter'}
  ];
  const SEARCH_HINT = 'Ab drei Buchstaben erscheinen Vorschläge. „Suchen“ sucht zusätzlich gründlicher.';
  const CATEGORY_DEFS = [
    {key: 'food', label: 'Essen', weight: 3},
    {key: 'service', label: 'Service'},
    {key: 'ambience', label: 'Ambiente'},
    {key: 'value_for_money', label: 'Preis-Leistung'}
  ];
  const PHOTO_BUCKET = 'rating-photos';
  const PHOTO_MAX_SIDE = 1600;
  const PHOTO_TARGET_BYTES = 450 * 1024;
  const PHOTO_THUMB_SIDE = 480;
  // Signierte URLs bleiben einen Tag gültig und werden lokal gemerkt: Gleiche URL = Treffer im Browser-Cache.
  const PHOTO_SIGNED_URL_SECONDS = 24 * 60 * 60;
  const PHOTO_URL_CACHE_KEY = 'connoisseure.photoUrls.v1';
  const PHOTO_URL_CACHE_LIMIT = 400;
  const PUSH_FUNCTION_URL = `${SUPABASE_URL}/functions/v1/push`;
  const PUSH_KEY_STORAGE_KEY = 'connoisseure.push-public-key';
  const PUSH_EVENTS = [
    {key: 'meal_created', label: 'Neue Fressung', hint: 'Wenn jemand eine Fressung anlegt'},
    {key: 'rotation', label: 'Rotation & Ziehung', hint: 'Neue Runde, wer gezogen wurde, wann der Tisch steht, und Meldungen zum Bestätigen'},
    {key: 'rating_needed', label: 'Bewertung fällig', hint: 'Wenn eine Fressung mit dir startet, und abends eine Erinnerung, falls du noch nicht bewertet hast'},
    {key: 'meal_completed', label: 'Ergebnis da', hint: 'Wenn alle bewertet haben'}
  ];
  // Kräftige Töne aus dem Design; alle tragen weiße Initialen mit mindestens 5:1 Kontrast.
  const AVATAR_COLORS = ['#2f5d8a', '#a33d5e', '#5e6b2e', '#2e6e64', '#7a4e8c', '#8a5a1f', '#231a1d'];
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const icon = name => `<svg class="icon" aria-hidden="true"><use href="#icon-${name}"/></svg>`;
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);

  let supabase;
  let authSubscription;
  let activeToken = null;
  let activationFailed = false;
  let activationId = 0;
  let currentMember = null;
  let members = [];
  let meals = [];
  let savedRestaurants = [];
  let rotationState = null;
  let rotationAvailable = true;
  // Alle Rotationen mit ihren Fressungen (für den Statistik-Filter); leer, solange die Migration fehlt.
  let pastRotations = [];
  let rotationPollTimer = null;
  let rotationReveal = null;
  let participants = [];
  let ratings = [];
  let selectedMealId = null;
  let ratingValues = {};
  let ratingPhoto = null;
  let photoFeatureAvailable = true;
  let serviceWorkerRegistration = null;
  let pushEvents = null;
  let locationColumnsAvailable = true;
  let locationRpcAvailable = true;
  let leafletPromise = null;
  let restaurantMap = null;
  let mapMarkerLayer = null;
  let mapFittedPlaces = 0;
  let mapMovedByUser = false;
  let mapFitting = false;
  let geocodeRunning = false;
  let geocodeAttempts = 0;
  let mealLocationCache = null;
  let restaurantContacts = new Map();
  let contactsTableAvailable = true;
  let localContactCache = null;
  const contactLookups = new Map();
  const persistedLocationIds = new Set();
  const signedPhotoUrls = new Map();
  const missingPhotoPaths = new Set();
  const photoQueue = new Set();
  let photoObserver = null;
  let photoFlushTimer = null;
  let photoViewerItems = [];
  let photoViewerIndex = 0;
  let toastTimer;
  let modalOpener = null;
  let modalOpenerAction = null;
  let accountReturnSelector = '.account-menu summary';
  let nominatimRequestQueue = Promise.resolve();
  let nominatimNextRequestAt = 0;
  let nominatimCooldownUntil = 0;
  let nominatimCacheLoaded = false;
  let photonAutocompleteTimer;
  let photonAutocompleteRequestId = 0;
  let photonSuggestionCenter = {lat: 52.52, lon: 13.405};
  let currentViewId = 'dashboard';
  let currentRouteKey = 'dashboard';
  let initialRouteRestored = false;
  const nominatimSearchCache = new Map();

  function setMessage(element, message, {status = false} = {}) {
    element.textContent = message || '';
    element.hidden = !message;
    element.classList.toggle('status-message', status);
    element.setAttribute('role', status ? 'status' : 'alert');
  }

  function toast(message, {error = false, brief = false} = {}) {
    const dialogMessage = $('dialog[open] .modal-message');
    if (error && dialogMessage) {
      setMessage(dialogMessage, message);
      return;
    }
    const element = $('#toast');
    $('#toastMessage').textContent = message;
    $('#toastMessage').setAttribute('role', error ? 'alert' : 'status');
    $('#toastMessage').setAttribute('aria-live', error ? 'assertive' : 'polite');
    element.classList.toggle('error', error);
    // Erfolgsmeldungen verschwinden von selbst; nur Fehler bekommen einen Schließen-Knopf.
    $('#dismissToast').hidden = !error;
    element.hidden = false;
    element.classList.remove('is-visible');
    void element.offsetWidth;
    element.classList.add('is-visible');
    clearTimeout(toastTimer);
    if (!error) {
      const duration = brief ? 1600 : Math.min(4500, 1800 + message.length * 30);
      toastTimer = setTimeout(hideToast, duration);
    }
  }

  function hideToast() {
    clearTimeout(toastTimer);
    $('#toast').hidden = true;
    $('#toast').classList.remove('is-visible');
  }

  function authErrorMessage(error) {
    const message = String(error?.message || '');
    if (error?.code === 'invalid_credentials' || /invalid login credentials|invalid email or password/i.test(message)) {
      return 'Der Gruppen-PIN ist nicht korrekt. Bitte versuche es erneut.';
    }
    if (/email not confirmed/i.test(message)) {
      return 'Das Gruppen-Konto ist noch nicht bestätigt. Bitte prüfe die Supabase-Auth-Einstellung.';
    }
    return `Anmeldung fehlgeschlagen: ${message || 'Unbekannter Authentifizierungsfehler.'}`;
  }

  function databaseErrorMessage(action, error) {
    const message = String(error?.message || 'Unbekannter Datenbankfehler.');
    if (error?.code === '23505' || /duplicate key|unique constraint/i.test(message)) {
      return 'Dieser Vorname wird bereits verwendet (Groß-/Kleinschreibung wird ignoriert). Wähle den vorhandenen aktiven Vornamen oder trage einen anderen ein.';
    }
    if (error?.code === '42501' || /row-level security|permission denied|not allowed|policy/i.test(message)) {
      return `${action} wurde durch Supabase-RLS abgelehnt. Prüfe die Gruppenmitgliedschaft und Richtlinien. (${message})`;
    }
    return `${action} fehlgeschlagen: ${message}`;
  }

  function showAuth(message = '', authenticated = false) {
    $$('dialog[open]').forEach(dialog => dialog.close());
    document.body.classList.remove('is-authenticated');
    $('#bootScreen').hidden = true;
    $('#authScreen').hidden = false;
    $('#memberScreen').hidden = true;
    setMessage($('#authMessage'), message);
    if ($('#failedLogout')) $('#failedLogout').hidden = !authenticated;
  }

  function showMemberGate(message = '') {
    document.body.classList.remove('is-authenticated');
    $('#bootScreen').hidden = true;
    $('#authScreen').hidden = true;
    $('#memberScreen').hidden = false;
    setMessage($('#memberMessage'), message);
    $('#cancelMemberChange').hidden = !currentMember;
    $('#memberLogout').hidden = false;
    populateMemberSelect();
    requestAnimationFrame(() => ($('#memberChoiceWrap').hidden ? $('#newMemberName') : $('#memberSelect')).focus());
  }

  function showApplication() {
    $('#bootScreen').hidden = true;
    $('#authScreen').hidden = true;
    $('#memberScreen').hidden = true;
    document.body.classList.add('is-authenticated');
    updateProfile();
  }

  // `plain`: ohne Mitgliedsfarbe (wer noch fehlt); `index`: Reihenfolge fürs gestaffelte Einblenden.
  function memberAvatar(member, className = 'avatar', {plain = false, index = null} = {}) {
    const name = String(member?.display_name || '?').trim();
    const initials = name.split(/\s+/).slice(0, 2).map(part => Array.from(part)[0] || '').join('').toLocaleUpperCase('de-DE') || '?';
    const hash = Array.from(String(member?.id || name)).reduce((value, character) => (value * 31 + character.charCodeAt(0)) >>> 0, 7);
    const color = AVATAR_COLORS[hash % AVATAR_COLORS.length];
    const style = [plain ? '' : `background:${color}`, index === null ? '' : `--i:${index}`].filter(Boolean).join(';');
    return `<span class="${className}"${style ? ` style="${style}"` : ''} aria-hidden="true">${escapeHtml(initials)}</span>`;
  }

  function updateProfile() {
    if (!currentMember) return;
    $('#accountAvatar').innerHTML = memberAvatar(currentMember);
    $$('.profile').forEach(profile => {
      profile.innerHTML = `${memberAvatar(currentMember)}<div class="profile-info"><strong>${escapeHtml(currentMember.display_name)}</strong><div class="small">Team Connoisseure</div></div><div class="account-actions">${renderRotationAccountActions()}<button type="button" data-account-action="notifications">Benachrichtigungen</button><button type="button" data-account-action="change">Vorname wechseln</button><button type="button" data-account-action="logout">Abmelden</button></div>`;
    });
  }

  function populateMemberSelect() {
    const select = $('#memberSelect');
    const activeMembers = members.filter(member => member.is_active);
    $('#memberChoiceWrap').hidden = activeMembers.length === 0;
    $('#chooseMember').hidden = activeMembers.length === 0;
    select.replaceChildren();
    activeMembers.forEach(member => {
      const option = document.createElement('option');
      option.value = member.id;
      option.textContent = member.display_name;
      if (member.id === currentMember?.id || member.id === getStoredMemberId()) option.selected = true;
      select.appendChild(option);
    });
    updateSelectedMemberName();
  }

  function updateSelectedMemberName() {
    $('#selectedMemberName').textContent = members.find(member => member.id === $('#memberSelect').value)?.display_name || '';
  }

  function getStoredMemberId() {
    try {
      return localStorage.getItem(MEMBER_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  function storeMemberId(id) {
    try {
      localStorage.setItem(MEMBER_STORAGE_KEY, id);
    } catch {
      toast('Der Browser kann die Mitgliedsauswahl nicht speichern. Wähle den Namen nach dem nächsten Login erneut aus.');
    }
  }

  async function fetchMembers() {
    const {data, error} = await supabase
      .from('members')
      .select('id,display_name,is_active,created_at')
      .order('display_name', {ascending: true});
    if (error) throw new Error(databaseErrorMessage('Mitglieder konnten nicht geladen werden', error));
    members = data || [];
  }

  async function fetchRatings() {
    const columns = 'meal_id,member_id,food,service,ambience,value_for_money,comment,rated_at';
    if (photoFeatureAvailable) {
      const result = await supabase.from('ratings').select(`${columns},photo_path`);
      // Solange die Foto-Migration noch nicht eingespielt ist, läuft die App ohne Fotos weiter.
      if (!result.error || !(result.error.code === '42703' || /photo_path/.test(result.error.message || ''))) return result;
      photoFeatureAvailable = false;
    }
    return supabase.from('ratings').select(columns);
  }

  async function fetchMeals() {
    const columns = 'id,restaurant_name,place,maps_url,note,creator_member_id,is_neutral,status,created_at,started_at,completed_at,confirmed_at';
    if (locationColumnsAvailable) {
      const result = await supabase.from('meals').select(`${columns},latitude,longitude`).order('created_at', {ascending: false});
      // Ohne Standort-Migration (oder ohne Leserecht auf die Spalten) läuft die Karte mit Kartenlinks und lokalem Cache weiter.
      if (!result.error) return result;
      locationColumnsAvailable = false;
    }
    return supabase.from('meals').select(columns).order('created_at', {ascending: false});
  }

  async function fetchWorkspaceData(memberId = currentMember?.id) {
    const contactsRequest = fetchRestaurantContacts();
    const rotationLoaded = fetchRotation(memberId);
    const rotationMealsLoaded = fetchRotationMeals(memberId);
    const [mealsResult, participantsResult, ratingsResult, savedRestaurantsResult] = await Promise.all([
      fetchMeals(),
      supabase.from('meal_participants')
        .select('meal_id,member_id,selected_at'),
      fetchRatings(),
      supabase.from('saved_restaurants')
        .select('id,member_id,restaurant_name,place,maps_url,note,created_at,shared_at')
        .eq('member_id', memberId)
        .order('created_at', {ascending: false})
    ]);
    if (mealsResult.error) throw new Error(databaseErrorMessage('Fressungen konnten nicht geladen werden', mealsResult.error));
    if (participantsResult.error) throw new Error(databaseErrorMessage('Teilnehmende konnten nicht geladen werden', participantsResult.error));
    if (ratingsResult.error) throw new Error(databaseErrorMessage('Bewertungen konnten nicht geladen werden', ratingsResult.error));
    if (savedRestaurantsResult.error) throw new Error(databaseErrorMessage('Merkliste konnte nicht geladen werden', savedRestaurantsResult.error));
    meals = mealsResult.data || [];
    participants = participantsResult.data || [];
    ratings = ratingsResult.data || [];
    savedRestaurants = savedRestaurantsResult.data || [];
    await rotationLoaded;
    await rotationMealsLoaded;
    await contactsRequest;
  }

  // Kontaktdaten sind optional: Fehlt die Tabelle (Migration noch nicht eingespielt), merkt sich die App
  // gefundene Nummern nur auf dem Gerät. Andere Fehler lassen die bisher geladenen Daten stehen.
  async function fetchRestaurantContacts() {
    if (!contactsTableAvailable) return;
    let data;
    let error;
    try {
      ({data, error} = await supabase.from('restaurant_contacts')
        .select('place_key,phone,website,opening_hours,osm_ref,updated_at'));
    } catch {
      return;
    }
    if (error) {
      if (/42P01|PGRST205|restaurant_contacts/i.test(`${error.code || ''} ${error.message || ''}`)) contactsTableAvailable = false;
      return;
    }
    restaurantContacts = new Map((data || []).map(entry => [entry.place_key, entry]));
  }

  async function enterApplication(member) {
    setMessage($('#memberMessage'), '');
    $('#chooseMember').disabled = true;
    $('#createMember').disabled = true;
    try {
      await fetchWorkspaceData(member.id);
      currentMember = member;
      storeMemberId(member.id);
      showApplication();
      render();
      restoreRoute();
      void syncPushSubscription();
    } catch (error) {
      showMemberGate(error.message);
    } finally {
      $('#chooseMember').disabled = false;
      $('#createMember').disabled = false;
    }
  }

  async function activateSession(nextSession) {
    if (nextSession && nextSession.access_token === activeToken && !activationFailed) return;
    const id = ++activationId;
    if (!nextSession) {
      activeToken = null;
      activationFailed = false;
      currentMember = null;
      members = [];
      meals = [];
      participants = [];
      ratings = [];
      savedRestaurants = [];
      rotationState = null;
      stopRotationPoll();
      showAuth();
      return;
    }
    activeToken = nextSession.access_token;
    activationFailed = false;
    try {
      await fetchMembers();
      if (id !== activationId) return;
      const savedId = getStoredMemberId();
      const savedMember = members.find(member => member.id === savedId && member.is_active);
      if (savedMember) {
        await enterApplication(savedMember);
      } else {
        currentMember = null;
        showMemberGate();
      }
    } catch (error) {
      if (id === activationId) {
        activationFailed = true;
        showAuth(error.message, true);
      }
    }
  }

  function parseRoute(hash = window.location.hash) {
    const [view, id] = hash.replace(/^#/, '').split('/');
    return {viewId: VIEW_IDS.has(view) ? view : null, mealId: id ? decodeURIComponent(id) : null};
  }

  function routeKey(viewId, mealId) {
    return viewId === 'details' && mealId ? `details/${encodeURIComponent(mealId)}` : viewId;
  }

  // Beim ersten Laden (z. B. Link auf eine Fressung) die angefragte Ansicht wiederherstellen.
  function restoreRoute() {
    if (initialRouteRestored) {
      setView('dashboard', {historyMode: 'replace'});
      return;
    }
    initialRouteRestored = true;
    const {viewId, mealId} = parseRoute();
    const meal = mealById(mealId);
    if (viewId === 'details' && meal) {
      renderDetails(meal, {navigate: false});
      setView('details', {historyMode: 'replace', mealId: meal.id});
    } else {
      setView(viewId && viewId !== 'details' ? viewId : 'dashboard', {historyMode: 'replace'});
    }
  }

  function navOwner(viewId) {
    if (viewId === 'map' || viewId === 'photos') return 'history';
    if (viewId !== 'details') return viewId;
    return mealById(selectedMealId)?.status === 'completed' ? 'history' : 'dashboard';
  }

  function setView(viewId, {historyMode = 'push', mealId = null} = {}) {
    if (!VIEW_IDS.has(viewId)) return;
    const key = routeKey(viewId, mealId);
    if (historyMode === 'push' && key !== currentRouteKey) {
      const origin = viewId === 'details' ? (currentViewId === 'details' ? window.history.state?.origin : currentViewId) : null;
      window.history.pushState({viewId, mealId, origin}, '', `#${key}`);
    } else if (historyMode === 'replace') {
      window.history.replaceState({viewId, mealId}, '', `#${key}`);
    }
    currentViewId = viewId;
    currentRouteKey = key;
    // Die Kopfzeile zeigt nur im Reiter „Fressung“ das Logo, sonst steht dort der Titel der Ansicht.
    document.body.dataset.screen = viewId;
    $$('.view').forEach(view => view.classList.toggle('active', view.id === viewId));
    const owner = navOwner(viewId);
    $$('[data-view]').forEach(button => {
      const active = button.dataset.view === owner;
      button.classList.toggle('active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    if (viewId === 'details') {
      const origin = window.history.state?.origin;
      $('#detailBackLabel').textContent = VIEW_LABELS[origin || owner];
    }
    if (viewId === 'map' && document.body.classList.contains('is-authenticated')) void showMap();
    if (document.body.classList.contains('is-authenticated')) {
      $(`#${viewId} h1`)?.focus({preventScroll: true});
    }
    window.scrollTo({top: 0, behavior: 'instant'});
  }

  function leaveDetails() {
    const origin = window.history.state?.origin;
    if (origin) window.history.back();
    else setView(navOwner('details'));
  }

  function initializeNavigation() {
    const {viewId: requestedView} = parseRoute();
    const initialView = requestedView && requestedView !== 'details' ? requestedView : 'dashboard';
    currentViewId = initialView;
    currentRouteKey = initialView;
    if (requestedView !== 'details') {
      window.history.replaceState({viewId: initialView}, '', `${window.location.pathname}${window.location.search}#${initialView}`);
    }
    window.addEventListener('popstate', event => {
      const route = parseRoute();
      const viewId = VIEW_IDS.has(event.state?.viewId) ? event.state.viewId : (route.viewId || 'dashboard');
      const mealId = event.state?.mealId || route.mealId;
      if (viewId === 'details') {
        const meal = mealById(mealId);
        if (!meal) {
          setView('dashboard', {historyMode: 'replace'});
          return;
        }
        renderDetails(meal, {navigate: false});
        setView('details', {historyMode: 'none', mealId: meal.id});
        return;
      }
      setView(viewId, {historyMode: 'none'});
    });
    setView(initialView, {historyMode: 'none'});
  }

  function openModal(id, opener) {
    const dialog = $(`#${id}`);
    modalOpener = opener || document.activeElement;
    modalOpenerAction = modalOpener.dataset.action
      ? {action: modalOpener.dataset.action, id: modalOpener.dataset.id}
      : null;
    const message = dialog.querySelector('.modal-message');
    if (message) setMessage(message, '');
    $('#toast').hidden = true;
    dialog.showModal();
    document.body.classList.add('modal-open');
    const firstControl = dialog.querySelector('[data-modal-initial-focus]')
      || dialog.querySelector('.modal-body input:not(:disabled), .modal-body button, .modal-body textarea');
    // Auf Touch-Geräten würde ein fokussiertes Textfeld sofort die Tastatur aufklappen.
    const opensKeyboard = matchMedia('(pointer: coarse)').matches && firstControl?.matches('textarea, input:not([type=checkbox], [type=radio])');
    if (!opensKeyboard) firstControl?.focus();
  }

  function closeModal(id) {
    $(`#${id}`).close();
  }

  function keepModalInputVisible() {
    const dialog = $('dialog[open]');
    const input = document.activeElement;
    const body = dialog?.querySelector('.modal-body');
    if (!body?.contains(input) || !input.matches('input, textarea, select')) return;
    const fieldBounds = input.getBoundingClientRect();
    const bodyBounds = body.getBoundingClientRect();
    if (fieldBounds.bottom > bodyBounds.bottom - 12) {
      body.scrollTop += fieldBounds.bottom - bodyBounds.bottom + 12;
    } else if (fieldBounds.top < bodyBounds.top + 12) {
      body.scrollTop += fieldBounds.top - bodyBounds.top - 12;
    }
  }

  function memberById(id) {
    return members.find(member => member.id === id) || {id, display_name: 'Unbekanntes Mitglied'};
  }

  function mealById(id) {
    return meals.find(meal => meal.id === id);
  }

  function mealParticipants(mealId) {
    return participants.filter(participant => participant.meal_id === mealId);
  }

  function mealRatings(mealId) {
    return ratings.filter(rating => rating.meal_id === mealId);
  }

  function memberRating(mealId, memberId) {
    return ratings.find(rating => rating.meal_id === mealId && rating.member_id === memberId);
  }

  function formatScore(score) {
    return Number(score).toLocaleString('de-DE', {minimumFractionDigits: 1, maximumFractionDigits: 1});
  }

  function formatDate(value, options = {day: 'numeric', month: 'long', year: 'numeric'}) {
    if (!value) return 'Datum unbekannt';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'Datum unbekannt' : date.toLocaleDateString('de-DE', options);
  }

  function relativeTime(value) {
    const date = new Date(value);
    if (!value || Number.isNaN(date.getTime())) return '';
    const startOfDay = day => new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
    const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86400000);
    if (days <= 0) return 'heute';
    if (days === 1) return 'gestern';
    if (days < 7) return `vor ${days} Tagen`;
    if (days < 14) return 'letzte Woche';
    return formatDate(value, {day: 'numeric', month: 'short', year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric'});
  }

  function avatarStack(memberIds, limit = 5) {
    const shown = memberIds.slice(0, limit).map(id => memberAvatar(memberById(id), 'avatar avatar-sm')).join('');
    const more = memberIds.length > limit ? `<span class="avatar avatar-sm avatar-more" aria-hidden="true">+${memberIds.length - limit}</span>` : '';
    return memberIds.length ? `<span class="avatar-stack" aria-hidden="true">${shown}${more}</span>` : '';
  }

  function renderProgress(avatarIds, doneCount, total) {
    const percent = total ? Math.round(doneCount / total * 100) : 0;
    return `<div class="pending-progress">${avatarStack(avatarIds)}<div class="progress-line" aria-hidden="true"><i style="width:${percent}%"></i></div></div>`;
  }

  function cardTitle(meal, tag = 'h3') {
    return `<${tag} class="card-title-wrap"><button type="button" class="card-title" data-action="details" data-id="${escapeHtml(meal.id)}">${escapeHtml(meal.restaurant_name)}</button></${tag}>`;
  }

  function mealStatus(meal) {
    if (meal.status === 'waiting') return '<span class="status waiting">Wartet auf Start</span>';
    if (meal.status === 'running') return '<span class="status running">Bewertung läuft</span>';
    return `<span class="status complete">${icon('check')}Abgeschlossen</span>`;
  }

  function validMapsUrl(value) {
    if (!value) return null;
    try {
      const url = new URL(value);
      return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
    } catch {
      return null;
    }
  }

  function weightedScore(values) {
    const totalWeight = CATEGORY_DEFS.reduce((sum, category) => sum + (category.weight ?? 1), 0);
    return values.reduce((sum, value, index) => sum + value * (CATEGORY_DEFS[index].weight ?? 1), 0) / totalWeight;
  }

  // Kurz „×3“ in Listen und Balken, ausführlich „zählt ×3“, wo bewertet oder ausgewertet wird.
  function renderCategoryLabel(category, {long = false} = {}) {
    const weight = category.weight ?? 1;
    return `${category.label}${weight > 1 ? ` <span class="rating-weight" title="${weight}-fach gewichtet">${long ? 'zählt ' : ''}×${weight}</span>` : ''}`;
  }

  function renderRatingSummary(reviews) {
    return `<div class="rating-summary">${CATEGORY_DEFS.map(category => {
      const values = reviews.map(review => Number(review[category.key])).filter(Number.isFinite);
      const average = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
      return `<div><b>${average === null ? '—' : `${formatScore(average)} ★`}</b>${renderCategoryLabel(category)}</div>`;
    }).join('')}</div>`;
  }

  // In Scores zählt die eigene Bewertung der vorschlagenden Person nicht, außer bei neutralen Fressungen.
  function countedRatings(meal) {
    return mealRatings(meal.id).filter(rating => isNeutralMeal(meal) || rating.member_id !== meal.creator_member_id);
  }

  function mealScore(meal) {
    const externalScores = countedRatings(meal)
      .map(rating => {
        const values = CATEGORY_DEFS.map(category => Number(rating[category.key]));
        return values.every(Number.isFinite)
          ? weightedScore(values)
          : null;
      })
      .filter(score => score !== null);
    return externalScores.length
      ? externalScores.reduce((sum, score) => sum + score, 0) / externalScores.length
      : null;
  }

  function isNeutralMeal(meal) {
    return Boolean(meal.is_neutral || meal.creator_member_id === null);
  }

  function renderStars(score) {
    if (!Number.isFinite(score)) return '';
    return Array.from({length: 5}, (_, index) => {
      const remaining = score - index;
      const state = remaining >= 1 ? '' : remaining >= 0.5 ? 'half' : 'empty';
      return `<span class="star ${state}">${icon('star')}${state === 'half' ? `<span class="star-fill">${icon('star')}</span>` : ''}</span>`;
    }).join('');
  }

  // Was muss ich bei dieser Fressung tun? Grundlage für Sortierung und Nav-Badge.
  function mealNeedsMe(meal) {
    if (meal.status === 'waiting') return isNeutralMeal(meal) || meal.creator_member_id === currentMember.id;
    if (meal.status === 'running') {
      return mealParticipants(meal.id).some(participant => participant.member_id === currentMember.id)
        && !memberRating(meal.id, currentMember.id);
    }
    return false;
  }

  function renderPendingCard(meal) {
    const neutral = isNeutralMeal(meal);
    const creator = neutral ? null : memberById(meal.creator_member_id);
    const canStart = neutral || meal.creator_member_id === currentMember.id;
    const fromRotation = Boolean(rotationEntryForMeal(meal.id));
    const selectedParticipants = mealParticipants(meal.id);
    const selected = selectedParticipants.some(participant => participant.member_id === currentMember.id);
    const hasRated = Boolean(memberRating(meal.id, currentMember.id));
    const ratedCount = selectedParticipants.filter(participant => memberRating(meal.id, participant.member_id)).length;
    let action = '';
    let state = '';
    if (meal.status === 'waiting') {
      const phoneHref = telHref(contactFor(meal)?.phone);
      const call = phoneHref ? `<a class="secondary call-link" href="${escapeHtml(phoneHref)}" aria-label="${escapeHtml(`${meal.restaurant_name} anrufen`)}">${icon('phone')}Anrufen</a>` : '';
      action = call + (canStart
        ? `<button class="start-btn" data-action="start" data-id="${escapeHtml(meal.id)}">${icon('arrow')}Fressung starten</button>${fromRotation ? '' : `<button class="ghost subtle" data-action="cancel-meal" data-id="${escapeHtml(meal.id)}">Abbrechen</button>`}`
        : '');
      state = canStart
        ? (fromRotation ? `Du organisierst und startest, sobald ihr da seid (mind. ${minAttendance()})` : 'Du startest, sobald ihr da seid')
        : `${neutral ? 'Jemand' : escapeHtml(creator.display_name)} ${fromRotation ? 'organisiert und startet' : 'startet'} die Fressung`;
    } else if (selected && !hasRated) {
      action = `<button class="rate-btn" data-action="rate" data-id="${escapeHtml(meal.id)}">${icon('star')}Jetzt bewerten</button>`;
      state = `${ratedCount} von ${selectedParticipants.length} Bewertungen`;
    } else {
      state = selected
        ? `${icon('check')}Du hast bewertet · ${ratedCount} von ${selectedParticipants.length} Bewertungen`
        : `Du warst nicht dabei · ${ratedCount} von ${selectedParticipants.length} bewertet`;
    }
    const place = meal.place ? escapeHtml(meal.place) : 'Ort nicht angegeben';
    const note = meal.note ? `<p class="pending-note">${escapeHtml(meal.note)}</p>` : '';
    const needsMe = mealNeedsMe(meal);
    return `<article class="pending ${meal.status === 'running' ? 'started' : 'waiting'}${needsMe ? ' needs-me' : ''}" data-card-action="details" data-id="${escapeHtml(meal.id)}">
      <div class="pending-top"><div>${cardTitle(meal)}<p class="meta">${place} · ${neutral ? 'neutrale Fressung' : `von ${escapeHtml(creator.display_name)}${fromRotation ? ' · gezogen' : ''}`}</p></div>${mealStatus(meal)}</div>
      ${note}
      ${meal.status === 'running' ? renderProgress(selectedParticipants.map(participant => participant.member_id), ratedCount, selectedParticipants.length) : ''}
      <div class="pending-foot"><span class="small pending-state-text">${state}</span>${action ? `<div class="pending-actions">${action}</div>` : ''}</div>
    </article>`;
  }

  // Score als Pille nach Stufe: ab 4,5 sattes Grün, ab 3,5 helles Grün, darunter Sand.
  function scoreBadge(score) {
    return score === null
      ? '<span class="score-badge is-empty" title="Kein Restaurant-Score">—</span>'
      : `<span class="score-badge is-${scoreTier(score)}" role="img" aria-label="${formatScore(score)} von 5 Sternen">${icon('star')}${formatScore(score)}</span>`;
  }

  function renderMealRow(meal) {
    const creator = isNeutralMeal(meal) ? null : memberById(meal.creator_member_id);
    const score = mealScore(meal);
    return `<article class="meal" data-card-action="details" data-id="${escapeHtml(meal.id)}">
      <div>${cardTitle(meal)}<p class="meta">${escapeHtml(meal.place || 'Ort nicht angegeben')} · ${creator ? `von ${escapeHtml(creator.display_name)}` : 'neutral'} · ${escapeHtml(relativeTime(meal.completed_at || meal.created_at))}</p></div>
      ${scoreBadge(score)}
    </article>`;
  }

  function renderHistoryCard(meal) {
    const creator = isNeutralMeal(meal) ? null : memberById(meal.creator_member_id);
    const score = mealScore(meal);
    const count = mealRatings(meal.id).length;
    const photoCount = mealRatings(meal.id).filter(review => review.photo_path).length;
    return `<article class="card history-card" data-card-action="details" data-id="${escapeHtml(meal.id)}">
      <div class="history-card-top"><div>${cardTitle(meal, 'h2')}<p class="meta">${escapeHtml(formatDate(meal.completed_at || meal.created_at))} · ${escapeHtml(meal.place || 'Ort nicht angegeben')}</p></div>${scoreBadge(score)}</div>
      ${meal.note ? `<p class="history-note">${escapeHtml(meal.note)}</p>` : ''}
      <div class="history-card-foot">${avatarStack(mealParticipants(meal.id).map(participant => participant.member_id))}<span class="small">${count} ${count === 1 ? 'Bewertung' : 'Bewertungen'}${photoCount ? ` · ${photoCount} ${photoCount === 1 ? 'Foto' : 'Fotos'}` : ''} · ${creator ? `von ${escapeHtml(creator.display_name)}` : 'neutral'}</span>${score === null ? '<span class="small">Kein Restaurant-Score</span>' : ''}</div>
    </article>`;
  }

  // Aktivität als Ereignisse (vorgeschlagen, gestartet, bewertet, abgeschlossen), neueste zuerst.
  function activityEvents() {
    const events = [];
    meals.forEach(meal => {
      const creator = isNeutralMeal(meal) ? null : memberById(meal.creator_member_id);
      const name = `<b>${escapeHtml(meal.restaurant_name)}</b>`;
      events.push({meal, at: meal.created_at, member: creator, text: creator ? `<b>${escapeHtml(creator.display_name)}</b> hat ${name} vorgeschlagen` : `${name} wurde als neutrale Fressung angelegt`});
      if (meal.started_at && meal.status !== 'waiting') events.push({meal, at: meal.started_at, member: null, mark: 'start', text: `${name} ist gestartet. Bewertung läuft`});
      if (meal.status === 'completed' && meal.completed_at) {
        const score = mealScore(meal);
        events.push({meal, at: meal.completed_at, member: null, mark: 'done', text: `${name} ist abgeschlossen${score === null ? '' : ` · ${formatScore(score)} ★`}`});
      }
    });
    ratings.forEach(rating => {
      const meal = mealById(rating.meal_id);
      if (!meal || !rating.rated_at) return;
      const member = memberById(rating.member_id);
      events.push({meal, at: rating.rated_at, member, text: `<b>${escapeHtml(member.display_name)}</b> hat ${escapeHtml(meal.restaurant_name)} bewertet`});
    });
    return events
      .filter(event => !Number.isNaN(new Date(event.at).getTime()))
      .sort((left, right) => new Date(right.at) - new Date(left.at));
  }

  function renderActivity(event) {
    const mark = event.member
      ? memberAvatar(event.member, 'avatar avatar-sm')
      : `<span class="neutral-mark ${event.mark ? `is-${event.mark}` : ''}" aria-hidden="true">${icon(event.mark === 'done' ? 'check' : event.mark === 'start' ? 'arrow' : 'plus')}</span>`;
    const target = event.meal.status === 'completed' ? 'Ergebnisse' : 'Details';
    return `<button type="button" class="activity-item" data-action="open-meal" data-id="${escapeHtml(event.meal.id)}" aria-label="${escapeHtml(`${event.text.replace(/<[^>]+>/g, '')}, ${relativeTime(event.at)}. ${target} öffnen`)}">${mark}<span class="activity-text">${event.text}<span class="activity-time">${escapeHtml(relativeTime(event.at))}</span></span>${icon('chevron')}</button>`;
  }

  function updateNavBadges() {
    const mine = meals.filter(mealNeedsMe).length + rotationTodoCount();
    $$('[data-view="dashboard"]').forEach(button => {
      let badge = button.querySelector('.nav-badge');
      if (!mine) {
        badge?.remove();
        button.removeAttribute('aria-description');
        return;
      }
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'nav-badge';
        badge.setAttribute('aria-hidden', 'true');
        button.append(badge);
      }
      badge.textContent = String(mine);
      button.setAttribute('aria-description', `${mine} ${mine === 1 ? 'Sache wartet' : 'Sachen warten'} auf dich`);
    });
  }

  function renderDashboard() {
    const order = meal => (mealNeedsMe(meal) ? 0 : 2) + (meal.status === 'running' ? 0 : 1);
    const heroMealId = heroTurn()?.meal.id;
    const pending = meals.filter(meal => meal.status !== 'completed' && meal.id !== heroMealId)
      .sort((left, right) => order(left) - order(right) || new Date(right.created_at) - new Date(left.created_at));
    // Ohne offene Fressung zeigt der Reiter nur die Rotation (Vorschläge sammeln oder ziehen).
    $('#pendingWrap').hidden = !pending.length;
    $('#pendingTitle').textContent = heroMealId ? 'Weitere offene Fressungen' : 'Ausstehende Fressungen';
    $('#pendingList').innerHTML = pending.map(renderPendingCard).join('');
    $('#pendingSummary').textContent = `${pending.length} offen`;
  }

  function renderHistory() {
    const completed = meals.filter(meal => meal.status === 'completed')
      .slice()
      .sort((a, b) => new Date(b.completed_at || b.created_at) - new Date(a.completed_at || a.created_at));
    $('#history .history-grid').innerHTML = completed.length
      ? completed.map(renderHistoryCard).join('')
      : '<div class="empty-state">Noch keine abgeschlossenen Fressungen. Sobald alle Teilnehmenden bewertet haben, erscheint die Fressung hier.</div>';
    const activity = activityEvents().slice(0, 6);
    $('#activityList').innerHTML = activity.length ? activity.map(renderActivity).join('') : '<div class="empty-state">Noch keine Aktivität vorhanden.</div>';
  }

  // ---- Karte der besuchten Restaurants ----
  function validCoordinates(latitude, longitude) {
    if (latitude === null || latitude === undefined || latitude === '' || longitude === null || longitude === undefined || longitude === '') return null;
    const lat = Number(latitude);
    const lon = Number(longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180 || (lat === 0 && lon === 0)) return null;
    return {lat, lon};
  }

  // Koordinaten aus gespeicherten Kartenlinks lesen (OSM aus der Restaurantsuche, sonst Google Maps o. Ä.).
  function coordinatesFromMapsUrl(value) {
    const href = validMapsUrl(value);
    if (!href) return null;
    const url = new URL(href);
    const number = '(-?\\d{1,3}(?:\\.\\d+)?)';
    const fromOsm = validCoordinates(url.searchParams.get('mlat'), url.searchParams.get('mlon'));
    if (fromOsm) return fromOsm;
    const decoded = decodeURIComponent(href);
    const patterns = [
      new RegExp(`!3d${number}!4d${number}`),
      new RegExp(`[#&]map=\\d+(?:\\.\\d+)?/${number}/${number}`),
      new RegExp(`/@${number},${number}`)
    ];
    for (const pattern of patterns) {
      const match = decoded.match(pattern);
      const coordinates = match && validCoordinates(match[1], match[2]);
      if (coordinates) return coordinates;
    }
    for (const key of ['q', 'query', 'll', 'center', 'destination']) {
      const match = (url.searchParams.get(key) || '').match(new RegExp(`^\\s*${number}\\s*,\\s*${number}\\s*$`));
      const coordinates = match && validCoordinates(match[1], match[2]);
      if (coordinates) return coordinates;
    }
    return null;
  }

  function locationCache() {
    if (mealLocationCache) return mealLocationCache;
    try {
      const stored = JSON.parse(localStorage.getItem(MEAL_LOCATION_STORAGE_KEY) || '{}');
      mealLocationCache = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
    } catch {
      mealLocationCache = {};
    }
    return mealLocationCache;
  }

  function storeMealLocation(mealId, entry) {
    const cache = locationCache();
    cache[mealId] = entry;
    try {
      localStorage.setItem(MEAL_LOCATION_STORAGE_KEY, JSON.stringify(cache));
    } catch {
      return;
    }
  }

  function mealLocation(meal) {
    return validCoordinates(meal.latitude, meal.longitude)
      || coordinatesFromMapsUrl(meal.maps_url)
      || validCoordinates(locationCache()[meal.id]?.lat, locationCache()[meal.id]?.lon);
  }

  function scoreTier(score) {
    return score === null ? 'none' : SCORE_TIERS.find(tier => score >= tier.min).key;
  }

  function completedMeals() {
    return meals.filter(meal => meal.status === 'completed')
      .sort((a, b) => new Date(b.completed_at || b.created_at) - new Date(a.completed_at || a.created_at));
  }

  // Mehrere Besuche im selben Restaurant teilen sich einen Pin.
  function mapPlaces() {
    const places = new Map();
    const missing = [];
    completedMeals().forEach(meal => {
      const location = mealLocation(meal);
      if (!location) {
        missing.push(meal);
        return;
      }
      const key = `${location.lat.toFixed(4)},${location.lon.toFixed(4)}`;
      if (!places.has(key)) places.set(key, {key, location, meals: []});
      places.get(key).meals.push(meal);
    });
    return {places: [...places.values()].map(place => {
      const scores = place.meals.map(mealScore).filter(score => score !== null);
      return {...place, score: scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : null};
    }), missing};
  }

  function geocodePending(meal) {
    if (mealLocation(meal)) return false;
    const missedAt = Number(locationCache()[meal.id]?.missedAt) || 0;
    return Date.now() - missedAt > GEOCODE_RETRY_AFTER;
  }

  function renderMapView() {
    if (!$('#map')) return;
    const {places, missing} = mapPlaces();
    const visits = places.reduce((sum, place) => sum + place.meals.length, 0);
    $('#mapSummary').textContent = `${places.length} ${places.length === 1 ? 'Restaurant' : 'Restaurants'}`;
    $('#mapSummary').hidden = !places.length;
    const searching = geocodeRunning && missing.some(geocodePending);
    $('#mapStatus').textContent = !completedMeals().length
      ? 'Noch keine abgeschlossenen Fressungen. Sobald die erste fertig bewertet ist, erscheint hier ihr Pin.'
      : searching
        ? `Suche Standorte für ${missing.length} ${missing.length === 1 ? 'Fressung' : 'Fressungen'} …`
        : `${visits} ${visits === 1 ? 'Fressung' : 'Fressungen'} auf der Karte. Tippe auf einen Pin.`;
    const missingWrap = $('#mapMissing');
    missingWrap.hidden = !missing.length || searching;
    if (!missingWrap.hidden) {
      $('#mapMissingList').innerHTML = missing.map(renderMealRow).join('');
      $('#mapMissingCount').textContent = String(missing.length);
    }
    if (restaurantMap) renderMapMarkers(places);
  }

  function loadLeaflet() {
    if (window.L?.map) return Promise.resolve(window.L);
    if (leafletPromise) return leafletPromise;
    leafletPromise = new Promise((resolve, reject) => {
      if (!document.querySelector('link[data-leaflet]')) {
        const stylesheet = document.createElement('link');
        stylesheet.rel = 'stylesheet';
        stylesheet.href = LEAFLET_CSS.url;
        stylesheet.integrity = LEAFLET_CSS.integrity;
        stylesheet.crossOrigin = 'anonymous';
        stylesheet.dataset.leaflet = 'true';
        // Vor styles.css einfügen, damit unsere Anpassungen gewinnen.
        document.head.insertBefore(stylesheet, document.querySelector('link[rel="stylesheet"]'));
      }
      const script = document.createElement('script');
      script.src = LEAFLET_JS.url;
      script.integrity = LEAFLET_JS.integrity;
      script.crossOrigin = 'anonymous';
      script.onload = () => (window.L?.map ? resolve(window.L) : reject(new Error('Leaflet fehlt.')));
      script.onerror = () => {
        script.remove();
        leafletPromise = null;
        reject(new Error('Die Kartenbibliothek konnte nicht geladen werden.'));
      };
      document.head.append(script);
    });
    return leafletPromise;
  }

  function mapPinIcon(L, place) {
    const label = place.score === null ? '–' : formatScore(place.score);
    const count = place.meals.length > 1 ? `<span class="map-pin-count">${place.meals.length}×</span>` : '';
    return L.divIcon({
      className: 'map-pin-wrap',
      html: `<span class="map-pin is-${scoreTier(place.score)}"><b>${escapeHtml(label)}</b></span>${count}`,
      iconSize: [44, 52],
      iconAnchor: [22, 48],
      popupAnchor: [0, -44]
    });
  }

  function mapPopup(place) {
    const first = place.meals[0];
    const node = document.createElement('div');
    node.className = 'map-popup';
    node.innerHTML = `<strong class="map-popup-title">${escapeHtml(first.restaurant_name)}</strong>
      ${first.place ? `<span class="map-popup-place">${escapeHtml(first.place)}</span>` : ''}
      <div class="map-popup-visits">${place.meals.map(meal => {
        const count = mealRatings(meal.id).length;
        return `<button type="button" class="map-popup-visit" data-meal-id="${escapeHtml(meal.id)}" aria-label="${escapeHtml(`${meal.restaurant_name} vom ${formatDate(meal.completed_at || meal.created_at)} öffnen`)}">
          <span class="map-popup-visit-text"><b>${escapeHtml(formatDate(meal.completed_at || meal.created_at))}</b><span>${count} ${count === 1 ? 'Bewertung' : 'Bewertungen'}</span></span>${scoreBadge(mealScore(meal))}${icon('chevron')}</button>`;
      }).join('')}</div>`;
    node.addEventListener('click', event => {
      const button = event.target.closest('[data-meal-id]');
      const meal = button && mealById(button.dataset.mealId);
      if (!meal) return;
      restaurantMap?.closePopup();
      renderDetails(meal);
    });
    return node;
  }

  function renderMapMarkers(places = mapPlaces().places) {
    const L = window.L;
    if (!restaurantMap || !L) return;
    const openKey = mapMarkerLayer.getLayers().find(marker => marker.isPopupOpen())?.options.placeKey;
    mapMarkerLayer.clearLayers();
    places.forEach(place => {
      const score = place.score === null ? 'ohne Score' : `${formatScore(place.score)} von 5 Sternen`;
      const marker = L.marker([place.location.lat, place.location.lon], {
        icon: mapPinIcon(L, place),
        title: `${place.meals[0].restaurant_name}, ${score}`,
        alt: `${place.meals[0].restaurant_name}, ${score}`,
        riseOnHover: true,
        placeKey: place.key,
        zIndexOffset: Math.round((place.score ?? 0) * 100)
      });
      const popupWidth = Math.max(180, Math.min(300, restaurantMap.getSize().x - 112));
      marker.bindPopup(() => mapPopup(place), {maxWidth: popupWidth, minWidth: Math.min(220, popupWidth), autoPanPaddingTopLeft: [60, 16], autoPanPaddingBottomRight: [16, 16], closeButton: true});
      marker.addTo(mapMarkerLayer);
      if (place.key === openKey) marker.openPopup();
    });
    // Auf alle Pins zoomen, auch wenn die Suche weitere findet. Hat jemand die Karte selbst bewegt, bleibt die Ansicht.
    if (places.length > mapFittedPlaces && !mapMovedByUser) {
      const bounds = L.latLngBounds(places.map(place => [place.location.lat, place.location.lon]));
      mapFitting = true;
      restaurantMap.fitBounds(bounds, {padding: [48, 48], maxZoom: 15, animate: false});
      mapFitting = false;
      mapFittedPlaces = places.length;
    }
    places.forEach(place => place.meals.forEach(persistMealLocation));
  }

  // Standort in der Datenbank nachtragen, damit andere Geräte nicht erneut suchen müssen (nur leere Felder).
  async function persistMealLocation(meal) {
    if (!locationColumnsAvailable || !locationRpcAvailable || persistedLocationIds.has(meal.id)) return;
    if (validCoordinates(meal.latitude, meal.longitude)) return;
    const location = mealLocation(meal);
    if (!location) return;
    persistedLocationIds.add(meal.id);
    const {error} = await supabase.rpc('set_meal_location', {
      p_meal_id: meal.id, p_member_id: currentMember.id, p_latitude: location.lat, p_longitude: location.lon
    });
    if (error) {
      if (/set_meal_location|function|PGRST202/i.test(`${error.code || ''} ${error.message || ''}`)) locationRpcAvailable = false;
      return;
    }
    meal.latitude = location.lat;
    meal.longitude = location.lon;
  }

  async function geocodeMeal(meal, knownPlaces) {
    const searchUrl = new URL(NOMINATIM_URL);
    const place = String(meal.place || '').trim();
    if (place) {
      searchUrl.searchParams.set('q', `${meal.restaurant_name}, ${place}`);
    } else if (knownPlaces.length) {
      // Ohne Ort nur in der Gegend suchen, in der ihr sonst unterwegs seid.
      const lats = knownPlaces.map(entry => entry.location.lat);
      const lons = knownPlaces.map(entry => entry.location.lon);
      searchUrl.searchParams.set('q', meal.restaurant_name);
      searchUrl.searchParams.set('viewbox', [Math.min(...lons) - 0.2, Math.max(...lats) + 0.2, Math.max(...lons) + 0.2, Math.min(...lats) - 0.2].join(','));
      searchUrl.searchParams.set('bounded', '1');
    } else {
      return null;
    }
    searchUrl.searchParams.set('format', 'jsonv2');
    searchUrl.searchParams.set('limit', '1');
    searchUrl.searchParams.set('accept-language', 'de');
    const response = await requestNominatim(searchUrl);
    if (response.status === 429 || response.status === 503) {
      storeNominatimCooldownEnd(Date.now() + 60_000);
      throw new Error('rate-limited');
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const results = await response.json();
    return Array.isArray(results) && results[0] ? validCoordinates(results[0].lat, results[0].lon) : null;
  }

  // Ältere Fressungen ohne Kartenlink: Standort über OpenStreetMap suchen (höchstens 1 Anfrage pro Sekunde).
  async function geocodeMissingMeals() {
    if (geocodeRunning) return;
    geocodeRunning = true;
    renderMapView();
    try {
      while (currentViewId === 'map' && geocodeAttempts < GEOCODE_SESSION_LIMIT && Date.now() >= nominatimCooldownEnd()) {
        const meal = completedMeals().find(geocodePending);
        if (!meal) break;
        geocodeAttempts += 1;
        const location = await geocodeMeal(meal, mapPlaces().places);
        storeMealLocation(meal.id, location ? {...location} : {missedAt: Date.now()});
        renderMapView();
      }
    } catch {
      // Suche später erneut; die Karte zeigt bis dahin, was sie hat.
    } finally {
      geocodeRunning = false;
      renderMapView();
    }
  }

  async function showMap() {
    const container = $('#restaurantMap');
    let L;
    try {
      if (!restaurantMap) container.classList.add('is-loading');
      L = await loadLeaflet();
    } catch (error) {
      container.classList.remove('is-loading');
      $('#mapStatus').textContent = `${error.message} Prüfe die Verbindung und öffne die Karte erneut.`;
      return;
    }
    container.classList.remove('is-loading');
    if (currentViewId !== 'map') return;
    if (!restaurantMap) {
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      restaurantMap = L.map(container, {zoomSnap: 0.5, tapTolerance: 20, worldCopyJump: true, fadeAnimation: !calm, zoomAnimation: !calm, markerZoomAnimation: !calm})
        .setView([photonSuggestionCenter.lat, photonSuggestionCenter.lon], 11);
      restaurantMap.on('dragstart', () => { mapMovedByUser = true; });
      restaurantMap.on('zoomstart', () => { if (!mapFitting) mapMovedByUser = true; });
      restaurantMap.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener noreferrer">Leaflet</a>');
      L.tileLayer(MAP_TILE_URL, {maxZoom: 19, attribution: MAP_ATTRIBUTION}).addTo(restaurantMap);
      mapMarkerLayer = L.layerGroup().addTo(restaurantMap);
    }
    restaurantMap.invalidateSize({pan: false});
    renderMapView();
    void geocodeMissingMeals();
  }

  // ---- Kontaktdaten: „Jetzt anrufen“, Website, Öffnungszeiten ----
  // Gespeichert pro Restaurant („Name|Ort“), damit Vorschlag, Merkliste und Fressung dieselben Daten teilen.
  function normalizeContactPart(value) {
    return String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de-DE');
  }

  function contactKey(item) {
    return `${normalizeContactPart(item.restaurant_name)}|${normalizeContactPart(item.place)}`.slice(0, 500);
  }

  function localContacts() {
    if (localContactCache) return localContactCache;
    try {
      const stored = JSON.parse(localStorage.getItem(CONTACT_STORAGE_KEY) || '{}');
      localContactCache = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
    } catch {
      localContactCache = {};
    }
    return localContactCache;
  }

  function storeLocalContact(key, entry) {
    const cache = localContacts();
    cache[key] = entry;
    try {
      localStorage.setItem(CONTACT_STORAGE_KEY, JSON.stringify(cache));
    } catch {
      return;
    }
  }

  function contactFor(item) {
    const key = contactKey(item);
    return restaurantContacts.get(key) || localContacts()[key] || null;
  }

  function telHref(phone) {
    const digits = String(phone || '').replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '');
    return digits.replace(/\D/g, '').length >= 3 ? `tel:${digits}` : null;
  }

  function normalizeWebsite(value) {
    const text = String(value || '').trim();
    if (!text) return null;
    return validMapsUrl(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  }

  function websiteLabel(href) {
    try {
      const url = new URL(href);
      return url.hostname.replace(/^www\./, '') + (url.pathname.length > 1 ? url.pathname.replace(/\/$/, '') : '');
    } catch {
      return href;
    }
  }

  // OSM-Öffnungszeiten („Mo-Fr 12:00-22:00; Su off“) lesbar auf Deutsch, eine Zeile pro Regel.
  function openingHoursLines(value) {
    const days = {Mo: 'Mo', Tu: 'Di', We: 'Mi', Th: 'Do', Fr: 'Fr', Sa: 'Sa', Su: 'So', PH: 'Feiertage'};
    return String(value || '').split(/[;\n]/).map(part => part.trim()).filter(Boolean).map(part => part
      .replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, day => days[day])
      .replace(/\b(off|closed)\b/gi, 'geschlossen')
      .replace(/^24\/7$/, 'Rund um die Uhr')
      .replace(/(\d)-(\d)/g, '$1–$2')
      .replace(/([A-Za-zäöü])-([A-Za-zäöü])/g, '$1–$2')
      .replace(/,(?=\S)/g, ', '));
  }

  function contactLocation(item) {
    const direct = validCoordinates(item.latitude, item.longitude) || coordinatesFromMapsUrl(item.maps_url);
    if (direct) return direct;
    const key = contactKey(item);
    for (const meal of meals) {
      if (contactKey(meal) !== key) continue;
      const location = mealLocation(meal);
      if (location) return location;
    }
    return null;
  }

  function contactNeedsLookup(item) {
    const contact = contactFor(item);
    if (!contact) return true;
    if (contact.phone || contact.website || contact.opening_hours) return false;
    return Date.now() - (Date.parse(contact.updated_at) || 0) > CONTACT_RETRY_AFTER;
  }

  function simplifyName(value) {
    return String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function nameMatchScore(wanted, candidate) {
    const a = simplifyName(wanted);
    const b = simplifyName(candidate);
    if (!a || !b) return 0;
    if (a === b) return 3;
    if (a.replace(/ /g, '').includes(b.replace(/ /g, '')) || b.replace(/ /g, '').includes(a.replace(/ /g, ''))) return 2;
    const words = new Set(a.split(' ').filter(word => word.length >= 4 && !['restaurant', 'ristorante', 'gasthaus', 'cafe', 'bistro', 'pizzeria', 'trattoria', 'imbiss', 'kitchen', 'haus'].includes(word)));
    return b.split(' ').some(word => words.has(word)) ? 1 : 0;
  }

  function distanceMeters(a, b) {
    const rad = Math.PI / 180;
    const x = (b.lon - a.lon) * rad * Math.cos((a.lat + b.lat) / 2 * rad);
    const y = (b.lat - a.lat) * rad;
    return Math.sqrt(x * x + y * y) * 6371000;
  }

  function contactFromTags(tags = {}) {
    const first = value => String(value || '').split(';')[0].trim() || null;
    const phone = first(tags.phone || tags['contact:phone'] || tags['contact:mobile'] || tags.mobile);
    return {
      phone: phone && telHref(phone) ? phone.slice(0, 40) : null,
      website: normalizeWebsite(first(tags.website || tags['contact:website'] || tags.url))?.slice(0, 500) || null,
      opening_hours: String(tags.opening_hours || '').trim().slice(0, 500) || null
    };
  }

  const FOOD_AMENITIES = new Set(['restaurant', 'cafe', 'bar', 'pub', 'fast_food', 'biergarten', 'food_court', 'ice_cream']);

  // Passendes OSM-Objekt rund um den Standort: Name muss passen; ohne Namenstreffer nur ein
  // einzelnes Lokal direkt am Punkt (≤ 25 m), damit keine fremde Nummer angezeigt wird.
  async function lookupOverpassContact(name, location) {
    const query = `[out:json][timeout:15];nwr(around:${OVERPASS_RADIUS_METERS},${location.lat.toFixed(6)},${location.lon.toFixed(6)})[name];out tags center 60;`;
    const payload = await fetchOverpass(query);
    const candidates = (Array.isArray(payload?.elements) ? payload.elements : []).map(element => {
      const point = validCoordinates(element.lat ?? element.center?.lat, element.lon ?? element.center?.lon);
      return {
        element,
        score: nameMatchScore(name, element.tags?.name) || nameMatchScore(name, element.tags?.brand),
        distance: point ? distanceMeters(location, point) : OVERPASS_RADIUS_METERS,
        food: FOOD_AMENITIES.has(element.tags?.amenity) || Boolean(element.tags?.cuisine)
      };
    });
    const named = candidates.filter(entry => entry.score > 0)
      .sort((a, b) => b.score - a.score || Number(b.food) - Number(a.food) || a.distance - b.distance);
    let match = named[0];
    if (!match) {
      const near = candidates.filter(entry => entry.food && entry.distance <= 25);
      if (near.length === 1) match = near[0];
    }
    if (!match) return {phone: null, website: null, opening_hours: null, osm_ref: null};
    return {...contactFromTags(match.element.tags), osm_ref: `${match.element.type}/${match.element.id}`};
  }

  async function fetchOverpass(query) {
    let lastError;
    for (const url of OVERPASS_URLS) {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), OVERPASS_TIMEOUT);
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: {'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8'},
          body: `data=${encodeURIComponent(query)}`,
          signal: controller.signal
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = await response.json();
        // Overpass meldet Überlastung teils als 200 mit „remark“ und ohne Treffer.
        if (!Array.isArray(payload?.elements) || (/runtime error|timed out|rate_limited/i.test(payload.remark || '') && !payload.elements.length)) {
          throw new Error(payload?.remark || 'Overpass-Antwort unvollständig');
        }
        return payload;
      } catch (error) {
        lastError = error;
      } finally {
        window.clearTimeout(timer);
      }
    }
    throw lastError;
  }

  // Ohne Standort (oder wenn Overpass nicht antwortet): einmal Nominatim nach „Name, Ort“ fragen; extratags enthalten Telefon & Co.
  async function lookupNominatimContact(item) {
    const place = String(item.place || '').trim();
    if (!place) return {phone: null, website: null, opening_hours: null, osm_ref: null};
    const searchUrl = new URL(NOMINATIM_URL);
    searchUrl.searchParams.set('q', `${item.restaurant_name}, ${place}`);
    searchUrl.searchParams.set('format', 'jsonv2');
    searchUrl.searchParams.set('limit', '1');
    searchUrl.searchParams.set('extratags', '1');
    searchUrl.searchParams.set('accept-language', 'de');
    const response = await requestNominatim(searchUrl);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const results = await response.json();
    const result = Array.isArray(results) ? results[0] : null;
    if (!result || !nameMatchScore(item.restaurant_name, result.name)) return {phone: null, website: null, opening_hours: null, osm_ref: null};
    const type = ['node', 'way', 'relation'].includes(result.osm_type) ? result.osm_type : null;
    return {...contactFromTags(result.extratags || {}), osm_ref: type && /^\d+$/.test(String(result.osm_id)) ? `${type}/${result.osm_id}` : null};
  }

  async function saveContact(key, contact) {
    const entry = {
      place_key: key,
      phone: contact.phone || null,
      website: contact.website || null,
      opening_hours: contact.opening_hours || null,
      osm_ref: contact.osm_ref || null,
      updated_at: new Date().toISOString()
    };
    if (contactsTableAvailable) {
      const {error} = await supabase.rpc('set_restaurant_contact', {
        p_member_id: currentMember.id, p_place_key: key, p_phone: entry.phone, p_website: entry.website,
        p_opening_hours: entry.opening_hours, p_osm_ref: entry.osm_ref
      });
      if (!error) {
        restaurantContacts.set(key, entry);
        return;
      }
      if (!/PGRST202|42P01|PGRST205|set_restaurant_contact|restaurant_contacts/i.test(`${error.code || ''} ${error.message || ''}`)) {
        throw new Error(databaseErrorMessage('Kontaktdaten konnten nicht gespeichert werden', error));
      }
      contactsTableAvailable = false;
    }
    storeLocalContact(key, entry);
  }

  function ensureContact(item) {
    if (!item || !contactNeedsLookup(item)) return;
    const key = contactKey(item);
    const running = contactLookups.get(key);
    if (running && running !== 'failed') return;
    const location = contactLocation(item);
    const lookup = (async () => {
      refreshContactBlocks(key);
      try {
        let found;
        try {
          found = location ? await lookupOverpassContact(item.restaurant_name, location) : await lookupNominatimContact(item);
        } catch (error) {
          // Overpass nicht erreichbar: Nominatim liefert Telefon & Co. ebenfalls (extratags).
          if (!location) throw error;
          found = await lookupNominatimContact(item);
        }
        await saveContact(key, found);
      } catch {
        // Netzfehler/Überlastung: beim nächsten Öffnen erneut versuchen.
        contactLookups.set(key, 'failed');
        refreshContactBlocks(key);
        return;
      }
      contactLookups.delete(key);
      refreshContactBlocks(key);
      renderDashboard();
      renderNextMeal();
    })();
    contactLookups.set(key, lookup);
  }

  function renderContactBlock(item, {prominent = false} = {}) {
    const key = contactKey(item);
    const contact = contactFor(item);
    const phoneHref = telHref(contact?.phone);
    const website = normalizeWebsite(contact?.website);
    const hours = openingHoursLines(contact?.opening_hours);
    const lookup = contactLookups.get(key);
    const searching = lookup && lookup !== 'failed';
    const rows = [];
    if (phoneHref && !prominent) rows.push(`<div class="contact-row"><i class="contact-icon">${icon('phone')}</i><a href="${escapeHtml(phoneHref)}">${escapeHtml(contact.phone)}</a></div>`);
    if (website) rows.push(`<div class="contact-row"><i class="contact-icon">${icon('globe')}</i><a href="${escapeHtml(website)}" target="_blank" rel="noopener noreferrer">${escapeHtml(websiteLabel(website))} ↗</a></div>`);
    if (hours.length) rows.push(`<div class="contact-row contact-hours"><i class="contact-icon">${icon('clock')}</i><span>${hours.map(escapeHtml).join('<br>')}</span></div>`);
    const status = searching
      ? 'Suche Telefonnummer in OpenStreetMap …'
      : !contact && lookup === 'failed'
        ? 'OpenStreetMap ist gerade nicht erreichbar.'
        : contact && !phoneHref && !website && !hours.length
          ? 'Keine Telefonnummer in OpenStreetMap.'
          : !contact ? '' : !phoneHref ? 'Keine Telefonnummer bekannt.' : '';
    const call = phoneHref && prominent
      ? `<a class="call-btn" href="${escapeHtml(phoneHref)}">${icon('phone')}<span>Jetzt anrufen<small>${escapeHtml(contact.phone)}</small></span></a>`
      : '';
    return `<div class="contact-block${prominent ? ' is-prominent' : ''}" data-contact-key="${escapeHtml(key)}" data-contact-prominent="${prominent ? '1' : ''}">
      ${call}${rows.length ? `<div class="contact-rows">${rows.join('')}</div>` : ''}
      ${status ? `<span class="small contact-status" role="status">${escapeHtml(status)}</span>` : ''}
      ${!contact && lookup === 'failed' ? `<button type="button" class="text-btn contact-retry" data-action="retry-contact" data-id="${escapeHtml(key)}">Nochmal suchen</button>` : ''}
    </div>`;
  }

  function contactItemByKey(key) {
    return meals.find(meal => contactKey(meal) === key)
      || rotationEntries().find(entry => entry.restaurant_name && contactKey(entry) === key)
      || savedRestaurants.find(entry => contactKey(entry) === key)
      || null;
  }

  function refreshContactBlocks(key) {
    const item = contactItemByKey(key);
    if (!item) return;
    $$('.contact-block').filter(block => block.dataset.contactKey === key).forEach(block => {
      block.outerHTML = renderContactBlock(item, {prominent: Boolean(block.dataset.contactProminent)});
    });
  }

  async function cancelMeal(meal) {
    const neutral = isNeutralMeal(meal);
    const question = neutral
      ? `Neutrale Fressung „${meal.restaurant_name}“ wirklich abbrechen? Sie wird gelöscht.`
      : `Fressung „${meal.restaurant_name}“ wirklich abbrechen? Das Restaurant landet wieder auf deiner Merkliste.`;
    if (!window.confirm(question)) return;
    await runAction('cancel_waiting_meal', {p_meal_id: meal.id, p_actor_member_id: currentMember.id},
      neutral ? 'Fressung abgebrochen.' : 'Fressung abgebrochen. Das Restaurant liegt wieder auf deiner Merkliste.',
      'Fressung konnte nicht abgebrochen werden');
  }

  async function runAction(rpcName, args, successMessage, failureMessage) {
    try {
      const {error} = await supabase.rpc(rpcName, args);
      if (error) throw new Error(databaseErrorMessage(failureMessage, error));
      await refreshAndRender();
      if (successMessage) toast(successMessage, {brief: true});
      return true;
    } catch (error) {
      toast(error.message, {error: true});
      return false;
    }
  }

  // ---- Rotation ----
  // Jede Person gibt pro Rotation einen Vorschlag ab (verdeckt, bis alle abgegeben haben).
  // Danach zieht die ziehende Person (Cerell); die gezogene Person organisiert die Fressung.
  // Alle Regeln prüft die Datenbank (Migration 20261210170000_rotation_draw.sql), die App zeigt sie nur an.

  const REPORT_KINDS = {
    no_table: {label: 'Kein Tisch oder Ruhetag', effect: name => `${name} kommt zurück in den Topf, setzt bei der nächsten Ziehung aus und behält den Vorschlag. Es wird neu gezogen.`},
    closed: {label: 'Gibt es nicht mehr', effect: name => `${name} nennt sofort einen Ersatz und bleibt dran.`},
    veto: {label: 'Passt nicht (Veto)', effect: name => `${name} macht einen neuen Vorschlag und bleibt dran.`}
  };
  const ROTATION_POLL_MS = 4000;
  // Hieß früher nur nach Ziehungen; der Name bleibt, damit schon gesehene Ziehungen nicht noch einmal aufgedeckt werden.
  const HERO_REVEALS_KEY = 'connoisseure.revealed-draws';

  function isMissingFunction(error) {
    return ['PGRST202', '42883'].includes(error?.code) || /could not find the function|does not exist/i.test(String(error?.message || ''));
  }

  async function fetchRotation(memberId = currentMember?.id) {
    if (!memberId) return;
    const {data, error} = await supabase.rpc('get_rotation', {p_member_id: memberId});
    if (error) {
      if (isMissingFunction(error)) {
        rotationAvailable = false;
        rotationState = null;
        return;
      }
      throw new Error(databaseErrorMessage('Rotation konnte nicht geladen werden', error));
    }
    rotationAvailable = true;
    rotationState = data || null;
  }

  async function fetchRotationMeals(memberId = currentMember?.id) {
    if (!memberId) return;
    const {data, error} = await supabase.rpc('get_rotation_meals', {p_member_id: memberId});
    if (!error) pastRotations = data || [];
  }

  function rotationEntries() {
    return rotationState?.entries || [];
  }

  function myRotationEntry() {
    return rotationEntries().find(entry => entry.member_id === currentMember?.id) || null;
  }

  function rotationEntryForMeal(mealId) {
    return mealId ? rotationEntries().find(entry => entry.meal_id === mealId) || null : null;
  }

  function activeMemberCount() {
    return members.filter(member => member.is_active).length;
  }

  function reportMajority() {
    return Math.floor(activeMemberCount() / 2) + 1;
  }

  function minAttendance() {
    return rotationState?.min_attendance || Math.min(4, Math.max(1, activeMemberCount()));
  }

  // Darf ich gerade einen Vorschlag abgeben? Neu (3a) und als Ersatz (1b/1c) immer.
  // Beim Sammeln beliebig oft ändern, danach nur einmal pro Rotation (goldenes Ticket).
  function canSubmitEntry() {
    const rotation = rotationState?.rotation;
    if (!rotationAvailable || !rotation || rotation.status === 'finished') return false;
    const mine = myRotationEntry();
    if (!mine || mine.state === 'replace') return true;
    return changeIsFree(mine) || canUseTicket(mine);
  }

  // Vor der ersten Ziehung ist der Topf noch leer: Ändern kostet kein Ticket.
  function changeIsFree(entry) {
    return entry?.state === 'pot' && rotationState?.rotation?.status === 'collecting';
  }

  function canUseTicket(entry) {
    return entry?.state === 'pot' && !entry.ticket_used && rotationState?.rotation?.status === 'running';
  }

  function ticketNote(entry) {
    if (entry.ticket_used) return 'Goldenes Ticket eingelöst. Dein Vorschlag bleibt fix, bis du dran bist.';
    return '';
  }

  function currentTurn() {
    return rotationEntries().find(entry => entry.state === 'drawn' || entry.state === 'replace') || null;
  }

  // Ziehen dürfen nur die Ziehenden (members.can_draw), ohne dass andere dabei sein müssen.
  function rotationDrawers() {
    return rotationState?.drawers || [];
  }

  function canDrawRotation() {
    return Boolean(currentMember) && rotationDrawers().includes(currentMember.id);
  }

  function rotationTodoCount() {
    const rotation = rotationState?.rotation;
    if (!rotation || !currentMember || rotation.status === 'finished') return 0;
    const mine = myRotationEntry();
    return (!mine ? 1 : 0)
      + (mine?.state === 'replace' ? 1 : 0)
      + (rotationState.reports || []).filter(report => !report.votes.some(vote => vote.member_id === currentMember.id)).length;
  }

  function restaurantKey(name) {
    return String(name || '').trim().replace(/\s+/g, ' ').toLowerCase();
  }

  function memberName(id) {
    return memberById(id)?.display_name || 'Jemand';
  }

  function restaurantLine(entry) {
    const link = validMapsUrl(entry.maps_url);
    return `${escapeHtml(entry.place || 'Ort nicht angegeben')}${link ? ` · <a class="maps-link" href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">Karte ↗</a>` : ''}`;
  }

  function deadlineOverdue(rotation) {
    return Boolean(rotation.submit_until) && Date.now() >= new Date(rotation.submit_until).getTime();
  }

  // ---- Pott, das Topf-Maskottchen: Seine Laune folgt der Phase und der eigenen Note. ----
  const POTT_MOODS = {
    hungrig: {lid: 'open', eyes: 'normal', mouth: 'open', mouthMotion: 'pott-mampfen', arms: 'down', body: 'pott-wippen', notes: true, monocle: true},
    erwarten: {lid: 'wide', eyes: 'normal', pupils: 'pott-hochschauen', mouth: 'o', arms: 'up', body: 'pott-wippen', notes: true, monocle: true},
    kauen: {lid: 'closed', lidMotion: 'pott-klappern', eyes: 'happy', mouth: 'o', mouthMotion: 'pott-mampfen', arms: 'down', body: 'pott-schunkeln', monocle: true},
    satt: {lid: 'closed', eyes: 'happy', mouth: 'smile', arms: 'down', body: 'pott-schunkeln', monocle: true},
    gespannt: {lid: 'closed', eyes: 'normal', mouth: 'o', arms: 'right', spoon: true, body: 'pott-wippen', monocle: true},
    ruehren: {lid: 'none', eyes: 'squint', mouth: 'wavy', arms: 'down', body: 'pott-schuetteln', stir: true, notes: true, flying: true},
    telefon: {lid: 'closed', eyes: 'normal', mouth: 'o', mouthMotion: 'pott-reden', arms: 'right', phone: true, body: 'pott-wippen', monocle: true},
    kritisch: {lid: 'closed', eyes: 'critical', mouth: 'flat', arms: 'down', body: 'pott-wippen', monocle: true},
    zufrieden: {lid: 'closed', eyes: 'normal', mouth: 'smile', arms: 'down', body: 'pott-nicken', monocle: true},
    begeistert: {lid: 'closed', eyes: 'happy', mouth: 'grin', arms: 'up', wave: true, body: 'pott-huepfen', stars: true, monocle: true},
    skeptisch: {lid: 'closed', eyes: 'normal', pupils: 'pott-schielen', mouth: 'wavy', arms: 'down', body: 'pott-wippen', monocle: true},
    entsetzt: {lid: 'closed', lidMotion: 'pott-hopsen', eyes: 'big', mouth: 'o', arms: 'up', body: 'pott-zittern'},
    schlafen: {lid: 'closed', eyes: 'closed', mouth: 'o', arms: 'down', body: 'pott-atmen', zzz: true, monocle: true},
    feiern: {lid: 'closed', eyes: 'happy', mouth: 'grin', arms: 'up', wave: true, body: 'pott-huepfen', hat: true, confetti: true, monocle: true},
    ungeduldig: {lid: 'closed', lidMotion: 'pott-ruckeln', eyes: 'normal', pupils: 'pott-seitenblick', mouth: 'flat', arms: 'right', spoon: true, spoonMotion: 'pott-trommeln', footMotion: 'pott-fuss', monocle: true},
    aufdecken: {lid: 'raised', eyes: 'happy', mouth: 'grin', arms: 'none', sparks: true, monocle: true},
    koecheln: {lid: 'closed', lidMotion: 'pott-blubbern', eyes: 'happy', mouth: 'o', mouthMotion: 'pott-summen', arms: 'down', body: 'pott-atmen', steam: true, monocle: true}
  };
  const POTT_LABELS = {hungrig: 'hungrig', erwarten: 'erwartet etwas', kauen: 'kaut', satt: 'satt', gespannt: 'gespannt', ruehren: 'rührt', telefon: 'telefoniert', kritisch: 'kritisch',
    zufrieden: 'zufrieden', begeistert: 'begeistert', skeptisch: 'skeptisch', entsetzt: 'entsetzt', schlafen: 'schläft', feiern: 'feiert',
    ungeduldig: 'ist ungeduldig', aufdecken: 'hebt den Deckel', koecheln: 'köchelt'};
  const POTT_PARTS = {
    stir: '<g class="pott-ruehren"><path d="M60 62L86 12" stroke="#b9834f" stroke-width="4.5" stroke-linecap="round"/><circle cx="86" cy="12" r="3" fill="#9a6a3c"/></g>',
    notes: '<rect x="38" y="34" width="12" height="16" rx="2" fill="#f7ded3" transform="rotate(-14 44 42)"/><rect x="55" y="30" width="12" height="18" rx="2" fill="#b8502f" transform="rotate(6 61 39)"/><rect x="71" y="35" width="11" height="15" rx="2" fill="#f7ded3" transform="rotate(18 76 42)"/>',
    raisedLid: '<g class="pott-hoch"><g class="pott-heben"><path class="pott-schein" d="M36 44l-8-12M48 44l-3-14M60 44V29M72 44l3-14M84 44l8-12" stroke="#f2a98b" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M25 68Q8 58 19 28M95 68Q112 58 101 28" stroke="#1f4d3a" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M20 26q40-25 80 0z" fill="#b8502f"/><rect x="55" y="6" width="10" height="8" rx="4" fill="#8c3a20"/><path d="M32 21q12-7 24-8" stroke="rgba(255,255,255,0.3)" stroke-width="2.5" fill="none" stroke-linecap="round"/><circle cx="19" cy="27" r="5.5" fill="#1f4d3a"/><circle cx="101" cy="27" r="5.5" fill="#1f4d3a"/></g></g>',
    armsDown: '<path d="M24 66h-7a6 6 0 0 0 0 12h7M96 66h7a6 6 0 0 1 0 12h-7" stroke="#1f4d3a" stroke-width="6" fill="none" stroke-linecap="round"/>',
    armRight: '<path d="M24 66h-7a6 6 0 0 0 0 12h7" stroke="#1f4d3a" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M95 70Q110 66 108 47" stroke="#1f4d3a" stroke-width="6" fill="none" stroke-linecap="round"/>',
    body: '<path d="M24 52h72v36a16 16 0 0 1-16 16H40a16 16 0 0 1-16-16z" fill="#1f4d3a"/><path d="M31 60v24" stroke="rgba(255,255,255,0.16)" stroke-width="5" stroke-linecap="round"/><rect x="18" y="46" width="84" height="10" rx="5" fill="#143628"/><ellipse cx="37" cy="85" rx="5" ry="3" fill="#f2a98b" opacity="0.4"/><ellipse cx="83" cy="85" rx="5" ry="3" fill="#f2a98b" opacity="0.4"/>',
    eyesHappy: '<path d="M41 73q6-7 12 0M67 73q6-7 12 0" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round"/>',
    eyesClosed: '<path d="M41 70q6 6 12 0M67 70q6 6 12 0" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round"/>',
    eyesSquint: '<path d="M42 67l9 4-9 4M78 67l-9 4 9 4" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    eyesBig: '<circle cx="46" cy="70" r="9" fill="#fff"/><circle cx="74" cy="70" r="9" fill="#fff"/><circle cx="46" cy="71" r="2.2" fill="#231a1d"/><circle cx="74" cy="71" r="2.2" fill="#231a1d"/>',
    eyesCritical: '<circle cx="47" cy="72" r="6" fill="#fff"/><circle cx="48" cy="73" r="3" fill="#231a1d"/><path d="M40 72a7 7 0 0 1 14 0z" fill="#1f4d3a"/><path d="M40 72h14" stroke="#143628" stroke-width="1.6" stroke-linecap="round"/><circle cx="73" cy="71" r="8" fill="#fff"/><circle cx="74" cy="72" r="3.8" fill="#231a1d"/><path class="pott-braue" d="M64 57q8-5 17-1" stroke="#f2a98b" stroke-width="2.6" fill="none" stroke-linecap="round"/>',
    monocle: '<circle cx="73" cy="71" r="10" fill="rgba(255,255,255,0.12)" stroke="#f2a98b" stroke-width="2.4"/><path class="pott-glanz" d="M67 67a7 7 0 0 1 5-4" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M82 77c5 6 3 13 8 19" stroke="#f2a98b" stroke-width="1.3" stroke-dasharray="2 2" fill="none"/>',
    mustache: '<path d="M60 83c-2-3-7-4-11-1-2 1.5-4 1.6-6 .2 1 4 5 6.5 9 5.6 3-.6 6-2.2 8-4.3 2 2.1 5 3.7 8 4.3 4 .9 8-1.6 9-5.6-2 1.4-4 1.3-6-.2-4-3-9-2-11 1z" fill="#f2a98b"/>',
    mouthSmile: '<path d="M53 92q7 6 14 0" stroke="#cfe2d6" stroke-width="2.4" fill="none" stroke-linecap="round"/>',
    mouthGrin: '<path d="M51 90q9 12 18 0z" fill="#0e1f17"/><path d="M55 95.5q5 2.5 10 0" stroke="#b8502f" stroke-width="2.5" fill="none" stroke-linecap="round"/>',
    mouthFlat: '<path d="M54 93h12" stroke="#cfe2d6" stroke-width="2.4" stroke-linecap="round"/>',
    mouthWavy: '<path d="M52 94q4-3 8 0t8 0" stroke="#cfe2d6" stroke-width="2.4" fill="none" stroke-linecap="round"/>',
    lidShape: '<path d="M20 47q40-25 80 0z" fill="#b8502f"/><rect x="55" y="27" width="10" height="8" rx="4" fill="#8c3a20"/>',
    lidShine: '<path d="M32 42q12-7 24-8" stroke="rgba(255,255,255,0.3)" stroke-width="2.5" fill="none" stroke-linecap="round"/>',
    hat: '<path d="M51 29L61 3l10 26z" fill="#f2a98b"/><circle cx="57" cy="22" r="1.8" fill="#b8502f"/><circle cx="64" cy="15" r="1.8" fill="#b8502f"/><circle cx="63" cy="25" r="1.8" fill="#1f4d3a"/><circle cx="61" cy="3" r="3.5" fill="#b8502f"/>',
    steam: '<path class="pott-dampf" d="M40 24q-4-4 0-8t0-8" stroke="#b5aba6" stroke-width="3" fill="none" stroke-linecap="round"/><path class="pott-dampf d2" d="M60 17q-4-4 0-8t0-8" stroke="#b5aba6" stroke-width="3" fill="none" stroke-linecap="round"/><path class="pott-dampf d3" d="M80 24q-4-4 0-8t0-8" stroke="#b5aba6" stroke-width="3" fill="none" stroke-linecap="round"/>',
    phone: '<g class="pott-klingeln"><path d="M99 41q9-7 18 0" stroke="#b8502f" stroke-width="5.5" fill="none" stroke-linecap="round"/><circle cx="99" cy="42" r="4.5" fill="#b8502f"/><circle cx="117" cy="42" r="4.5" fill="#b8502f"/></g><circle cx="108" cy="46" r="5.5" fill="#1f4d3a"/><path class="pott-ring" d="M114 27q5 2 6 8M117 19q9 4 10 15" stroke="#f2a98b" stroke-width="2" fill="none" stroke-linecap="round"/>',
    flying: '<rect class="pott-flug1" x="47" y="34" width="10" height="13" rx="2" fill="#f7ded3"/><rect class="pott-flug2" x="63" y="32" width="10" height="13" rx="2" fill="#b8502f"/>',
    zzz: '<text class="pott-z1" x="86" y="34" font-family="Fraunces, Georgia, serif" font-style="italic" font-weight="500" font-size="14" fill="#1f4d3a">z</text><text class="pott-z2" x="97" y="22" font-family="Fraunces, Georgia, serif" font-style="italic" font-weight="500" font-size="19" fill="#1f4d3a">Z</text>',
    stars: '<path class="pott-stern" d="M18 22l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#b8502f"/><path class="pott-stern s2" d="M102 14l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6z" fill="#f2a98b"/><path class="pott-stern s3" d="M110 62l1.4 3.4 3.4 1.4-3.4 1.4-1.4 3.4-1.4-3.4-3.4-1.4 3.4-1.4z" fill="#b8502f"/>',
    sparks: '<path class="pott-stern" d="M30 -2l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6z" fill="#f2a98b"/><path class="pott-stern s2" d="M92 0l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6z" fill="#b8502f"/><path class="pott-stern s3" d="M60 -14l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#f2a98b"/>',
    confetti: '<rect class="pott-konf" x="14" y="18" width="5" height="8" rx="1" fill="#b8502f" transform="rotate(20 16 22)"/><rect class="pott-konf k2" x="98" y="10" width="5" height="8" rx="1" fill="#1f4d3a" transform="rotate(-25 100 14)"/><rect class="pott-konf k3" x="106" y="30" width="5" height="8" rx="1" fill="#f2a98b" transform="rotate(40 108 34)"/><rect class="pott-konf k2" x="26" y="4" width="5" height="8" rx="1" fill="#f2a98b" transform="rotate(-35 28 8)"/><rect class="pott-konf k3" x="4" y="34" width="5" height="8" rx="1" fill="#1f4d3a" transform="rotate(15 6 38)"/>'
  };

  function renderPott(mood, {size = 64} = {}) {
    const look = POTT_MOODS[mood] || POTT_MOODS.gespannt;
    const feet = `<rect x="40" y="101" width="14" height="9" rx="4.5" fill="#143628"/><rect class="${look.footMotion || ''}" x="66" y="101" width="14" height="9" rx="4.5" fill="#143628"/>`;
    const arms = {
      up: `<g class="${look.wave ? 'pott-winken-l' : ''}"><path d="M25 70Q11 66 10 48" stroke="#1f4d3a" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="10" cy="45" r="5.5" fill="#1f4d3a"/></g><g class="${look.wave ? 'pott-winken-r' : ''}"><path d="M95 70Q109 66 110 48" stroke="#1f4d3a" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="110" cy="45" r="5.5" fill="#1f4d3a"/></g>`,
      right: POTT_PARTS.armRight, down: POTT_PARTS.armsDown
    }[look.arms] || '';
    const spoon = `<g class="${look.spoonMotion || 'pott-tippen'}"><path d="M108 58V16" stroke="#b9834f" stroke-width="3.5" stroke-linecap="round"/><ellipse cx="108" cy="11" rx="5" ry="7" fill="#b9834f"/></g><circle cx="108" cy="46" r="5.5" fill="#1f4d3a"/>`;
    const eyes = {
      normal: `<circle cx="47" cy="71" r="7" fill="#fff"/><circle cx="73" cy="71" r="7" fill="#fff"/><g class="${look.pupils || ''}"><circle cx="48" cy="72" r="3.4" fill="#231a1d"/><circle cx="74" cy="72" r="3.4" fill="#231a1d"/></g><g class="pott-lid"><rect x="39" y="63" width="16" height="16" fill="#1f4d3a"/><rect x="65" y="63" width="16" height="16" fill="#1f4d3a"/></g>`,
      happy: POTT_PARTS.eyesHappy, closed: POTT_PARTS.eyesClosed, squint: POTT_PARTS.eyesSquint, big: POTT_PARTS.eyesBig, critical: POTT_PARTS.eyesCritical
    }[look.eyes];
    const mouth = {
      smile: POTT_PARTS.mouthSmile, grin: POTT_PARTS.mouthGrin, flat: POTT_PARTS.mouthFlat, wavy: POTT_PARTS.mouthWavy,
      open: `<g class="${look.mouthMotion || ''}"><ellipse cx="60" cy="94" rx="7" ry="5.5" fill="#0e1f17"/><ellipse cx="60" cy="97" rx="4" ry="2" fill="#b8502f"/></g>`,
      o: `<g class="${look.mouthMotion || ''}"><ellipse cx="60" cy="94" rx="3.2" ry="4" fill="#0e1f17"/></g>`
    }[look.mouth];
    const lid = {
      closed: `<g class="${look.lidMotion || ''}">${POTT_PARTS.lidShape}${POTT_PARTS.lidShine}</g>`,
      open: `<g class="pott-lid-open pott-mampf">${POTT_PARTS.lidShape}</g>`,
      wide: `<g class="pott-lid-wide pott-weit">${POTT_PARTS.lidShape}${POTT_PARTS.lidShine}</g>`
    }[look.lid] || '';
    // Der gehobene Deckel liegt hinter dem Topf, weil die Arme ihn von hinten hochhalten.
    const body = [look.stir ? POTT_PARTS.stir : '', look.notes ? POTT_PARTS.notes : '', look.lid === 'raised' ? POTT_PARTS.raisedLid : '', feet, arms, POTT_PARTS.body, eyes,
      look.monocle ? POTT_PARTS.monocle : '', POTT_PARTS.mustache, mouth, lid, look.hat ? POTT_PARTS.hat : '', look.steam ? POTT_PARTS.steam : '',
      look.spoon ? spoon : '', look.phone ? POTT_PARTS.phone : '', look.flying ? POTT_PARTS.flying : ''].join('');
    return `<svg class="pott" viewBox="0 0 120 120" width="${size}" height="${size}" role="img" aria-label="Pott, das Topf-Maskottchen, ${POTT_LABELS[mood] || 'gespannt'}"><ellipse cx="60" cy="113" rx="30" ry="4" fill="rgba(35,26,29,0.14)"/><g class="${look.body || ''}">${body}</g>${look.zzz ? POTT_PARTS.zzz : ''}${look.stars ? POTT_PARTS.stars : ''}${look.sparks ? POTT_PARTS.sparks : ''}${look.confetti ? POTT_PARTS.confetti : ''}</svg>`;
  }

  // Note ab 4,5 begeistert, ab 3,8 zufrieden, ab 2,8 skeptisch, darunter entsetzt.
  function scoreMood(score) {
    const rounded = Math.round(score * 10) / 10;
    return rounded >= 4.5 ? 'begeistert' : rounded >= 3.8 ? 'zufrieden' : rounded >= 2.8 ? 'skeptisch' : 'entsetzt';
  }

  const MOOD_LINES = {
    begeistert: '„boch boch! Ein Fest.“', zufrieden: '„boch! Lässt sich essen.“', skeptisch: '„Hm. Geht so.“', entsetzt: '„Oh nein. Wirklich?“'
  };
  const POT_ICON = '<svg class="pot-icon" viewBox="0 0 64 48" aria-hidden="true"><path d="M10 22h44v14a8 8 0 0 1-8 8H18a8 8 0 0 1-8-8z" fill="#1f4d3a"/><path d="M10 26H6a3 3 0 0 0 0 6h4M54 26h4a3 3 0 0 1 0 6h-4" stroke="#1f4d3a" stroke-width="3" fill="none" stroke-linecap="round"/><rect x="7" y="19" width="50" height="5" rx="2.5" fill="#143628"/></svg>';
  // Gezählt wird in Worten wie im Design („Sieben Fressungen“, „fünf Lose“), ab 13 in Ziffern.
  const COUNT_WORDS = ['Keine', 'Eine', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht', 'Neun', 'Zehn', 'Elf', 'Zwölf'];
  const LOT_WORDS = ['kein', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];

  function capitalize(text) {
    return text ? text.charAt(0).toLocaleUpperCase('de-DE') + text.slice(1) : '';
  }

  function firstName(member) {
    return String(member?.display_name || '').trim().split(/\s+/)[0];
  }

  function joinNames(names) {
    return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
  }

  function phasePill(text, tone) {
    return `<span class="phase-pill is-${tone}">${tone === 'live' ? '<i aria-hidden="true"></i>' : ''}${text}</span>`;
  }

  // Avatare in einer Reihe: wer schon dabei ist, ausgefüllt, wer fehlt, gestrichelt mit Initiale.
  function peopleRow(memberIds, isDone, label) {
    const shown = memberIds.slice(0, 7);
    const faces = shown.map((id, index) => memberAvatar(memberById(id), `avatar avatar-sm${isDone(id) ? '' : ' is-open'}`, {plain: !isDone(id), index})).join('');
    const more = memberIds.length - shown.length;
    return `<div class="hero-people"><span class="avatar-stack is-people" aria-hidden="true">${faces}${more > 0 ? `<span class="avatar avatar-sm avatar-more">+${more}</span>` : ''}</span><span class="hero-people-text">${label}</span></div>`;
  }

  // ---- Frist: Countdown in der Karte, läuft jede halbe Minute nach ----
  // Ab 100 Tagen wäre der Countdown nur eine lange Zahl; dann steht das Datum da.
  const COUNTDOWN_MAX_DAYS = 100;
  const COUNTDOWN_UNITS = {days: ['Tag', 'Tage'], hours: ['Stunde', 'Stunden'], minutes: ['Minute', 'Minuten']};
  let countdownTimer = null;

  function countdownParts(deadline) {
    const minutes = Math.max(0, Math.floor((new Date(deadline).getTime() - Date.now()) / 60000));
    return {days: Math.floor(minutes / 1440), hours: Math.floor(minutes / 60) % 24, minutes: minutes % 60};
  }

  function countdownLabel(parts) {
    return Object.entries(COUNTDOWN_UNITS).map(([key, [one, many]]) => `${parts[key]} ${parts[key] === 1 ? one : many}`).join(', ');
  }

  function shortCountdown({days, hours, minutes}) {
    return `${days} T · ${hours} Std · ${minutes} Min`;
  }

  // Innerhalb einer Woche reicht der Wochentag, danach gehört das Datum dazu.
  function deadlineMoment(value) {
    const date = new Date(value);
    const soon = date.getTime() - Date.now() < 6 * 86400000;
    const day = date.toLocaleDateString('de-DE', soon ? {weekday: 'long'} : {weekday: 'long', day: 'numeric', month: 'long'});
    return `${day}, ${date.toLocaleTimeString('de-DE', {hour: '2-digit', minute: '2-digit'})} Uhr`;
  }

  function deadlineState(rotation) {
    if (!rotation.submit_until) return 'none';
    if (deadlineOverdue(rotation)) return 'overdue';
    return countdownParts(rotation.submit_until).days >= COUNTDOWN_MAX_DAYS ? 'far' : 'near';
  }

  function deadlineButton(rotation) {
    return `<button type="button" class="text-btn" data-action="rotation-deadline">${rotation.submit_until ? 'Frist ändern' : 'Frist festlegen'}</button>`;
  }

  function renderDeadlineBox(rotation) {
    const state = deadlineState(rotation);
    if (state === 'none') return `<div class="countdown is-quiet"><p>Noch keine Frist für die Vorschläge.</p>${deadlineButton(rotation)}</div>`;
    if (state === 'overdue') {
      const missing = members.filter(member => member.is_active && !rotationEntries().some(entry => entry.member_id === member.id));
      return `<div class="countdown is-quiet is-overdue"><p><b>Frist abgelaufen</b> (${escapeHtml(formatDeadline(rotation.submit_until))}).${missing.length ? ` Es fehlen noch: ${missing.map(member => escapeHtml(member.display_name)).join(', ')}.` : ''}</p>${deadlineButton(rotation)}</div>`;
    }
    if (state === 'far') return `<div class="countdown is-quiet"><p><b>Vorschläge bis ${escapeHtml(formatDeadline(rotation.submit_until))}</b></p>${deadlineButton(rotation)}</div>`;
    const parts = countdownParts(rotation.submit_until);
    const unit = key => `<div><b data-unit="${key}">${parts[key]}</b><span data-unit-label="${key}">${COUNTDOWN_UNITS[key][parts[key] === 1 ? 0 : 1]}</span></div>`;
    return `<div class="countdown" data-deadline="${escapeHtml(rotation.submit_until)}">
      <span class="countdown-label">Abgabe endet in<i class="tick-dot" aria-hidden="true"></i></span>
      <div class="countdown-grid" role="timer" aria-label="${countdownLabel(parts)}">${unit('days')}${unit('hours')}${unit('minutes')}</div>
      <div class="countdown-foot"><span>${escapeHtml(deadlineMoment(rotation.submit_until))} – dann ist der Topf zu.</span>${deadlineButton(rotation)}</div>
    </div>`;
  }

  function renderDeadlineRow(rotation) {
    const state = deadlineState(rotation);
    if (state !== 'near') {
      const text = state === 'none' ? 'Noch keine Frist' : state === 'far' ? `Vorschläge bis ${escapeHtml(formatDeadline(rotation.submit_until))}` : 'Frist abgelaufen';
      return `<div class="countdown-row"><span>${text}</span>${deadlineButton(rotation)}</div>`;
    }
    const parts = countdownParts(rotation.submit_until);
    return `<div class="countdown-row" data-deadline="${escapeHtml(rotation.submit_until)}"><span>Topf zu in</span><b class="countdown-short" role="timer" aria-label="${countdownLabel(parts)}">${shortCountdown(parts)}</b></div>`;
  }

  function startCountdowns() {
    clearInterval(countdownTimer);
    countdownTimer = null;
    if (!$('[data-deadline]')) return;
    countdownTimer = setInterval(() => {
      const elements = $$('[data-deadline]');
      if (!elements.length || elements.some(element => new Date(element.dataset.deadline).getTime() <= Date.now())) {
        clearInterval(countdownTimer);
        countdownTimer = null;
        // Mit Ablauf der Frist startet die Datenbank die Rotation; neu laden zeigt die nächste Phase.
        if (elements.length && currentMember) void refreshAndRender();
        return;
      }
      elements.forEach(element => {
        const parts = countdownParts(element.dataset.deadline);
        element.querySelector('[role="timer"]')?.setAttribute('aria-label', countdownLabel(parts));
        const short = element.querySelector('.countdown-short');
        if (short) short.textContent = shortCountdown(parts);
        Object.entries(COUNTDOWN_UNITS).forEach(([key, [one, many]]) => {
          const number = element.querySelector(`[data-unit="${key}"]`);
          if (number) number.textContent = String(parts[key]);
          const label = element.querySelector(`[data-unit-label="${key}"]`);
          if (label) label.textContent = parts[key] === 1 ? one : many;
        });
      });
    }, 30000);
  }

  // ---- Hero-Karten aller Phasen. Die Farbe verrät die Phase: hell (sammeln), grün (gezogen), dunkel (läuft, Ziehung), kupfer (durch). ----
  function renderHeroCard({tone, classes = '', pill = '', lead = '', title, titleAside = '', body = '', actions = '', flip = null}) {
    const flipped = Boolean(flip) && flippedHeroKey === flip.key;
    const flipKey = flip ? escapeHtml(flip.key) : '';
    // Der sichtbare Titel gehört in den Namen des Knopfs, sonst hören Screenreader nur „… zeigen“.
    const heading = flip
      ? `<button type="button" class="card-title" data-action="flip-hero" data-flip-key="${flipKey}" aria-label="${title}${/[.?!]$/.test(title) ? ' ' : ': '}${flip.hint}">${title}</button>`
      : title;
    const turn = flip ? turnButton('flip-hero', flipKey, 'Karte umdrehen') : '';
    const front = heroFace({tone, classes, top: `${pill}${turn}`, lead, heading, titleAside, body, actions},
      flip ? ` data-card-action="flip-hero" data-flip-key="${flipKey}"${flipped ? ' inert' : ''}` : '');
    if (!flip) return front;
    const backTurn = turnButton('flip-hero', flipKey, 'Karte zurückdrehen', ' next-meal-turn');
    const backAttributes = ` data-card-action="flip-hero" data-flip-key="${flipKey}" aria-label="${flip.label}"${flipped ? '' : ' inert'}`;
    const back = `<article class="next-meal-back"${backAttributes}>
      <div class="next-meal-top"><span class="phase-pill is-back">${flip.kicker}</span>${backTurn}</div>
      <h2 class="next-meal-back-title">${flip.title}</h2>
      ${flip.body}
    </article>`;
    return `<div class="next-meal-flip${flipped ? ' is-flipped' : ''}">${front}${back}</div>`;
  }

  function heroFace({tone, classes = '', top, lead = '', heading, titleAside = '', body = '', actions = ''}, attributes) {
    const titleBlock = titleAside
      ? `<div class="next-meal-title-row"><h2 class="next-meal-title">${heading}</h2>${titleAside}</div>`
      : `<h2 class="next-meal-title">${heading}</h2>`;
    return `<article class="next-meal is-${tone}${classes ? ` ${classes}` : ''}"${attributes}>
      ${top ? `<div class="next-meal-top">${top}</div>` : ''}
      ${lead}${titleBlock}${body}
      ${actions ? `<div class="next-meal-actions">${actions}</div>` : ''}
    </article>`;
  }

  function turnButton(action, flipKey, label, extraClass = '') {
    return `<button type="button" class="turn-btn${extraClass}" data-action="${action}" data-flip-key="${flipKey}" aria-label="${label}">${icon('rotate')}</button>`;
  }

  function renderRotationHero() {
    if (!rotationAvailable || !rotationState || !currentMember) return '';
    const rotation = rotationState.rotation;
    if (!rotation || rotation.status === 'finished') return renderNewRotationHero(rotation);
    if (rotation.status === 'collecting') return renderCollectingHero(rotation);
    const turn = currentTurn();
    return turn ? renderTurn(turn) : renderDrawArea(rotation);
  }

  function renderSubmittedPeople() {
    const active = members.filter(member => member.is_active);
    const submitted = new Set(rotationEntries().map(entry => entry.member_id));
    const ids = [...active.filter(member => submitted.has(member.id)), ...active.filter(member => !submitted.has(member.id))].map(member => member.id);
    return peopleRow(ids, id => submitted.has(id), `<strong>${active.filter(member => submitted.has(member.id)).length} von ${active.length}</strong> sind drin`);
  }

  function renderSealedProposal(entry) {
    return `<div class="sealed"><span class="sealed-label">${icon('lock')}Nur du siehst das</span>
      <b class="sealed-name">${escapeHtml(entry.restaurant_name)}</b>
      <span class="sealed-place">${restaurantLine(entry)}</span>
      ${entry.note ? `<p class="sealed-plea">„${escapeHtml(entry.note)}“</p>` : ''}
      <span class="stamp is-sealed" aria-hidden="true">Versiegelt</span>
    </div>`;
  }

  function renderCollectingHero(rotation) {
    const mine = myRotationEntry();
    const flip = savedIdeasFlip(rotation);
    const pill = phasePill(`Rotation ${rotation.number} · Sammeln`, 'soft');
    if (mine?.state === 'done') {
      return renderHeroCard({tone: 'paper', pill, title: 'Lehn dich zurück.',
        body: `<p class="hero-lead">Du warst in dieser Rotation schon dran: <b>${escapeHtml(mine.restaurant_name)}</b>.</p>${renderDeadlineBox(rotation)}${renderSubmittedPeople()}`, flip});
    }
    if (mine) {
      const until = deadlineState(rotation) === 'near'
        ? `Ändern geht bis ${escapeHtml(deadlineMoment(rotation.submit_until))}. ${deadlineButton(rotation)}`
        : 'Ändern geht, bis die Rotation startet.';
      return renderHeroCard({tone: 'paper', classes: 'rotation-own', pill, title: 'Dein Los liegt im Topf.',
        body: `${renderSealedProposal(mine)}${renderDeadlineRow(rotation)}${renderSubmittedPeople()}`,
        actions: `<button class="outline-btn" data-action="rotation-submit">${icon('pencil')}Vorschlag bearbeiten</button><p class="hero-hint">${until}</p>`, flip});
    }
    return renderHeroCard({tone: 'paper', classes: 'needs-me', pill, title: 'Was kommt in den Topf?',
      body: `<p class="hero-lead">Reich ein Restaurant ein, das noch keiner von euch kennt – mit einem kurzen Plädoyer, warum es sein muss.</p>${renderDeadlineBox(rotation)}${renderSubmittedPeople()}`,
      actions: `<button class="primary-btn" data-action="rotation-submit">${icon('plus')}Vorschlag abgeben</button><button type="button" class="text-btn" data-action="flip-hero" data-flip-key="${escapeHtml(flip.key)}">${icon('bookmark')}Idee aus deiner Merkliste nehmen</button>`, flip});
  }

  // Rückseite beim Sammeln: Ideen aus der eigenen Merkliste, die die Gruppe noch nicht kennt.
  function savedIdeasFlip(rotation) {
    const known = new Set(meals.map(meal => restaurantKey(meal.restaurant_name)));
    const mine = myRotationEntry();
    const saved = savedRestaurants.filter(item => item.member_id === currentMember.id);
    const ideas = saved
      .filter(item => !item.shared_at && !known.has(restaurantKey(item.restaurant_name)) && restaurantKey(item.restaurant_name) !== restaurantKey(mine?.restaurant_name))
      .sort((left, right) => String(right.created_at).localeCompare(String(left.created_at)));
    const propose = canSubmitEntry() ? (mine ? 'Tauschen' : 'Vorschlagen') : '';
    const list = ideas.length
      ? `<ul class="hero-ideas">${ideas.slice(0, 3).map(item => `<li><div><b>${escapeHtml(item.restaurant_name)}</b><span class="small">${escapeHtml(item.place || 'Ort nicht angegeben')}</span></div>${propose ? `<button type="button" class="outline-btn is-small" data-action="propose-saved" data-id="${escapeHtml(item.id)}">${propose}</button>` : ''}</li>`).join('')}</ul>`
      : `<p class="small">${saved.length ? 'Auf deiner Merkliste steht nichts, was ihr noch nicht kennt.' : 'Merk dir Restaurants, die ihr noch nicht kennt, dann stehen sie hier.'}</p>`;
    const change = changeIsFree(mine)
      ? '<button type="button" class="outline-btn hero-change-btn" data-action="rotation-submit">Andere Fressung vorschlagen</button>'
      : '';
    return {key: `collect:${rotation.id}`, hint: change ? 'Vorschlag ändern oder Ideen aus deiner Merkliste zeigen' : 'Ideen aus deiner Merkliste zeigen',
      label: change ? 'Vorschlag ändern und Ideen aus deiner Merkliste' : 'Ideen aus deiner Merkliste',
      kicker: `Rotation ${rotation.number} · Vorschläge`, title: 'Aus deiner Merkliste',
      body: `${list}<button type="button" class="text-btn hero-back-link" data-action="open-saved">${ideas.length > 3 ? `Alle ${ideas.length} in der Merkliste` : 'Zur Merkliste'}${icon('arrow')}</button>${change}`};
  }

  function lastCompletedMeal() {
    return meals.filter(item => item.status === 'completed')
      .sort((left, right) => new Date(mealPhotoDate(right)) - new Date(mealPhotoDate(left)))[0] || null;
  }

  function roundCompletedMeals() {
    return rotationEntries().map(entry => mealById(entry.meal_id)).filter(meal => meal?.status === 'completed');
  }

  function ratedRoundMeals(roundMeals) {
    return roundMeals.map(meal => ({meal, reviews: countedRatings(meal), score: mealScore(meal)})).filter(item => item.score !== null);
  }

  // Wer vergibt im Schnitt welche Note? Gezählt wird wie beim Score, die eigene Fressung zählt also nicht mit.
  function criticAverages(rated) {
    const given = new Map();
    rated.forEach(({reviews}) => reviews.forEach(review => {
      const values = CATEGORY_DEFS.map(category => Number(review[category.key]));
      if (values.every(Number.isFinite)) given.set(review.member_id, [...(given.get(review.member_id) || []), weightedScore(values)]);
    }));
    return [...given].map(([memberId, scores]) => ({memberId, name: memberName(memberId), value: scores.reduce((sum, score) => sum + score, 0) / scores.length}))
      .sort((left, right) => left.value - right.value || left.name.localeCompare(right.name, 'de'));
  }

  const AWARD_ICONS = {
    best: '<svg class="award-icon is-rosette" viewBox="0 0 52 52" aria-hidden="true"><path d="M18 30L12 50l7-4 4 5 4-17z" fill="#1f4d3a"/><path d="M34 30l6 20-7-4-4 5-4-17z" fill="#143628"/><circle cx="26" cy="22" r="17" fill="#b8502f"/><circle cx="26" cy="22" r="12" fill="none" stroke="#fff" stroke-width="1.5" stroke-dasharray="2 2.5"/><path d="M26 14.5l2.2 4.5 5 .7-3.6 3.5.85 4.9L26 25.8l-4.45 2.3.85-4.9-3.6-3.5 5-.7z" fill="#fff"/></svg>',
    last: '<svg class="award-icon" viewBox="0 0 52 52" aria-hidden="true"><path class="award-blink" d="M7 24H3M45 24h4M13 11l-3-3M39 11l3-3M13 37l-3 3M39 37l3 3" stroke="#d2694a" stroke-width="2.5" stroke-linecap="round"/><rect x="12" y="14" width="28" height="20" rx="6" fill="#231a1d"/><rect class="award-blink" x="16" y="18" width="20" height="12" rx="4" fill="#d2694a"/><path d="M20 41h12" stroke="#231a1d" stroke-width="2.5" stroke-linecap="round"/></svg>',
    critic: '<svg class="award-icon" viewBox="0 0 52 52" aria-hidden="true"><circle cx="22" cy="21" r="13" fill="#f7ded3" stroke="#231a1d" stroke-width="3"/><path class="award-glint" d="M15 16a8 8 0 0 1 6-5" stroke="#fff" stroke-width="2.5" stroke-linecap="round" fill="none"/><path d="M32 30c4 6 2 11 9 16" stroke="#231a1d" stroke-width="1.8" stroke-dasharray="2 2.5" fill="none" stroke-linecap="round"/></svg>'
  };

  // Vorne auf der Karte „Rotation durch“: beste Fressung, Schlusslicht, strengste Kritik.
  function roundHighlights(roundMeals) {
    const rated = ratedRoundMeals(roundMeals).sort((left, right) => right.score - left.score);
    if (!rated.length) return [];
    const by = meal => isNeutralMeal(meal) ? 'neutrale Fressung' : `von ${meal.creator_member_id === currentMember.id ? 'dir' : memberName(meal.creator_member_id)}`;
    const [best] = rated;
    const worst = rated[rated.length - 1];
    const highlights = [{kind: 'best', label: 'Beste Fressung', name: best.meal.restaurant_name, sub: by(best.meal), value: best.score}];
    if (worst.score < best.score) highlights.push({kind: 'last', label: 'Schlusslicht', name: worst.meal.restaurant_name, sub: by(worst.meal), value: worst.score});
    const critics = criticAverages(rated);
    if (critics.length > 1 && formatScore(critics[0].value) !== formatScore(critics[critics.length - 1].value)) {
      highlights.push({kind: 'critic', label: 'Strengste Kritik', name: critics[0].memberId === currentMember.id ? 'Du' : critics[0].name, sub: 'vergibt im Schnitt', value: critics[0].value});
    }
    return highlights;
  }

  function renderNewRotationHero(last) {
    if (!last) {
      return renderHeroCard({tone: 'paper', pill: phasePill('Rotation', 'soft'), title: 'Noch keine Rotation.',
        body: '<p class="hero-lead">Startet die erste Runde und legt fest, bis wann alle ihren Vorschlag abgeben.</p>',
        actions: `<button class="primary-btn" data-action="rotation-start">${icon('plus')}Rotation starten</button>`});
    }
    const roundMeals = roundCompletedMeals();
    const highlights = roundHighlights(roundMeals);
    const count = roundMeals.length;
    const awards = highlights.length
      ? `<p class="hero-voice">${COUNT_WORDS[count] || count} ${count === 1 ? 'Fressung' : 'Fressungen'}, ein Urteil. Die Auszeichnungen gehen an:</p>
        <ul class="awards">${highlights.map((award, index) => `<li class="award" style="--i:${index}">${AWARD_ICONS[award.kind]}<span class="award-text"><span class="award-label">${award.label}</span><b>${escapeHtml(award.name)}</b><span class="award-sub">${escapeHtml(award.sub)}</span></span><span class="award-value">${formatScore(award.value)}</span></li>`).join('')}</ul>`
      : '<p class="hero-lead">Startet die nächste Runde und legt fest, bis wann alle ihren Vorschlag abgeben.</p>';
    return renderHeroCard({tone: 'copper', pill: phasePill(`Rotation ${last.number} · durch`, 'ink'), title: 'Der Topf ist leer.',
      titleAside: `<span class="hero-mascot" aria-hidden="true">${renderPott('feiern', {size: 80})}</span>`,
      body: awards,
      actions: `<button class="ink-btn" data-action="rotation-start">${icon('plus')}Rotation ${last.number + 1} starten</button>${count ? '<button type="button" class="text-btn on-dark" data-action="round-stats">Zur Statistik der Rotation</button>' : ''}`});
  }

  function renderReport(report, turn) {
    const kind = REPORT_KINDS[report.kind];
    const yes = report.votes.filter(vote => vote.agree).map(vote => vote.member_id);
    const no = report.votes.filter(vote => !vote.agree).map(vote => vote.member_id);
    const myVote = report.votes.find(vote => vote.member_id === currentMember.id);
    const name = memberName(turn.member_id);
    const actions = report.reported_by === currentMember.id
      ? `<button class="text-btn" data-action="report-withdraw" data-id="${escapeHtml(report.id)}">Meldung zurückziehen</button>`
      : `<button class="${myVote?.agree ? 'outline-btn is-chosen' : 'primary-btn'}" data-action="report-vote" data-id="${escapeHtml(report.id)}" data-agree="true" aria-pressed="${Boolean(myVote?.agree)}">Stimmt</button><button class="outline-btn${myVote && !myVote.agree ? ' is-chosen' : ''}" data-action="report-vote" data-id="${escapeHtml(report.id)}" data-agree="false" aria-pressed="${Boolean(myVote && !myVote.agree)}">Stimmt nicht</button>`;
    return `<div class="rotation-report${myVote ? '' : ' needs-me'}">
      <p><b>${escapeHtml(memberName(report.reported_by))} meldet: ${escapeHtml(kind.label)}.</b> ${escapeHtml(kind.effect(name))}</p>
      <div class="pending-progress">${avatarStack(yes)}<span class="small">${yes.length} von ${reportMajority()} Zustimmungen nötig${no.length ? ` · ${no.length} dagegen` : ''}</span></div>
      <div class="pending-actions">${actions}</div>
    </div>`;
  }

  // Wer dran ist: „Du bist dran, Paula.“ oder Avatar und „Paula ist dran.“
  function turnLead(turn) {
    const mine = turn.member_id === currentMember.id;
    const member = memberById(turn.member_id);
    const text = mine ? `Du bist dran, ${escapeHtml(firstName(member))}.` : `${escapeHtml(member.display_name)} ist dran.`;
    return `<div class="hero-who">${mine ? '' : memberAvatar(member, 'avatar hero-who-avatar')}<span class="hero-who-text">${text}</span></div>`;
  }

  function skippedNote(reveal, fresh) {
    return fresh && reveal.skipped ? `<p class="hero-note">${reveal.skipped}× neu gezogen, weil jemand länger weg ist</p>` : '';
  }

  function turnPill(turn, meal) {
    return phasePill(`${meal?.confirmed_at ? 'Tisch steht' : 'Gezogen'} · Fressung ${turnNumber(turn)} von ${rotationEntries().length}`, 'copper');
  }

  function renderTurn(turn) {
    const mine = turn.member_id === currentMember.id;
    const name = memberName(turn.member_id);
    const report = (rotationState.reports || []).find(entry => entry.entry_id === turn.id);
    const reveal = pendingReveal();
    const fresh = reveal?.entry.id === turn.id && turn.state === 'drawn';
    const card = turn.state === 'replace'
      ? renderHeroCard({tone: 'green', classes: `rotation-turn${mine ? ' needs-me' : ''}`, pill: turnPill(turn), lead: turnLead(turn), title: 'Ersatz gesucht',
        body: `<p class="hero-sub">vorher: ${escapeHtml(turn.restaurant_name)}</p><p class="hero-lead">${mine ? 'Dein Vorschlag geht nicht. Nenn einen Ersatz, du bleibst dran.' : `${escapeHtml(name)} nennt einen Ersatz und bleibt dran.`}</p>`,
        actions: mine ? `<button class="moment-btn" data-action="rotation-submit">${icon('plus')}Ersatz eintragen</button>` : ''})
      // Gezogen, aber die Fressung ist (noch) nicht geladen; sonst übernimmt die Karte der nächsten Fressung.
      : renderHeroCard({tone: 'green', classes: `rotation-turn${fresh ? ' is-fresh' : ''}`, pill: turnPill(turn), lead: turnLead(turn), title: escapeHtml(turn.restaurant_name),
        body: `<p class="hero-sub">${restaurantLine(turn)}</p>${skippedNote(reveal, fresh)}${renderPlea(turn.note, turn.member_id)}`,
        actions: report ? '' : `<button type="button" class="text-btn on-dark" data-action="rotation-report" data-id="${escapeHtml(turn.id)}">Geht nicht?</button>`});
    return `${card}${report ? renderReport(report, turn) : ''}`;
  }

  function formatDrawDate(value) {
    return new Date(`${value}T12:00:00`).toLocaleDateString('de-DE', {weekday: 'short', day: 'numeric', month: 'long'});
  }

  // Frist ist ein Zeitpunkt, z. B. „Do., 17. Dezember, 20:00 Uhr“.
  function formatDeadline(value) {
    const date = new Date(value);
    return `${date.toLocaleDateString('de-DE', {weekday: 'short', day: 'numeric', month: 'long'})}, ${date.toLocaleTimeString('de-DE', {hour: '2-digit', minute: '2-digit'})} Uhr`;
  }

  function todayIso() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  // Lose der nächsten Ziehung: wer im Topf liegt, ohne die, die erst ab der übernächsten Ziehung mitmachen.
  function drawPool() {
    return rotationEntries().filter(entry => entry.state === 'pot' && !entry.late);
  }

  function drawAreaPill(rotation) {
    const entries = rotationEntries();
    return phasePill(`Rotation ${rotation.number} · Fressung ${entries.filter(entry => entry.state === 'done').length + 1} von ${entries.length}`, 'live');
  }

  function renderLots(pool) {
    return peopleRow(pool.map(entry => entry.member_id), () => true, `<strong>${pool.length}</strong> ${pool.length === 1 ? 'Los' : 'Lose'} im Topf`);
  }

  // Die Karte vor der Ziehung, wie sie alle zuletzt gesehen haben: Das gezogene Los liegt noch im Topf.
  function renderDrawTeaser(rotation, drawnEntry) {
    return renderHeroCard({tone: 'ink', classes: 'rotation-draw', pill: drawAreaPill(rotation), title: 'Wer ist dran?', body: renderLots([drawnEntry, ...drawPool()])});
  }

  function renderDrawArea(rotation) {
    const pill = drawAreaPill(rotation);
    const lots = renderLots(drawPool());
    if (rotation.paused) {
      return renderHeroCard({tone: 'ink', classes: 'rotation-draw is-paused', pill, title: 'Der Topf ist eingefroren.',
        body: `<p class="hero-lead">Pause. Danach geht es weiter, wo ihr aufgehört habt.</p>${lots}`,
        actions: '<button class="moment-btn" data-action="rotation-pause" data-paused="false">Weitermachen</button>'});
    }
    const waitDate = rotation.next_draw_on && rotation.next_draw_on > todayIso() ? rotation.next_draw_on : null;
    const dateLabel = rotation.next_draw_on ? 'Termin ändern' : 'Termin festlegen';
    const mayDraw = canDrawRotation();
    const drawerNames = rotationDrawers().map(memberName).join(' oder ') || 'die ziehende Person';
    return renderHeroCard({tone: 'ink', classes: 'rotation-draw', pill,
      title: waitDate ? `Nächste Ziehung: ${escapeHtml(formatDrawDate(waitDate))}` : rotation.next_draw_on ? 'Heute wird gezogen.' : 'Wer ist dran?',
      body: `${lots}<p class="hero-lead">${mayDraw
        ? 'Du ziehst, auch wenn sonst niemand dabei ist. Die anderen bekommen danach eine Push-Nachricht, wer dran ist.'
        : `Gezogen wird von ${escapeHtml(drawerNames)}. Du bekommst eine Push-Nachricht, wer dran ist.`}</p>`,
      actions: mayDraw && !waitDate
        ? `<button class="moment-btn" data-action="draw-now">Jetzt ziehen</button><button class="icon-btn on-dark" data-action="draw-date" aria-label="${dateLabel}" title="${dateLabel}">${icon('clock')}</button>`
        : `<button class="outline-btn on-dark" data-action="draw-date">${icon('clock')}${dateLabel}</button>`});
  }

  const TICKET_ICON = '<svg class="ticket-icon" viewBox="0 0 26 18" aria-hidden="true"><path d="M1 3a2 2 0 0 1 2-2h20a2 2 0 0 1 2 2v3.5a2.5 2.5 0 0 0 0 5V15a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2v-3.5a2.5 2.5 0 0 0 0-5z"/><path class="ticket-icon-perforation" d="M18 3.5v11"/></svg>';

  // Unter dem Topf: das goldene Ticket einlösen oder der Hinweis, dass es eingelöst ist.
  function renderTicketRow(mine) {
    if (mine?.state !== 'pot' || rotationState?.rotation?.status !== 'running') return '';
    if (canUseTicket(mine)) {
      return `<button type="button" class="rotation-ticket-row" data-action="rotation-submit">${TICKET_ICON}<span class="ticket-row-text"><b>Dein goldenes Ticket einlösen</b><span>${escapeHtml(mine.restaurant_name)} · Notfall · 1× pro Rotation</span></span>${icon('chevron')}</button>`;
    }
    return `<div class="rotation-ticket-row is-used">${TICKET_ICON}<span class="ticket-row-text"><b>${escapeHtml(mine.restaurant_name)}</b><span>${escapeHtml(ticketNote(mine) || 'Dein Vorschlag liegt im Topf.')}</span></span></div>`;
  }

  function renderRotationAccountActions() {
    const rotation = rotationAvailable ? rotationState?.rotation : null;
    if (rotation?.status !== 'running') return '';
    const mine = myRotationEntry();
    const awayToggle = mine?.state === 'pot'
      ? `<button type="button" data-action="rotation-away" data-away="${mine.away ? 'false' : 'true'}">${mine.away ? 'Bin wieder da' : 'Bin länger weg'}</button>`
      : '';
    const pauseToggle = !rotation.paused ? '<button type="button" data-action="rotation-pause" data-paused="true">Pause einlegen</button>' : '';
    return `${awayToggle}${pauseToggle}`;
  }

  // ---- Nächste Fressung steht fest: Hero oben im Reiter, darunter der Topf mit den Reitern „Im Topf“ und „Gezogen“. ----
  function heroTurn() {
    const turn = currentTurn();
    const meal = turn?.state === 'drawn' ? mealById(turn.meal_id) : null;
    return meal && meal.status !== 'completed' ? {turn, meal} : null;
  }

  function turnNumber(entry) {
    return rotationEntries()
      .filter(other => other.state === 'done' || other.id === entry.id)
      .sort((left, right) => String(left.drawn_at || '').localeCompare(String(right.drawn_at || '')))
      .indexOf(entry) + 1;
  }

  function rotationTurnLabel(entry) {
    return `Rotation ${rotationState.rotation.number} · Zug ${turnNumber(entry)} von ${rotationEntries().length}`;
  }

  function renderPlea(note, memberId) {
    const name = memberName(memberId);
    return note
      ? `<blockquote class="plea"><span class="plea-label">${memberId === currentMember.id ? 'Dein Plädoyer' : `${escapeHtml(possessiveName(name))} Plädoyer`}</span><p>„${escapeHtml(note)}“</p></blockquote>`
      : `<p class="plea-missing">${escapeHtml(name)} ist langweilig und hat kein Plädoyer geschrieben.</p>`;
  }

  function possessiveName(name) {
    return /[sßxz]$/i.test(name) ? `${name}’` : `${name}s`;
  }

  // Kleiner Kartenausschnitt aus OSM-Kacheln (ohne Leaflet), der Pin zeigt auf das Restaurant. Attribution steht im Fuß der Seite.
  function renderMiniMap(meal) {
    const location = mealLocation(meal);
    if (!location) return '';
    const mapUrl = validMapsUrl(meal.maps_url) || `https://www.openstreetmap.org/?mlat=${location.lat}&mlon=${location.lon}#map=18/${location.lat}/${location.lon}`;
    const zoom = 16;
    const size = 256;
    const scale = size * 2 ** zoom;
    const x = (location.lon + 180) / 360 * scale;
    const latitude = location.lat * Math.PI / 180;
    const y = (1 - Math.log(Math.tan(latitude) + 1 / Math.cos(latitude)) / Math.PI) / 2 * scale;
    // Der Pin sitzt 76 px unter der Oberkante; links und rechts reichen ±340 px für breite Karten.
    // Die Kacheln sind Hintergrundbilder einer Fläche, so ragt nichts über die Karte hinaus.
    const images = [];
    const positions = [];
    for (let tileX = Math.floor((x - 340) / size); tileX <= Math.floor((x + 340) / size); tileX += 1) {
      for (let tileY = Math.floor((y - 76) / size); tileY <= Math.floor((y + 44) / size); tileY += 1) {
        images.push(`url(https://tile.openstreetmap.org/${zoom}/${tileX}/${tileY}.png)`);
        positions.push(`calc(50% + ${Math.round(tileX * size - x)}px) ${Math.round(tileY * size - y + 76)}px`);
      }
    }
    const address = String(meal.place || '').split(',')[0].trim() || 'Karte öffnen';
    return `<a class="mini-map" href="${escapeHtml(mapUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(`Karte öffnen: ${meal.place || meal.restaurant_name}`)}">
      <span class="mini-map-tiles" aria-hidden="true" style="background-image:${images.join(',')};background-position:${positions.join(',')}"></span>
      <span class="mini-map-pin" aria-hidden="true"><i class="mini-map-ring"></i><svg viewBox="0 0 36 50"><path d="M0 19C0 8 8 0 18 0s18 8 18 19c0 13-18 30-18 30S0 32 0 19z" fill="#1f4d3a"/><circle cx="18" cy="18" r="6" fill="#fff"/></svg></span>
      <span class="mini-map-chip">${icon('pin')}${escapeHtml(address)}</span>
    </a>`;
  }

  // „Jetzt anrufen“ vorne auf der Karte der organisierenden Person; die Nummer kommt aus OpenStreetMap.
  function renderHeroCall(meal) {
    const contact = contactFor(meal);
    const phoneHref = telHref(contact?.phone);
    const lookup = contactLookups.get(contactKey(meal));
    if (phoneHref) return `<div class="hero-call"><a class="moment-btn call-btn" href="${escapeHtml(phoneHref)}"><svg class="icon is-ringing" aria-hidden="true"><use href="#icon-phone"/></svg>Jetzt anrufen</a><span class="hero-call-number">${escapeHtml(contact.phone)}</span></div>`;
    const status = lookup && lookup !== 'failed' ? 'Suche Telefonnummer in OpenStreetMap …'
      : contact ? 'Keine Telefonnummer in OpenStreetMap. Website und Karte stehen auf der Rückseite.' : '';
    return status ? `<p class="hero-hint" role="status">${status}</p>` : '';
  }

  function problemRow(turn, mine) {
    return `<button type="button" class="problem-row" data-action="rotation-report" data-id="${escapeHtml(turn.id)}"><span><b>Geht nicht?</b><span>Kein Tisch, gibt’s nicht mehr${mine ? ', Veto oder du kannst nicht' : ' oder Veto'}</span></span>${icon('chevron')}</button>`;
  }

  // Unter der Karte der organisierenden Person: was jetzt zu tun ist. Nach dem Bestätigen sind alle Schritte erledigt.
  function renderSteps(meal, turn, reported) {
    const confirmed = Boolean(meal.confirmed_at);
    const stepNum = number => `<span class="step-num">${confirmed ? icon('check') : number}</span>`;
    const stepClass = confirmed ? 'step is-done' : 'step';
    return `<section class="steps-card" aria-labelledby="stepsTitle">
      <h2 id="stepsTitle">So geht’s weiter</h2>
      <ol class="steps">
        <li class="${confirmed ? stepClass : 'step is-active'}">${stepNum(1)}<span class="step-text"><b>Anrufen und Tisch reservieren</b><span>Für ${activeMemberCount()} Personen, mindestens ${minAttendance()} müssen kommen</span></span></li>
        <li class="${stepClass}">${stepNum(2)}<span class="step-text"><b>Fressung bestätigen</b><span>${confirmed ? 'Bestätigt, jetzt kannst du beginnen' : 'Sobald der Tisch steht'}</span></span>${confirmed ? '' : confirmButton(meal, 'outline-btn is-small', 'Bestätigen')}</li>
        <li class="${stepClass}">${stepNum(3)}<span class="step-text"><span>${confirmed ? 'Alle haben Bescheid bekommen' : 'Alle bekommen Bescheid – automatisch'}</span></span></li>
      </ol>
      ${reported ? '' : problemRow(turn, true)}
    </section>`;
  }

  function confirmButton(meal, classes, label) {
    return `<button class="${classes}" data-action="confirm-meal" data-id="${escapeHtml(meal.id)}">${label}</button>`;
  }

  // Erst anrufen und bestätigen (oder „Geht nicht?“), danach beginnen.
  function organizerActions(meal, turn, reported) {
    if (meal.confirmed_at) return `<button class="moment-btn" data-action="start" data-id="${escapeHtml(meal.id)}">${icon('arrow')}Fressung beginnen</button>`;
    return `${confirmButton(meal, 'outline-btn on-dark', `${icon('check')}Fressung bestätigen`)}${reported ? '' : `<button type="button" class="text-btn on-dark" data-action="rotation-report" data-id="${escapeHtml(turn.id)}">Kein Tisch bekommen? Geht nicht?</button>`}`;
  }

  // Einblenden nur, wenn sich die Phase ändert; beim bloßen Neuzeichnen (z. B. nach dem Laden der Telefonnummer) steht alles sofort.
  let heroSignature = null;
  let potSignature = null;

  function animateOnChange(element, signature, previous) {
    element.classList.toggle('animate-in', signature !== previous);
    return signature;
  }

  // Ohne den Reflow dazwischen liefe eine Animation nicht noch einmal, wenn dieselbe Klasse direkt wieder gesetzt wird.
  function restartAnimation(element, className) {
    element.classList.remove(className);
    void element.offsetWidth;
    element.classList.add(className);
  }

  // Die Auswahl wandert in den bestehenden Knöpfen, statt den Umschalter neu zu zeichnen; nur so gleitet die Pille.
  function selectSegment(selected) {
    for (const option of selected.parentElement.children) {
      option.classList.toggle('active', option === selected);
      option.setAttribute(option.getAttribute('role') === 'tab' ? 'aria-selected' : 'aria-pressed', String(option === selected));
    }
  }

  // Neu gezeichnete Balken und Punkte (data-glide) starten beim Wert ihres Vorgängers und gleiten per Transition zum neuen.
  function glideAfterRender(container, render) {
    const before = new Map([...container.querySelectorAll('[data-glide]')].map(element => [element.dataset.glide, element.style.cssText]));
    render();
    const moved = [...container.querySelectorAll('[data-glide]')].filter(element => before.has(element.dataset.glide));
    const targets = moved.map(element => element.style.cssText);
    moved.forEach(element => { element.style.cssText = before.get(element.dataset.glide); });
    void container.offsetWidth;
    moved.forEach((element, index) => { element.style.cssText = targets[index]; });
  }

  function renderNextMeal() {
    // Solange die alte Karte vor dem Aufdecken steht, bleibt sie stehen; die Drehung zeichnet danach den neuesten Stand.
    if (heroRevealTimer) return;
    const hero = heroTurn();
    if (hero?.meal.status === 'waiting') ensureContact(hero.meal);
    const rotation = rotationState?.rotation;
    const signature = hero
      ? `meal:${hero.meal.id}:${hero.meal.status}:${Boolean(memberRating(hero.meal.id, currentMember.id))}`
      : `rotation:${rotation?.id}:${rotation?.status}:${currentTurn()?.id || ''}:${currentTurn()?.state || ''}:${myRotationEntry()?.id || ''}`;
    if (signature !== heroSignature && startHeroReveal(heroRevealFor(hero))) return;
    heroSignature = animateOnChange($('#nextMeal'), signature, heroSignature);
    $('#nextMeal').innerHTML = hero ? renderMealHero(hero) : renderRotationHero();
    const card = $('#nextMeal .next-meal-flip');
    // Eine Karte ohne Rückseite setzt zurück, damit die nächste wieder vorne anfängt.
    if (!card) flippedHeroKey = null;
    else if (!card.classList.contains('is-flipped')) hintHeroFlip();
    if ($('#nextMeal .photo-tile')) hydratePhotos($('#nextMeal'));
    startCountdowns();
  }

  function renderMealHero({turn, meal}) {
    if (meal.status === 'running') return `${renderRunningHero({turn, meal})}${memberRating(meal.id, currentMember.id) ? renderHeroPhotos(meal) : ''}`;
    const mine = turn.member_id === currentMember.id;
    const report = (rotationState.reports || []).find(entry => entry.entry_id === turn.id);
    const reveal = pendingReveal();
    const fresh = reveal?.entry.id === turn.id;
    const restaurant = escapeHtml(meal.restaurant_name);
    const card = renderHeroCard({tone: 'green', classes: fresh ? 'is-fresh' : '', pill: turnPill(turn, meal), lead: turnLead(turn), title: restaurant,
      body: `<p class="hero-sub">${escapeHtml(meal.place || 'Ort nicht angegeben')}</p>${skippedNote(reveal, fresh)}${renderPlea(meal.note, turn.member_id)}${renderMiniMap(meal)}${mine && !meal.confirmed_at ? renderHeroCall(meal) : ''}`,
      // Für alle sichtbar, starten darf aber nur die organisierende Person (prüft auch start_meal).
      actions: mine ? organizerActions(meal, turn, Boolean(report)) : `<button class="outline-btn on-dark" data-action="start-not-organizer" data-id="${escapeHtml(meal.id)}">${icon('arrow')}Fressung beginnen</button>`,
      flip: {key: `meal:${meal.id}`, hint: 'Kontakt zeigen', label: `Kontakt zu ${restaurant}`, kicker: rotationTurnLabel(turn), title: restaurant,
        body: renderNextMealFacts(meal, mine || report ? '' : problemRow(turn, false))}});
    return `${card}${mine ? renderSteps(meal, turn, Boolean(report)) : ''}${report ? renderReport(report, turn) : ''}`;
  }

  // Läuft: Vor der eigenen Bewertung bleibt alles verdeckt; danach zeigt die Karte die eigene Note, den Zwischenstand,
  // die Gesamtnoten der anderen und ein Zitat.
  function renderRunningHero({turn, meal}) {
    const mealId = escapeHtml(meal.id);
    const restaurant = escapeHtml(meal.restaurant_name);
    const selected = mealParticipants(meal.id).map(participant => participant.member_id);
    const ratedIds = selected.filter(id => memberRating(meal.id, id));
    const own = memberRating(meal.id, currentMember.id);
    const isParticipant = selected.includes(currentMember.id);
    const organizer = turn.member_id === currentMember.id ? 'dir' : escapeHtml(memberName(turn.member_id));
    const sub = `<p class="hero-sub">${escapeHtml(capitalize(relativeTime(meal.started_at || meal.created_at)))} · organisiert von ${organizer}</p>`;
    const people = peopleRow([...ratedIds, ...selected.filter(id => !ratedIds.includes(id))], id => ratedIds.includes(id), `<strong>${ratedIds.length} von ${selected.length}</strong> haben bewertet`);
    const pill = phasePill(own || !isParticipant ? `Läuft · ${ratedIds.length} von ${selected.length} bewertet` : 'Läuft · Bewertung offen', 'live');
    const panel = (title, text, score = '') => `${sub}<div class="hero-panel"><div class="locked">${score}<span class="locked-text"><b>${title}</b><span>${text}</span></span></div>${people}</div>`;
    if (!own && !isParticipant) {
      return renderHeroCard({tone: 'ink', pill, title: restaurant, body: panel('Du warst nicht dabei.', 'Die Noten siehst du, sobald alle bewertet haben.'),
        actions: `<button class="outline-btn on-dark" data-action="open-meal" data-id="${mealId}">Zur Fressung</button>`});
    }
    if (!own) {
      return renderHeroCard({tone: 'ink', pill, title: restaurant, body: panel('Erst bewerten, dann gucken.', 'Die Noten der anderen bleiben verdeckt, bis du selbst bewertet hast.',
          `<span class="locked-score" aria-hidden="true"><span class="locked-number">?,?</span><span class="locked-badge">${icon('lock')}</span></span>`),
        actions: `<button class="moment-btn" data-action="rate" data-id="${mealId}"><svg class="icon is-sparkling" aria-hidden="true"><use href="#icon-star"/></svg>Jetzt bewerten</button>`});
    }
    return renderHeroCard({tone: 'ink', pill, title: restaurant,
      body: `${sub}${renderOwnNote(own)}${renderInterimScore(meal)}${renderVotes(meal, selected)}${renderHeroQuote(meal)}`,
      actions: `<button class="moment-btn" data-action="open-meal" data-id="${mealId}">Alle Bewertungen ansehen${icon('chevron')}</button>`});
  }

  function renderOwnNote(review) {
    const values = CATEGORY_DEFS.map(category => Number(review[category.key]));
    return `<div class="own-note"><span class="own-note-label">Deine Note</span><span class="own-note-value"><b>${formatScore(weightedScore(values))}</b><span>von 5</span></span></div>
      <div class="note-bars" aria-label="Deine Bewertung je Kategorie">${CATEGORY_DEFS.map((category, index) => `<div class="note-bar"><span class="note-bar-label">${renderCategoryLabel(category)}</span><span class="note-bar-track" aria-hidden="true"><i style="width:${values[index] / 5 * 100}%;--i:${index}"></i></span><b>${formatScore(values[index])}</b></div>`).join('')}</div>`;
  }

  function renderInterimScore(meal) {
    const score = mealScore(meal);
    if (score === null) return '';
    const count = countedRatings(meal).length;
    return `<p class="interim-score"><span>Zwischenstand</span><b>${formatScore(score)}</b><span>aus ${count} ${count === 1 ? 'Bewertung' : 'Bewertungen'}</span></p>`;
  }

  function renderVotes(meal, selected) {
    const done = selected.filter(id => memberRating(meal.id, id));
    const missing = selected.filter(id => !memberRating(meal.id, id)).map(id => id === currentMember.id ? 'Du' : memberName(id));
    const pills = done.map((id, index) => {
      const review = memberRating(meal.id, id);
      const score = formatScore(weightedScore(CATEGORY_DEFS.map(category => Number(review[category.key]))));
      return `<li class="vote-pill${id === currentMember.id ? ' is-mine' : ''}" style="--i:${index}" aria-label="${escapeHtml(`${id === currentMember.id ? 'Du' : memberName(id)}: ${score}`)}">${memberAvatar(memberById(id), 'avatar avatar-sm')}<b aria-hidden="true">${score}</b></li>`;
    }).join('');
    return `<ul class="vote-pills" aria-label="Gesamtnoten">${pills}${missing.length ? `<li class="vote-missing">${escapeHtml(joinNames(missing))} ${missing.length === 1 ? 'fehlt' : 'fehlen'}</li>` : ''}</ul>`;
  }

  function renderHeroQuote(meal) {
    const review = mealRatings(meal.id).filter(item => item.comment && item.member_id !== currentMember.id)
      .sort((left, right) => new Date(right.rated_at) - new Date(left.rated_at))[0];
    if (!review) return '';
    const member = memberById(review.member_id);
    return `<figure class="hero-quote"><blockquote>„${escapeHtml(review.comment)}“</blockquote><figcaption>${memberAvatar(member, 'avatar avatar-xs')}${escapeHtml(member.display_name)} · Essen ${formatScore(Number(review.food))} Sterne</figcaption></figure>`;
  }

  function renderHeroPhotos(meal) {
    const photos = photoFeatureAvailable ? mealPhotos(meal) : [];
    if (!photos.length) return '';
    const when = relativeTime(meal.started_at || meal.created_at);
    const title = when === 'heute' ? 'Fotos von heute' : when === 'gestern' ? 'Fotos von gestern' : 'Fotos vom Abend';
    return `<section class="hero-photos" aria-labelledby="heroPhotosTitle"><div class="hero-photos-head"><h2 id="heroPhotosTitle">${title}</h2>${photos.length > 3 ? `<button type="button" class="text-btn" data-action="open-meal" data-id="${escapeHtml(meal.id)}">Alle ${photos.length}</button>` : `<span class="small">${photos.length} ${photos.length === 1 ? 'Foto' : 'Fotos'}</span>`}</div>${renderPhotoGrid(photos.slice(0, 3), `meal:${meal.id}`)}</section>`;
  }

  // Welche Hero-Karte umgedreht ist, z. B. „meal:<id>“ oder „collect:<rotation>“. Wechselt die Phase, passt der Schlüssel nicht mehr.
  let flippedHeroKey = null;
  // Bis die Karte einmal umgedreht wurde, deutet der Dreh-Knopf einmal pro Besuch eine Drehung an.
  const HERO_FLIP_LEARNED_KEY = 'connoisseure.hero-flip-learned';
  let heroFlipHintShown = false;

  function hintHeroFlip() {
    if (heroFlipHintShown) return;
    heroFlipHintShown = true;
    try {
      if (localStorage.getItem(HERO_FLIP_LEARNED_KEY)) return;
    } catch { /* egal */ }
    $('#nextMeal .next-meal')?.classList.add('hint-flip');
  }

  // Rückseite der wartenden Fressung: Kontakt (Ort, Telefon, Website, Öffnungszeiten), darunter extras wie „Geht nicht?“.
  function renderNextMealFacts(meal, extras) {
    const mapUrl = validMapsUrl(meal.maps_url);
    const place = mapUrl
      ? `<a href="${escapeHtml(mapUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(`${meal.place || meal.restaurant_name} auf der Karte öffnen`)}">${escapeHtml(meal.place || 'Karte öffnen')} ↗</a>`
      : `<span>${escapeHtml(meal.place || 'Kein Ort hinterlegt')}</span>`;
    return `<div class="back-section"><span class="back-label">Kontakt</span><div class="next-meal-facts"><div class="contact-row"><i class="contact-icon">${icon('pin')}</i>${place}</div>${renderContactBlock(meal)}</div></div>
      ${extras}`;
  }

  function flipHeroCard(key) {
    const card = $('#nextMeal .next-meal-flip');
    if (!card || !key) return;
    flippedHeroKey = flippedHeroKey === key ? null : key;
    const flipped = Boolean(flippedHeroKey);
    try { localStorage.setItem(HERO_FLIP_LEARNED_KEY, '1'); } catch { /* egal */ }
    card.querySelector('.next-meal')?.classList.remove('hint-flip');
    card.classList.toggle('is-flipped', flipped);
    card.firstElementChild.inert = flipped;
    card.lastElementChild.inert = !flipped;
    card.querySelector(flipped ? '.next-meal-turn' : '.next-meal-title .card-title').focus({preventScroll: true});
  }

  // ---- Der Topf: Lose (versiegelt, deins, offen) und die Liste der Gezogenen ----
  let potView = 'pot';
  let potViewPhase = null;

  function potMood(rotation) {
    const mine = myRotationEntry();
    if (rotation.status === 'collecting') {
      if (!mine) return {mood: 'hungrig', quote: '„boch boch … Hunger!“'};
      if (deadlineState(rotation) === 'near' && countdownParts(rotation.submit_until).days === 0) return {mood: 'ungeduldig', quote: '„Na los, na los …“'};
      const count = rotationEntries().filter(entry => entry.state === 'pot').length;
      return {mood: 'satt', quote: `„Mmh, ${LOT_WORDS[count] || count} ${count === 1 ? 'Los' : 'Lose'} drin.“`};
    }
    if (rotation.paused) return {mood: 'schlafen', quote: '„Zzz … Pause.“'};
    if (mine?.state === 'pot' && mine.away) return {mood: 'schlafen', quote: '„Zzz … du bist länger weg.“'};
    const hero = heroTurn();
    if (hero?.meal.status === 'running') {
      const own = memberRating(hero.meal.id, currentMember.id);
      if (!own) return {mood: 'kritisch', quote: '„Na? Wie war’s denn?“'};
      const mood = scoreMood(weightedScore(CATEGORY_DEFS.map(category => Number(own[category.key]))));
      return {mood, quote: MOOD_LINES[mood]};
    }
    const turn = currentTurn();
    if (turn?.state === 'replace') return {mood: 'skeptisch', quote: '„Hm. Was Neues muss her.“'};
    if (turn && heroTurn()?.meal.confirmed_at) return {mood: 'hungrig', quote: '„Tisch steht! Ich hab Hunger.“'};
    if (turn) return turn.member_id === currentMember.id ? {mood: 'telefon', quote: '„Ruf schnell an!“'} : {mood: 'gespannt', quote: '„Wer kommt als Nächstes?“'};
    return {mood: 'gespannt', quote: '„Gleich wird gezogen …“'};
  }

  function potHint(rotation) {
    if (rotation.status === 'collecting') return 'Alles verdeckt, bis gezogen wird. Du siehst nur, wer schon drin ist.';
    if (rotation.paused) return 'Pause: Der Topf ist eingefroren.';
    const hero = heroTurn();
    if (hero?.meal.status === 'running') return 'Sobald alle bewertet haben, wird wieder gezogen.';
    const turn = currentTurn();
    if (turn?.state === 'replace') return 'Erst kommt der Ersatz, dann wird wieder gezogen.';
    if (turn) return 'Nach der Fressung wird wieder gezogen.';
    return 'Alles verdeckt, bis gezogen wird. Wer gezogen wird, organisiert die nächste Fressung.';
  }

  function renderLot({member, mine, state, label, index}) {
    const fold = state === 'open' || state === 'missing' ? '' : '<span class="lot-fold" aria-hidden="true"></span>';
    const avatar = memberAvatar(member, 'avatar lot-avatar', {plain: state === 'open'});
    return `<li class="pot-card is-${state}" style="--i:${index}">${fold}${avatar}<b class="lot-name">${mine ? 'Du' : escapeHtml(member.display_name)}</b><span class="lot-label">${label}</span></li>`;
  }

  // Beim Sammeln: alle Aktiven (wer schon drin ist, versiegelt). Danach nur, was noch im Topf liegt.
  function potLots(rotation) {
    const entries = rotationEntries();
    if (rotation.status === 'collecting') {
      const byMember = new Map(entries.map(entry => [entry.member_id, entry]));
      const active = members.filter(member => member.is_active && byMember.get(member.id)?.state !== 'done');
      const sealed = active.filter(member => byMember.has(member.id))
        .sort((left, right) => String(byMember.get(left.id).submitted_at).localeCompare(String(byMember.get(right.id).submitted_at)));
      const open = active.filter(member => !byMember.has(member.id));
      const ordered = [...sealed, ...open.filter(member => member.id !== currentMember.id), ...open.filter(member => member.id === currentMember.id)];
      return ordered.map((member, index) => {
        const mine = member.id === currentMember.id;
        const inPot = byMember.has(member.id);
        return renderLot({member, mine, index, state: inPot ? (mine ? 'mine' : 'sealed') : (mine ? 'missing' : 'open'), label: inPot ? 'versiegelt' : mine ? 'fehlst noch' : 'noch offen'});
      });
    }
    return entries.filter(entry => entry.state === 'pot').map((entry, index) => {
      const mine = entry.member_id === currentMember.id;
      const label = entry.away ? 'länger weg' : entry.late ? 'erst ab der nächsten Ziehung' : 'versiegelt';
      return renderLot({member: memberById(entry.member_id), mine, index, state: mine ? 'mine' : 'sealed', label});
    });
  }

  function renderDrawnItem(entry, index) {
    const meal = mealById(entry.meal_id);
    const by = entry.member_id === currentMember.id ? 'dir' : escapeHtml(memberName(entry.member_id));
    const date = entry.state === 'done' ? (meal?.completed_at || entry.drawn_at) : entry.drawn_at;
    const badge = entry.state === 'done'
      ? (meal ? scoreBadge(mealScore(meal)) : '')
      : `<span class="turn-badge">${meal?.status === 'running' ? 'Läuft' : 'Dran'}</span>`;
    const title = meal
      ? `<button type="button" class="card-title" data-action="open-meal" data-id="${escapeHtml(meal.id)}">${escapeHtml(entry.restaurant_name)}</button>`
      : escapeHtml(entry.restaurant_name);
    return `<li class="drawn-item${entry.state === 'done' ? '' : ' is-current'}"${meal ? ` data-card-action="open-meal" data-id="${escapeHtml(meal.id)}"` : ''} style="--i:${index}"><span class="drawn-num" aria-hidden="true">${index + 1}</span><div><h3 class="card-title-wrap">${title}</h3><span class="small">von ${by}${date ? ` · ${escapeHtml(formatDate(date, {day: 'numeric', month: 'short'}))}` : ''}</span></div>${badge}</li>`;
  }

  // In der Reihenfolge, in der gezogen wurde.
  function drawnEntries() {
    return rotationEntries().filter(entry => entry.state === 'done' || entry.state === 'drawn')
      .sort((left, right) => String(left.drawn_at || '~').localeCompare(String(right.drawn_at || '~')));
  }

  function renderPotEmpty(title, note) {
    return `<div class="pot-empty"><svg viewBox="0 0 56 48" aria-hidden="true"><rect x="6" y="10" width="22" height="30" rx="4" fill="none" transform="rotate(-10 17 25)"/><rect x="26" y="6" width="22" height="30" rx="4" fill="#fff" transform="rotate(8 37 21)"/></svg><span><b>${title}</b><span>${note}</span></span></div>`;
  }

  function renderPotPanel(rotation) {
    if (potView === 'drawn') {
      const drawn = drawnEntries();
      return drawn.length
        ? `<ol class="drawn-list">${drawn.map(renderDrawnItem).join('')}</ol>`
        : renderPotEmpty('Noch nichts gezogen', rotation.status === 'collecting' ? 'Gezogen wird, sobald der Topf zu ist.' : 'Gezogen wird beim nächsten Treffen.');
    }
    const lots = potLots(rotation);
    const pot = lots.length
      ? `${rotation.status === 'finished' ? '' : `<p class="pot-hint">${potHint(rotation)}</p>`}<ul class="pot-cards">${lots.join('')}</ul>`
      : renderPotEmpty('Der Topf ist leer', `Mit Rotation ${rotation.number + 1} füllt er sich wieder.`);
    return `${pot}${renderTicketRow(myRotationEntry())}`;
  }

  // Nur der Inhalt wird neu gezeichnet: Die Reiter bleiben stehen, damit die Pille gleitet.
  function switchPotView(tab) {
    if (tab.dataset.potView === potView) return;
    potView = tab.dataset.potView;
    selectSegment(tab);
    tab.focus({preventScroll: true});
    const panel = $('#rotationContent [role="tabpanel"]');
    panel.className = `animate-in is-switched ${potView === 'drawn' ? 'from-right' : 'from-left'}`;
    panel.innerHTML = renderPotPanel(rotationState.rotation);
  }

  function renderPotSection(rotation) {
    const drawnCount = drawnEntries().length;
    const potCount = rotationEntries().filter(entry => entry.state === 'pot').length;
    // Neue Phase: Ist die Runde durch oder ist man selbst dran, zeigt der Topf zuerst die Gezogenen.
    const turn = currentTurn();
    const phase = `${rotation.id}:${rotation.status}:${turn?.id || ''}:${turn?.state || ''}`;
    if (potViewPhase !== phase) {
      potViewPhase = phase;
      potView = rotation.status === 'finished' || (turn?.state === 'drawn' && turn.member_id === currentMember.id) ? 'drawn' : 'pot';
    }
    const tab = (key, label, count) => `<button type="button" role="tab" class="view-tab${potView === key ? ' active' : ''}" data-action="pot-view" data-pot-view="${key}" aria-selected="${potView === key}">${label} · ${count}</button>`;
    return `${renderRotationJoin(rotation)}<div class="pot-view">
      <div class="segmented pot-tabs" role="tablist" aria-label="Topf">${tab('pot', 'Im Topf', potCount)}${tab('drawn', 'Gezogen', drawnCount)}</div>
      <div role="tabpanel">${renderPotPanel(rotation)}</div>
    </div>`;
  }

  // Wer neu dabei ist (oder die Frist verpasst hat), gibt während der laufenden Rotation noch einen Vorschlag ab.
  function renderRotationJoin(rotation) {
    if (rotation.status !== 'running' || myRotationEntry()) return '';
    const late = deadlineOverdue(rotation);
    return `<div class="rotation-cta needs-me"><p>${late
      ? 'Die Frist ist vorbei. Du kannst noch nachreichen: Dein Vorschlag zählt dann als goldenes Ticket und kommt erst nach der nächsten Ziehung in den Topf.'
      : 'Du bist neu dabei. Gib einen Vorschlag ab, dann kommst du direkt in den Topf.'}</p><button class="primary-btn" data-action="rotation-submit">${icon('plus')}Vorschlag abgeben</button></div>`;
  }

  function renderRotation() {
    renderNextMeal();
    updateProfile();
    const wrap = $('#rotationWrap');
    wrap.hidden = false;
    if (!rotationAvailable || !rotationState) {
      $('#potMascot').innerHTML = POT_ICON;
      $('#rotationHint').textContent = '';
      $('#rotationSummary').hidden = true;
      $('#rotationContent').innerHTML = '<div class="empty-state">Die Rotation ist noch nicht eingerichtet. Dafür muss die Migration für die Rotation in Supabase ausgeführt werden.</div>';
      return;
    }
    const rotation = rotationState.rotation;
    if (!rotation) {
      wrap.hidden = true;
      return;
    }
    const finished = rotation.status === 'finished';
    const {mood, quote} = finished ? {mood: null, quote: ''} : potMood(rotation);
    $('#potMascot').innerHTML = mood ? renderPott(mood, {size: 64}) : POT_ICON;
    $('#potMascot').classList.toggle('is-icon', !mood);
    $('#rotationHint').textContent = quote;
    $('#rotationSummary').textContent = `Rotation ${rotation.number}`;
    $('#rotationSummary').hidden = false;
    potSignature = animateOnChange($('#rotationContent'), `${rotation.id}:${rotation.status}:${rotationEntries().map(entry => `${entry.id}${entry.state}`).join()}`, potSignature);
    $('#rotationContent').innerHTML = renderPotSection(rotation);
    if (finished) wrap.hidden = !drawnEntries().length;
  }

  // ---- Aufdecken: Bringt eine neue Phase etwas Neues, dreht sich die Karte davor einmal zur neuen um. ----
  // Einmal pro Ereignis und Gerät; die Vorderseite steht erst kurz, damit man sie noch wahrnimmt.
  const HERO_REVEAL_DELAY_MS = 600;
  let heroRevealTimer = null;

  function seenHeroReveals() {
    try {
      return JSON.parse(localStorage.getItem(HERO_REVEALS_KEY) || '[]');
    } catch {
      return [];
    }
  }

  function markHeroRevealSeen(key) {
    try {
      localStorage.setItem(HERO_REVEALS_KEY, JSON.stringify([...seenHeroReveals(), key].slice(-20)));
    } catch { /* egal */ }
  }

  // Die jüngste Ziehung, solange dieses Gerät sie noch nicht aufgedeckt hat; bis zum Neuladen trägt ihre Karte den Kupferrand.
  function pendingReveal() {
    const draw = rotationState?.draw;
    if (draw?.status !== 'done' || !draw.drawn_entry_id) return null;
    if (rotationReveal?.drawId === draw.id) return rotationReveal;
    if (seenHeroReveals().includes(draw.id)) return null;
    const entry = rotationEntries().find(item => item.id === draw.drawn_entry_id);
    if (!entry) return null;
    rotationReveal = {drawId: draw.id, entry, skipped: (draw.skipped_entry_ids || []).length};
    return rotationReveal;
  }

  // Aufgedeckt werden die Ziehung (für alle, die nicht live dabei waren), die Noten nach der eigenen Bewertung und
  // die Auszeichnungen am Ende der Rotation. front zeichnet die Karte davor, falls beim Öffnen der App noch keine steht.
  function heroRevealFor(hero) {
    const rotation = rotationState?.rotation;
    const turn = currentTurn();
    const draw = pendingReveal();
    if (draw && turn?.id === draw.entry.id && turn.state === 'drawn' && (!hero || hero.meal.status === 'waiting')) {
      return {key: draw.drawId, front: () => renderDrawTeaser(rotation, draw.entry)};
    }
    if (hero?.meal.status === 'running' && memberRating(hero.meal.id, currentMember.id) && heroSignature === `meal:${hero.meal.id}:running:false`) {
      return {key: `rated:${hero.meal.id}`, front: () => null};
    }
    if (!hero && rotation?.status === 'finished') {
      const meal = lastCompletedMeal();
      const lastTurn = meal && rotationEntryForMeal(meal.id);
      return {key: `finished:${rotation.id}`, front: () => lastTurn ? renderRunningHero({turn: lastTurn, meal}) : null};
    }
    return null;
  }

  function startHeroReveal(reveal) {
    if (!reveal || seenHeroReveals().includes(reveal.key)) return false;
    markHeroRevealSeen(reveal.key);
    const element = $('#nextMeal');
    // Wechselt die Phase, während die App offen ist, dreht sich die Karte, die schon dasteht.
    const front = element.firstElementChild ? null : reveal.front();
    if (currentViewId !== 'dashboard' || !(front || element.firstElementChild)) return false;
    if (front) {
      element.innerHTML = front;
      element.classList.add('animate-in');
    }
    element.inert = true;
    heroRevealTimer = setTimeout(turnHeroToNewPhase, HERO_REVEAL_DELAY_MS);
    return true;
  }

  async function turnHeroToNewPhase() {
    const element = $('#nextMeal');
    // Mit „Bewegung reduzieren“ wird nur überblendet.
    const turn = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? {away: [{opacity: 1}, {opacity: 0}], toward: [{opacity: 0}, {opacity: 1}]}
      : {away: [{transform: 'perspective(1400px) rotateY(0deg)'}, {transform: 'perspective(1400px) rotateY(90deg)'}],
        toward: [{transform: 'perspective(1400px) rotateY(-90deg)'}, {transform: 'perspective(1400px) rotateY(0deg)'}]};
    try {
      await element.firstElementChild?.animate(turn.away, {duration: 250, easing: 'ease-in', fill: 'forwards'}).finished;
    } catch { /* abgebrochen: dann ohne Ende der Animation weiter */ }
    heroRevealTimer = null;
    element.inert = false;
    if (!currentMember) return;
    // Hochkant ist keine Seite zu sehen: Hier wechselt die Karte zur neuen Phase.
    renderNextMeal();
    // Die Drehung ersetzt das Auftauchen der Karte; was darin auftaucht (Noten, Auszeichnungen), kommt danach.
    element.querySelector('.next-meal')?.style.setProperty('animation', 'none');
    element.firstElementChild?.animate(turn.toward, {duration: 450, easing: 'cubic-bezier(.3, 1.25, .5, 1)'});
  }

  // Solange über eine Meldung abgestimmt wird, schauen alle Geräte alle paar Sekunden nach dem Stand.
  function stopRotationPoll() {
    clearTimeout(rotationPollTimer);
    rotationPollTimer = null;
  }

  function scheduleRotationPoll() {
    stopRotationPoll();
    const report = (rotationState?.reports || []).length;
    if (!report) return;
    rotationPollTimer = setTimeout(async () => {
      if (document.hidden || !currentMember) {
        scheduleRotationPoll();
        return;
      }
      const before = JSON.stringify(rotationState);
      const beforeNumber = rotationState?.rotation?.number;
      try {
        await fetchRotation();
        // Neue Rotation gestartet: die eben beendete gehört jetzt in den Statistik-Filter.
        if (rotationState?.rotation?.number !== beforeNumber) await fetchRotationMeals();
      } catch {
        // Nächster Versuch beim nächsten Takt.
      }
      if (JSON.stringify(rotationState) !== before) {
        renderRotation();
        updateNavBadges();
      }
      scheduleRotationPoll();
    }, ROTATION_POLL_MS);
  }

  // „Geht nicht?“: Die organisierende Person kann hier auch selbst absagen (zurück in den Topf).
  function openReportModal(entryId, opener) {
    const entry = rotationEntries().find(item => item.id === entryId);
    if (!entry) return;
    const name = memberName(entry.member_id);
    const mine = entry.member_id === currentMember.id;
    $('#reportTitle').textContent = `${entry.restaurant_name} geht nicht`;
    // Kein Tisch und „gibt es nicht mehr“ meldet die Person, die dran ist (oder wer zieht); das gilt sofort.
    const instant = mine || canDrawRotation();
    const skip = mine && entry.state === 'drawn'
      ? '<button type="button" class="report-option" data-action="rotation-skip"><b>Ich kann nicht</b><span class="small">Du kommst zurück in den Topf, behältst deinen Vorschlag, und es wird neu gezogen.</span></button>'
      : '';
    $('#reportOptions').innerHTML = skip + Object.entries(REPORT_KINDS).filter(([key]) => instant || key === 'veto').map(([key, kind]) => `<button type="button" class="report-option" data-action="report-kind" data-kind="${key}" data-id="${escapeHtml(entry.id)}"><b>${escapeHtml(kind.label)}</b><span class="small">${escapeHtml(kind.effect(name))}</span></button>`).join('');
    $('#reportHint').textContent = instant
      ? `Kein Tisch und „gibt es nicht mehr“ gelten sofort. Ein Veto bestätigt die Gruppe per Mehrheit (${reportMajority()} von ${activeMemberCount()}).`
      : `Die Gruppe bestätigt per Mehrheit (${reportMajority()} von ${activeMemberCount()}). Du stimmst automatisch zu. Kein Tisch meldet ${name} selbst.`;
    openModal('reportModal', opener);
  }

  // Ein Datums-Dialog für drei Zwecke: Ziehungstermin, Frist einer neuen Rotation, Frist ändern.
  const DATE_MODES = {
    draw: {title: 'Ziehungstermin', label: 'Gezogen wird am', description: 'Z. B. zwei Wochen vor der nächsten Fressung. Vorher kann nicht gezogen werden.', save: 'Speichern', clear: 'Termin entfernen'},
    start: {title: 'Neue Rotation starten', label: 'Vorschläge bis', description: 'Bis dahin gibt jede Person einen Vorschlag ab. Wer noch fehlt, wird 2 Tage, 1 Tag, 2 Stunden, 1 Stunde und 30 Minuten vorher erinnert.', save: 'Rotation starten', clear: '', withTime: true},
    deadline: {title: 'Frist für Vorschläge', label: 'Vorschläge bis', description: 'Bis dahin soll jede Person einen Vorschlag abgeben. Wer noch fehlt, wird 2 Tage, 1 Tag, 2 Stunden, 1 Stunde und 30 Minuten vorher erinnert.', save: 'Speichern', clear: 'Frist entfernen', withTime: true}
  };
  let dateModalMode = 'draw';

  function plusDaysIso(days) {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return localIso(date);
  }

  function localIso(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function openDateModal(mode, opener) {
    dateModalMode = mode;
    const config = DATE_MODES[mode];
    const rotation = rotationState?.rotation;
    const current = mode === 'draw' ? rotation?.next_draw_on : mode === 'deadline' ? rotation?.submit_until : null;
    $('#drawDateTitle').textContent = config.title;
    $('#drawDateLabel').textContent = config.label;
    $('#drawDateDescription').textContent = config.description;
    $('#saveDrawDate').textContent = config.save;
    $('#drawTimeField').hidden = !config.withTime;
    if (config.withTime) {
      // Frist: Standard eine Woche ab heute, 20:00 Uhr.
      const deadline = current ? new Date(current) : null;
      $('#drawDate').value = deadline ? localIso(deadline) : plusDaysIso(7);
      $('#drawTime').value = deadline ? `${String(deadline.getHours()).padStart(2, '0')}:${String(deadline.getMinutes()).padStart(2, '0')}` : '20:00';
    } else {
      $('#drawDate').value = current || '';
    }
    $('#drawDate').min = todayIso();
    $('#clearDrawDate').textContent = config.clear;
    $('#clearDrawDate').hidden = !config.clear || !current;
    openModal('drawDateModal', opener);
  }

  async function saveDrawDate(clear = false) {
    const value = clear ? null : $('#drawDate').value || null;
    if (!clear && !value) {
      toast('Wähl ein Datum aus.', {error: true});
      return;
    }
    const withTime = DATE_MODES[dateModalMode].withTime;
    const deadline = value && withTime ? new Date(`${value}T${$('#drawTime').value || '20:00'}:00`) : null;
    if (withTime && deadline && deadline.getTime() <= Date.now()) {
      toast('Die Frist muss in der Zukunft liegen.', {error: true});
      return;
    }
    if (!withTime && value && value < todayIso()) {
      toast('Das Datum muss heute oder später sein.', {error: true});
      return;
    }
    closeModal('drawDateModal');
    const me = currentMember.id;
    const deadlineIso = deadline ? deadline.toISOString() : null;
    if (dateModalMode === 'start') {
      await runAction('start_rotation', {p_member_id: me, p_submit_until: deadlineIso},
        `Rotation gestartet. Vorschläge bis ${formatDeadline(deadlineIso)}.`, 'Rotation konnte nicht gestartet werden');
    } else if (dateModalMode === 'deadline') {
      await runAction('set_rotation_submit_until', {p_member_id: me, p_submit_until: deadlineIso},
        deadlineIso ? `Vorschläge bis ${formatDeadline(deadlineIso)}.` : 'Frist entfernt.', 'Frist konnte nicht gespeichert werden');
    } else {
      await runAction('set_rotation_draw_date', {p_member_id: me, p_date: value},
        value ? `Ziehung am ${formatDrawDate(value)}.` : 'Termin entfernt.', 'Termin konnte nicht gespeichert werden');
    }
  }

  async function submitRotationEntry({restaurant, place, mapsUrl, note}) {
    const before = myRotationEntry();
    const statusBefore = rotationState?.rotation?.status;
    const {error} = await supabase.rpc('submit_rotation_entry', {
      p_member_id: currentMember.id,
      p_restaurant_name: restaurant,
      p_place: place,
      p_maps_url: mapsUrl || null,
      p_note: note
    });
    if (error) throw new Error(databaseErrorMessage('Vorschlag konnte nicht gespeichert werden', error));
    await refreshAndRender();
    // Vom Kartenrücken aus geändert: Die Karte dreht sich zurück und zeigt den neuen Vorschlag.
    if ($('#nextMeal .next-meal-flip.is-flipped')) flipHeroCard(flippedHeroKey);
    if (before?.state === 'replace') return 'Ersatz eingetragen. Die Fressung steht bei den ausstehenden Fressungen.';
    if (before?.state === 'pot' && statusBefore === 'running') return 'Vorschlag geändert. Dein goldenes Ticket ist eingelöst.';
    if (statusBefore === 'collecting' && rotationState?.rotation?.status === 'running') return 'Alle haben abgegeben. Die Rotation startet!';
    if (statusBefore === 'running') return 'Vorschlag abgegeben. Du bist im Topf.';
    return before ? 'Vorschlag geändert.' : 'Vorschlag abgegeben. Er bleibt verdeckt, bis alle abgegeben haben.';
  }

  // Merkliste-Einträge haben oft keine oder eine private Notiz: Vor dem Vorschlagen schreibt man das Plädoyer für die Gruppe.
  let pleaItem = null;

  function proposeSavedRestaurant(id, opener) {
    const item = savedRestaurants.find(entry => entry.id === id && entry.member_id === currentMember.id);
    if (!item || !canSubmitEntry()) return;
    pleaItem = item;
    const mine = myRotationEntry();
    const swapping = mine && mine.state !== 'replace';
    $('#pleaTitle').textContent = item.restaurant_name;
    $('#pleaPlace').textContent = item.place || 'Ort nicht angegeben';
    $('#pleaNote').value = (item.note || '').slice(0, NOTE_MAX_LENGTH);
    updatePleaCount();
    $('#pleaDescription').textContent = mine?.state === 'replace'
      ? 'Dein Ersatz wird sofort die anstehende Fressung. Du bleibst dran.'
      : swapping
        ? `Ersetzt deinen Vorschlag „${mine.restaurant_name}“.${changeIsFree(mine) ? '' : ' Das löst dein goldenes Ticket ein, danach bleibt er fix, bis du dran bist.'}`
        : 'Das Plädoyer steht auf der Karte, sobald dein Vorschlag gezogen wird.';
    $('#savePlea').textContent = mine?.state === 'replace' ? 'Als Ersatz nehmen' : swapping ? (changeIsFree(mine) ? 'Tauschen' : 'Goldenes Ticket einlösen') : 'Vorschlagen';
    openModal('pleaModal', opener);
  }

  function updatePleaCount() {
    $('#pleaCount').textContent = `${$('#pleaNote').value.length}/${NOTE_MAX_LENGTH}`;
  }

  async function savePlea() {
    const note = $('#pleaNote').value.trim();
    if (!note) {
      toast('Ein Vorschlag braucht ein Plädoyer: Warum müssen wir genau dort hin?', {error: true});
      $('#pleaNote').focus();
      return;
    }
    // Kostet der Tausch das goldene Ticket, wird erst aufgerissen; gespeichert wird danach im Ticket-Screen.
    const mine = myRotationEntry();
    if (mine && mine.state !== 'replace' && canUseTicket(mine) && !changeIsFree(mine)) {
      const opener = modalOpener;
      const dialog = $('#pleaModal');
      const closed = new Promise(resolve => dialog.addEventListener('close', resolve, {once: true}));
      closeModal('pleaModal');
      await closed;
      openTicketStage(opener, mine, {restaurant: pleaItem.restaurant_name, place: pleaItem.place, mapsUrl: pleaItem.maps_url, note});
      return;
    }
    const button = $('#savePlea');
    button.disabled = true;
    try {
      const message = await submitRotationEntry({restaurant: pleaItem.restaurant_name, place: pleaItem.place, mapsUrl: pleaItem.maps_url, note});
      closeModal('pleaModal');
      toast(message);
    } catch (error) {
      toast(error.message, {error: true});
    } finally {
      button.disabled = false;
    }
  }

  // ---- Live-Ziehung: bereit → es wird gerührt → gezogen. Wer zieht, erlebt den Moment; alle anderen sehen die Auflösung beim nächsten Öffnen. ----
  const DRAW_MIN_SPIN_MS = 2600;
  let drawInProgress = false;

  function openDrawStage(opener) {
    const rotation = rotationState?.rotation;
    if (!rotation || !canDrawRotation()) return;
    const entries = rotationEntries();
    $('#drawKicker').textContent = `Rotation ${rotation.number} · Fressung ${entries.filter(entry => entry.state === 'done').length + 1} von ${entries.length}`;
    showDrawPhase('ready');
    openModal('drawModal', opener);
  }

  function showDrawPhase(phase, result = null) {
    const pool = drawPool();
    $('#drawModal').dataset.phase = phase;
    if (phase === 'ready') {
      const faces = pool.map((entry, index) => memberAvatar(memberById(entry.member_id), 'avatar', {index})).join('');
      $('#drawBody').innerHTML = `<div class="draw-ready"><span class="draw-glow" aria-hidden="true">${renderPott('gespannt', {size: 200})}</span><span class="avatar-stack is-people is-large" aria-hidden="true">${faces}</span><span class="draw-count">${pool.length} ${pool.length === 1 ? 'Los' : 'Lose'} im Topf</span></div>`;
      $('#drawActions').innerHTML = '<button class="moment-btn is-inviting" id="drawConfirm" type="button" data-modal-initial-focus>Jetzt ziehen</button>';
      $('#drawHint').textContent = 'Du ziehst diesmal. Die anderen bekommen danach eine Push-Nachricht, wer dran ist.';
      return;
    }
    if (phase === 'drawing') {
      const names = pool.map(entry => memberById(entry.member_id));
      const reel = [...names, ...names, ...names].map(member => `<span class="draw-reel-row">${memberAvatar(member)}<b>${escapeHtml(member.display_name)}</b></span>`).join('');
      $('#drawBody').innerHTML = `<div class="draw-spin"><div class="draw-reel" aria-hidden="true"><div class="draw-reel-track" style="--rows:${Math.max(1, names.length)}">${reel}</div></div><span class="draw-glow is-small" aria-hidden="true">${renderPott('ruehren', {size: 160})}</span><p class="draw-voice">Es wird gerührt …</p></div>`;
      $('#drawActions').innerHTML = '<button class="moment-btn" type="button" disabled>Wird gezogen …</button>';
      $('#drawHint').textContent = `${capitalize(LOT_WORDS[pool.length] || String(pool.length))} ${pool.length === 1 ? 'Los' : 'Lose'}, ein Abend.`;
      return;
    }
    const {entry, skipped} = result;
    const member = memberById(entry.member_id);
    const mine = entry.member_id === currentMember.id;
    $('#drawBody').innerHTML = `<div class="draw-result">
      <span class="draw-confetti" aria-hidden="true">${Array.from({length: 16}, (_, index) => `<i style="--a:${index}"></i>`).join('')}</span>
      <div class="draw-card">${memberAvatar(member, 'avatar draw-card-avatar')}<b class="draw-card-name">${mine ? 'Du' : escapeHtml(member.display_name)}</b><span class="draw-card-voice">${mine ? 'bist dran!' : 'ist dran!'}</span><span class="stamp is-drawn" aria-hidden="true">Gezogen</span></div>
      <div class="draw-proposal"><span class="draw-glow is-tiny" aria-hidden="true">${renderPott('begeistert', {size: 80})}</span><span class="draw-proposal-text"><span>${mine ? 'Dein Vorschlag' : 'Der Vorschlag'}</span><b>${escapeHtml(entry.restaurant_name)}</b><span>${escapeHtml(entry.place || '')}</span></span></div>
    </div>`;
    $('#drawActions').innerHTML = `<button class="moment-btn" id="drawDone" type="button">Weiter zur Fressung${icon('chevron')}</button>`;
    $('#drawHint').textContent = `${mine ? 'Du organisierst' : `${member.display_name} organisiert`} den Abend und reserviert.${skipped ? ` ${skipped}× neu gezogen, weil jemand länger weg ist.` : ''}`;
    $('#drawDone').focus({preventScroll: true});
  }

  async function runDraw() {
    if (drawInProgress) return;
    drawInProgress = true;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const started = Date.now();
    if (!reduce) showDrawPhase('drawing');
    try {
      const ok = await runAction('draw_rotation', {p_member_id: currentMember.id}, '', 'Ziehung fehlgeschlagen');
      if (!$('#drawModal').open) return;
      const draw = rotationState?.draw;
      const entry = ok ? rotationEntries().find(item => item.id === draw?.drawn_entry_id) : null;
      if (!entry) {
        if (ok) closeModal('drawModal');
        else showDrawPhase('ready');
        return;
      }
      // Die Walze dreht mindestens so lange, dass man das Rühren sieht.
      if (!reduce) await new Promise(resolve => setTimeout(resolve, Math.max(0, DRAW_MIN_SPIN_MS - (Date.now() - started))));
      if ($('#drawModal').open) showDrawPhase('drawn', {entry, skipped: (draw.skipped_entry_ids || []).length});
    } finally {
      drawInProgress = false;
    }
  }

  // ---- Goldenes Ticket: am Riss entlang wischen (oder ohne Wischen einlösen), danach kommt das Formular. ----
  // Eingelöst ist es erst, wenn der neue Vorschlag gespeichert ist; wer das Formular abbricht, behält das Ticket.
  const TICKET_TEAR_DISTANCE = 140;
  let ticketGesture = null;
  let ticketCueTimer = null;
  let ticketPlea = null;

  function openProposal(opener) {
    const mine = myRotationEntry();
    if (canUseTicket(mine)) openTicketStage(opener, mine);
    else openCreateModal({currentTarget: opener}, 'proposal');
  }

  // plea: Vorschlag aus der Merkliste, der nach dem Aufreißen direkt gespeichert wird.
  function openTicketStage(opener, mine, plea = null) {
    ticketPlea = plea;
    const number = rotationState.rotation.number;
    $('#ticketRound').textContent = `Rotation ${number}`;
    $('#ticketGraphic').setAttribute('aria-label', `Goldenes Ticket, Rotation ${number}, gilt einmal`);
    $('#ticketDescription').innerHTML = `Nur eins pro Rotation. Wisch mit dem Finger am Riss entlang, dann tauschst du <strong>${escapeHtml(mine.restaurant_name)}</strong> gegen einen neuen Vorschlag. Danach bleibt er fix, bis du dran bist.`;
    $('#ticketTornText').textContent = plea
      ? `${plea.restaurant} kommt in den Topf, ${mine.restaurant_name} fliegt raus.`
      : `Jetzt such dir etwas aus, das es wirklich verdient. ${mine.restaurant_name} fliegt aus dem Topf, sobald du den neuen Vorschlag speicherst.`;
    $('#ticketChooseLabel').textContent = plea ? `${plea.restaurant} vorschlagen` : 'Neuen Vorschlag wählen';
    $('#ticketNext').textContent = `Nächstes Ticket gibt’s in Rotation ${number + 1}.`;
    setTicketState('ask');
    openModal('ticketModal', opener);
  }

  function setTicketState(state) {
    const stage = $('#ticketModal');
    stage.dataset.state = state;
    stage.style.removeProperty('--tear');
    stage.classList.remove('is-dragging', 'show-cue', 'was-touched');
    $('#ticketAsk').hidden = state !== 'ask';
    $('#ticketTorn').hidden = state !== 'torn';
    $('#ticketShreds').innerHTML = '';
    clearTimeout(ticketCueTimer);
    if (state === 'ask') scheduleTicketCue(2800);
  }

  // Wer nach ein paar Sekunden nichts tut, sieht einen Finger am Riss entlangwischen.
  function scheduleTicketCue(delay) {
    clearTimeout(ticketCueTimer);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    ticketCueTimer = setTimeout(() => {
      const stage = $('#ticketModal');
      if (stage.open && stage.dataset.state === 'ask' && !ticketGesture) stage.classList.add('show-cue');
    }, delay);
  }

  function tearTicket() {
    if ($('#ticketModal').dataset.state !== 'ask') return;
    ticketGesture = null;
    setTicketState('torn');
    $('#ticketShreds').innerHTML = Array.from({length: 14}, (_, index) => `<i style="--a:${index}"></i>`).join('');
    $('#ticketChoose').focus({preventScroll: true});
  }

  async function chooseTicketProposal() {
    if (ticketPlea) {
      const button = $('#ticketChoose');
      button.disabled = true;
      try {
        const message = await submitRotationEntry(ticketPlea);
        closeModal('ticketModal');
        toast(message);
      } catch (error) {
        toast(error.message, {error: true});
      } finally {
        button.disabled = false;
      }
      return;
    }
    const opener = modalOpener;
    const stage = $('#ticketModal');
    // Erst den Schließen-Handler abwarten, sonst gibt er das Scrollen hinter dem Formular wieder frei.
    const closed = new Promise(resolve => stage.addEventListener('close', resolve, {once: true}));
    closeModal('ticketModal');
    await closed;
    openCreateModal({currentTarget: opener}, 'proposal');
  }

  function bindTicketStage() {
    const area = $('#ticketDrag');
    const stage = $('#ticketModal');
    area.addEventListener('pointerdown', event => {
      if (stage.dataset.state !== 'ask') return;
      try { area.setPointerCapture(event.pointerId); } catch { /* egal */ }
      ticketGesture = {x: event.clientX, y: event.clientY, progress: 0};
      clearTimeout(ticketCueTimer);
      stage.classList.remove('show-cue');
      stage.classList.add('is-dragging', 'was-touched');
    });
    area.addEventListener('pointermove', event => {
      if (!ticketGesture) return;
      const progress = Math.min(1, Math.max(Math.abs(event.clientX - ticketGesture.x), Math.abs(event.clientY - ticketGesture.y)) / TICKET_TEAR_DISTANCE);
      ticketGesture.progress = progress;
      stage.style.setProperty('--tear', progress.toFixed(3));
      if (progress >= 1) tearTicket();
    });
    const release = () => {
      if (!ticketGesture) return;
      const {progress} = ticketGesture;
      ticketGesture = null;
      stage.classList.remove('is-dragging');
      if (progress >= 0.7) {
        tearTicket();
        return;
      }
      stage.style.removeProperty('--tear');
      scheduleTicketCue(1500);
    };
    area.addEventListener('pointerup', release);
    area.addEventListener('pointercancel', release);
    $('#redeemTicket').addEventListener('click', tearTicket);
    $('#ticketChoose').addEventListener('click', () => void chooseTicketProposal());
    stage.addEventListener('close', () => {
      clearTimeout(ticketCueTimer);
      ticketGesture = null;
    });
  }

  function handleRotationAction(action, target) {
    const me = currentMember.id;
    if (action === 'rotation-submit') openProposal(target);
    if (action === 'rotation-skip') {
      if ($('#reportModal').open) closeModal('reportModal');
      if (window.confirm('Du kannst nicht? Dann kommst du zurück in den Topf, behältst deinen Vorschlag, und es wird neu gezogen.')) {
        void runAction('skip_rotation_turn', {p_member_id: me}, 'Du bist zurück im Topf. Beim nächsten Treffen wird neu gezogen.', 'Das hat nicht geklappt');
      }
    }
    if (action === 'rotation-report') openReportModal(target.dataset.id, target);
    if (action === 'pot-view') switchPotView(target);
    if (action === 'report-kind') {
      closeModal('reportModal');
      void runAction('report_rotation_entry', {p_member_id: me, p_entry_id: target.dataset.id, p_kind: target.dataset.kind},
        'Gemeldet. Jetzt muss die Mehrheit zustimmen.', 'Meldung konnte nicht gespeichert werden');
    }
    if (action === 'report-vote') {
      void runAction('vote_rotation_report', {p_member_id: me, p_report_id: target.dataset.id, p_agree: target.dataset.agree === 'true'},
        'Stimme gespeichert.', 'Stimme konnte nicht gespeichert werden');
    }
    if (action === 'report-withdraw') void runAction('withdraw_rotation_report', {p_member_id: me, p_report_id: target.dataset.id}, 'Meldung zurückgezogen.', 'Meldung konnte nicht zurückgezogen werden');
    if (action === 'draw-now') openDrawStage(target);
    if (action === 'draw-date') openDateModal('draw', target);
    if (action === 'rotation-start') openDateModal('start', target);
    if (action === 'rotation-deadline') openDateModal('deadline', target);
    if (action === 'round-stats') {
      statsScope = rotationState?.rotation?.number ?? 'all';
      renderStatistics();
      setView('stats');
    }
    if (action === 'rotation-away') {
      const away = target.dataset.away === 'true';
      void runAction('set_rotation_away', {p_member_id: me, p_away: away},
        away ? 'Wirst du gezogen, wird neu gezogen. Du bleibst im Topf.' : 'Willkommen zurück. Du kannst wieder gezogen werden.', 'Das hat nicht geklappt');
    }
    if (action === 'rotation-pause') {
      const paused = target.dataset.paused === 'true';
      if (paused && !window.confirm('Pause einlegen? Der Topf bleibt eingefroren, bis ihr weitermacht.')) return;
      void runAction('set_rotation_paused', {p_member_id: me, p_paused: paused}, paused ? 'Pause. Der Topf ist eingefroren.' : 'Weiter geht’s.', 'Das hat nicht geklappt');
    }
  }

  function renderSavedRestaurants() {
    const saved = savedRestaurants.filter(item => item.member_id === currentMember.id);
    const mine = myRotationEntry();
    const inRotation = item => mine && mine.state !== 'replace' && restaurantKey(mine.restaurant_name) === restaurantKey(item.restaurant_name);
    const canPropose = canSubmitEntry();
    $('#savedRestaurantsList').innerHTML = saved.length
      ? saved.map(item => `<article class="card saved-card${inRotation(item) ? ' is-proposed' : ''}">
          <div><div class="saved-title"><h2>${escapeHtml(item.restaurant_name)}</h2>${item.shared_at ? `<span class="status complete">${icon('check')}Geteilt</span>` : inRotation(item) ? '<span class="status running">In der Rotation</span>' : ''}</div>
            <p class="meta">${escapeHtml(item.place || 'Ort nicht angegeben')}${validMapsUrl(item.maps_url) ? ` · <a class="maps-link" href="${escapeHtml(validMapsUrl(item.maps_url))}" target="_blank" rel="noopener noreferrer">Karte ↗</a>` : ''}</p>
            ${item.note ? `<p class="saved-note">${escapeHtml(item.note)}</p>` : ''}
          </div>
          <div class="saved-actions">${item.shared_at || inRotation(item) || !canPropose
            ? ''
            : `<button class="primary" data-action="propose-saved" data-id="${escapeHtml(item.id)}">${mine?.state === 'replace' ? 'Als Ersatz nehmen' : 'Für die Rotation vorschlagen'}</button>`}
            <button class="ghost subtle" data-action="delete-saved" data-id="${escapeHtml(item.id)}">Löschen</button>
          </div>
        </article>`).join('')
      : '<div class="empty-state">Deine Merkliste ist noch leer. Merk dir Restaurants, die du irgendwann ausprobieren willst.</div>';
  }

  function renderRatingRow(category) {
    return `<div class="rating-row"><div class="rating-row-head"><span class="rating-label" id="label-${category.key}">${renderCategoryLabel(category, {long: true})}</span><output class="rating-value" id="value-${category.key}" aria-live="polite">–</output></div><div class="rating-stars" role="group" aria-labelledby="label-${category.key}" aria-describedby="value-${category.key}" data-rating="${category.key}"></div></div>`;
  }

  // Tippen setzt ganze Sterne, nochmal tippen auf denselben Stern den halben; bei einem halben Stern führt der erste Stern auf 0.
  // Pfeiltasten ändern in halben Schritten, Pos1 setzt 0, Ende setzt 5.
  function nextStarValue(current, score) {
    if (current === score) return score - 0.5;
    if (score === 1 && current === 0.5) return 0;
    return score;
  }

  function setupRatingStars(row) {
    const key = row.dataset.rating;
    let value = ratingValues[key] ?? null;
    row.replaceChildren();
    const draw = () => {
      const focusScore = Math.min(5, Math.max(1, Math.ceil(value ?? 0)));
      row.querySelectorAll('button[data-score]').forEach(button => {
        const score = Number(button.dataset.score);
        const fill = value === null ? 0 : value >= score ? 1 : value >= score - 0.5 ? 0.5 : 0;
        button.tabIndex = score === focusScore ? 0 : -1;
        button.querySelector('.star-fill').style.width = `${fill * 100}%`;
        button.setAttribute('aria-pressed', String(fill > 0));
      });
      $(`#value-${key}`).textContent = value === null ? '–' : formatScore(value);
      row.closest('.rating-row').classList.toggle('is-set', value !== null);
      updateRatingSummary();
    };
    const set = next => {
      value = next;
      ratingValues[key] = next;
      draw();
    };
    for (let score = 1; score <= 5; score += 1) {
      const star = document.createElement('button');
      star.type = 'button';
      star.className = 'star-btn';
      star.dataset.score = String(score);
      star.innerHTML = `<span class="star-shape" aria-hidden="true">${icon('star')}<span class="star-fill">${icon('star')}</span></span>`;
      star.setAttribute('aria-label', `${score} ${score === 1 ? 'Stern' : 'Sterne'}, nochmal tippen für ${formatScore(score - 0.5)}`);
      star.addEventListener('click', () => set(nextStarValue(value, score)));
      row.appendChild(star);
    }
    row.addEventListener('keydown', event => {
      const steps = {ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5};
      if (!(event.key in steps) && event.key !== 'Home' && event.key !== 'End') return;
      event.preventDefault();
      set(event.key === 'Home' ? 0 : event.key === 'End' ? 5 : Math.min(5, Math.max(0, (value ?? 0) + steps[event.key])));
      row.querySelector('button[tabindex="0"]').focus();
    });
    draw();
  }

  // Oben im Sheet: die gewichtete Note (Essen ×3), Pott schaut passend, der Knopf sagt, was noch fehlt.
  function updateRatingSummary() {
    const missing = CATEGORY_DEFS.filter(category => !Number.isFinite(ratingValues[category.key]));
    const done = !missing.length;
    const score = done ? weightedScore(CATEGORY_DEFS.map(category => ratingValues[category.key])) : null;
    const mood = done ? scoreMood(score) : 'kritisch';
    const mascot = $('#ratingMascot');
    if (mascot.dataset.mood !== mood) {
      mascot.dataset.mood = mood;
      mascot.innerHTML = renderPott(mood, {size: 68});
    }
    $('#ratingNote').textContent = done ? formatScore(Math.round(score * 10) / 10) : '–';
    $('#ratingStatus').textContent = done ? MOOD_LINES[mood] : `Noch ${joinNames(missing.map(category => category.label)).replace(' & ', ' und ')} offen.`;
    const save = $('#saveRating');
    save.disabled = !done;
    save.textContent = done ? 'Bewertung abgeben' : `Noch ${missing.length === 1 ? missing[0].label : `${missing.length} Kategorien`} bewerten`;
  }

  function loadImageSource(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => resolve({source: image, width: image.naturalWidth, height: image.naturalHeight, release: () => URL.revokeObjectURL(url)});
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Dieses Bild kann dein Browser nicht öffnen. Bitte wähle ein JPEG- oder PNG-Foto.'));
      };
      image.src = url;
    });
  }

  async function decodeImage(file) {
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(file, {imageOrientation: 'from-image'});
        return {source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close?.()};
      } catch {
        // Fallback über <img>, z. B. für ältere Safari-Versionen.
      }
    }
    return loadImageSource(file);
  }

  function canvasToBlob(canvas, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Das Foto konnte nicht verkleinert werden.')), 'image/jpeg', quality);
    });
  }

  // Verkleinert das Foto auf höchstens 1600 px an der längsten Seite und speichert es als JPEG.
  // Dadurch werden auch HEIC-Fotos vom iPhone zu JPEG. Ziel sind einige hundert KB.
  async function prepareRatingPhoto(file) {
    if (!file.type.startsWith('image/') && !/\.(heic|heif|jpe?g|png|webp)$/i.test(file.name || '')) {
      throw new Error('Bitte wähle eine Bilddatei aus.');
    }
    const image = await decodeImage(file);
    try {
      let longest = Math.max(image.width, image.height);
      if (!longest) throw new Error('Das Foto ist leer oder beschädigt.');
      const attempts = [[PHOTO_MAX_SIDE, 0.82], [PHOTO_MAX_SIDE, 0.72], [1280, 0.72]];
      const render = async (maxSide, quality) => {
        const scale = Math.min(1, maxSide / longest);
        const size = {width: Math.round(image.width * scale), height: Math.round(image.height * scale)};
        const canvas = document.createElement('canvas');
        canvas.width = size.width;
        canvas.height = size.height;
        const context = canvas.getContext('2d');
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, size.width, size.height);
        context.imageSmoothingQuality = 'high';
        context.drawImage(image.source, 0, 0, size.width, size.height);
        const blob = await canvasToBlob(canvas, quality);
        canvas.width = 0;
        canvas.height = 0;
        return {blob, ...size};
      };
      let result;
      for (const [maxSide, quality] of attempts) {
        result = await render(maxSide, quality);
        if (result.blob.size <= PHOTO_TARGET_BYTES) break;
      }
      // Kleines Vorschaubild (ca. 30–60 KB) für Galerie-Raster und Bewertungen.
      const thumb = await render(PHOTO_THUMB_SIDE, 0.74).then(entry => entry.blob).catch(() => null);
      return {...result, thumb};
    } finally {
      image.release();
    }
  }

  function formatBytes(bytes) {
    return bytes >= 1024 * 1024
      ? `${(bytes / 1024 / 1024).toLocaleString('de-DE', {maximumFractionDigits: 1})} MB`
      : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  function clearRatingPhoto() {
    if (ratingPhoto?.previewUrl) URL.revokeObjectURL(ratingPhoto.previewUrl);
    ratingPhoto = null;
    $('#ratingPhoto').value = '';
    $('#ratingPhotoPreview').hidden = true;
    $('#ratingPhotoPreviewImage').removeAttribute('src');
    $('#pickRatingPhoto').hidden = false;
  }

  async function selectRatingPhoto(file) {
    if (!file) return;
    const button = $('#pickRatingPhoto');
    button.disabled = true;
    setMessage($('#ratingModal .modal-message'), 'Foto wird verkleinert …', {status: true});
    try {
      const prepared = await prepareRatingPhoto(file);
      clearRatingPhoto();
      ratingPhoto = {...prepared, previewUrl: URL.createObjectURL(prepared.blob)};
      $('#ratingPhotoPreviewImage').src = ratingPhoto.previewUrl;
      $('#ratingPhotoInfo').textContent = `${prepared.width} × ${prepared.height} px · ${formatBytes(prepared.blob.size)}`;
      $('#ratingPhotoPreview').hidden = false;
      button.hidden = true;
      setMessage($('#ratingModal .modal-message'), '');
    } catch (error) {
      $('#ratingPhoto').value = '';
      setMessage($('#ratingModal .modal-message'), error.message || 'Das Foto konnte nicht gelesen werden.');
    } finally {
      button.disabled = false;
    }
  }

  // Vorschaubild liegt neben dem Foto: <meal_id>/<member_id>-<zeit>-thumb.jpg
  function photoThumbPath(path) {
    return /\.jpg$/i.test(path || '') ? path.replace(/\.jpg$/i, '-thumb.jpg') : null;
  }

  async function uploadRatingPhoto(meal, prepared) {
    const path = `${meal.id}/${currentMember.id}-${Date.now()}.jpg`;
    const options = {contentType: 'image/jpeg', cacheControl: '31536000', upsert: false};
    const {error} = await supabase.storage.from(PHOTO_BUCKET).upload(path, prepared.blob, options);
    if (error) throw new Error(databaseErrorMessage('Foto-Upload', error));
    if (prepared.thumb) {
      // Ohne Vorschaubild zeigt die Galerie einfach das große Foto.
      try { await supabase.storage.from(PHOTO_BUCKET).upload(photoThumbPath(path), prepared.thumb, options); } catch { /* best effort */ }
    }
    return path;
  }

  async function removeUploadedPhoto(path) {
    try { await supabase.storage.from(PHOTO_BUCKET).remove([path, photoThumbPath(path)].filter(Boolean)); } catch { /* best effort */ }
  }

  async function attachRatingPhoto(meal, path) {
    const {error} = await supabase.rpc('set_meal_rating_photo', {p_meal_id: meal.id, p_member_id: currentMember.id, p_photo_path: path});
    if (error) {
      await removeUploadedPhoto(path);
      throw new Error(databaseErrorMessage('Foto konnte nicht an die Bewertung gehängt werden', error));
    }
  }

  async function addPhotoToOwnReview(meal, file) {
    if (!file || !meal) return;
    try {
      toast('Foto wird verkleinert und hochgeladen …');
      const prepared = await prepareRatingPhoto(file);
      const path = await uploadRatingPhoto(meal, prepared);
      await attachRatingPhoto(meal, path);
      await refreshAndRender();
      toast('Foto hinzugefügt.');
    } catch (error) {
      toast(error.message, {error: true});
    }
  }

  function loadSignedPhotoUrls() {
    try {
      const now = Date.now();
      JSON.parse(localStorage.getItem(PHOTO_URL_CACHE_KEY) || '[]').forEach(([path, entry]) => {
        if (typeof path === 'string' && entry?.url && entry.expiresAt > now) signedPhotoUrls.set(path, entry);
      });
    } catch { /* Cache ist optional */ }
  }

  function storeSignedPhotoUrls() {
    try {
      const now = Date.now();
      const entries = [...signedPhotoUrls].filter(([, entry]) => entry.expiresAt > now).slice(-PHOTO_URL_CACHE_LIMIT);
      localStorage.setItem(PHOTO_URL_CACHE_KEY, JSON.stringify(entries));
    } catch { /* Cache ist optional */ }
  }

  function signedPhotoUrl(path) {
    const entry = path ? signedPhotoUrls.get(path) : null;
    return entry && entry.expiresAt > Date.now() ? entry.url : null;
  }

  // Signiert nur Pfade, für die noch keine gültige URL vorliegt (ein Request für bis zu 100 Fotos).
  async function signPhotoPaths(paths) {
    const missing = [...new Set(paths.filter(Boolean))].filter(path => !signedPhotoUrl(path) && !missingPhotoPaths.has(path));
    for (let start = 0; start < missing.length; start += 100) {
      const chunk = missing.slice(start, start + 100);
      const now = Date.now();
      const {data, error} = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(chunk, PHOTO_SIGNED_URL_SECONDS);
      if (error) continue;
      (data || []).forEach(entry => {
        const url = entry.signedUrl || entry.signedURL;
        if (url) signedPhotoUrls.set(entry.path, {url, expiresAt: now + (PHOTO_SIGNED_URL_SECONDS - 600) * 1000});
        else if (entry.error && entry.path) missingPhotoPaths.add(entry.path);
      });
    }
    if (missing.length) storeSignedPhotoUrls();
  }

  function markPhotoMissing(image) {
    image.closest('.review-photo, .photo-tile')?.classList.add('is-missing');
  }

  // Lädt Bilder erst, wenn sie in die Nähe des sichtbaren Bereichs kommen. Bevorzugt das Vorschaubild.
  async function flushPhotoQueue() {
    photoFlushTimer = null;
    const images = [...photoQueue].filter(image => image.isConnected);
    photoQueue.clear();
    if (!images.length) return;
    try {
      await signPhotoPaths(images.map(image => image.dataset.thumbPath || image.dataset.photoPath));
      await signPhotoPaths(images.filter(image => !signedPhotoUrl(image.dataset.thumbPath)).map(image => image.dataset.photoPath));
    } catch { /* fehlende URLs werden unten als fehlend markiert */ }
    images.forEach(image => {
      if (!image.isConnected) return;
      const url = signedPhotoUrl(image.dataset.thumbPath) || signedPhotoUrl(image.dataset.photoPath);
      if (!url) {
        markPhotoMissing(image);
        return;
      }
      if (image.getAttribute('src') !== url) image.src = url;
      if (image.dataset.thumbPath && url === signedPhotoUrl(image.dataset.photoPath) && !signedPhotoUrl(image.dataset.thumbPath)) {
        image.dataset.thumbFallback = 'true';
      }
    });
  }

  function queuePhoto(image) {
    photoQueue.add(image);
    if (!photoFlushTimer) photoFlushTimer = window.setTimeout(() => void flushPhotoQueue(), 30);
  }

  function hydratePhotos(container) {
    const images = [...container.querySelectorAll('img[data-photo-path]:not([data-photo-bound])')];
    images.forEach(image => {
      image.dataset.photoBound = 'true';
      image.addEventListener('error', () => markPhotoMissing(image), {once: true});
    });
    if (!('IntersectionObserver' in window)) {
      images.forEach(queuePhoto);
      return;
    }
    photoObserver ||= new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.target.isConnected) photoObserver.unobserve(entry.target);
        else if (entry.isIntersecting) {
          photoObserver.unobserve(entry.target);
          queuePhoto(entry.target);
        }
      });
    }, {rootMargin: '600px 0px'});
    images.forEach(image => photoObserver.observe(image));
  }

  function canSeeMealReviews(meal) {
    return meal.status === 'completed' || Boolean(memberRating(meal.id, currentMember.id));
  }

  function mealPhotoDate(meal) {
    return meal.completed_at || meal.started_at || meal.created_at;
  }

  function mealPhotos(meal) {
    return mealRatings(meal.id)
      .filter(review => review.photo_path)
      .sort((left, right) => new Date(left.rated_at) - new Date(right.rated_at))
      .map(review => ({review, meal, member: memberById(review.member_id)}));
  }

  // Nur Fotos von Fressungen, deren Bewertungen man sehen darf: abgeschlossen oder selbst bewertet.
  function photoGroups() {
    return meals
      .filter(meal => meal.status !== 'waiting' && canSeeMealReviews(meal))
      .map(meal => ({meal, photos: mealPhotos(meal)}))
      .filter(group => group.photos.length)
      .sort((left, right) => new Date(mealPhotoDate(right.meal)) - new Date(mealPhotoDate(left.meal)));
  }

  function hiddenPhotoCount() {
    return meals.filter(meal => !canSeeMealReviews(meal))
      .reduce((sum, meal) => sum + mealRatings(meal.id).filter(review => review.photo_path).length, 0);
  }

  function photoList(key) {
    if (key === 'all') return photoGroups().flatMap(group => group.photos);
    const meal = mealById(String(key || '').replace(/^meal:/, ''));
    return meal && canSeeMealReviews(meal) ? mealPhotos(meal) : [];
  }

  function photoLabel(item) {
    return `Foto von ${item.member.display_name} · ${item.meal.restaurant_name}`;
  }

  // `badge`: kleiner Avatar in der Ecke (Details, Rückseiten). In der Galerie trägt nur die große Kachel einen Namen.
  function renderPhotoTile(item, listKey, {badge = true, name = false, more = 0} = {}) {
    const path = item.review.photo_path;
    const thumb = photoThumbPath(path);
    const label = more ? `${photoLabel(item)} vergrößern, dazu ${more} weitere` : `${photoLabel(item)} vergrößern`;
    const who = name
      ? `<span class="photo-tile-name">${memberAvatar(item.member, 'avatar avatar-xs')}${escapeHtml(item.member.display_name)}</span>`
      : badge ? memberAvatar(item.member, 'avatar avatar-sm photo-tile-who') : '';
    return `<button type="button" class="photo-tile${more ? ' has-more' : ''}" data-action="open-photo" data-id="${escapeHtml(path)}" data-photo-list="${escapeHtml(listKey)}" aria-label="${escapeHtml(label)}"><img data-photo-path="${escapeHtml(path)}"${thumb ? ` data-thumb-path="${escapeHtml(thumb)}"` : ''} alt="" loading="lazy" decoding="async">${who}${more ? `<span class="photo-tile-more" aria-hidden="true">+${more}</span>` : ''}</button>`;
  }

  function renderPhotoGrid(items, listKey) {
    return `<div class="photo-grid">${items.map(item => renderPhotoTile(item, listKey)).join('')}</div>`;
  }

  function renderPhotoTabs(active) {
    const tab = (view, label) => `<button type="button" class="view-tab${active === view ? ' active' : ''}" data-view-link="${view}"${active === view ? ' aria-current="page"' : ''}>${label}</button>`;
    return `<nav class="segmented view-tabs" aria-label="Liste, Karte oder Fotos">${tab('history', 'Liste')}${tab('map', 'Karte')}${tab('photos', 'Fotos')}</nav>`;
  }

  // Die neueste Fressung bekommt ein Mosaik (große Kachel und bis zu fünf kleine), ältere eine Reihe aus drei Kacheln.
  // Was nicht hineinpasst, zählt „+N“ auf der letzten Kachel; der Vollbild-Modus blättert durch alle.
  function renderPhotoGroup({meal, photos}, index) {
    const shown = photos.slice(0, index === 0 ? 6 : 3);
    const more = photos.length - shown.length;
    const layout = index === 0 && shown.length >= 3 ? 'is-mosaic' : 'is-row';
    const tiles = shown.map((item, position) => renderPhotoTile(item, 'all', {
      badge: false,
      name: position === 0 && layout === 'is-mosaic',
      more: position === shown.length - 1 ? more : 0
    })).join('');
    const score = meal.status === 'completed' ? mealScore(meal) : null;
    return `<section class="photo-group" aria-labelledby="photoGroup${index}">
      <div class="photo-group-head" data-card-action="details" data-id="${escapeHtml(meal.id)}">
        <div class="photo-group-text"><h2 class="card-title-wrap" id="photoGroup${index}"><button type="button" class="card-title photo-group-title" data-action="details" data-id="${escapeHtml(meal.id)}">${escapeHtml(meal.restaurant_name)}</button></h2><span class="small">${escapeHtml(formatDate(mealPhotoDate(meal), {day: 'numeric', month: 'short'}))} · ${photos.length} ${photos.length === 1 ? 'Foto' : 'Fotos'}</span></div>
        <span class="photo-group-score">${score === null ? '' : scoreBadge(score)}${icon('chevron')}</span>
      </div>
      <div class="photo-grid photo-mosaic ${layout} count-${shown.length}">${tiles}</div>
    </section>`;
  }

  function renderPhotoGallery() {
    $('#historyTabs').innerHTML = renderPhotoTabs('history');
    $('#photosTabs').innerHTML = renderPhotoTabs('photos');
    $('#mapTabs').innerHTML = renderPhotoTabs('map');
    const groups = photoGroups();
    const hidden = hiddenPhotoCount();
    const hiddenNote = hidden
      ? `<p class="small photo-hidden-note">${hidden} ${hidden === 1 ? 'weiteres Foto wird' : 'weitere Fotos werden'} sichtbar, sobald du selbst bewertet hast oder die Fressung abgeschlossen ist.</p>`
      : '';
    $('#photoGallery').innerHTML = groups.length
      ? groups.map(renderPhotoGroup).join('') + hiddenNote
      : `<div class="empty-state">${photoFeatureAvailable ? 'Noch keine Fotos. Beim Bewerten kannst du ein Foto anhängen.' : 'Fotos sind noch nicht eingerichtet.'}</div>${hiddenNote}`;
    hydratePhotos($('#photoGallery'));
  }

  function photoSlide(item) {
    const path = item.review.photo_path;
    const thumb = photoThumbPath(path);
    return `<div class="photo-slide" role="group" aria-roledescription="Foto"><img class="photo-slide-image" data-full-path="${escapeHtml(path)}"${thumb ? ` data-thumb-path="${escapeHtml(thumb)}"` : ''} alt="${escapeHtml(photoLabel(item))}" decoding="async"></div>`;
  }

  // Lädt das aktuelle und die benachbarten Fotos in voller Größe; bis dahin steht das Vorschaubild da.
  async function loadViewerSlides(index) {
    const slides = [...$('#photoTrack').children];
    const wanted = [index, index + 1, index - 1].filter(position => slides[position]);
    const images = wanted.map(position => slides[position].querySelector('img')).filter(image => !image.dataset.loaded);
    if (!images.length) return;
    images.forEach(image => {
      const thumbUrl = signedPhotoUrl(image.dataset.thumbPath);
      if (thumbUrl && !image.getAttribute('src')) image.src = thumbUrl;
    });
    try { await signPhotoPaths(images.map(image => image.dataset.fullPath)); } catch { /* unten behandelt */ }
    images.forEach(image => {
      const url = signedPhotoUrl(image.dataset.fullPath);
      if (!url || !image.isConnected) return;
      image.dataset.loaded = 'true';
      if (image.getAttribute('src') === url) return;
      const loader = new Image();
      loader.decoding = 'async';
      loader.onload = () => { if (image.isConnected) image.src = url; };
      loader.onerror = () => image.closest('.photo-slide')?.classList.add('is-missing');
      loader.src = url;
    });
  }

  function updatePhotoViewer(index, {scroll = false} = {}) {
    if (!photoViewerItems.length) return;
    photoViewerIndex = Math.max(0, Math.min(photoViewerItems.length - 1, index));
    const item = photoViewerItems[photoViewerIndex];
    const track = $('#photoTrack');
    if (scroll) track.scrollTo({left: photoViewerIndex * track.clientWidth, behavior: 'instant'});
    $('#photoCounter').textContent = photoViewerItems.length > 1 ? `${photoViewerIndex + 1} / ${photoViewerItems.length}` : '';
    $('#photoTitle').textContent = item.member.display_name;
    $('#photoAvatar').innerHTML = memberAvatar(item.member);
    $('#photoMeta').textContent = `${item.meal.restaurant_name} · ${formatDate(item.review.rated_at || mealPhotoDate(item.meal))}`;
    $('#photoComment').textContent = item.review.comment ? `„${item.review.comment}“` : '';
    $('#photoComment').hidden = !item.review.comment;
    const onMeal = currentViewId === 'details' && selectedMealId === item.meal.id;
    $('#photoOpenMeal').hidden = onMeal;
    $('#photoOpenMeal').dataset.id = item.meal.id;
    $('#photoPrev').disabled = photoViewerIndex === 0;
    $('#photoNext').disabled = photoViewerIndex === photoViewerItems.length - 1;
    $('#photoPrev').hidden = $('#photoNext').hidden = photoViewerItems.length < 2;
    // Die Punkte bleiben stehen, damit der aktive sichtbar in die Breite wächst.
    const dots = $('#photoDots');
    const dotCount = photoViewerItems.length > 1 && photoViewerItems.length <= 12 ? photoViewerItems.length : 0;
    if (dots.children.length !== dotCount) dots.innerHTML = '<i></i>'.repeat(dotCount);
    [...dots.children].forEach((dot, position) => dot.classList.toggle('is-active', position === photoViewerIndex));
    for (const element of [$('#photoCounter'), $('#photoAvatar')]) {
      if (scroll) element.classList.remove('is-changing');
      else restartAnimation(element, 'is-changing');
    }
    void loadViewerSlides(photoViewerIndex);
  }

  function openPhoto(button) {
    const items = photoList(button.dataset.photoList);
    const index = items.findIndex(item => item.review.photo_path === button.dataset.id);
    if (index < 0) return;
    photoViewerItems = items;
    $('#photoModal').classList.toggle('has-many', items.length > 1);
    $('#photoTrack').innerHTML = items.map(photoSlide).join('');
    // Vorschaubild sofort zeigen, wenn es schon geladen ist.
    const tileImage = button.querySelector('img[src]');
    const slideImage = $('#photoTrack').children[index].querySelector('img');
    if (tileImage) slideImage.src = tileImage.currentSrc || tileImage.src;
    openModal('photoModal', button);
    updatePhotoViewer(index, {scroll: true});
  }

  function stepPhoto(delta) {
    const track = $('#photoTrack');
    const next = Math.max(0, Math.min(photoViewerItems.length - 1, photoViewerIndex + delta));
    if (next === photoViewerIndex) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Zähler und Punkte setzt der Scroll-Handler wie beim Wischen; vorab gesetzt, drehte sie der erste Scroll-Frame wieder zurück.
    track.scrollTo({left: next * track.clientWidth, behavior: reduce ? 'instant' : 'smooth'});
  }

  function bindPhotoViewer() {
    const track = $('#photoTrack');
    let frame = 0;
    track.addEventListener('scroll', () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const index = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
        if (index !== photoViewerIndex) updatePhotoViewer(index);
      });
    }, {passive: true});
    $('#photoPrev').addEventListener('click', () => stepPhoto(-1));
    $('#photoNext').addEventListener('click', () => stepPhoto(1));
    $('#photoModal').addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft') { event.preventDefault(); stepPhoto(-1); }
      if (event.key === 'ArrowRight') { event.preventDefault(); stepPhoto(1); }
    });
    window.addEventListener('resize', () => {
      if ($('#photoModal').open) track.scrollTo({left: photoViewerIndex * track.clientWidth, behavior: 'instant'});
    });
    $('#photoOpenMeal').addEventListener('click', event => {
      const meal = mealById(event.currentTarget.dataset.id);
      modalOpener = null;
      modalOpenerAction = null;
      closeModal('photoModal');
      if (meal) renderDetails(meal);
    });
    $('#photoModal').addEventListener('close', () => {
      $('#photoTrack').innerHTML = '';
      photoViewerItems = [];
    });
  }

  function openRating(meal, opener) {
    selectedMealId = meal.id;
    ratingValues = {};
    clearRatingPhoto();
    $('#ratingPhotoField').hidden = !photoFeatureAvailable;
    $('#ratingTitle').textContent = meal.restaurant_name;
    const when = relativeTime(meal.started_at || meal.created_at);
    $('#ratingDescription').textContent = `Wie war der Abend ${/^\d/.test(when) ? `am ${when}` : when}?`;
    $('#ratingMascot').dataset.mood = '';
    $('#ratingModal .rating-list').innerHTML = CATEGORY_DEFS.map(renderRatingRow).join('');
    $$('#ratingModal .rating-stars').forEach(setupRatingStars);
    $('#ratingComment').value = '';
    $('#ratingCreatorNote').hidden = isNeutralMeal(meal) || meal.creator_member_id !== currentMember.id;
    openModal('ratingModal', opener);
  }

  function renderParticipantList(meal) {
    const selected = mealParticipants(meal.id);
    if (!selected.length) return '<p class="small">Noch keine Teilnehmenden eingetragen.</p>';
    const done = selected.filter(participant => memberRating(meal.id, participant.member_id)).length;
    return `<div class="card-head"><h2>Teilnehmende</h2><span class="count">${done} von ${selected.length} fertig</span></div><div class="member-list">${selected.map(participant => {
      const member = memberById(participant.member_id);
      const review = memberRating(meal.id, participant.member_id);
      return `<div class="member">${memberAvatar(member)}<span class="member-info"><b>${escapeHtml(member.display_name)}${member.id === currentMember.id ? ' <span class="small">(du)</span>' : ''}</b></span><span class="${review ? 'check' : 'pending-state'}">${review ? `${icon('check')}Fertig` : 'Offen'}</span></div>`;
    }).join('')}</div>`;
  }

  function renderReviewPhoto(review, meal, member) {
    if (review.photo_path) {
      const label = `Foto von ${member.display_name}`;
      const thumb = photoThumbPath(review.photo_path);
      return `<button type="button" class="review-photo" data-action="open-photo" data-id="${escapeHtml(review.photo_path)}" data-photo-list="meal:${escapeHtml(meal.id)}" aria-label="${escapeHtml(label)} vergrößern"><img data-photo-path="${escapeHtml(review.photo_path)}"${thumb ? ` data-thumb-path="${escapeHtml(thumb)}"` : ''} alt="${escapeHtml(label)}" loading="lazy" decoding="async"></button>`;
    }
    if (photoFeatureAvailable && review.member_id === currentMember?.id) {
      return `<button type="button" class="secondary review-photo-add" data-action="add-photo" data-id="${escapeHtml(meal.id)}">${icon('camera')}Foto hinzufügen</button>`;
    }
    return '';
  }

  function renderReview(review, meal) {
    const member = memberById(review.member_id);
    const isCreator = review.member_id === meal.creator_member_id;
    const values = CATEGORY_DEFS.map(category => Number(review[category.key]));
    return `<article class="history-result-person">
      <div class="history-result-person-head">${memberAvatar(member)}<div class="history-result-person-title"><b>${escapeHtml(member.display_name)}</b>${isCreator ? '<span class="creator-badge">Ersteller · nicht im Durchschnitt</span>' : ''}</div><span class="review-total">${icon('star')}${formatScore(weightedScore(values))}</span></div>
      <div class="history-result-categories">${CATEGORY_DEFS.map((category, index) => `
        <div class="history-result-category"><small>${renderCategoryLabel(category)}</small>
          <span class="history-result-stars" role="img" aria-label="${formatScore(values[index])} von 5 Sternen">${renderStars(values[index])}</span>
          <span class="history-result-score">${formatScore(values[index])}</span>
        </div>`).join('')}
      </div>
      ${review.comment ? `<p class="history-result-comment">„${escapeHtml(review.comment)}“</p>` : ''}
      ${renderReviewPhoto(review, meal, member)}
    </article>`;
  }

  function renderDetails(meal, {navigate = true} = {}) {
    selectedMealId = meal.id;
    const creator = memberById(meal.creator_member_id);
    const hasRated = Boolean(memberRating(meal.id, currentMember.id));
    const isParticipant = mealParticipants(meal.id).some(participant => participant.member_id === currentMember.id);
    const canSeeReviews = canSeeMealReviews(meal);
    const reviews = canSeeReviews
      ? mealRatings(meal.id).slice().sort((a, b) => new Date(a.rated_at) - new Date(b.rated_at))
      : [];
    const score = mealScore(meal);
    const externalReviews = reviews.filter(review => isNeutralMeal(meal) || review.member_id !== meal.creator_member_id);
    const countingRule = isNeutralMeal(meal) ? 'Alle Teilnehmendenbewertungen zählen in die Durchschnitte.' : 'Erstellerbewertungen bleiben sichtbar, zählen aber nicht in die Durchschnitte.';
    const summaries = externalReviews.length
      ? `${renderRatingSummary(externalReviews)}<p class="small">${meal.status === 'completed' ? 'Restaurant-Ø' : `Zwischenstand aus ${externalReviews.length} ${externalReviews.length === 1 ? 'Bewertung' : 'Bewertungen'}`} (Essen x3 gewichtet): ${score === null ? '—' : `${formatScore(score)} ★`}. ${countingRule}</p>`
      : meal.status === 'completed'
        ? '<p class="small">Kein Restaurant-Durchschnitt verfügbar: Es gibt keine Bewertung von einem anderen Teilnehmenden.</p>'
        : hasRated
          ? `<p class="small">Du hast bewertet und siehst alle bisher abgegebenen Bewertungen. Der Zwischenstand erscheint, sobald jemand anderes bewertet hat. ${countingRule}</p>`
          : isParticipant
            ? `<p class="small">Bewertungen und Zwischenstand werden sichtbar, sobald du selbst bewertet hast. ${countingRule}</p>`
            : '<p class="small">Als Nichtteilnehmer siehst du die Bewertungen und Durchschnitte erst nach Abschluss.</p>';
    const mapUrl = validMapsUrl(meal.maps_url);
    const location = `${escapeHtml(meal.place || 'Kein Ort hinterlegt')}${mapUrl ? ` · <a class="maps-link" href="${escapeHtml(mapUrl)}" target="_blank" rel="noopener noreferrer">Karte öffnen ↗</a>` : ''}`;
    const reviewContent = reviews.length
      ? `<div class="history-result-list">${reviews.map(review => renderReview(review, meal)).join('')}</div>`
      : `<div class="empty-state">${meal.status === 'running'
        ? isParticipant
          ? 'Bewertungen werden sichtbar, sobald du selbst bewertet hast.'
          : 'Du nimmst an dieser Fressung nicht teil.'
        : meal.status === 'waiting' ? 'Bewertet wird, sobald die Fressung gestartet ist.' : 'Noch keine Bewertungen eingetragen.'}</div>`;
    const waitingInfo = meal.status === 'waiting'
      ? `<p class="small">Die Teilnehmenden werden beim Start festgelegt. ${isNeutralMeal(meal) ? 'Jedes aktive Mitglied kann die neutrale Fressung starten.' : 'Nur der Ersteller kann die Fressung starten.'}</p>`
      : renderParticipantList(meal);
    // Rotations-Fressungen beginnen erst, wenn die gezogene Person den Tisch bestätigt hat.
    const canStart = meal.status === 'waiting' && (isNeutralMeal(meal) || meal.creator_member_id === currentMember.id)
      && (!rotationEntryForMeal(meal.id) || Boolean(meal.confirmed_at));
    const primaryAction = canStart
      ? `<button class="start-btn" data-action="detail-start" data-id="${escapeHtml(meal.id)}">${icon('arrow')}Fressung starten</button>`
      : meal.status === 'running' && isParticipant && !hasRated
        ? `<button class="rate-btn" data-action="detail-rate" data-id="${escapeHtml(meal.id)}">${icon('star')}Jetzt bewerten</button>`
        : '';
    const reviewTitle = meal.status === 'running' && isParticipant && !hasRated ? 'Deine Bewertung' : 'Bewertungen';
    const hero = meal.status === 'completed' && score !== null
      ? `<div class="detail-score"><span class="detail-score-value">${formatScore(score)}</span><span class="stars" aria-hidden="true">${renderStars(score)}</span><span class="small">Restaurant-Score</span></div>`
      : '';
    const photos = canSeeReviews ? mealPhotos(meal) : [];
    const photoCard = photos.length > 1
      ? `<div class="card detail-photos"><div class="card-head"><h2>Fotos</h2><span class="count">${photos.length}</span></div>${renderPhotoGrid(photos, `meal:${meal.id}`)}</div>`
      : '';
    $('#detailContent').innerHTML = `<header class="detail-head">
        <div class="detail-head-main"><div class="detail-status">${mealStatus(meal)}<span class="small">${escapeHtml(meal.status === 'completed' ? formatDate(meal.completed_at || meal.created_at) : `${isNeutralMeal(meal) ? 'Angelegt' : 'Vorgeschlagen'} ${relativeTime(meal.created_at)}`)}</span></div>
          <h1 class="headline" id="detailsTitle" tabindex="-1">${escapeHtml(meal.restaurant_name)}</h1>
          <p class="meta">${location} · ${isNeutralMeal(meal) ? 'neutrale Fressung' : rotationEntryForMeal(meal.id) ? `${rotationTurnLabel(rotationEntryForMeal(meal.id))} · ${escapeHtml(creator.display_name)} organisiert` : `vorgeschlagen von ${escapeHtml(creator.display_name)}`}</p>
          ${meal.note ? `<p class="detail-note">${escapeHtml(meal.note)}</p>` : ''}
          ${renderContactBlock(meal, {prominent: meal.status === 'waiting'})}
          ${primaryAction ? `<div class="detail-actions">${primaryAction}</div>` : ''}
        </div>${hero}
      </header>${photoCard}
      <div class="detail-layout${meal.status === 'completed' ? ' is-completed' : ''}"><div class="card detail-reviews"><h2>${reviewTitle}</h2>${summaries}${reviewContent}</div><div class="card detail-secondary">
        ${waitingInfo}
      </div></div>`;
    void hydratePhotos($('#detailContent'));
    ensureContact(meal);
    if (navigate) setView('details', {mealId: meal.id});
  }

  // Statistik über alle Rotationen oder nur über eine (Nummer). Die aktuelle Rotation kommt frisch aus get_rotation,
  // frühere aus get_rotation_meals. Wählbar sind nur Rotationen mit mindestens einer abgeschlossenen Fressung.
  let statsScope = 'all';

  function statsRotations() {
    const current = rotationAvailable ? rotationState?.rotation : null;
    const list = pastRotations.filter(rotation => rotation.number !== current?.number);
    if (current) list.push({number: current.number, meal_ids: rotationEntries().map(entry => entry.meal_id).filter(Boolean)});
    const completed = new Set(meals.filter(meal => meal.status === 'completed').map(meal => meal.id));
    return list
      .filter(rotation => rotation.meal_ids.some(id => completed.has(id)))
      .sort((left, right) => right.number - left.number);
  }

  function rotationNumberOfMeal(mealId) {
    return statsRotations().find(rotation => rotation.meal_ids.includes(mealId))?.number ?? null;
  }

  function statsMeals() {
    const completed = meals.filter(meal => meal.status === 'completed');
    if (statsScope === 'all') return completed;
    const ids = new Set(statsRotations().find(rotation => rotation.number === statsScope)?.meal_ids || []);
    return completed.filter(meal => ids.has(meal.id));
  }

  let statsScopeMarkup = null;

  function renderStatsScope() {
    const rotations = statsRotations();
    if (statsScope !== 'all' && !rotations.some(rotation => rotation.number === statsScope)) statsScope = 'all';
    const selected = statsScope === 'all' ? null : statsScope;
    const label = `Rotation ${selected ?? rotations[0]?.number}`;
    // Ab zwei Rotationen öffnet die rechte Hälfte ein eigenes Menü mit allen Rotationen.
    const picker = rotations.length > 1
      ? `<div class="view-tab stats-scope-pick" data-scope="rotation"><button type="button" class="stats-scope-toggle" data-action="stats-scope-toggle" aria-haspopup="true" aria-expanded="false">${label}</button><div class="stats-scope-menu" hidden>${rotations.map(rotation => `<button type="button" data-action="stats-scope" data-scope="${rotation.number}" aria-pressed="${rotation.number === selected}">Rotation ${rotation.number}</button>`).join('')}</div></div>`
      : `<button type="button" class="view-tab" data-action="stats-scope" data-scope="rotation">${label}</button>`;
    const markup = rotations.length
      ? `<div class="segmented stats-scope" role="group" aria-label="Zeitraum"><button type="button" class="view-tab" data-action="stats-scope" data-scope="all">Alle Rotationen</button>${picker}</div>`
      : '';
    if (markup !== statsScopeMarkup) $('#statsScope').innerHTML = statsScopeMarkup = markup;
    const active = $(`#statsScope [data-scope="${statsScope === 'all' ? 'all' : 'rotation'}"]`);
    if (active) selectSegment(active);
  }

  function toggleStatsMenu(open) {
    const toggle = $('#statsScope .stats-scope-toggle');
    if (!toggle) return;
    toggle.nextElementSibling.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) toggle.nextElementSibling.querySelector('[aria-pressed="true"], button').focus({preventScroll: true});
  }

  function setStatsScope(scope) {
    if (scope === statsScope) return;
    statsScope = scope;
    glideAfterRender($('#stats'), () => renderStatistics({rescoped: true}));
  }

  function renderTopMeal({meal, score}, index) {
    const creator = isNeutralMeal(meal) ? null : meal.creator_member_id;
    const rotationNumber = rotationNumberOfMeal(meal.id);
    const when = rotationNumber !== null
      ? `Rotation ${rotationNumber}`
      : formatDate(meal.completed_at || meal.created_at, {month: 'long', year: 'numeric'});
    const by = creator ? `von ${creator === currentMember.id ? 'dir' : memberName(creator)}` : 'neutrale Fressung';
    return `<article class="top-meal" data-card-action="details" data-id="${escapeHtml(meal.id)}" style="--i:${index}"><span class="top-meal-rank" aria-hidden="true">${index + 1}</span><div class="top-meal-text">${cardTitle(meal)}<p class="meta">${escapeHtml(when)} · ${escapeHtml(by)}</p></div>${scoreBadge(score)}</article>`;
  }

  // Punkte auf einer Skala von 2,5 bis 5: links streng, rechts gnädig. Wer darunter liegt, steht am linken Rand.
  function renderCritics(critics) {
    if (!critics.length) return '<div class="empty-state">Noch keine Bewertungen in abgeschlossenen Fressungen.</div>';
    const rows = critics.map((critic, index) => {
      const left = Math.min(100, Math.max(0, (critic.value - 2.5) / 2.5 * 100));
      const me = critic.memberId === currentMember.id;
      return `<li class="critic${me ? ' is-me' : ''}" style="--i:${index}"><span class="critic-name">${me ? 'Du' : escapeHtml(critic.name)}</span><span class="critic-track" aria-hidden="true"><i data-glide="critic-${escapeHtml(critic.memberId)}" style="left:${left}%"></i></span><span class="critic-value">${formatScore(critic.value)}</span></li>`;
    }).join('');
    return `<div class="critic-plot"><div class="critic-scale" aria-hidden="true"><span>← streng</span><span>gnädig →</span></div><ul class="critic-list">${rows}</ul><div class="critic-axis" aria-hidden="true"><span style="left:20%">3,0</span><span style="left:60%">4,0</span><span style="left:100%">5,0</span></div></div>`;
  }

  // rescoped: Der Zeitraum wurde gewechselt; Zahlen ploppen neu, Listen kommen schneller, Balken und Punkte gleiten.
  function renderStatistics({rescoped = false} = {}) {
    if (rescoped) restartAnimation($('#stats'), 'is-rescoped');
    else $('#stats').classList.remove('is-rescoped');
    renderStatsScope();
    const completedMeals = statsMeals();
    const totals = new Map(members.map(member => [member.id, {
      recommendations: 0,
      scores: [],
      receivedRatings: 0
    }]));
    const categoryTotals = CATEGORY_DEFS.map(() => ({sum: 0, count: 0}));
    const mealScores = [];

    completedMeals.forEach(meal => {
      const creatorStats = isNeutralMeal(meal) ? null : totals.get(meal.creator_member_id);
      if (creatorStats) creatorStats.recommendations += 1;
      const externalReviews = mealRatings(meal.id).filter(review => review.member_id !== meal.creator_member_id);
      const validScores = [];
      externalReviews.forEach(review => {
        const values = CATEGORY_DEFS.map(category => Number(review[category.key]));
        if (!values.every(Number.isFinite)) return;
        validScores.push(weightedScore(values));
        values.forEach((value, index) => {
          categoryTotals[index].sum += value;
          categoryTotals[index].count += 1;
        });
        if (creatorStats) creatorStats.receivedRatings += 1;
      });
      if (validScores.length) {
        const average = validScores.reduce((sum, score) => sum + score, 0) / validScores.length;
        mealScores.push(average);
        if (creatorStats) creatorStats.scores.push(average);
      }
    });

    $('#statsMeals').textContent = String(completedMeals.length);
    $('#statsMealsLabel').textContent = completedMeals.length === 1 ? 'Fressung' : 'Fressungen';
    $('#statsGroupAverage').textContent = mealScores.length
      ? formatScore(mealScores.reduce((sum, score) => sum + score, 0) / mealScores.length)
      : '—';

    const ranking = members.map(member => {
      const stats = totals.get(member.id);
      const average = stats?.scores.length
        ? stats.scores.reduce((sum, score) => sum + score, 0) / stats.scores.length
        : null;
      return {member, ...stats, average};
    }).sort((left, right) => {
      if (left.average === null) return right.average === null
        ? left.member.display_name.localeCompare(right.member.display_name, 'de')
        : 1;
      if (right.average === null) return -1;
      return right.average - left.average || left.member.display_name.localeCompare(right.member.display_name, 'de');
    });
    let rank = 0;
    let priorRoundedScore = null;
    ranking.forEach((person, index) => {
      const roundedScore = person.average === null ? null : Number(person.average.toFixed(1));
      if (roundedScore !== null && roundedScore !== priorRoundedScore) rank = index + 1;
      person.rank = roundedScore === null ? null : rank;
      priorRoundedScore = roundedScore;
    });
    const ranked = ranking.filter(person => person.average !== null);
    const unranked = ranking.filter(person => person.average === null && person.member.is_active !== false);
    $('#leaderboardList').innerHTML = ranked.length
      ? `<ol class="rank-list">${ranked.map((person, index) => {
        const me = person.member.id === currentMember.id;
        const label = `${person.member.display_name}: Platz ${person.rank}, Ø ${formatScore(person.average)} aus ${person.recommendations} ${person.recommendations === 1 ? 'Vorschlag' : 'Vorschlägen'}`;
        return `<li class="rank${me ? ' is-me' : ''}" style="--i:${index}" aria-label="${escapeHtml(label)}"><span class="rank-num">${person.rank}</span>${memberAvatar(person.member, 'avatar avatar-sm')}<span class="rank-name">${me ? 'Du' : escapeHtml(person.member.display_name)}</span><span class="rank-bar" aria-hidden="true"><i data-glide="rank-${escapeHtml(person.member.id)}" style="width:${person.average / 5 * 100}%"></i></span><span class="rank-score">${formatScore(person.average)}</span></li>`;
      }).join('')}</ol>${unranked.length ? `<p class="small unranked">Noch ohne bewertete Empfehlung: ${unranked.map(person => escapeHtml(person.member.display_name)).join(', ')}</p>` : ''}`
      : '<div class="empty-state">Noch keine bewerteten Empfehlungen für das Leaderboard.</div>';
    const myStats = ranking.find(person => person.member.id === currentMember.id);
    $('#statsPersonalRank').textContent = myStats?.rank ? `${myStats.rank}.` : '—';
    $('#statsPersonalOf').textContent = myStats?.rank ? `von ${ranked.length}` : '';
    $('#statsPersonalAverage').textContent = myStats?.rank
      ? `Deine Vorschläge holen im Schnitt ${formatScore(myStats.average)}`
      : 'Noch ohne bewerteten Vorschlag';

    const topMeals = completedMeals
      .map(meal => ({meal, score: mealScore(meal)}))
      .filter(entry => entry.score !== null)
      .sort((left, right) => right.score - left.score)
      .slice(0, 3);
    $('#topMeals').innerHTML = topMeals.length
      ? topMeals.map((entry, index) => renderTopMeal(entry, index)).join('')
      : '<div class="empty-state">Noch keine bewerteten Fressungen.</div>';

    $('#categoryStats').innerHTML = completedMeals.length
      ? categoryTotals.map((category, index) => {
        const average = category.count ? category.sum / category.count : null;
        return `<div class="stats-category"><div class="stats-category-head"><span class="stats-category-label">${renderCategoryLabel(CATEGORY_DEFS[index], {long: true})}</span><span class="stats-category-value">${average === null ? '—' : formatScore(average)}</span></div><span class="stats-bar" aria-hidden="true"><i data-glide="category-${index}" style="width:${(average ?? 0) / 5 * 100}%;--i:${index}"></i></span></div>`;
      }).join('')
      : '<div class="empty-state">Noch keine abgeschlossenen Fressungen.</div>';
    $('#criticMascot').innerHTML = renderPott('kritisch', {size: 60});
    $('#criticStats').innerHTML = renderCritics(criticAverages(completedMeals.map(meal => ({meal, reviews: countedRatings(meal)}))));
  }

  function render() {
    renderDashboard();
    renderRotation();
    scheduleRotationPoll();
    renderHistory();
    renderStatistics();
    renderPhotoGallery();
    renderMapView();
    renderSavedRestaurants();
    if (mealById(selectedMealId)) renderDetails(mealById(selectedMealId), {navigate: false});
    updateProfile();
    updateNavBadges();
    bindNavigation();
  }

  function bindNavigation() {
    $$('[data-view], [data-view-link]').forEach(button => {
      if (button.dataset.navBound) return;
      button.dataset.navBound = 'true';
      button.addEventListener('click', () => setView(button.dataset.view || button.dataset.viewLink));
    });
  }

  function openStart(meal, opener) {
    selectedMealId = meal.id;
    const selectedIds = new Set(mealParticipants(meal.id).map(participant => participant.member_id));
    selectedIds.add(meal.creator_member_id || currentMember.id);
    const fromRotation = Boolean(rotationEntryForMeal(meal.id));
    $('#startDescription').textContent = fromRotation
      ? `Wähle aus, wer dabei ist. Mindestens ${minAttendance()} müssen dabei sein, sonst verschiebt die Fressung.`
      : 'Wähle aus, wer tatsächlich dabei war.';
    $('#memberPicker').innerHTML = members.filter(member => member.is_active).map(member => `
      <label class="member-option"><input type="checkbox" value="${escapeHtml(member.id)}" ${selectedIds.has(member.id) ? 'checked' : ''}${fromRotation && member.id === meal.creator_member_id ? ' disabled' : ''}>
        ${memberAvatar(member)}<span><b>${escapeHtml(member.display_name)}</b><small class="small">${member.id === meal.creator_member_id && !isNeutralMeal(meal) ? (fromRotation ? 'Gezogen, muss dabei sein' : 'Ersteller') : member.id === currentMember.id && isNeutralMeal(meal) ? 'Startet Fressung' : ''}</small></span>
      </label>`).join('');
    openModal('startModal', opener);
  }

  // Welcher Bildschirm es ist, entscheidet der Button: Vorschlag für die Rotation, Sonder-Fressung oder Merkliste.
  let createModalMode = 'proposal';

  function openCreateModal(event, mode) {
    createModalMode = mode;
    updateCreateMode();
    const mine = myRotationEntry();
    if (mode === 'proposal' && mine && mine.state !== 'replace' && !$('#restaurant').value) {
      // Ändern: bisherigen Vorschlag vorausfüllen.
      $('#restaurant').value = mine.restaurant_name || '';
      $('#mealPlace').value = mine.place || '';
      $('#mapsUrl').value = mine.maps_url || '';
      $('#note').value = mine.note || '';
      updateNoteCount();
    }
    openModal('createModal', event?.currentTarget);
  }

  // Für alles, was die Gruppe sieht, ist die Notiz Pflicht; nur die private Merkliste nicht.
  function updateNoteCount() {
    $('#noteCount').textContent = `${$('#note').value.length}/${NOTE_MAX_LENGTH}`;
  }

  function createNoteRequired() {
    return createModalMode !== 'saved';
  }

  function updateCreateMode() {
    const mode = createModalMode;
    const mine = myRotationEntry();
    const replacing = mine?.state === 'replace';
    $('#createTitle').textContent = mode === 'saved' ? 'Restaurant merken' : mode === 'direct' ? 'Sonder-Fressung anlegen' : replacing ? 'Ersatz nennen' : 'Vorschlag für die Rotation';
    const noteRequired = createNoteRequired();
    $('#noteLabel').textContent = noteRequired ? 'Notiz für die Gruppe' : 'Notiz (optional)';
    $('#note').required = noteRequired;
    $('#saveCreate').textContent = mode === 'saved' ? 'Auf Merkliste speichern' : mode === 'direct' ? 'Sonder-Fressung anlegen' : replacing ? 'Ersatz eintragen' : mine ? 'Vorschlag ändern' : 'Vorschlag abgeben';
    $('#createDescription').textContent = mode === 'saved'
      ? 'Nur du siehst den Eintrag, bis du ihn vorschlägst.'
      : mode === 'direct'
        ? 'Läuft außerhalb der Rotation und zählt dort nicht. Du startest sie.'
        : replacing
          ? 'Dein Ersatz wird sofort die anstehende Fressung. Du bleibst dran.'
          : changeIsFree(mine)
            ? 'Ersetzt deinen bisherigen Vorschlag.'
            : mine
              ? 'Das löst dein goldenes Ticket ein: Danach bleibt dein Vorschlag fix, bis du dran bist.'
              : rotationState?.rotation?.status === 'running'
                ? 'Du kommst direkt in den laufenden Topf. Nur Restaurants, die ihr noch nicht kennt.'
                : 'Bleibt verdeckt, bis alle abgegeben haben. Nur Restaurants, die ihr noch nicht kennt.';
  }

  function clearCreateForm() {
    $('#restaurant').value = '';
    $('#mealPlace').value = '';
    $('#mapsUrl').value = '';
    $('#note').value = '';
    updateNoteCount();
    resetRestaurantSearch();
  }

  async function startMeal() {
    const meal = mealById(selectedMealId);
    if (!meal || !currentMember) return;
    const participantIds = $$('#memberPicker input:checked').map(input => input.value);
    if (!participantIds.length) {
      toast('Wähle mindestens eine teilnehmende Person aus.', {error: true});
      return;
    }
    if (rotationEntryForMeal(meal.id) && participantIds.length < minAttendance()) {
      toast(`Mindestens ${minAttendance()} müssen dabei sein. Sonst verschiebt die Fressung.`, {error: true});
      return;
    }
    const button = $('#confirmStart');
    setMessage($('#startModal .modal-message'), '');
    button.disabled = true;
    try {
      const {error} = await supabase.rpc(isNeutralMeal(meal) ? 'start_neutral_meal' : 'start_meal', {
        p_meal_id: meal.id,
        p_actor_member_id: currentMember.id,
        p_participant_ids: participantIds
      });
      if (error) throw new Error(databaseErrorMessage('Fressung konnte nicht gestartet werden', error));
      closeModal('startModal');
      await refreshAndRender();
      toast('Fressung gestartet. Die ausgewählten Personen können jetzt bewerten.');
    } catch (error) {
      toast(error.message, {error: true});
    } finally {
      button.disabled = false;
    }
  }

  async function submitRating() {
    const meal = mealById(selectedMealId);
    if (!meal || !currentMember) return;
    if (CATEGORY_DEFS.some(category => !Number.isFinite(ratingValues[category.key]))) {
      toast('Bitte bewerte alle vier Kategorien.', {error: true});
      return;
    }
    const comment = $('#ratingComment').value.trim();
    if (!comment) {
      toast('Bitte schreib noch einen Kommentar zu deiner Bewertung.', {error: true});
      $('#ratingComment').focus();
      return;
    }
    const button = $('#saveRating');
    setMessage($('#ratingModal .modal-message'), '');
    button.disabled = true;
    let photoPath = null;
    let photoWarning = '';
    try {
      if (ratingPhoto) {
        setMessage($('#ratingModal .modal-message'), 'Foto wird hochgeladen …', {status: true});
        photoPath = await uploadRatingPhoto(meal, ratingPhoto);
        setMessage($('#ratingModal .modal-message'), '');
      }
      const {error} = await supabase.rpc('submit_meal_rating', {
        p_meal_id: meal.id,
        p_member_id: currentMember.id,
        p_food: ratingValues.food,
        p_service: ratingValues.service,
        p_ambience: ratingValues.ambience,
        p_value_for_money: ratingValues.value_for_money,
        p_comment: comment
      });
      if (error) {
        if (photoPath) await removeUploadedPhoto(photoPath);
        throw new Error(databaseErrorMessage('Bewertung konnte nicht gespeichert werden', error));
      }
      if (photoPath) {
        try {
          await attachRatingPhoto(meal, photoPath);
        } catch {
          photoWarning = ' Das Foto konnte nicht angehängt werden; du kannst es in den Details erneut hinzufügen.';
        }
      }
      clearRatingPhoto();
      closeModal('ratingModal');
      const waitingFor = mealParticipants(meal.id).filter(participant => participant.member_id !== currentMember.id && !memberRating(meal.id, participant.member_id)).length;
      await refreshAndRender();
      await revealScores(meal.id);
      toast((waitingFor === 0
        ? 'Bewertung gespeichert. Die Fressung ist abgeschlossen!'
        : `Bewertung gespeichert. Noch ${waitingFor} ${waitingFor === 1 ? 'Bewertung steht' : 'Bewertungen stehen'} aus.`) + photoWarning);
    } catch (error) {
      toast(error.message, {error: true});
    } finally {
      button.disabled = false;
    }
  }

  async function createMeal() {
    const restaurant = $('#restaurant').value.trim();
    const place = $('#mealPlace').value.trim();
    const mapsUrl = $('#mapsUrl').value.trim();
    if (!restaurant || !place) {
      toast('Bitte gib Restaurant und Ort an.', {error: true});
      return;
    }
    if (mapsUrl && !validMapsUrl(mapsUrl)) {
      toast('Der Maps-Link muss eine gültige HTTP- oder HTTPS-Adresse sein.', {error: true});
      return;
    }
    if (createNoteRequired() && !$('#note').value.trim()) {
      toast('Bitte schreib eine Notiz für die Gruppe: Warum müssen wir genau dort hin?', {error: true});
      $('#note').focus();
      return;
    }
    const button = $('#saveCreate');
    setMessage($('#createModal .modal-message'), '');
    button.disabled = true;
    try {
      const mode = createModalMode;
      if (mode === 'proposal') {
        const landsInPot = myRotationEntry()?.state !== 'replace';
        const message = await submitRotationEntry({restaurant, place, mapsUrl, note: $('#note').value.trim()});
        if (landsInPot) await tossProposalIntoPot();
        else closeModal('createModal');
        clearCreateForm();
        toast(message);
        return;
      }
      if (mode === 'saved') {
        const {error} = await supabase.from('saved_restaurants').insert({
          member_id: currentMember.id,
          restaurant_name: restaurant,
          place,
          maps_url: mapsUrl || null,
          note: $('#note').value.trim() || null
        });
        if (error) throw new Error(databaseErrorMessage('Restaurant konnte nicht auf der Merkliste gespeichert werden', error));
        closeModal('createModal');
        clearCreateForm();
        await refreshAndRender();
        toast('Restaurant auf deiner Merkliste gespeichert. Nur du siehst es.');
        return;
      }
      const {error} = await supabase.from('meals').insert({
        restaurant_name: restaurant,
        place,
        maps_url: mapsUrl || null,
        note: $('#note').value.trim() || null,
        creator_member_id: currentMember.id,
        is_neutral: false,
        status: 'waiting'
      });
      if (error) throw new Error(databaseErrorMessage('Fressung konnte nicht angelegt werden', error));
      closeModal('createModal');
      clearCreateForm();
      await refreshAndRender();
      toast('Sonder-Fressung angelegt. Du kannst sie jetzt starten.');
    } catch (error) {
      toast(error.message, {error: true});
    } finally {
      button.disabled = false;
    }
  }

  // Wie im Design „Los einwerfen“: Das Sheet rutscht weg, das Los fliegt in den Topf, Pott kaut und ist satt.
  const POT_TOSS_STEPS = [
    {step: 'wurf', mood: 'erwarten', ms: 950},
    {step: 'kauen', mood: 'kauen', ms: 650},
    {step: 'satt', mood: 'satt', ms: 550},
    {step: 'weg', ms: 500}
  ];

  async function tossProposalIntoPot() {
    const sheet = $('#createModal');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      closeModal('createModal');
      return;
    }
    $('#potTossPuffs').innerHTML = Array.from({length: 8}, (_, index) => {
      const angle = Math.PI * (1 + index / 7);
      return `<i style="--dx:${Math.round(Math.cos(angle) * 46)}px;--dy:${Math.round(Math.sin(angle) * 34 - 6)}px"></i>`;
    }).join('');
    for (const {step, mood, ms} of POT_TOSS_STEPS) {
      sheet.dataset.toss = step;
      if (mood) $('#potTossPott').innerHTML = renderPott(mood, {size: 200});
      await new Promise(resolve => setTimeout(resolve, ms));
    }
    closeModal('createModal');
    delete sheet.dataset.toss;
  }

  // Wie im Design „Noten aufdecken“: Pott hebt den Deckel, die Noten der anderen fliegen heraus, dann steigt der Stand. Ein Tipp überspringt.
  const SCORE_REVEAL_STEPS = [
    {step: 'auftritt', mood: 'gespannt', ms: 500},
    {step: 'chips', mood: 'aufdecken', ms: 650},
    {step: 'zahl', ms: 1350}
  ];

  async function revealScores(mealId) {
    const meal = mealById(mealId);
    if (!meal || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const selected = mealParticipants(meal.id).map(participant => participant.member_id);
    const rated = selected.filter(id => memberRating(meal.id, id));
    const others = rated.filter(id => id !== currentMember.id);
    const score = mealScore(meal);
    $('#scoreRevealTotal').innerHTML = `<span class="score-reveal-kicker">${escapeHtml(meal.restaurant_name)} · ${meal.status === 'running' ? 'Zwischenstand' : 'Ergebnis'}</span>
      <b class="score-reveal-number">${score === null ? '–' : formatScore(score)}</b><span class="score-reveal-count">${rated.length} von ${selected.length} haben bewertet</span>`;
    $('#scoreRevealChips').innerHTML = others.map((id, index) => {
      const review = memberRating(meal.id, id);
      const value = formatScore(weightedScore(CATEGORY_DEFS.map(category => Number(review[category.key]))));
      return `<span class="score-chip" style="--i:${index}"><span class="score-chip-pill">${memberAvatar(memberById(id))}${value}</span><span class="score-chip-name">${escapeHtml(memberName(id))}</span></span>`;
    }).join('');
    $('#scoreRevealChips').hidden = !others.length;
    // Als erste Bewertung fliegt nichts aus dem Topf: Pott hebt den Deckel trotzdem, der Topf ist noch leer.
    $('#scoreReveal .score-reveal-bubble').textContent = others.length ? '„Voilà!“' : '„Du legst vor!“';
    const stage = $('#scoreReveal');
    stage.dataset.step = 'auftritt';
    stage.hidden = false;
    // Jede Note startet in der Topföffnung und fliegt von dort an ihren Platz.
    const pot = $('#scoreReveal .score-reveal-scene').getBoundingClientRect();
    $$('#scoreRevealChips .score-chip').forEach(chip => {
      const box = chip.getBoundingClientRect();
      chip.style.setProperty('--sx', `${pot.left + pot.width / 2 - box.left - box.width / 2}px`);
      chip.style.setProperty('--sy', `${pot.top + pot.height * 0.4 - box.top - box.height / 2}px`);
    });
    for (const {step, mood, ms} of SCORE_REVEAL_STEPS) {
      if (stage.dataset.step === 'weg') break;
      stage.dataset.step = step;
      if (mood) $('#scoreRevealPott').innerHTML = renderPott(mood, {size: 200});
      await new Promise(resolve => setTimeout(resolve, ms));
    }
    stage.dataset.step = 'weg';
    await new Promise(resolve => setTimeout(resolve, 400));
    stage.hidden = true;
  }

  async function refreshAndRender() {
    await fetchWorkspaceData();
    render();
  }

  async function createMember() {
    const name = $('#newMemberName').value.trim();
    if (!name) {
      setMessage($('#memberMessage'), 'Bitte gib deinen Vornamen ein.');
      return;
    }
    if (members.some(member => member.display_name.trim().toLocaleLowerCase('de-DE') === name.toLocaleLowerCase('de-DE'))) {
      setMessage($('#memberMessage'), 'Dieser Vorname wird bereits verwendet (Groß-/Kleinschreibung wird ignoriert). Wähle ihn oben aus oder trage einen anderen ein.');
      return;
    }
    $('#createMember').disabled = true;
    setMessage($('#memberMessage'), '');
    try {
      const {data, error} = await supabase.from('members')
        .insert({display_name: name, is_active: true})
        .select('id,display_name,is_active,created_at')
        .single();
      if (error) throw error;
      members = [...members, data].sort((left, right) => left.display_name.localeCompare(right.display_name, 'de'));
      $('#newMemberName').value = '';
      await enterApplication(data);
    } catch (error) {
      setMessage($('#memberMessage'), databaseErrorMessage('Vorname konnte nicht eingetragen werden', error));
    } finally {
      $('#createMember').disabled = false;
    }
  }

  async function signOut() {
    if (!supabase) return;
    // Wer sich abmeldet, soll auf diesem Gerät keine Nachrichten mehr bekommen.
    try { await disablePush(); } catch { /* Abmelden geht vor */ }
    const {error} = await supabase.auth.signOut();
    if (error) toast(authErrorMessage(error), {error: true});
  }

  async function deleteSavedRestaurant(id) {
    const item = savedRestaurants.find(entry => entry.id === id && entry.member_id === currentMember.id);
    if (!item) return;
    try {
      const {error} = await supabase.from('saved_restaurants').delete()
        .eq('id', item.id)
        .eq('member_id', currentMember.id);
      if (error) throw new Error(databaseErrorMessage('Restaurant konnte nicht aus der Merkliste gelöscht werden', error));
      await refreshAndRender();
      toast('Restaurant aus deiner Merkliste gelöscht.');
    } catch (error) {
      toast(error.message, {error: true});
    }
  }

  function handleAction(event) {
    // Ganze Karten sind antippbar: Ein Tipp auf eine freie Stelle wirkt wie ein Tipp auf den Titel.
    // (Ein gestrecktes ::after im Titel-Button wird von iOS Safari auf den Button beschnitten.)
    let target = event.target.closest('[data-action]');
    if (!target && !event.target.closest('a, input, textarea, select, label, details')) {
      const card = event.target.closest('[data-card-action]');
      target = card?.querySelector(`.card-title[data-action="${card.dataset.cardAction}"]`) || card;
    }
    if (!target) return;
    const action = target.dataset.action || target.dataset.cardAction;
    const meal = mealById(target.dataset.id);
    if ((action === 'start' || action === 'detail-start') && meal) openStart(meal, target);
    if (action === 'confirm-meal' && meal) void runAction('confirm_rotation_meal', {p_member_id: currentMember.id, p_meal_id: meal.id}, 'Bestätigt. Alle bekommen Bescheid.', 'Bestätigen hat nicht geklappt');
    if (action === 'flip-hero') flipHeroCard(target.dataset.flipKey);
    if (action === 'start-not-organizer' && meal) toast(`Digga, bist du ${memberName(rotationEntryForMeal(meal.id)?.member_id)}??? Nein, also starte doch nicht die Fressung!`);
    if (action === 'cancel-meal' && meal) void cancelMeal(meal);
    if ((action === 'rate' || action === 'detail-rate') && meal) openRating(meal, target);
    if ((action === 'details' || action === 'open-meal') && meal) renderDetails(meal);
    if (action === 'open-photo') openPhoto(target);
    if (action === 'add-photo' && meal) {
      selectedMealId = meal.id;
      $('#reviewPhotoInput').value = '';
      $('#reviewPhotoInput').click();
    }
    if (action === 'delete-saved') void deleteSavedRestaurant(target.dataset.id);
    if (action === 'propose-saved') proposeSavedRestaurant(target.dataset.id, target);
    if (action === 'retry-contact') ensureContact(contactItemByKey(target.dataset.id));
    if (action === 'open-saved') setView('saved');
    if (action === 'stats-scope-toggle') toggleStatsMenu(target.getAttribute('aria-expanded') !== 'true');
    if (action === 'stats-scope') {
      const fromMenu = Boolean(target.closest('.stats-scope-menu'));
      const scope = target.dataset.scope === 'all' ? 'all' : Number(target.dataset.scope) || (statsRotations()[0]?.number ?? 'all');
      toggleStatsMenu(false);
      setStatsScope(scope);
      (fromMenu ? $('#statsScope .stats-scope-toggle') : $(`#statsScope [data-scope="${target.dataset.scope}"]`))?.focus({preventScroll: true});
    }
    handleRotationAction(action, target);
  }

  function bindUi() {
    document.addEventListener('keydown', event => {
      if (['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', ' '].includes(event.key)) {
        document.body.classList.add('keyboard-navigation');
      }
    }, true);
    ['pointerdown', 'mousedown', 'touchstart'].forEach(type => {
      document.addEventListener(type, () => document.body.classList.remove('keyboard-navigation'), {capture: true, passive: true});
    });
    $('#loginForm').addEventListener('submit', async event => {
      event.preventDefault();
      if (!supabase) {
        setMessage($('#authMessage'), 'Die Supabase-Verbindung ist nicht bereit. Prüfe den CDN-Zugriff und lade die Seite erneut.');
        return;
      }
      const pin = $('#groupPin').value;
      if (!pin) {
        setMessage($('#authMessage'), 'Bitte gib den Gruppen-PIN ein.');
        return;
      }
      const button = $('#loginButton');
      const label = button.textContent;
      button.disabled = true;
      button.textContent = 'Anmeldung läuft …';
      setMessage($('#authMessage'), 'Anmeldung wird geprüft …', {status: true});
      try {
        const {data, error} = await supabase.auth.signInWithPassword({email: GROUP_EMAIL, password: pin});
        if (error) throw error;
        if (!data?.session) {
          setMessage($('#authMessage'), 'Supabase hat keine Sitzung zurückgegeben. Prüfe, ob das Gruppen-Konto aktiv ist.');
          return;
        }
        $('#groupPin').value = '';
        setMessage($('#authMessage'), 'Anmeldung erfolgreich. Gruppenmitglieder werden geladen …', {status: true});
        await activateSession(data.session);
      } catch (error) {
        setMessage($('#authMessage'), authErrorMessage(error));
      } finally {
        button.disabled = false;
        button.textContent = label;
      }
    });
    $('#chooseMember').addEventListener('click', () => {
      const member = members.find(candidate => candidate.id === $('#memberSelect').value && candidate.is_active);
      if (!member) {
        setMessage($('#memberMessage'), 'Wähle bitte einen aktiven Vornamen aus.');
        return;
      }
      void enterApplication(member);
    });
    $('#memberSelect').addEventListener('change', updateSelectedMemberName);
    // Rotations-Menü schließt bei Tipp daneben und mit Escape.
    document.addEventListener('click', event => {
      if (!event.target.closest('.stats-scope-pick')) toggleStatsMenu(false);
    });
    $('#statsScope').addEventListener('keydown', event => {
      if (event.key === 'Escape' && !$('#statsScope .stats-scope-menu')?.hidden) {
        toggleStatsMenu(false);
        $('#statsScope .stats-scope-toggle').focus();
      }
    });
    $('#createMember').addEventListener('click', () => void createMember());
    $('#newMemberName').addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        void createMember();
      }
    });
    $('#cancelMemberChange').addEventListener('click', () => {
      if (!currentMember) return;
      $('#memberScreen').hidden = true;
      showApplication();
      $(accountReturnSelector).focus();
    });
    $('#memberLogout').addEventListener('click', () => void signOut());
    $('#failedLogout').addEventListener('click', () => void signOut());
    $('#confirmStart').addEventListener('click', () => void startMeal());
    $('#saveRating').addEventListener('click', () => void submitRating());
    $('#scoreReveal').addEventListener('click', () => { $('#scoreReveal').dataset.step = 'weg'; });
    $('#pickRatingPhoto').addEventListener('click', () => $('#ratingPhoto').click());
    $('#ratingPhoto').addEventListener('change', event => void selectRatingPhoto(event.target.files?.[0]));
    $('#removeRatingPhoto').addEventListener('click', () => {
      clearRatingPhoto();
      $('#pickRatingPhoto').focus();
    });
    loadSignedPhotoUrls();
    bindPhotoViewer();
    $('#reviewPhotoInput').addEventListener('change', event => void addPhotoToOwnReview(mealById(selectedMealId), event.target.files?.[0]));
    $('#saveCreate').addEventListener('click', () => void createMeal());
    $('#restaurantSearchButton').addEventListener('click', () => void searchOsmRestaurants());
    $('#restaurantSearchQuery').addEventListener('input', schedulePhotonAutocomplete);
    $('#note').addEventListener('input', updateNoteCount);
    $('#restaurantSearchQuery').addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        const firstSuggestion = $('#restaurantSearchResults .photon-result');
        if (firstSuggestion) firstSuggestion.click();
        else void searchPhotonAutocomplete();
      }
    });
    $('#saveDrawDate').addEventListener('click', () => void saveDrawDate());
    $('#pleaNote').maxLength = NOTE_MAX_LENGTH;
    $('#pleaNote').addEventListener('input', updatePleaCount);
    $('#savePlea').addEventListener('click', () => void savePlea());
    $('#clearDrawDate').addEventListener('click', () => void saveDrawDate(true));
    bindTicketStage();
    $('#drawActions').addEventListener('click', event => {
      if (event.target.closest('#drawConfirm')) void runDraw();
      if (event.target.closest('#drawDone')) closeModal('drawModal');
    });
    $('#openSaveRestaurant').addEventListener('click', event => openCreateModal(event, 'saved'));
    $('#openSpecialMeal').addEventListener('click', event => openCreateModal(event, 'direct'));
    $$('[data-close]').forEach(button => button.addEventListener('click', () => closeModal(button.dataset.close)));
    $('#toast').addEventListener('click', hideToast);
    $('#detailBack').addEventListener('click', leaveDetails);
    $$('dialog').forEach(dialog => {
      dialog.addEventListener('focusin', keepModalInputVisible);
      dialog.addEventListener('close', () => {
        document.body.classList.remove('modal-open');
        const replacement = modalOpenerAction
          ? $$('[data-action]').find(button => button.dataset.action === modalOpenerAction.action && button.dataset.id === modalOpenerAction.id)
          : null;
        const target = modalOpener?.isConnected ? modalOpener : replacement || $(`#${currentViewId} h1`);
        if (target?.getClientRects().length) target.focus({preventScroll: true});
      });
      window.addEventListener('resize', keepModalInputVisible);
      window.visualViewport?.addEventListener('resize', keepModalInputVisible);
      dialog.addEventListener('keydown', event => {
        if (event.key !== 'Tab') return;
        const controls = [...dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), textarea, select, a[href]')]
          .filter(control => control.tabIndex >= 0 && control.getClientRects().length);
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      });
    });
    document.addEventListener('keydown', event => {
      const menu = $('.account-menu');
      if (event.key === 'Escape' && menu.open) {
        menu.open = false;
        menu.querySelector('summary').focus();
      }
    });
    document.addEventListener('click', event => {
      const menu = $('.account-menu');
      if (!menu.contains(event.target)) menu.open = false;
      const accountAction = event.target.closest('[data-account-action]');
      const menuRotationAction = event.target.closest('.account-menu [data-action]');
      if (accountAction || menuRotationAction) menu.open = false;
      // Der Button wird nach der Aktion neu gezeichnet; der Fokus soll nicht ins Leere fallen.
      if (menuRotationAction) menu.querySelector('summary').focus();
      if (accountAction?.dataset.accountAction === 'change') {
        accountReturnSelector = accountAction.closest('.sidebar')
          ? '.sidebar [data-account-action="change"]'
          : '.account-menu summary';
        showMemberGate();
      }
      if (accountAction?.dataset.accountAction === 'notifications') {
        void openNotifyModal(accountAction.closest('.sidebar') ? accountAction : $('.account-menu summary'));
      }
      if (accountAction?.dataset.accountAction === 'logout') void signOut();
      handleAction(event);
    });
    bindNavigation();
  }

  function configureCreateForm() {
    $('#createModal .form-grid').innerHTML = `
      <section class="field full restaurant-search" aria-labelledby="restaurantSearchTitle">
        <div class="restaurant-search-header">
          <div><h3 id="restaurantSearchTitle">Wo soll es hingehen?</h3><p class="small">Such das Restaurant, Name, Ort und Kartenlink werden übernommen.</p></div>
        </div>
        <div class="restaurant-finder">
          <div class="restaurant-finder-results">
            <label for="restaurantSearchQuery">Restaurant oder Adresse suchen</label>
            <div class="osm-search-form"><input id="restaurantSearchQuery" type="search" maxlength="160" autocomplete="off" aria-describedby="restaurantSearchStatus" data-modal-initial-focus placeholder="z. B. Ramen Jun, Berlin"><button class="secondary" id="restaurantSearchButton" type="button">${icon('search')}Suchen</button></div>
            <div id="restaurantSearchStatus" class="small osm-status" role="status" aria-live="polite">${SEARCH_HINT}</div>
            <div id="restaurantSearchResults" class="osm-results" aria-label="Suchergebnisse"></div>
          </div>
          <div class="restaurant-map-card">
                        <iframe id="osmMapFrame" class="restaurant-map-frame" title="OpenStreetMap-Karte, zunächst Berlin" src="${OSM_INITIAL_MAP_URL}" loading="lazy" referrerpolicy="no-referrer"></iframe>
            <div class="map-attribution small">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap-Mitwirkende</a></div>
          </div>
        </div>
        <p id="osmSearchAttribution" class="osm-attribution small">Live-Vorschläge: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap-Mitwirkende</a> · <a href="https://photon.komoot.io/" target="_blank" rel="noopener noreferrer">Photon</a>. <a href="https://nominatim.openstreetmap.org/" target="_blank" rel="noopener noreferrer">Nominatim</a> erreichst du über <strong>Suchen</strong>.</p>
        <div class="field"><label for="restaurant">Restaurant</label><input id="restaurant" maxlength="160" placeholder="z. B. Ramen Jun" required></div>
        <div class="field"><label for="mealPlace">Ort</label><input id="mealPlace" maxlength="200" placeholder="z. B. Berlin-Kreuzberg" required></div>
        <div class="field"><label for="mapsUrl" id="mapsUrlLabel">OpenStreetMap-Link (optional)</label><input id="mapsUrl" type="url" placeholder="https://www.openstreetmap.org/..."></div>
        <div class="field"><label for="note" id="noteLabel">Notiz für die Gruppe</label><textarea id="note" required maxlength="${NOTE_MAX_LENGTH}" aria-describedby="noteCount" placeholder="Warum müssen wir genau dort hin?"></textarea><span class="small note-count" id="noteCount">0/${NOTE_MAX_LENGTH}</span></div>
      </section>`;
  }

  function normalizedSearchQuery(query) {
    return query.trim().normalize('NFC').replace(/\s+/g, ' ').toLocaleLowerCase('de-DE');
  }

  function loadNominatimCache() {
    if (nominatimCacheLoaded) return;
    nominatimCacheLoaded = true;
    try {
      const savedEntries = JSON.parse(localStorage.getItem(NOMINATIM_CACHE_STORAGE_KEY) || '[]');
      if (!Array.isArray(savedEntries)) return;
      savedEntries.forEach(([key, entry]) => {
        if (typeof key === 'string' && Array.isArray(entry?.results)
          && Number.isFinite(entry.expiresAt) && entry.expiresAt > Date.now()) {
          nominatimSearchCache.set(key, entry);
        }
      });
      while (nominatimSearchCache.size > NOMINATIM_CACHE_LIMIT) {
        nominatimSearchCache.delete(nominatimSearchCache.keys().next().value);
      }
    } catch {
      nominatimSearchCache.clear();
    }
  }

  function persistNominatimCache() {
    try {
      localStorage.setItem(NOMINATIM_CACHE_STORAGE_KEY, JSON.stringify([...nominatimSearchCache]));
    } catch {
      return;
    }
  }

  function getCachedNominatimResults(query) {
    loadNominatimCache();
    const key = normalizedSearchQuery(query);
    const entry = nominatimSearchCache.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      nominatimSearchCache.delete(key);
      return null;
    }
    nominatimSearchCache.delete(key);
    nominatimSearchCache.set(key, entry);
    return entry.results;
  }

  function cacheNominatimResults(query, results) {
    loadNominatimCache();
    const key = normalizedSearchQuery(query);
    nominatimSearchCache.delete(key);
    nominatimSearchCache.set(key, {results, expiresAt: Date.now() + NOMINATIM_CACHE_TTL});
    while (nominatimSearchCache.size > NOMINATIM_CACHE_LIMIT) {
      nominatimSearchCache.delete(nominatimSearchCache.keys().next().value);
    }
    persistNominatimCache();
  }

  function storedNominatimNextRequestAt() {
    try {
      return Number(localStorage.getItem(NOMINATIM_RATE_LIMIT_KEY)) || 0;
    } catch {
      return 0;
    }
  }

  function storeNominatimNextRequestAt(timestamp) {
    try {
      localStorage.setItem(NOMINATIM_RATE_LIMIT_KEY, String(timestamp));
    } catch {
      return;
    }
  }

  function nominatimCooldownEnd() {
    try {
      return Math.max(nominatimCooldownUntil, Number(localStorage.getItem(NOMINATIM_COOLDOWN_KEY)) || 0);
    } catch {
      return nominatimCooldownUntil;
    }
  }

  function storeNominatimCooldownEnd(timestamp) {
    nominatimCooldownUntil = timestamp;
    try {
      localStorage.setItem(NOMINATIM_COOLDOWN_KEY, String(timestamp));
    } catch {
      return;
    }
  }

  async function requestNominatim(url) {
    const sendRequest = async () => {
      const nextAllowedAt = Math.max(nominatimNextRequestAt, storedNominatimNextRequestAt());
      const delay = nextAllowedAt - Date.now();
      if (delay > 0) await new Promise(resolve => window.setTimeout(resolve, delay));
      nominatimNextRequestAt = Date.now() + NOMINATIM_REQUEST_INTERVAL;
      storeNominatimNextRequestAt(nominatimNextRequestAt);
      return fetch(url, {
        headers: {Accept: 'application/json'},
        referrerPolicy: 'unsafe-url'
      });
    };
    if (window.navigator?.locks?.request) {
      return window.navigator.locks.request('connoisseure-nominatim-search', sendRequest);
    }
    const request = nominatimRequestQueue.then(sendRequest, sendRequest);
    nominatimRequestQueue = request.then(() => undefined, () => undefined);
    return request;
  }

  function osmPlaceName(result) {
    const name = typeof result.name === 'string' ? result.name.trim() : '';
    return name || String(result.display_name || '').split(',')[0].trim();
  }

  function selectOsmPlace(result, selectedButton) {
    clearTimeout(photonAutocompleteTimer);
    photonAutocompleteRequestId += 1;
    const address = String(result.display_name || '').trim();
    const name = osmPlaceName(result);
    if (!address || !name) return;
    const latitude = Number(result.lat);
    const longitude = Number(result.lon);
    const hasCoordinates = Number.isFinite(latitude) && latitude >= -90 && latitude <= 90
      && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180;
    if (hasCoordinates) photonSuggestionCenter = {lat: latitude, lon: longitude};
    const mapsUrl = hasCoordinates
      ? `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=18/${latitude}/${longitude}`
      : `https://www.openstreetmap.org/search?query=${encodeURIComponent(address)}`;
    $('#restaurant').value = name;
    $('#mealPlace').value = address;
    $('#mapsUrl').value = mapsUrl;
    if (hasCoordinates) {
      const west = Math.max(-180, longitude - 0.008);
      const south = Math.max(-90, latitude - 0.005);
      const east = Math.min(180, longitude + 0.008);
      const north = Math.min(90, latitude + 0.005);
      const bbox = [west, south, east, north].map(value => value.toFixed(6)).join(',');
      const marker = `${latitude.toFixed(6)},${longitude.toFixed(6)}`;
      $('#osmMapFrame').src = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${encodeURIComponent(marker)}`;
      $('#osmMapFrame').title = `OpenStreetMap-Karte: ${name}`;
    }
    $$('#restaurantSearchResults .osm-result').forEach(button => {
      const selected = button === selectedButton;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    $('#restaurantSearchStatus').textContent = `Ausgewählt: ${name}`;
  }

  function renderNominatimResults(results) {
    const resultList = $('#restaurantSearchResults');
    const status = $('#restaurantSearchStatus');
    resultList.replaceChildren();
    const validResults = results.filter(result =>
      result && typeof result.display_name === 'string' && result.display_name.trim()
    );
    if (!validResults.length) {
      status.textContent = 'Keine passenden Orte gefunden. Prüfe die Schreibweise oder trage die Angaben manuell ein.';
      return;
    }
    validResults.forEach(result => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'osm-result';
      button.setAttribute('aria-pressed', 'false');
      const name = osmPlaceName(result);
      const title = document.createElement('strong');
      title.textContent = name || 'Unbenannter Ort';
      const address = document.createElement('span');
      address.textContent = result.display_name;
      button.append(title, address);
      button.addEventListener('click', () => selectOsmPlace(result, button));
      resultList.appendChild(button);
    });
    status.textContent = `${validResults.length} Treffer gefunden. Wähle einen Eintrag aus.`;
  }

  function photonFeatureToPlace(feature) {
    const properties = feature?.properties;
    const name = String(properties?.name || properties?.brand || '').trim();
    const coordinates = feature?.geometry?.coordinates;
    const longitude = Number(coordinates?.[0]);
    const latitude = Number(coordinates?.[1]);
    if (!name || !Number.isFinite(latitude) || latitude < -90 || latitude > 90
      || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return null;
    const street = [properties.street, properties.housenumber].filter(Boolean).join(' ');
    const town = [properties.postcode, properties.city || properties.locality || properties.district]
      .filter(Boolean).join(' ');
    const address = [...new Set([street, town, properties.state, properties.country]
      .map(part => String(part || '').trim()).filter(Boolean))].join(', ');
    return {
      name,
      display_name: address || name,
      lat: String(latitude),
      lon: String(longitude)
    };
  }

  function renderPhotonResults(features) {
    const resultList = $('#restaurantSearchResults');
    const status = $('#restaurantSearchStatus');
    resultList.replaceChildren();
    const places = features.map(photonFeatureToPlace).filter(Boolean);
    if (!places.length) {
      status.textContent = 'Keine passenden OSM-Restaurants gefunden. Versuche einen anderen Suchbegriff oder Ort.';
      return;
    }
    places.forEach(place => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'osm-result photon-result';
      button.setAttribute('aria-pressed', 'false');
      const title = document.createElement('strong');
      title.textContent = place.name;
      const address = document.createElement('span');
      address.textContent = place.display_name;
      button.append(title, address);
      button.addEventListener('click', () => selectOsmPlace(place, button));
      resultList.appendChild(button);
    });
    status.textContent = `${places.length} OSM-Vorschläge von Photon. Wähle einen Eintrag aus.`;
  }

  function schedulePhotonAutocomplete() {
    clearTimeout(photonAutocompleteTimer);
    const query = $('#restaurantSearchQuery').value.trim();
    const requestId = ++photonAutocompleteRequestId;
    const resultList = $('#restaurantSearchResults');
    const status = $('#restaurantSearchStatus');
    if (query.length < 3) {
      resultList.replaceChildren();
      status.textContent = 'Gib mindestens drei Buchstaben ein.';
      return;
    }
    resultList.replaceChildren();
    status.textContent = 'Suche passende OSM-Restaurants …';
    photonAutocompleteTimer = window.setTimeout(() => {
      void fetchPhotonAutocomplete(query, requestId);
    }, 350);
  }

  async function searchPhotonAutocomplete() {
    clearTimeout(photonAutocompleteTimer);
    const query = $('#restaurantSearchQuery').value.trim();
    const requestId = ++photonAutocompleteRequestId;
    if (query.length < 3) {
      $('#restaurantSearchResults').replaceChildren();
      $('#restaurantSearchStatus').textContent = 'Gib mindestens drei Zeichen ein, um OSM-Restaurants vorzuschlagen.';
      return;
    }
    await fetchPhotonAutocomplete(query, requestId);
  }

  async function fetchPhotonAutocomplete(query, requestId) {
    const status = $('#restaurantSearchStatus');
    try {
      const searchUrl = new URL('https://photon.komoot.io/api/');
      searchUrl.searchParams.set('q', query);
      searchUrl.searchParams.set('limit', '8');
      searchUrl.searchParams.set('lang', 'de');
      searchUrl.searchParams.set('lat', String(photonSuggestionCenter.lat));
      searchUrl.searchParams.set('lon', String(photonSuggestionCenter.lon));
      ['amenity:restaurant', 'amenity:cafe', 'amenity:bar', 'amenity:pub', 'amenity:fast_food', 'shop:bakery']
        .forEach(tag => searchUrl.searchParams.append('osm_tag', tag));
      const response = await fetch(searchUrl, {headers: {Accept: 'application/geo+json, application/json'}});
      if (requestId !== photonAutocompleteRequestId) return;
      if (!response.ok) throw new Error(`Photon antwortete mit HTTP ${response.status}.`);
      const result = await response.json();
      if (!Array.isArray(result?.features)) throw new Error('Photon lieferte ein unerwartetes Suchergebnis.');
      if (requestId === photonAutocompleteRequestId) renderPhotonResults(result.features);
    } catch (error) {
      if (requestId === photonAutocompleteRequestId) {
        status.textContent = `OSM-Vorschläge konnten nicht geladen werden: ${error.message || 'Photon ist momentan nicht erreichbar.'}`;
      }
    }
  }

  async function searchOsmRestaurants() {
    clearTimeout(photonAutocompleteTimer);
    photonAutocompleteRequestId += 1;
    const query = $('#restaurantSearchQuery').value.trim();
    const status = $('#restaurantSearchStatus');
    const resultsList = $('#restaurantSearchResults');
    const button = $('#restaurantSearchButton');
    if (button.disabled) return;
    if (query.length < 3) {
      resultsList.replaceChildren();
      status.textContent = 'Bitte gib mindestens drei Zeichen ein.';
      return;
    }
    if (Date.now() < nominatimCooldownEnd()) {
      status.textContent = 'Die OpenStreetMap-Suche ist kurzzeitig begrenzt. Bitte warte eine Minute und versuche es dann erneut.';
      return;
    }
    button.disabled = true;
    resultsList.replaceChildren();
    status.textContent = 'Suche bei OpenStreetMap …';
    try {
      let results = getCachedNominatimResults(query);
      if (!results) {
        const searchUrl = new URL(NOMINATIM_URL);
        searchUrl.searchParams.set('q', query);
        searchUrl.searchParams.set('format', 'jsonv2');
        searchUrl.searchParams.set('addressdetails', '1');
        searchUrl.searchParams.set('limit', '5');
        searchUrl.searchParams.set('accept-language', 'de');
        const response = await requestNominatim(searchUrl);
        if (response.status === 429 || response.status === 503) {
          storeNominatimCooldownEnd(Date.now() + 60_000);
          throw new Error('Die öffentliche Suche ist ausgelastet oder hat ihr Nutzungslimit erreicht. Bitte warte mindestens eine Minute, bevor du erneut suchst.');
        }
        if (!response.ok) {
          throw new Error(`OpenStreetMap antwortete mit HTTP ${response.status}.`);
        }
        results = await response.json();
        if (!Array.isArray(results)) {
          throw new Error('OpenStreetMap lieferte ein unerwartetes Suchergebnis.');
        }
        cacheNominatimResults(query, results);
      }
      renderNominatimResults(results);
    } catch (error) {
      status.textContent = `Suche fehlgeschlagen: ${error.message || 'OpenStreetMap ist momentan nicht erreichbar.'} Du kannst die Angaben manuell eintragen.`;
    } finally {
      button.disabled = false;
    }
  }

  function resetRestaurantSearch() {
    clearTimeout(photonAutocompleteTimer);
    photonAutocompleteRequestId += 1;
    $('#restaurantSearchQuery').value = '';
    $('#restaurantSearchResults').replaceChildren();
    $('#restaurantSearchStatus').textContent = SEARCH_HINT;
  }

  // --- Push-Benachrichtigungen -------------------------------------------------
  // Der Service Worker (sw.js) kümmert sich nur um Push und hat keinen Cache,
  // damit Pull-to-refresh und die Versionsprüfung unverändert bleiben.
  const isAppleMobile = () => /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  function pushSupport() {
    if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) return 'ok';
    if (isAppleMobile() && !isStandalone()) return 'ios-browser';
    return 'unsupported';
  }

  function initializeServiceWorker() {
    if (pushSupport() !== 'ok') return;
    serviceWorkerRegistration = navigator.serviceWorker.register('./sw.js', {updateViaCache: 'none'}).catch(error => {
      console.warn('Service Worker konnte nicht registriert werden', error);
      return null;
    });
    navigator.serviceWorker.addEventListener('message', event => {
      if (event.data?.type === 'open-url') void openFromNotification(event.data.url);
    });
  }

  async function openFromNotification(url) {
    if (!currentMember || !document.body.classList.contains('is-authenticated')) return;
    const {viewId, mealId} = parseRoute(new URL(url, window.location.href).hash);
    try { await refreshAndRender(); } catch { /* mit vorhandenen Daten weiter */ }
    if ($('dialog[open]')) return;
    const meal = mealById(mealId);
    if (viewId === 'details' && meal) {
      renderDetails(meal, {navigate: false});
      setView('details', {mealId: meal.id});
    } else if (viewId && viewId !== 'details') {
      setView(viewId);
    }
  }

  async function currentPushSubscription() {
    const registration = await serviceWorkerRegistration;
    return registration ? registration.pushManager.getSubscription() : null;
  }

  function base64UrlToBytes(value) {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
    return Uint8Array.from(atob(base64), character => character.charCodeAt(0));
  }

  async function fetchPushPublicKey() {
    try {
      const cached = localStorage.getItem(PUSH_KEY_STORAGE_KEY);
      if (cached) return cached;
    } catch { /* ohne Cache weiter */ }
    let publicKey = null;
    try {
      const response = await fetch(PUSH_FUNCTION_URL, {headers: {apikey: SUPABASE_PUBLISHABLE_KEY}});
      if (response.ok) publicKey = (await response.json()).publicKey;
    } catch { /* unten behandelt */ }
    if (!publicKey) throw new Error('Der Benachrichtigungs-Dienst ist noch nicht eingerichtet.');
    try { localStorage.setItem(PUSH_KEY_STORAGE_KEY, publicKey); } catch { /* egal */ }
    return publicKey;
  }

  function pushErrorMessage(action, error) {
    const message = String(error?.message || '');
    if (error?.code === 'PGRST202' || /could not find the function/i.test(message)) {
      return 'Die Datenbank ist noch nicht für Benachrichtigungen vorbereitet.';
    }
    if (/not configured/i.test(message)) return 'Der Benachrichtigungs-Dienst ist noch nicht eingerichtet.';
    if (/not registered/i.test(message)) return 'Dieses Gerät ist nicht angemeldet. Schalte die Benachrichtigungen noch einmal ein.';
    return databaseErrorMessage(action, error);
  }

  async function savePushSubscription(subscription, events) {
    const {keys} = subscription.toJSON();
    const {data, error} = await supabase.rpc('save_push_subscription', {
      p_member_id: currentMember.id,
      p_endpoint: subscription.endpoint,
      p_p256dh: keys.p256dh,
      p_auth: keys.auth,
      p_events: events,
      p_user_agent: navigator.userAgent
    });
    if (error) throw new Error(pushErrorMessage('Benachrichtigungen konnten nicht gespeichert werden', error));
    pushEvents = data || events || [];
    return pushEvents;
  }

  // Beim Start still abgleichen: hält Schlüssel und Mitglied (nach Namenswechsel) aktuell.
  async function syncPushSubscription() {
    pushEvents = null;
    if (pushSupport() !== 'ok' || Notification.permission !== 'granted') return;
    try {
      const subscription = await currentPushSubscription();
      if (subscription && currentMember) await savePushSubscription(subscription, null);
    } catch (error) {
      console.warn('Push-Abgleich fehlgeschlagen', error);
    }
  }

  async function enablePush(events) {
    // iOS erlaubt die Abfrage nur direkt nach dem Tippen, daher zuerst.
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      throw new Error(permission === 'denied'
        ? 'Benachrichtigungen sind blockiert. Erlaube sie in den Einstellungen deines Geräts.'
        : 'Ohne deine Erlaubnis können keine Benachrichtigungen kommen.');
    }
    const registration = await serviceWorkerRegistration;
    if (!registration) throw new Error('Der Browser konnte die Benachrichtigungen nicht einrichten.');
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const publicKey = await fetchPushPublicKey();
      try {
        subscription = await registration.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: base64UrlToBytes(publicKey)});
      } catch (error) {
        // Falls der Schlüssel inzwischen gewechselt wurde: nächstes Mal frisch laden.
        try { localStorage.removeItem(PUSH_KEY_STORAGE_KEY); } catch { /* egal */ }
        throw error;
      }
    }
    return savePushSubscription(subscription, events);
  }

  async function disablePush() {
    if (pushSupport() !== 'ok') return;
    const subscription = await currentPushSubscription();
    if (!subscription) return;
    const {error} = await supabase.rpc('delete_push_subscription', {p_endpoint: subscription.endpoint});
    await subscription.unsubscribe();
    pushEvents = null;
    if (error) throw new Error(pushErrorMessage('Benachrichtigungen konnten nicht ausgeschaltet werden', error));
  }

  async function renderNotifyModal() {
    const support = pushSupport();
    const subscription = support === 'ok' && Notification.permission === 'granted' ? await currentPushSubscription() : null;
    const active = Boolean(subscription && pushEvents);
    const blocked = support === 'ok' && Notification.permission === 'denied';
    const usable = support === 'ok' && !blocked;
    const selected = new Set(active ? pushEvents : PUSH_EVENTS.map(event => event.key));
    $('#notifyStatus').textContent = support === 'ios-browser'
      ? 'Auf dem iPhone klappt das nur in der App vom Home-Bildschirm: in Safari auf Teilen, dann „Zum Home-Bildschirm“, und die App von dort öffnen.'
      : support !== 'ok' ? 'Dieser Browser kann keine Benachrichtigungen empfangen.'
      : blocked ? 'Benachrichtigungen sind für die App blockiert. Erlaube sie in den Einstellungen (iPhone: Einstellungen → Mitteilungen → Connoisseure).'
      : active ? `An auf diesem Gerät, für ${currentMember.display_name}.`
      : 'Aus auf diesem Gerät.';
    $('#notifyEvents').hidden = !usable;
    $('#notifyEvents').innerHTML = `<legend>Worüber möchtest du informiert werden?</legend>${PUSH_EVENTS.map(event => `
      <label class="member-option"><input type="checkbox" name="pushEvent" value="${event.key}"${selected.has(event.key) ? ' checked' : ''}><span><b>${event.label}</b><small class="small">${event.hint}</small></span></label>`).join('')}`;
    $('#notifyDeviceActions').hidden = !active;
    $('#notifySave').hidden = !usable;
    $('#notifySave').textContent = active ? 'Speichern' : 'Benachrichtigungen aktivieren';
  }

  async function openNotifyModal(opener) {
    await renderNotifyModal();
    openModal('notifyModal', opener);
  }

  async function runNotifyAction(button, action, successMessage) {
    const message = $('#notifyModal .modal-message');
    setMessage(message, '');
    button.disabled = true;
    try {
      await action();
      if (successMessage) {
        closeModal('notifyModal');
        toast(successMessage, {brief: true});
      }
    } catch (error) {
      setMessage(message, error.message || String(error));
    } finally {
      button.disabled = false;
    }
  }

  function bindNotifyModal() {
    $('#notifySave').addEventListener('click', event => {
      const events = $$('#notifyEvents input:checked').map(input => input.value);
      if (!events.length) {
        void runNotifyAction(event.currentTarget, disablePush, 'Benachrichtigungen sind aus.');
        return;
      }
      void runNotifyAction(event.currentTarget, () => enablePush(events), 'Benachrichtigungen sind an.');
    });
    $('#notifyDisable').addEventListener('click', event => {
      void runNotifyAction(event.currentTarget, disablePush, 'Benachrichtigungen sind aus.');
    });
    $('#notifyTest').addEventListener('click', event => {
      void runNotifyAction(event.currentTarget, async () => {
        const subscription = await currentPushSubscription();
        if (!subscription) throw new Error('Dieses Gerät ist nicht angemeldet.');
        const {error} = await supabase.rpc('send_push_test', {p_member_id: currentMember.id, p_endpoint: subscription.endpoint});
        if (error) throw new Error(pushErrorMessage('Testnachricht fehlgeschlagen', error));
      }, 'Testnachricht ist unterwegs.');
    });
  }

  // --- Pull-to-refresh & Versionsprüfung -----------------------------------
  // Als Home-Bildschirm-App (iOS "Zum Home-Bildschirm") fehlt der Neu-laden-Knopf.
  // Nur dort wird Runterziehen zum Aktualisieren aktiviert; im normalen Browser
  // bleibt das native Verhalten unangetastet.
  const isStandalone = () => window.navigator.standalone === true
    || window.matchMedia?.('(display-mode: standalone)').matches
    || window.matchMedia?.('(display-mode: fullscreen)').matches;

  async function fetchDeployedVersion() {
    // cache: 'reload' umgeht den HTTP-Cache und legt die frische index.html
    // direkt wieder hinein, damit ein folgendes location.reload() sie nutzt.
    const response = await fetch(window.location.pathname, {cache: 'reload', credentials: 'same-origin'});
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const html = await response.text();
    return html.match(/app\.js\?v=([\w.-]+)/)?.[1] || null;
  }

  async function isNewVersionAvailable() {
    const deployed = await fetchDeployedVersion();
    return Boolean(deployed && deployed !== APP_VERSION);
  }

  function hardReload() {
    window.location.reload();
  }

  let pullRefreshRunning = false;
  async function runPullRefresh() {
    if (pullRefreshRunning) return;
    pullRefreshRunning = true;
    try {
      let newVersion = false;
      try { newVersion = await isNewVersionAvailable(); } catch { /* offline o. Ä.: trotzdem Daten laden */ }
      const signedIn = document.body.classList.contains('is-authenticated') && currentMember;
      if (newVersion || !signedIn) {
        hardReload();
        return;
      }
      await refreshAndRender();
      toast('Aktualisiert.', {brief: true});
    } catch (error) {
      toast(`Aktualisieren fehlgeschlagen: ${error.message || error}`, {error: true});
    } finally {
      pullRefreshRunning = false;
    }
  }

  function hasScrolledAncestor(element) {
    for (let node = element; node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
      if (node.scrollTop > 0) return true;
    }
    return false;
  }

  function initializePullToRefresh() {
    if (!isStandalone()) return;
    document.documentElement.classList.add('standalone');
    const indicator = document.createElement('div');
    indicator.className = 'pull-refresh';
    indicator.setAttribute('aria-hidden', 'true');
    indicator.innerHTML = '<div class="pull-refresh-bubble"><svg class="pull-refresh-icon" viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5"/></svg></div>';
    document.body.append(indicator);

    let startY = null;
    let distance = 0;
    const setPull = value => {
      distance = value;
      const progress = Math.min(value / PULL_REFRESH_THRESHOLD, 1);
      indicator.style.setProperty('--pull', `${value}px`);
      indicator.style.setProperty('--pull-progress', String(progress));
      indicator.classList.toggle('visible', value > 0);
      indicator.classList.toggle('armed', value >= PULL_REFRESH_THRESHOLD);
    };

    const reset = () => {
      startY = null;
      indicator.classList.add('settling');
      setPull(0);
      window.setTimeout(() => indicator.classList.remove('settling'), 220);
    };

    document.addEventListener('touchstart', event => {
      if (pullRefreshRunning || event.touches.length !== 1) return;
      if (window.scrollY > 0 || document.body.classList.contains('modal-open') || $('dialog[open]')) return;
      if (hasScrolledAncestor(event.target) || event.target.closest?.('.leaflet-container')) return;
      startY = event.touches[0].clientY;
    }, {passive: true});

    document.addEventListener('touchmove', event => {
      if (startY === null) return;
      const delta = event.touches[0].clientY - startY;
      if (delta <= 0 || window.scrollY > 0) {
        if (distance) setPull(0);
        if (delta < 0) startY = null;
        return;
      }
      // Widerstand: je weiter man zieht, desto weniger bewegt sich der Indikator.
      setPull(Math.min(PULL_REFRESH_MAX, delta * 0.5));
    }, {passive: true});

    const finish = async () => {
      if (startY === null) return;
      const armed = distance >= PULL_REFRESH_THRESHOLD;
      if (!armed) {
        reset();
        return;
      }
      startY = null;
      indicator.classList.add('settling', 'loading');
      setPull(PULL_REFRESH_THRESHOLD);
      await runPullRefresh();
      indicator.classList.remove('loading');
      reset();
    };
    document.addEventListener('touchend', () => void finish(), {passive: true});
    document.addEventListener('touchcancel', reset, {passive: true});
  }

  // Beim Zurückkehren in die App (z. B. nach Tagen im Hintergrund) still prüfen,
  // ob inzwischen eine neue Version veröffentlicht wurde.
  let lastVersionCheck = Date.now();
  function initializeVersionCheck() {
    if (!APP_VERSION) return;
    document.addEventListener('visibilitychange', async () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastVersionCheck < 60 * 1000) return;
      lastVersionCheck = Date.now();
      try {
        if (!await isNewVersionAvailable()) return;
        if ($('dialog[open]')) {
          toast(isStandalone() ? 'Neue Version verfügbar – zum Aktualisieren nach unten ziehen.' : 'Neue Version verfügbar – bitte Seite neu laden.');
        } else {
          hardReload();
        }
      } catch { /* offline: nächstes Mal */ }
    });
  }

  async function initialize() {
    $('#bootPott').innerHTML = renderPott('koecheln', {size: 140});
    configureCreateForm();
    initializeNavigation();
    bindUi();
    initializePullToRefresh();
    initializeVersionCheck();
    initializeServiceWorker();
    bindNotifyModal();
    try {
      if (!window.supabase?.createClient) {
        showAuth('Die Supabase-Bibliothek konnte nicht geladen werden. Prüfe die Internetverbindung oder den CDN-Zugriff.');
        return;
      }
      supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
      const {data, error} = await supabase.auth.getSession();
      if (error) throw error;
      const {data: listenerData} = supabase.auth.onAuthStateChange((event, nextSession) => {
        if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'TOKEN_REFRESHED') {
          window.setTimeout(() => void activateSession(nextSession), 0);
        }
      });
      authSubscription = listenerData.subscription;
      await activateSession(data.session);
    } catch (error) {
      showAuth(`Supabase konnte nicht initialisiert werden: ${authErrorMessage(error)}`);
    }
  }

  window.addEventListener('beforeunload', () => authSubscription?.unsubscribe());
  void initialize();
})();
